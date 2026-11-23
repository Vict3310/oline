import { lookup } from "node:dns/promises";
import { request as httpsRequest, type RequestOptions } from "node:https";
import { isIP } from "node:net";

/**
 * Webhooks are an SSRF boundary: an org admin chooses the URL, but the server
 * makes the request. Only public HTTPS destinations are allowed, every resolved
 * address must be public, and the connection is pinned to the validated address
 * so a second DNS answer cannot redirect it. Redirects are not followed.
 */

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata",
  "instance-data",
  "metadata.google.internal",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
  ".lan",
  ".intranet",
  ".corp",
  ".test",
  ".invalid",
  ".example",
];

export class WebhookUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookUrlError";
  }
}

export type ResolvedWebhook = {
  url: URL;
  address: string;
  family: 4 | 6;
};

function stripBrackets(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

function isBlockedIpv4(address: string): boolean {
  const parts = address.split(".");
  if (parts.length !== 4) return true;
  const octets = parts.map((part) => Number.parseInt(part, 10));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;

  const [a, b, c] = octets as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 88 && c === 99) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  return false;
}

function embeddedIpv4(high: number, low: number): string {
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

function isBlockedIpv6(address: string): boolean {
  const value = address.split("%")[0]?.toLowerCase() ?? "";
  if (value === "::" || value === "::1") return true;

  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped?.[1]) return isBlockedIpv4(mapped[1]);

  const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(value);
  if (hexMapped?.[1] && hexMapped[2]) {
    return isBlockedIpv4(
      embeddedIpv4(Number.parseInt(hexMapped[1], 16), Number.parseInt(hexMapped[2], 16)),
    );
  }

  const first = Number.parseInt(value.split(":")[0] || "0", 16);
  // Public IPv6 is global unicast 2000::/3. Link-local, ULA, multicast and
  // transition ranges such as NAT64/Teredo fall outside it.
  if (!(first >= 0x2000 && first <= 0x3fff)) return true;
  if (/^2001:0{0,3}db8(:|$)/.test(value)) return true;
  // Teredo tunnels are not a webhook destination.
  if (/^2001:0*:/.test(value)) return true;

  // 6to4 embeds an IPv4 address in the next two hextets.
  if (value.startsWith("2002:")) {
    const parts = value.split(":");
    const high = Number.parseInt(parts[1] || "0", 16);
    const low = Number.parseInt(parts[2] || "0", 16);
    if (Number.isNaN(high) || Number.isNaN(low)) return true;
    return isBlockedIpv4(embeddedIpv4(high, low));
  }

  return false;
}

export function isBlockedAddress(address: string): boolean {
  const value = stripBrackets(address.trim());
  return isIP(value) === 6 ? isBlockedIpv6(value) : isBlockedIpv4(value);
}

export async function resolvePublicWebhookUrl(raw: string): Promise<ResolvedWebhook> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WebhookUrlError("Enter a valid URL.");
  }

  if (url.protocol !== "https:") {
    throw new WebhookUrlError("Webhook URLs must use https.");
  }
  if (url.username || url.password) {
    throw new WebhookUrlError("Webhook URLs cannot contain credentials.");
  }

  const hostname = stripBrackets(url.hostname).toLowerCase().replace(/\.+$/, "");
  if (!hostname) throw new WebhookUrlError("The webhook host is missing.");
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname === suffix.slice(1) || hostname.endsWith(suffix))
  ) {
    throw new WebhookUrlError("Webhook URLs must point to a public internet host.");
  }

  const literal = isIP(hostname);
  let addresses: { address: string; family: number }[];
  if (literal) {
    addresses = [{ address: hostname, family: literal }];
  } else {
    try {
      addresses = await lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new WebhookUrlError("The webhook host could not be resolved.");
    }
  }

  if (addresses.length === 0) {
    throw new WebhookUrlError("The webhook host could not be resolved.");
  }
  if (addresses.some((entry) => isBlockedAddress(entry.address))) {
    throw new WebhookUrlError("Webhook URLs must resolve to a public internet address.");
  }

  const chosen = addresses[0];
  if (!chosen) throw new WebhookUrlError("The webhook host could not be resolved.");

  return {
    url,
    address: chosen.address,
    family: chosen.family === 6 ? 6 : 4,
  };
}

export type WebhookResponse = { status: number; ok: boolean };

/**
 * POST JSON to a validated public webhook. Uses `https.request` rather than
 * `fetch` so the DNS result that passed validation is the address actually
 * connected to, and so a redirect cannot escape the check.
 */
export async function postWebhookJson(
  rawUrl: string,
  body: string,
  headers: Record<string, string>,
  timeoutMs = 8_000,
): Promise<WebhookResponse> {
  const target = await resolvePublicWebhookUrl(rawUrl);
  const hostname = stripBrackets(target.url.hostname);

  const options: RequestOptions = {
    method: "POST",
    hostname,
    port: target.url.port ? Number(target.url.port) : 443,
    path: `${target.url.pathname}${target.url.search}`,
    headers: {
      ...headers,
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
      Host: target.url.host,
    },
    lookup: ((
      _hostname: string,
      options: { all?: boolean } | undefined,
      callback: (...args: unknown[]) => void,
    ) => {
      // Node 22+ asks for all addresses (`all: true`); older paths ask for one.
      if (options?.all) {
        callback(null, [{ address: target.address, family: target.family }]);
      } else {
        callback(null, target.address, target.family);
      }
    }) as unknown as RequestOptions["lookup"],
    timeout: timeoutMs,
  };
  if (!isIP(hostname)) options.servername = hostname;

  return new Promise<WebhookResponse>((resolve, reject) => {
    let settled = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;

    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      if (deadline) clearTimeout(deadline);
      action();
    };

    const request = httpsRequest(options, (response) => {
      const status = response.statusCode ?? 0;
      response.resume();
      response.on("end", () =>
        finish(() => resolve({ status, ok: status >= 200 && status < 300 })),
      );
      response.on("error", (error) => finish(() => reject(error)));
    });

    // `timeout` on the request is an idle timer; this caps the whole exchange
    // so a slow-dripping endpoint cannot hold a report or notification open.
    deadline = setTimeout(() => {
      request.destroy(new Error("Webhook request timed out."));
    }, timeoutMs);

    request.on("timeout", () => request.destroy(new Error("Webhook request timed out.")));
    request.on("error", (error) => finish(() => reject(error)));
    request.end(body);
  });
}
