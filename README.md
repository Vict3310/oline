# Oline Industries — web platform

**Live site:** https://oline-xi.vercel.app/

Nigeria's eyes in the sky. Oline is an early prototype that uses satellite images to help spot oil
theft and illegal refining in the Niger Delta.

- **Web platform** (Next.js and Supabase): the public site, a customer workspace with an alerts map,
  and a staff review queue.
- **Detector** ([`pipeline/`](pipeline/README.md), Python, built with Claude Code): reads free
  Sentinel-2 images, looks for scorched ground and heat, and posts possible sites to the platform
  for a person to review.

Sample alerts are made-up demo data. The detector uses fixed rules rather than a trained model, and
none of its finds are verified yet.

The platform was built from `oline-master-prompt.md` (see `DECISIONS.md`).

Implemented: **phase 1 (foundation)**, **phase 2 (public site)**, **phase 3 (auth, organisations,
invites, roles, approval gate)**, **phase 4 (seed data, live alerts map)**, **phase 5 (alerts list,
verification flow, before/after imagery, field photos)**, **phase 6 (watch areas: draw/upload,
PostGIS metrics, km quota, weekly severity chart)** and **phase 7 (staff console: overview dashboard,
organisations, review queue, demo board, users, audit log, system health)** and **phase 8 (ingest
API with signed keys and dedupe, release-driven email/SMS/WhatsApp/webhook notifications)** and
**phase 9 (weekly PDF reports with Vercel Cron, notification rules builder, API keys, webhooks and
the read-only customer API)** and **phase 10 (hardening: Vitest and Playwright coverage, accessibility
and mobile checks, Lighthouse performance work, CSP/HSTS and the deployment guide below)** and
**phase 11.1 (team and profile pages, version control, and the tests and docs that go with them)**.

## Stack

- Next.js 15 (App Router) + TypeScript (strict)
- Tailwind CSS for tokens/utilities, with the reference design system in `app/globals.css`
- GSAP + Lenis for the public-site scroll choreography
- Supabase (Postgres + Auth) via `@supabase/ssr`, cookie-based sessions
- react-hook-form + zod for forms; server actions for every mutation
- Resend for transactional email when configured
- MapLibre GL JS via `react-map-gl/maplibre` for the live alerts map
- Recharts for charts (later phases)

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Without Supabase credentials the marketing site works and the auth
screens show a setup notice instead of failing.

Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run typecheck`, `npm test`,
`npm run e2e`, `npm run perf`, `npm run seed`.
Ingest keys: `node --env-file=.env.local scripts/ingest-key.mjs --name "Pipeline v1"` (add
`--list` or `--revoke oln_…`).
The map needs network access for basemap tiles; the rest of the app works offline.

## Tests and checks

The project uses npm (`package-lock.json`). With pnpm, the equivalent commands are
`pnpm test`, `pnpm e2e` and `pnpm perf`; install the same dev dependencies with
`pnpm add -D vitest @playwright/test @axe-core/playwright dotenv lighthouse`.

```bash
# Unit logic and live RLS checks (the RLS suite skips without Supabase credentials).
npm test

# First run only: install the browser Playwright drives.
npx playwright install chromium

# Starts an isolated dev server on :3100 with .next-e2e, then runs the key flows.
npm run e2e

# Performance gate against a production server (three mobile runs, median).
npm run build
npm run start -- -p 3101
PERF_URL=http://localhost:3101 npm run perf
```

- `npm test` runs Vitest: webhook SSRF rejection, API-key hashing, CSV escaping, alert filter parsing,
  notification copy/limits, and RLS against the live Supabase project. The RLS suite signs in as
  `admin@deltapipeline.example` and proves that Bonny Energy’s organisation, watch areas and unreleased
  Delta alerts are invisible. It needs `.env.local` and the seeded demo data; without Supabase it is
  skipped rather than failed.
- `npm run e2e` runs Playwright serially against the seeded project: login, signup to the pending
  gate, analyst verification, staff release, signed ingest, axe scans on `/` and `/login`, and a
  390 px horizontal-overflow check on the public and workspace pages. It starts Next on port 3100
  with its own `NEXT_DIST_DIR=.next-e2e`, so it can run beside the normal dev server. Fixtures are
  deleted in `finally` blocks. `E2E_BASE_URL` targets an already-running server instead.
- Supabase’s auth email limiter applies to repeated signup runs. If the project has “Confirm email”
  on and the limiter is exhausted, raise the Auth email rate limit or wait for the window to reset;
  the rest of the suite still runs. The test needs a staff account, an org admin and an analyst (or
  the `E2E_*` overrides below).
- `npm run perf` runs Lighthouse mobile three times and uses the median performance score. It fails
  below 90 (`PERF_MIN` overrides). The report is written to `test-results/lighthouse-mobile.json`.
  The last measured runs were 87, 95 and 96 (median 95) with accessibility 100, CLS 0 and LCP 1.1 s.
- Accessibility is checked with axe (WCAG 2 A/AA, serious/critical violations fail). Two decorative
  headings use `mix-blend-mode: difference`; axe cannot compute their rendered colour, so those
  blocks alone are excluded and the reason is noted in `tests/e2e/quality.spec.ts`.

- `tests/e2e/team.spec.ts` covers an invite appearing as pending and being revoked, an analyst role
  change and restore, the analyst's redirect away from `/app/team`, and a profile name update and
  restore. Every row it creates is removed in `finally`.

The mobile performance work is deliberately conditional: GSAP and Lenis load only for fine-pointer
screens wider than 900 px. Phones get the same content without scroll choreography, and no
`content-visibility` or intrinsic-size hints are used (they made the hero's first-screen fit and
the axe checks harder to reason about). The desktop choreography is unchanged.

## Security headers

`next.config.ts` sends a CSP, HSTS, `X-Frame-Options: DENY` / `frame-ancestors 'none'`,
`X-Content-Type-Options: nosniff`, a strict referrer policy and a permissions policy on every route.
The CSP allows inline Next bootstrap styles/scripts (`'unsafe-inline'`) because the app has no nonce
proxy; it blocks third-party scripts, objects and framing, and restricts connections to HTTPS/WSS
(Supabase, basemaps, custom style URLs). Replace `'unsafe-inline'` with a nonce if a proxy is added.
HSTS is safe behind TLS and ignored on plain-HTTP localhost.

## Routes

| Route | Access | Description |
| --- | --- | --- |
| `/` | public | Landing page |
| `/solutions/oil`, `/solutions/security` | public | Solution pages (security has a waitlist) |
| `/responsible-use`, `/about`, `/privacy`, `/terms` | public | Policy, company, legal placeholders |
| `/demo` | public | Demo request form |
| `/login`, `/signup` | public | Password + magic-link sign in, organisation signup |
| `/forgot-password`, `/reset-password` | public | Account recovery |
| `/invite/[token]` | public (token) | Accept an invite and set a password |
| `/app` | active org member | Workspace overview |
| `/app/team` | org admin | Members, role changes, member removal and pending invites |
| `/app/profile` | active org member | Own details, account summary and password change |
| `/app/map` | active org member | Live alerts map: watch areas, filters, heatmap, realtime |
| `/app/alerts` | active org member | Alert table: filters, sorting, pagination, CSV export |
| `/app/alerts/[id]` | active org member | Alert detail, before/after slider, timeline, verification, field photos |
| `/app/alerts/export` | active org member | CSV of the filtered alert list |
| `/app/watch-areas` | active org member | Areas with coverage, 30-day alerts, quota and activation |
| `/app/watch-areas/new` | org admin | Draw or import a corridor/zone and save it |
| `/app/watch-areas/[id]` | active org member | Geometry, metrics, weekly severity chart, activation |
| `/app/watch-areas/[id]/edit` | org admin | Edit geometry, buffer, frequency and status |
| `/app/reports` | active org member (generate: org admin) | Weekly PDF reports, generate-now, signed downloads |
| `/app/settings` | org admin | Organisation profile, notification rules, API keys and webhooks |
| `/api/v1/alerts` | customer API key | Released alerts for the key's organisation (JSON) |
| `/api/v1/watch-areas` | customer API key | Watch areas and PostGIS metrics (JSON) |
| `/api/cron/reports` | `CRON_SECRET` bearer | Weekly report run, called by Vercel Cron Monday 06:00 UTC |
| `/admin` | Oline staff | Operations overview: organisations, coverage, alert volume, demo pipeline |
| `/admin/organisations` | Oline staff | Approve, suspend and set plan/quota per organisation |
| `/admin/review` | Oline staff | QA queue with release, reject and keyboard shortcuts |
| `/admin/demo-requests` | Oline staff | Demo pipeline kanban with notes |
| `/admin/users` | Oline staff | Every account, role, organisation and last sign-in |
| `/admin/audit` | Oline staff | Filterable append-only audit trail |
| `/admin/system` | Oline staff | Database, storage, email, notifications, scan and environment health |
| `/api/ingest/alerts` | ingest key + HMAC | Pipeline alert batches (validate, dedupe, store images, unreleased) |
| `/api/ingest/scans` | ingest key + HMAC | Record a scan run |
| `/a/[id]` | signed-in member | Short alert link used in SMS/WhatsApp messages |
| `/pending` | pending/suspended org | Approval status and next steps |
| `/auth/callback` | — | Exchanges magic-link, confirmation and recovery codes |

## Auth model

- **Signup** creates an auth user, a `pending` organisation and an `org_admin` profile through a
  Postgres trigger on `auth.users`. Nothing needs to be provisioned by hand.
- **Approval gate:** pending and suspended organisations can sign in but only reach `/pending`.
  Active organisations reach `/app`. Staff roles land on `/admin`.
- **Invites:** an org admin creates an invite; the raw token is emailed and only its SHA-256 hash is
  stored. Accepting an invite creates the user with the invited role and marks the invite used.
  Invites expire after seven days and are single-use.
- **Roles:** `super_admin`, `oline_analyst` (Oline staff), `org_admin`, `analyst`, `field`, `viewer`.
  Checks run in server components, server actions and Postgres RLS — never only in the UI.
- **Middleware** refreshes the session cookie and blocks `/app`, `/admin` and `/pending` for signed-out
  users, preserving the destination in `?next=`.

## Supabase setup

1. Create a Supabase project and copy the URL, anon key and service role key into `.env.local`.
2. Apply the migrations (SQL editor or CLI):

   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```

   Or paste the migrations into the SQL editor in order: `0001_public_leads.sql` through
   `0012_report_idempotency.sql` — or paste the generated `supabase/setup_all.sql`, which is all
   twelve in one file. `0003` needs PostGIS enabled (the migration creates the extension if your role is
   allowed to); `0004` creates the private `alert-images` bucket and `audit_log`; `0005`/`0007` add the
   table privileges RLS does not confer; `0006` adds the quota trigger; `0008` adds `created_at` to
   `watch_area_shapes`; `0009` adds alert review fields and demo notes; `0010` adds API keys, rules,
   deliveries and webhooks; `0011` adds the `reports` table and private `reports` bucket; `0012`
   makes reports unique per organisation and period and records weekly email delivery.
3. Authentication → URL Configuration: set the site URL and add
   `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback` as redirect URLs.
4. Authentication → Providers → Email: decide whether "Confirm email" is on. With it off, signup
   lands directly on `/pending`; with it on, the user confirms first and then signs in.
5. Create the first Oline staff account (sign up normally), then promote it in SQL:

   ```sql
   update public.profiles set role = 'super_admin', org_id = null where id = (
     select id from auth.users where email = 'you@olineindustries.ng'
   );
   ```

6. Optional: set `RESEND_API_KEY` and `OLINE_TEAM_INBOX` to deliver invites and team notifications.
   Without them, invite links are written to the server log and also returned to the inviting admin.

## Seed data

`scripts/seed.mjs` creates two active demo organisations, a user in every role, three watch areas
across Rivers, Bayelsa and Delta (~200 km of corridor), around 120 alerts over 90 days, scan runs,
demo requests and waitlist rows. It uses the service role key and is idempotent.

```bash
npm run seed              # add missing demo data
SEED_RESET=1 npm run seed # delete the demo organisations and their data first
```

Every seeded user gets the password in `SEED_PASSWORD`. There is no default: set your own, at
least 12 characters, before seeding. The staff
account is `staff@olineindustries.ng`. Seeded alerts are demo data: keep the demo label wherever
they appear and never mix them with a customer's real watch areas.

## Live map

`/app/map` renders MapLibre GL through `react-map-gl/maplibre`.

- Watch areas come from `watch_area_shapes` as GeoJSON; alerts come from `alert_map_points` as
  lat/lng. PostgREST returns geometry as EWKB hex, so the browser never parses geometry.
- Layers: watch-area corridor buffer and zone fill, severity-coloured markers whose shape encodes
  status (new = solid circle, under review = dashed, confirmed = square, false alarm = dimmed with a
  slash, resolved = muted square), an optional heatmap, and a streets/satellite basemap toggle.
- Filters: detection window (7/30/90 days), severity, status, alert type and watch area.
- Realtime subscribes to `alerts` inserts for the current organisation and refreshes the server
  data; the client never trusts the payload for state.
- Seeded alerts carry `raw.demo = true`, exposed as `is_demo` by `alert_map_points`. With
  `NEXT_PUBLIC_DEMO_MODE=true` the map and the alert page label those records "Demo data".
- The page needs a connected Supabase project and a seeded organisation; there is no offline
  fixture, because fake incidents behind a real workspace would be misleading.

## Alerts and verification

`/app/alerts` lists released alerts for the signed-in organisation. Filters (date range, severity,
type, status, watch area), sorting on every column, pagination and the CSV export all run on the
server through `lib/alerts/filters.ts`, so the page and `GET /app/alerts/export` apply the same
query. CSV cells are quoted per RFC 4180 and leading `=`, `+`, `-` or `@` is escaped so spreadsheet
software cannot execute a cell.

`/app/alerts/[id]` is the working record:

- before/after comparison slider (a heat/radar tab appears when those images exist);
- mini map centred on the point with the watch-area asset line;
- timeline from `alert_events`, starting with the detection;
- verification panel for `org_admin`, `analyst` and `field`: choose Confirmed, False alarm, Under
  review or Resolved, write the required note, optionally attach a field photo (compressed in the
  browser to 1600 px JPEG) and GPS from the phone.

Every status change writes an `alert_events` row and an `audit_log` row in the same server action,
with role checks and organisation scoping before the update. Imagery is served from the private
bucket through one-hour signed URLs; demo rows still resolve to `public/media`. `viewer` accounts
see the record and timeline read-only.

## Watch areas

`/app/watch-areas` lists the organisation's corridors, zones and facilities with PostGIS-computed
coverage, alerts in the last 30 days, an activation toggle and a quota bar.

- **Drawing:** `components/map/watch-area-canvas.tsx` is a MapLibre canvas that adds a vertex per
  click, can undo or clear, and previews the shape live. Corridors are lines; zones and facilities
  are polygons. No drawing library is needed for this, so the map bundle stays smaller.
- **Import:** GeoJSON, KML (`@tmcw/togeojson`) and zipped shapefiles (`shpjs`) are parsed in the
  browser, the first area geometry is taken, and the kind switches to line or polygon to match.
- **Saving:** geometry is converted to EWKT (`SRID=4326;LINESTRING(…)`) and written to the
  `geometry(Geometry, 4326)` column. `compute_area_metrics` in PostGIS then sets `length_km` and
  `area_km2`; the browser never calculates geography.
- **Quota:** `watch_areas_quota_check` (migration `0006`) sums active coverage — corridor length, or
  zone/facility area — and rejects a save that would exceed `organisations.km_quota`. The metrics
  trigger runs first because BEFORE triggers fire in name order. Staff and the service role bypass
  the check; deactivating an area frees its quota.
- **Detail:** map, metrics, alert count and a 12-week stacked bar chart of released alerts by
  severity (Recharts). Only released alerts are counted, so pending-QA detections never appear.

## Reports

`/app/reports` lists the organisation's saved PDFs with one-hour signed download links. An
organisation admin can generate one for any period up to 92 days with **Generate now**.

- The PDF is built server-side with `pdf-lib`: a cover with the period, released-alert totals,
  severity split, confirmed/false-alarm counts, confirmation rate, active coverage and top five
  hotspots; a labelled map-snapshot placeholder; then the paginated alert register with date, type,
  severity, status, area and summary.
- Reports are private objects at `<org_id>/<from>_<to>.pdf` in the `reports` bucket; the `reports`
  row carries the period, size and generator. Downloads use signed URLs.
- One report exists per organisation and period: the database has a unique
  `(org_id, period_start, period_end)` key, re-generation replaces the same row and PDF, and
  `emailed_at` marks the weekly delivery so a retried cron run skips instead of emailing twice.
- After the cron generates a report it emails the organisation's admins a short note with the PDF
  attached and a seven-day signed link; with no `RESEND_API_KEY` the log driver records the send.
- `vercel.json` schedules `/api/cron/reports` at `0 6 * * 1` (Monday 06:00 UTC). The route requires
  `Authorization: Bearer $CRON_SECRET`, returns 503 when the secret is unset, and covers the previous
  seven days for every `active` organisation.

## Settings and the customer API

`/app/settings` is org-admin only. Notification rules, API keys and webhooks are written through
server actions with an `org_admin` check and the service role; the browser still only reads with RLS.

- **Notification rules** — name, minimum severity, alert types, channels (email, SMS, WhatsApp,
  webhook), recipients (all admins, named users, extra emails, phone numbers), quiet hours with a
  timezone, and active/paused. **Send test** runs through the saved rule's own channels and recipients
  with a clearly labelled `[TEST]` message; critical-only bypass and quiet hours stay in the release
  path.
- **API keys** — `customer_read` keys shown once as `oln_<prefix>_<secret>`, stored as a SHA-256 hash
  with the prefix for lookup; up to 20 active, revocable. `Authorization: Bearer …` authenticates.
- **Webhooks** — https endpoints with a generated 48-character HMAC secret, shown once. **Test**
  POSTs a signed `{event:"test"}` payload (8 s timeout) and records the HTTP status and attempt time.
  URLs are resolved and checked against private, loopback, link-local, metadata and other reserved
  ranges before saving and again before every send; the request is pinned to the validated address
  and redirects are not followed, so a webhook cannot be turned into an internal request.

`GET /api/v1/alerts` and `GET /api/v1/watch-areas` are the customer API. They accept only a
`customer_read` key bound to an organisation, return that organisation's released alerts (never
pending QA detections) and are limited to 120 requests a minute per key. Alerts support
`since`/`until` (ISO dates, default last 30 days), `severity`, `status`, `type`, `area_id`, `limit`
(max 500) and `offset`. Responses are `Cache-Control: no-store` and carry an explicit
`unverified_ai_flag` caveat.

## Team and profile

`/app/team` is org-admin only; everyone else is redirected to `/app`. Members come from `profiles`
under RLS and are enriched with email and last sign-in from the Auth admin API. The page invites
people (moved here from the overview), resends or revokes pending invites, and changes roles.
Role changes use the session client so the `guard_profile_updates` trigger still applies, and
removing someone deletes the auth user with the service role, which cascades to their profile. The
action refuses to remove yourself or the last admin, and the table disables those buttons.

`/app/profile` is available to every active member and shows only real fields: name, email, phone,
role, organisation and status. Name and phone are edited through a self-scoped update, and the
password form calls `supabase.auth.updateUser` with the same 12-character rule as reset. Two-factor
authentication is not implemented; the page says so rather than presenting a switch that does
nothing.

## Ingest API

The Python pipeline ([`pipeline/`](pipeline/README.md), `oline-pipeline post`) posts to two
endpoints. `tests/unit/pipeline-contract.test.ts` checks its sample payload against the schema
below. Both endpoints require:

```
Authorization: Bearer oln_<prefix>_<secret>
X-Oline-Signature: sha256=<HMAC-SHA256 of the raw body, keyed with the full key>
```

`POST /api/ingest/alerts` takes `{ scan_id?, model_version?, alerts: [...] }` (1–50 alerts, 12 MB
body). Each alert is validated with zod: area, type, severity, confidence, lon/lat, distance, dates,
summary and optional images. The organisation comes from the watch area; a key bound to an
organisation may only post to that organisation's areas. Detections always land with
`released = false`, so nothing reaches a customer until staff release it.

- **Dedupe:** `find_duplicate_alert()` matches the same area and type within 100 m and 14 days; the
  batch merges into that alert — higher severity, best confidence, newest summary/dates and extra
  images — instead of creating a near-duplicate.
- **Images:** `data:image/jpeg|png|webp;base64,…` up to 5 MB is decoded and uploaded to the private
  `alert-images` bucket at `<org>/alerts/<alert>/…`. Absolute https URLs are stored as links; the
  server never fetches a caller-supplied URL (no SSRF).
- **Auth details:** only a SHA-256 hash and an 8-character prefix are stored, signatures use the
  plaintext key as the HMAC secret, revoked keys fail closed, and each key is limited to 120 requests
  a minute per instance.
- **Response:** `{ received, created[], merged[], rejected[{index, reason}], imagesStored, imageErrors }`.
  Every request writes an `ingest.alerts` audit entry. `POST /api/ingest/scans` records a run and
  returns `{ id, org_id }`.

Mint keys with `scripts/ingest-key.mjs`; the plaintext is printed once. The script can also list
prefixes and revoke a key.

## Notifications

Releasing an alert in the review queue calls the dispatcher immediately:

- Active `notification_rules` are matched by minimum severity and alert types. Recipients may be
  users, roles, emails or phone numbers; channels are email, SMS, WhatsApp and webhook.
- **Quiet hours** suppress non-critical alerts inside the window (the rule's timezone); critical
  alerts always send. Suppressed deliveries are recorded, not silently dropped.
- **Email** uses Resend when `RESEND_API_KEY` is set, with the branded release template, thumbnail
  and a button. Without a key the log driver prints the message and still records it as sent.
- **SMS/WhatsApp** use the log driver (no gateway configured) with the under-300-character template
  — severity, type, area, distance, confidence, the mandatory “AI flag” caveat and a `/a/<id>` link.
- **Webhooks** POST the alert JSON with an `X-Oline-Signature: sha256=…` HMAC over the body.
- Email and webhooks retry three times with backoff; every attempt is written to `notifications`
  with provider id, error, attempt count and timestamp. Recent failures appear under System health.

## Staff console

Staff roles (`super_admin`, `oline_analyst`) land on `/admin`; everyone else is redirected to
`/app`, and the layout calls `requireStaff` on every page, not only the middleware.

- **Overview** — active/pending organisations, coverage under management, alerts in the last seven
  days split released/pending, confirmation rate over 90 days, review backlog, a 14-day stacked
  Recharts bar chart and the demo pipeline. The last ingest run and its error, if any, sit beside it.
- **Organisations** — status, plan and `km_quota` are editable inline. Approving activates an
  organisation; suspending cuts its access without deleting anything. Each save writes an
  `organisation.updated` audit entry with the previous and next values.
- **Review queue** — unreleased, unrejected detections, oldest first. Pick one, check the before/after
  imagery, correct severity, type and the customer-facing summary, then **Release** or **Reject** with
  a reason. `J`/`K` move, `R` release, `X` reject, `S` save, `E` focus the summary. Every decision
  adds an `alert_events` note and an audit entry.
- **Demo requests** — a six-column kanban (`new → contacted → meeting → pilot → won/lost`) with notes
  saved per card. Reads and writes use the service role because the table has no customer policies.
- **Users** — profile, email, role, organisation and last sign-in, joined from `profiles` and the
  Auth admin API.
- **Audit log** — newest 100 entries, filterable by action and entity, with actor, organisation and a
  metadata preview.
- **System** — database, storage bucket, email key, SMS, ingest keys, last scan and environment flags.
  Anything not wired yet is shown as a warning rather than a fake pass.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | no | Absolute URLs for metadata, sitemap, auth redirects. Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_DEMO_MODE` | no | Labels seeded (`raw.demo = true`) alerts "Demo data". |
| `NEXT_PUBLIC_SUPABASE_URL` | for auth | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | for auth | Browser-safe key; RLS protects data. Use the publishable key (`sb_publishable_…`) or a legacy `anon` JWT. |
| `SUPABASE_SERVICE_ROLE_KEY` | for invites | Server-only key, also used for field-photo uploads. Use the secret key (`sb_secret_…`) or a legacy `service_role` JWT. Never expose. |
| `RESEND_API_KEY` | no | Enables invite and notification email. |
| `OLINE_TEAM_INBOX` | no | Where demo and lead notifications are sent. |
| `EMAIL_FROM` | no | Verified Resend sender. |
| `NEXT_PUBLIC_MAP_STYLE_URL` | no | Vector basemap style URL. Defaults to OpenFreeMap Liberty; keep its attribution. |
| `SEED_PASSWORD` | for seeding | Password given to seeded demo users, at least 12 characters (used only by `npm run seed` and the tests). |
| `CRON_SECRET` | for cron | Bearer token Vercel Cron sends to `/api/cron/reports`; the route returns 503 without it. |

Test, migration and performance variables (not needed by the running app):

| Variable | Required | Purpose |
| --- | --- | --- |
| `E2E_BASE_URL` | no | Run Playwright against an existing server instead of starting :3100. |
| `E2E_STAFF_EMAIL` | no | Staff account for the release flow; defaults to `staff@olineindustries.ng`. |
| `E2E_ORG_ADMIN_EMAIL` | no | Org admin for login/RLS/mobile; defaults to `admin@deltapipeline.example`. |
| `E2E_ANALYST_EMAIL` | no | Analyst for verification; defaults to `analyst@deltapipeline.example`. |
| `E2E_PASSWORD` | no | Password for those test accounts; falls back to `SEED_PASSWORD`. |
| `PERF_URL` | no | Lighthouse target; defaults to `http://localhost:3000`. |
| `PERF_MIN` | no | Minimum median mobile performance score; defaults to `90`. |
| `NEXT_DIST_DIR` | no | Build directory override used by Playwright (`.next-e2e`); the app defaults to `.next`. |
| `SUPABASE_DB_URL` | for DB scripts | Direct Postgres connection string used by local migration/seed helpers; never exposed to the browser. |

Without Supabase, forms still validate and demo leads fall back to `.data/public-leads.jsonl` in
development (logged in production).

## Deploy

1. **Create the production Supabase project** and apply the schema. From this repo, link the project
   and push `supabase/migrations/0001`–`0012`, or paste `supabase/setup_all.sql` into the SQL editor.
   PostGIS is required. Confirm the private `alert-images` and `reports` buckets exist (the migrations
   create them).
2. **Auth URLs:** set the Site URL to `https://<your-domain>` and add
   `https://<your-domain>/auth/callback` (and the localhost callback for development) under
   Authentication → URL Configuration. Decide whether “Confirm email” is on. For production, leave
   it on; for a demo environment it can be off so signup lands directly on `/pending`.
3. **Create the first staff account** by signing up, then promote it in SQL:

   ```sql
   update public.profiles set role = 'super_admin', org_id = null where id = (
     select id from auth.users where email = 'you@olineindustries.ng'
   );
   ```

4. **Deploy to Vercel.** Import the repository, keep the default Next.js build
   (`npm ci && npm run build`), and add the environment variables from the table above to Preview and
   Production. Set `NEXT_PUBLIC_SITE_URL`, the Supabase URL/keys, `CRON_SECRET`, and optionally
   Resend. `vercel.json` schedules `/api/cron/reports` for Monday 06:00 UTC; the route returns 503
   if `CRON_SECRET` is missing. Vercel sends that secret as a bearer token. A long report run needs
   the project’s function duration limit raised above the default if your plan allows it.
5. **Seed only non-production environments.** `npm run seed` writes demo organisations and alerts
   with the service key; never point it at the production project unless the data is intended.
6. **Smoke-test the deployment:** open `/`, `/login` and a signed-in `/app`; check the CSP/HSTS
   headers; sign up an organisation and approve it as staff; mint an ingest key, post a signed batch,
   release it in `/admin/review`, verify it as a field user, and confirm it appears on `/app/map` and
   in a generated PDF; run `PERF_URL=https://<your-domain> npm run perf` against the deployed URL.

No paid service is required beyond the host and Supabase; Resend is optional and the log driver is
used without it. TOTP 2FA, configurable session timeout and Turnstile on public forms remain
deferred (see `DECISIONS.md`); do not treat this deployment as covering those requirements.

## Database

- `0001_public_leads.sql` — `demo_requests`, `waitlist`, RLS on with no public policies.
- `0002_organisations_auth.sql` — `organisations`, `profiles`, `invites`, role helpers
  (`is_staff()`, `current_org_id()`, `has_role()`, `is_service_role()`), signup trigger, privilege
  guards and RLS: members see only their own organisation, staff see all, commercial fields are
  staff-only. Trusted service-role writes bypass the privilege guards.
- `0003_watch_areas_alerts.sql` — PostGIS: `watch_areas`, `scans`, `alerts`, `alert_images`,
  `alert_events`, GiST indexes, area metrics trigger, RLS (released alerts and own areas only;
  staff see everything) and the map views `alert_map_points` / `watch_area_shapes`. Adds `alerts` to
  the realtime publication.
- `0004_alert_verification.sql` — `audit_log` (append-only, staff/org-admin read), field-photo
  columns on `alert_images` (GPS, uploader, byte size), the image insert policy, and the private
  `alert-images` Storage bucket with organisation-scoped read/insert policies.
- `0005_service_role_grants.sql` — table privileges for the `service_role` Postgres role (it
  bypasses RLS but still needs `INSERT`), plus default privileges for future tables.
- `0006_watch_area_quota.sql` — `watch_area_coverage_km()` and the `watch_areas_quota_check`
  trigger enforcing `organisations.km_quota` for customer sessions.
- `0007_watch_area_privileges.sql` — grants `authenticated` insert/update on `watch_areas` (the
  RLS policies existed, the table grants did not).
- `0008_watch_area_view_created_at.sql` — adds `created_at` to `watch_area_shapes`.
- `0009_admin_console.sql` — alert review fields (`reviewed_at`, `reviewed_by`, `rejected`,
  `rejection_reason`), a review-queue index and `demo_requests.notes`/`updated_at`.
- `0010_ingest_notifications.sql` — `api_keys` (hashed, prefix lookup, scope), `notification_rules`,
  `notifications`, `webhooks`, the `find_duplicate_alert()` PostGIS function and their RLS reads.
- `0011_reports.sql` — `reports` metadata with organisation-scoped reads, notification-rule
  `updated_at`, and the private `reports` Storage bucket with read/insert policies.
- `0012_report_idempotency.sql` — `reports.emailed_at`, a unique organisation/period index and a
  period-order check; duplicate rows from earlier runs are removed before the index is created.

## Content and assets

Marketing copy and data live in `lib/content.ts`; auth copy lives with each screen. Imagery is
generated and illustrative — see `DECISIONS.md`. Replace `public/media/*` with licensed imagery
before public launch and keep the "illustrative" captions until then.
