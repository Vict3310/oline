# Decisions

Short record of choices made while building, per §13 of the master prompt.

## Design language

`design.html` (a local reference, not part of this repository) is the visual source of truth: section order, grid, type scale, spacing, hairline
rules, pill navigation, masked headlines, ticker, project rows, plan cards, archive rows, cinematic
band, big stats, journal grid and footer are reproduced 1:1.

The reference uses two accent roles — `--accent` (rust, used for the slash, progress bar and hover
states) and `--acid` (lime, used for the ticker band and row highlights). Oline's brand palette
from §3 occupies those same roles:

| Reference token | Oline value | Role |
| --- | --- | --- |
| `--ink` | `#0E1626` deep navy | dark sections, primary text |
| `--paper` | `#F3F0E9` warm off-white | light sections |
| `--accent` | `#F2A93B` amber | primary actions, slashes, hover highlights |
| `--acid` | `#3FB8AF` teal | ticker band, row hover fills, "verified" accents |

Type is Space Grotesk (display) and Inter (body), as both the reference and §3 require. Radii stay
square except where the reference itself uses pills (header, CTA, plan price).

Auth and workspace screens reuse the same tokens: a navy panel with the display face, a paper form
panel with underlined inputs, pill status labels and hairline rules — no new visual vocabulary.

## Scope built so far

- **Phase 1 — Foundation:** Next.js 15 App Router, strict TypeScript, Tailwind, brand tokens, fonts,
  layout shell, security headers, env template, Supabase migrations.
- **Phase 2 — Public site:** landing page, `/solutions/oil`, `/solutions/security`,
  `/responsible-use`, `/about`, `/demo`, `/privacy`, `/terms`, sitemap, robots, metadata.
- **Phase 3 — Auth and organisations:** organisation signup → pending org, login (password + magic
  link), password reset, invites, roles, route protection, pending/suspended status page, minimal
  `/app` and staff `/admin` overviews.
- **Phase 4 — Seed data and live map:** PostGIS schema, seed script, `/app/map` with watch-area
  layers, filters, heatmap, streets/satellite basemaps and realtime refresh.
- **Phase 5 — Alerts and verification:** `/app/alerts` list (filters, sorting, pagination, CSV),
  alert detail with before/after slider, mini map, `alert_events` timeline, verification action
  with audit trail, and field-photo upload with optional GPS.
- **Phase 6 — Watch areas:** list with coverage, 30-day alert counts and quota; draw or import
  corridors and polygons; PostGIS length/area; database-enforced km quota; detail with a 12-week
  severity chart and activation controls.
- **Phase 7 — Staff console:** overview with Recharts, organisation approval/suspension/plan/quota,
  QA review queue with release and reject, demo-request kanban, users, audit log and system health.
- **Phase 8 — Ingest and notifications:** signed ingest endpoints with validation, dedupe, image
  storage and scan logging; release-time fan-out to email, SMS/WhatsApp (log driver) and webhooks with
  quiet hours, retries and delivery records.
- **Phase 9 — Reports and the customer API:** idempotent weekly PDF reports with generate-now and
  Vercel Cron, the notification rules builder with test delivery, API key management, SSRF-safe
  webhook endpoints with a test button, and the read-only customer API (`/api/v1/alerts`,
  `/api/v1/watch-areas`).

- **Phase 10 — Hardening:** Vitest unit and integration coverage (including the live RLS test),
  Playwright flows, axe accessibility, the Lighthouse mobile budget, CSP/HSTS and the deployment
  guide.
- **Phase 11.1 — Team and profile:** the member-facing gaps (`/app/team`, `/app/profile`), version
  control for the repository, and the tests and docs that cover them.

## Choices made where the brief left room

- **Same-repo route groups:** marketing pages moved under `app/(site)`, auth under `app/(auth)` and
  session-aware screens under `app/(workspace)`. URLs are unchanged; each group supplies its own
  chrome so the marketing header/footer never appears inside the product.
- **Signup provisioning in Postgres:** a `security definer` trigger on `auth.users` creates the
  pending organisation and the first `org_admin` profile from signup metadata. That keeps account
  creation atomic and works whether or not email confirmation is enabled. Invited users skip the
  trigger (metadata flag) and are provisioned by the server action against the invited org.
- **Invite tokens:** 256-bit random token, URL-safe; only the SHA-256 hash is stored. Single use,
  seven-day expiry. The accept flow uses the service role to create the confirmed auth user, then
  signs in with the chosen password so the user leaves the page with a live session.
- **Role enforcement in three places:** middleware for authentication, server components/actions for
  authorisation, and RLS for the final gate. Guards on `profiles` and `organisations` prevent a
  non-staff user from changing their role, moving org, or altering plan/status/quota/type.
- **Staff detection:** `is_staff()` is `security definer` so policies on `profiles` can call it
  without RLS recursion.
- **Leads and email:** leads write to Supabase when configured, otherwise to
  `.data/public-leads.jsonl` in development and the log in production. Resend is optional; invite
  links fall back to the server log and are also shown once to the inviting admin, who is already
  authorised for that organisation.
- **No TOTP 2FA yet.** §7.3 asks for optional TOTP and mandatory enrolment for org admins/staff.
  That needs a tested Supabase MFA enrolment flow and a real project to verify; deferred to the
  hardening phase rather than shipping an unverifiable gate.
- **Approval actions are SQL for now.** There is no UI to activate an organisation yet (that is the
  phase 7 admin console); `README.md` documents the staff promotion query and the console shows the
  pending queue.
- **Rate limiting:** in-memory per instance on signup, login, magic link, reset, invite create and
  invite accept. A shared store is required at scale.
- **Imagery:** all satellite imagery on the site is generated/illustrative and labelled as such.
- **Market claims:** the three problem statistics use the figures and sources supplied in §7.1.
- **Legal pages:** placeholder drafts marked for counsel review.

- **Map data through views:** PostgREST serialises PostGIS geometry as EWKB hex, which the browser
  cannot use. `alert_map_points` exposes `lat`/`lng` and `watch_area_shapes` exposes GeoJSON, so the
  MapLibre component only ever receives plain numbers and GeoJSON.
- **Basemaps:** the default is the OpenFreeMap Liberty vector style (no key, attribution kept);
  the satellite toggle uses Esri World Imagery raster tiles with attribution. Both are external
  services: check their terms and self-host or switch providers before a commercial launch.
- **Status encoded by shape as well as colour:** new = solid circle, under review = dashed ring,
  confirmed = square, false alarm = dimmed with a slash, resolved = muted square. Colour carries
  severity; shape carries status, so the map is not colour-only.
- **Demo imagery paths:** seeded alerts store `demo/<file>`; `lib/alert-images.ts` maps those to
  `/media`. Live alerts will store short-lived signed Storage URLs instead, and the resolver passes
  absolute URLs through.
- **Service-role bypass for provisioning:** `is_service_role()` lets the seed script and staff
  tooling write profiles/organisations without tripping the privilege guards. Users cannot forge
  the claim because it comes from the project-signed JWT.
- **Default landing is now `/app/map`** for active organisations; the overview stays at `/app`.
- **Realtime is a notification, not a data feed:** the client subscribes to `alerts` inserts for the
  org, shows a toast, and calls `router.refresh()` so the server re-reads under RLS. The payload is
  never used as state. The realtime publication add is idempotent in `0003`.
- **Demo labels come from the data, not a separate dataset:** the seed writes `raw.demo = true`, the
  map view exposes it as `is_demo`, and `NEXT_PUBLIC_DEMO_MODE=true` turns that into a "Demo data"
  badge on the map and the alert page. There is deliberately no offline fixture map: every incident
  shown inside a workspace comes from that workspace's rows.

- **Verification is app-side, not a trigger:** `verifyAlertAction` checks the session, role and
  organisation before updating `alerts`, then writes the `alert_events` row and the `audit_log` row.
  A trigger would also catch ingest-API updates, but an untested plpgsql trigger is riskier than a
  typed, reviewed server action; revisit when the ingest API lands and can share one code path.
- **Field photos stay private:** uploads go to the private `alert-images` bucket under
  `<org_id>/<alert_id>/<uuid>.<ext>`; reads go through one-hour signed URLs. The browser compresses
  to a 1600 px JPEG first, and the action independently rejects non-JPEG/PNG/WebP files and
  anything over 5 MB. The service role is used for the upload when present, so storage RLS is a
  second gate rather than the only one.
- **CSV injection guard:** exported cells that start with `=`, `+`, `-`, `@`, tab or carriage return
  are prefixed with an apostrophe before quoting, so a crafted alert summary cannot run as a
  spreadsheet formula.
- **`alert_events` + `audit_log` both required:** the timeline is what the customer sees; the audit
  row carries actor, IP and metadata for compliance. Audit failures are logged but do not roll back
  a verification that already succeeded.

## Verification notes

- `npx tsc --noEmit` and `npm run build` pass; 25 routes compile (phase 5).
- Without Supabase credentials the auth screens render a setup notice and `/app`, `/admin` and
  `/pending` redirect to `/login`. Registration, login, invite acceptance and RLS cannot be
  exercised until a project is connected and the migrations applied.
- RLS isolation is covered by `tests/integration/rls.test.ts`, which skips when Supabase
  credentials are absent rather than pretending a mock proves a policy.
- Phase 4: the map was exercised in a browser through a temporary fixture route (removed afterwards)
  — vector tiles, watch-area layers, all markers inside the frame, marker panel, window filter,
  basemap and heatmap toggles, MapLibre worker load and a clean console. Mobile layout was not
  checked in a browser, and the seeded-label path was not exercised. The seed script, PostGIS
  migration, realtime subscription and live-data queries have not been run: there is no Supabase
  project, Docker or Supabase CLI on this machine.

- Phase 5 was typechecked and built only. Verification, field-photo upload, the CSV route and the
  signed-image path cannot run without a Supabase project: `alert_map_points` has no rows, the
  pages redirect to `/login`, and the storage bucket and `audit_log` table are not applied. The
  list, slider, timeline and mini map were not inspected in a browser.
- Supabase connected (phase 5 close-out): `0001`–`0005` applied to the live project, seed created
  2 organisations, 8 users, 3 watch areas, 120 alerts (109 released), 240 images and the lead rows.
  Verified over the anon key as an analyst: sign-in, profile/org resolution, 87 visible alerts with
  `is_demo = true`, 2 watch areas, status update allowed, `alert_events` insert allowed,
  `audit_log` insert allowed, and no other organisation visible (RLS holds). The `audit_log` insert
  only fails when the client asks for the inserted row back, because analysts cannot read the audit
  log; the action inserts without `select`, so this is intended. Test rows were removed afterwards.
- Two migrations were added during that pass because the live project exposed gaps: `0005` grants
  table privileges to `service_role` (RLS is bypassed by the role, not by grants), and the seed
  script now treats an empty `SEED_PASSWORD=` as unset instead of creating users with a blank
  password, resetting the demo password on every re-run.
- Phase 7 checked against the live project: `0009` applied; the seeded super admin saw all 11 pending
  detections, released one and restored it, inserted the accompanying `alert_events` and audit rows,
  changed an organisation quota (400 → 410 → 400), and moved a demo request and back. Smoke rows were
  deleted afterwards. All seven console pages returned 200 for a staff session; signed out `/admin`
  redirects to login, and an org admin is redirected to `/app` from both `/admin` and `/admin/review`.
  The charts, kanban drag-free controls and keyboard shortcuts were not clicked through in a browser.
- Phase 9 follow-up checked against the live project: `0012` applied (unique period index,
  `emailed_at`, check constraint); the cron generated the two reports on its first run and the second
  run returned the same two report IDs with `skipped: true` and zero emails. Re-generating the same
  period from `/app/reports` kept one row, preserved `emailed_at`, updated `generated_by`, and rewrote
  the same object path. The webhook guard rejected loopback, private, link-local, metadata,
  IPv4-mapped, ULA, expanded-documentation and DNS-to-loopback URLs, accepted and delivered to a
  public https endpoint (HTTP 200), and a legacy stored `https://10.0.0.1/hook` row failed closed with
  status 0. Smoke reports, objects, webhooks and audit rows were removed; reports and webhooks are
  back to empty.
- Phase 9 checked against the live project: `0011` applied; `POST`-free cron test with the configured
  bearer generated two reports (one per active organisation) in ~16 s, wrote `reports` rows, uploaded
  valid `%PDF-` objects (2 pages each, byte counts matching the rows) and delivered 3 emails through
  the log driver; an unauthorised call returned 401. A `customer_read` key returned 87 released Delta
  alerts with filters applied, 2 active watch areas with GeoJSON, a 400 for an unknown severity and
  401 after revocation. In the browser, an org admin signed in, ran “Send test” (2 emails), generated a
  report from `/app/reports` (row appeared after refresh), created a key in Settings and used it for a
  200 `/api/v1/alerts` call, and added an httpbin webhook whose test POST returned 200. Smoke keys,
  reports, objects, webhook and audit rows were removed afterwards; the reports bucket and key list
  are back to empty. The webhook secret and key were displayed in the browser as designed.
- Phase 8 checked against the live project: `0010` applied and the seed created one notification rule
  per organisation. A key minted with `scripts/ingest-key.mjs` posted a base64 image alert (200,
  `created`), the identical batch merged into the same alert (200, `merged`), a wrong HMAC returned
  401 and an invalid payload returned 422 with the failing path; `/api/ingest/scans` returned an id.
  The alert was then released through the real review-queue UI, which set `released`, added the event
  and audit rows, and delivered **2 emails** to the organisation's admins (log driver, `sent`), all
  visible on `/admin/system`. Quiet hours were temporarily cleared for the test and restored. The
  smoke alert, notifications, event, audit row, scan, storage objects and key were deleted afterwards;
  the pending queue is back to 11. Quiet-hours suppression, webhook delivery/retry and a real Resend
  send were not exercised.

- **Quota counts active coverage:** a corridor is measured by `length_km`; a zone or facility by
  `area_km2`. Mixing length and area in a single “km monitored” number is imperfect, but it is the
  simplest rule the brief allows and it is stated in the UI. Paused areas are excluded, so
  deactivating frees quota immediately. Enforcement is a BEFORE trigger (`0006`) rather than an
  application check, so a save cannot slip past it via a different client.
- **Drawing without a library:** the editor adds a vertex per map click, with undo/clear and a live
  preview. `terra-draw` or `@mapbox/mapbox-gl-draw` would add editing handles and midpoints, but for
  draw-and-submit the hand-rolled canvas is smaller, has no extra dependency and behaves identically
  across MapLibre versions.
- **Imports are parsed in the browser:** `@tmcw/togeojson` for KML and `shpjs` for zipped
  shapefiles, both loaded on demand. Only the first line/polygon in the file is used; the kind
  switches to match the geometry rather than rejecting the file.
- **The view, not the table:** geographic reads go through `watch_area_shapes`, so `0008` had to add
  `created_at` before the detail page could load a record. State that lives only on the table is
  invisible to the customer app by design.

- **Release is a flag, not an email:** releasing sets `released`, `released_at` and `released_by`
  (plus `reviewed_*`) and adds an `alert_events` note. Notification dispatch deliberately does not
  happen yet, so the UI says so rather than implying an email went out. Rejection is its own state
  (`rejected` + `rejection_reason`) instead of `status = false_alarm`, so a discarded detection stays
  out of the queue without pretending an analyst verified it as a false alarm.
- **No new review table:** the queue is `alerts where not released and not rejected`. `0009` adds the
  four review columns and an index on `(released, rejected, detected_at desc)`; the existing staff RLS
  update policy and `alerts` update grant already cover the writes.
- **Demo requests keep the service role:** the table has RLS with no policies by design, so the board
  reads and writes through `getServiceClient()` on the server and never exposes rows to a browser key.
  Notes save with the stage change; a note-only edit resends the same status.
- **Staff gating is doubled:** middleware redirects signed-out visitors, `requireStaff` guards every
  page and layout, and the write actions re-check the role. RLS remains the last line — an org admin
  cannot update another organisation even if an action were bypassed.
- **Users and system pages are read-only where the brief is silent.** Role changes stay in the
  database because promoting a customer to staff from a web form is a privilege-escalation path we
  have not designed; SMS, ingest keys and feature flags are reported as not wired rather than faked.

- **Ingest keys are hashed and prefix-addressed:** the plaintext `oln_<prefix>_<secret>` is shown once
  by `scripts/ingest-key.mjs`; the database keeps only an 8-character prefix and a SHA-256 hash. The
  HMAC signature uses the plaintext key as its secret, so a captured body plus the stored hash cannot
  be replayed. Revoked keys and malformed keys both fail closed with 401.
- **Ingest keys are unbound by default:** the master prompt says `org_id` is null for ingest keys, so
  the organisation is derived from the watch area. A key may optionally be bound to one organisation,
  in which case posting to another organisation's area is rejected. Area lookup is what prevents a
  pipeline key from writing into an unrelated tenant.
- **Dedupe merges instead of rejecting:** `find_duplicate_alert()` is a stable `security definer`
  SQL function using `ST_DWithin` on geography. A near-duplicate raises severity and confidence,
  refreshes the summary/dates and appends images, which matches “append to existing alert” rather
  than silently dropping fresh imagery.
- **Images never fetch remote URLs:** base64 payloads are uploaded to the private bucket; https URLs
  are stored as links that the app resolves client-side. Downloading arbitrary URLs server-side would
  be an SSRF path, so the API deliberately does not do it.
- **Notifications are synchronous on release with small retries:** three attempts with 300/900 ms
  backoff for email and webhooks. That is enough for transient failures without a queue worker; a
  durable retry queue belongs with the hardening phase. Every attempt is written to `notifications`
  and failures surface in System health.
- **Log drivers are real delivery in dev:** with no `RESEND_API_KEY` the email is printed and recorded
  as sent with provider `log`; SMS/WhatsApp always use the log driver because no gateway is listed in
  the brief. This matches the definition of done (“log driver in dev”) without pretending a gateway
  exists.
- **Rules without UI:** the seed created one rule per organisation before the builder existed
  (email + SMS to org admins, quiet hours 21:00–06:00 Africa/Lagos). When an organisation has no rule,
  release falls back to emailing its org admins so a released alert is never silent.
- **PDFs are drawn, not printed:** `pdf-lib` draws the report directly (no headless browser), so the
  cron runs inside a normal Node serverless function. The map is a labelled placeholder rather than a
  raster snapshot: rendering MapLibre server-side would need a browser or a tile-compositing step,
  and a fake-looking map on a report is worse than an explicit placeholder.
- **Reports are private and signed:** the `reports` bucket is private; rows hold the storage path and
  the app mints one-hour signed URLs on read. The cron email attaches the PDF and includes a
  seven-day signed link, so the report still opens after the attachment is saved elsewhere.
- **Cron guard is a bearer secret:** `/api/cron/reports` returns 503 when `CRON_SECRET` is unset and
  401 for any other bearer, so a missing environment variable fails closed instead of exposing a
  report run. `vercel.json` schedules it Monday 06:00 UTC over the previous seven days; each active
  organisation is handled separately, so one failure does not stop the rest.
- **Settings writes use the service role after an app check:** notification rules, keys and webhooks
  have read policies only. Org-admin server actions re-check the session and role, then write with the
  service role; the browser never gets a write policy. Keys and webhook secrets are returned once and
  never stored in plaintext (keys keep a SHA-256 hash and prefix; webhooks keep their HMAC secret
  because signing requires it).
- **Test delivery is explicit and rule-scoped:** “Send test” resolves the saved rule's own channels
  and recipients and prefixes the message `[TEST]`; it does not touch release state or quiet hours.
  Email goes through the normal driver, SMS/WhatsApp through the log driver and webhooks through a
  signed `{event:"test"}` POST with an 8-second timeout, recording the HTTP status.
- **Webhooks are an SSRF boundary:** an org admin chooses the URL but the server makes the request,
  so only public HTTPS hosts are accepted. `lib/webhooks/guard.ts` rejects credentials, localhost and
  internal suffixes, resolves every address and blocks private, loopback, link-local, metadata,
  multicast and other reserved IPv4/IPv6 ranges. It then connects to the validated address itself
  (`https.request` with a pinned `lookup`, original SNI/Host), so a second DNS answer or a redirect
  cannot reach an internal service. The check runs when saving, when testing and on every release
  delivery; legacy rows with an internal URL fail closed at send time.
- **Reports are idempotent per organisation and period:** `0012` adds a unique
  `(org_id, period_start, period_end)` index and `emailed_at`; the PDF path is stable
  (`<org>/<from>_<to>.pdf`) and generation upserts the row, preserving the original generator. A
  retried cron run finds `emailed_at` and returns `skipped: true` instead of regenerating or sending
  a second copy; a failed delivery leaves the marker null so the next run retries the same row.
- **Customer keys are read-only and org-bound:** `customer_read` is the only scope the settings UI
  mints. The API returns released alerts only (never the QA queue), scopes every query by the key's
  organisation, caps responses at 500 rows and is limited to 120 requests a minute per key in memory
  (like the other rate limits, a shared store is needed at scale).

## Phase 10 hardening decisions

- **npm, not pnpm:** the repo ships `package-lock.json`, so the phase 10 commands are `npm test`,
  `npm run e2e` and `npm run perf`; pnpm equivalents are documented in the README. Adding a second
  lockfile just to match the prompt’s wording would make installs less reproducible.
- **Vitest for pure logic, Playwright for flows:** unit tests cover the webhook SSRF guard, key
  hashing, CSV escaping, filter parsing and notification limits. The RLS test runs against the live
  seeded project because policies and grants are the thing being proved; it skips when credentials
  are absent instead of pretending a mock proves RLS. Playwright uses one worker and deletes every
  created alert, key, signup user and audit row in `finally`.
- **Playwright gets its own build directory:** `NEXT_DIST_DIR=.next-e2e` (surfaced through
  `next.config.ts`) lets `npm run e2e` start port 3100 without sharing Next’s incremental cache with
  the dev server on 3000. This is test plumbing, not a second app build in production.
- **Signup E2E depends on the auth mailer:** Supabase’s confirmation-email rate limit is external to
  the app. Repeated signup runs can hit “email rate limit exceeded”; the README explains raising the
  Auth limit or waiting for the window. The test submits unique addresses and cleans them up.
- **Mobile performance is conditional:** GSAP and Lenis are dynamically imported only for fine-pointer
  screens wider than 900 px. Mobile keeps the same content without scroll choreography, which removes
  seconds of ScrollTrigger layout work. The `content-visibility: auto` experiment was removed: it
  interacted badly with the hero's first-screen fit and made axe and scroll geometry harder to
  verify, and the mobile bundle no longer needs it. Lighthouse is measured as the median of three
  mobile runs because a single run on a busy workstation varied by ~10 points.
- **Axe exclusions are narrow:** `.projects-head` and `.project-copy` use
  `mix-blend-mode: difference` over imagery; axe evaluates the raw white-on-paper pair rather than the
  blended pixels. Those two blocks are excluded and the reason is in the test. The real contrast
  failures axe found — the scroll statement and 9 px source notes — were fixed by raising the colours
  to AA.
- **CSP is a baseline, not a nonce deployment:** `next.config.ts` sends CSP, HSTS and frame denial on
  every route. Next needs inline bootstrap scripts, so the policy keeps `'unsafe-inline'` until a
  nonce proxy is added; it still blocks third-party script origins, objects and framing. HSTS is
  emitted in all environments (browsers ignore it on plain-HTTP localhost).

## Phase 11.1 decisions

- **Version control starts with a baseline commit:** the repository had none, so phases 1–10 and
  the recent navigation/landing fixes were committed first, then this phase on top. `.freebuff/` is
  ignored because it holds desktop tool state, not project source. No remote is configured and
  nothing was pushed.
- **Rules live in `lib/team/rules.ts`:** self-change, staff-role, assignable-role and last-admin
  guards are pure functions, so Vitest proves the rules without a session. The server actions run
  the same guards again after re-reading the target from the database; the UI only mirrors them.
- **Removal uses the service role:** `profiles` has no delete policy or grant (org admins should not
  be able to wipe profile rows directly), so deleting the auth user is the supported path; the
  profile cascades. Reference numbers and the audit entry stay in place.
- **Resend rotates the secret:** an invite never keeps its old link. The new token hash and a fresh
  seven-day expiry replace the old values, and the plain token appears only in the email or the
  on-screen link when no mailer is configured.
- **Profile editing stays self-scoped:** the update filters on `id = auth.uid()`, and the password
  change uses the shared 12-character schema from `lib/auth/validation.ts`, so reset and profile
  cannot drift apart. 2FA is stated as unavailable instead of being faked.
- **Phones keep six tabs:** Team and Profile are hidden from the mobile tab bar (they remain in the
  sidebar and both account menus), so the existing bottom navigation keeps its tap targets at
  320 px.

## Detection pipeline (rules-v0)

- **Lives in `pipeline/`, in this repository:** the pitch brief's eight-week goal is a working
  demo, and the web platform had no detector behind its ingest API. Keeping the Python package
  here lets one contract fixture (`pipeline/tests/fixtures/sample-batch.json`) be checked by pytest
  on the producing side and by Vitest against the zod schema and image decoder on the receiving
  side. It can move to its own repository once it runs on a schedule.
- **Earth Search, not Earth Engine:** the public Sentinel-2 L2A catalogue on AWS needs no account,
  and Copernicus data is free for commercial use. Earth Engine's free tier is non-commercial, so a
  paid pilot would need a licence anyway.
- **Rules before a model:** there are no labelled Niger Delta sites yet. rules-v0 (a scar rule on
  before/after composites plus a shortwave-infrared hotspot rule on every scene) produces candidates
  that analysts confirm or reject. Those verdicts become the training labels for a later model.
- **Scene Classification class 2 ("dark area") is kept as clear:** oil-stained and charred ground
  falls in that class, so masking it as cloud shadow would hide the target.
- **Hotspots use reflectance × solar irradiance:** the Normalised Hotspot Indices were defined on
  radiance; scaling L2A reflectance by each band's exo-atmospheric irradiance restores the band
  ratios they rely on.
- **One tile, one 20 m grid per run:** scenes are read straight onto a grid snapped to the tile, so
  composites need no resampling between dates. A box that spans two tiles uses the tile with best
  coverage.
- **The pipeline never sets `critical`, and never releases:** alerts arrive unreleased with a
  heuristic confidence, and the analyst decides severity at release, in line with responsible use.

## Known gaps before launch

- TOTP 2FA, Turnstile/hCaptcha on public forms and configurable session timeout.
- Alerts list bulk actions (assign, change status) and an assignee column are in §7.6 but were not
  part of this pass; they belong with the admin/team work.
- The report map is a placeholder; a real map snapshot needs a server-side renderer.
- Rate limits (signup, login, ingest, customer API) are per instance; a shared store is needed at scale.
- Delivery is synchronous with limited retries; a durable queue remains for hardening.

## Public repository

- **No default demo password:** `npm run seed` stops unless `SEED_PASSWORD` is set, because a
  password written in public code would let anyone sign in to a seeded site.
- **`design.html` is not shipped:** it is a design reference rather than part of the product, so it
  stays on the author's machine and git ignores it.
