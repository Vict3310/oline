#!/usr/bin/env node
/**
 * Mint, list or revoke Oline ingest API keys (phase 8).
 *
 * Usage:
 *   node --env-file-if-exists=.env.local scripts/ingest-key.mjs --name "Pipeline v1"
 *   node --env-file-if-exists=.env.local scripts/ingest-key.mjs --name "Delta pipeline" --org delta-pipeline-security
 *   node --env-file-if-exists=.env.local scripts/ingest-key.mjs --list
 *   node --env-file-if-exists=.env.local scripts/ingest-key.mjs --revoke oln_1a2b3c4d
 *
 * The plaintext key is printed once and never stored; only its SHA-256 hash and
 * an 8-character prefix are kept.
 */

import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or use .env.local).");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const args = process.argv.slice(2);

function arg(name) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

const hashKey = (key) => createHash("sha256").update(key).digest("hex");

async function list() {
  const { data, error } = await supabase
    .from("api_keys")
    .select("id, name, prefix, scope, org_id, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error.message);
    process.exit(1);
  }

  if (!data?.length) {
    console.log("No API keys yet.");
    return;
  }

  for (const key of data) {
    console.log(
      `${key.prefix}  ${key.scope.padEnd(13)} ${key.revoked_at ? "revoked" : "active "}  ${
        key.name
      }  last used ${key.last_used_at ?? "never"}`,
    );
  }
}

async function revoke(prefix) {
  const { data, error } = await supabase
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("prefix", prefix)
    .is("revoked_at", null)
    .select("id, name, prefix");

  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (!data?.length) {
    console.error(`No active key with prefix ${prefix}.`);
    process.exit(1);
  }
  console.log(`Revoked ${data[0].prefix} (${data[0].name}).`);
}

async function create() {
  const name = arg("name") ?? "Pipeline ingest";
  const scope = arg("scope") ?? "ingest";
  const orgSlug = arg("org");
  let orgId = null;

  if (orgSlug) {
    const { data: org, error } = await supabase
      .from("organisations")
      .select("id, slug")
      .eq("slug", orgSlug)
      .maybeSingle();
    if (error || !org) {
      console.error(`Unknown organisation slug: ${orgSlug}`);
      process.exit(1);
    }
    orgId = org.id;
  }

  const prefix = randomBytes(4).toString("hex");
  const secret = randomBytes(24).toString("base64url");
  const key = `oln_${prefix}_${secret}`;

  const { data, error } = await supabase
    .from("api_keys")
    .insert({
      org_id: orgId,
      name,
      prefix: `oln_${prefix}`,
      key_hash: hashKey(key),
      scope,
    })
    .select("id, prefix")
    .single();

  if (error) {
    console.error(error.message);
    process.exit(1);
  }

  console.log(`Created ${data.prefix} (${name}, ${scope}).`);
  console.log(`\nKey (shown once):\n${key}\n`);
  console.log("Sign every request: X-Oline-Signature: sha256=HMAC_SHA256(key, raw body).");
  console.log(
    `Example:\n  BODY='{"model_version":"rules-v0","alerts":[]}'\n  SIG=$(node -e 'const c=require("crypto");console.log("sha256="+c.createHmac("sha256",process.argv[1]).update(process.argv[2]).digest("hex"))' "${key}" "$BODY")\n  curl -s -X POST "${
      process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
    }/api/ingest/alerts" -H "Authorization: Bearer ${key}" -H "X-Oline-Signature: $SIG" -H "Content-Type: application/json" --data "$BODY"`,
  );
}

if (args.includes("--list")) {
  await list();
} else if (arg("revoke")) {
  await revoke(arg("revoke"));
} else {
  await create();
}
