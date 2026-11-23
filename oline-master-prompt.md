# MASTER PROMPT — Oline Industries Web Platform (v1)

> Paste everything below this line into your AI coding tool (Claude Code, Cursor, Lovable, v0, Bolt). Build it phase by phase; after each phase, run the app, test it, and commit before moving on.

---

## 1. Role and goal

You are a senior full-stack engineer and product designer. Build **Oline Industries v1**: the public website and the secure customer web app for a Nigerian company that uses AI on satellite images to detect oil theft (illegal refineries, pipeline tapping, oil spills) and, later, security threats (forest clearings, night fires, illegal mining).

The satellite AI pipeline is a **separate Python service** built later. This web platform must:
1. Market the company and collect demo requests (landing page).
2. Let customer organisations sign up / be invited, log in, and manage their watch areas.
3. Show alerts on a map, let field teams verify them, and notify people.
4. Give Oline staff an internal admin console.
5. Expose a secure **ingest API** the Python pipeline will call to push alerts in.

Until the pipeline exists, use **realistic seed data** for the Niger Delta so the whole product works end to end.

## 2. Tech stack (use exactly this unless a reason is stated)

- **Framework:** Next.js 15 (App Router) + TypeScript (strict)
- **Styling/UI:** Tailwind CSS + shadcn/ui, lucide-react icons
- **Database/Auth/Storage:** Supabase (Postgres + PostGIS, Supabase Auth, Supabase Storage)
- **ORM/queries:** Supabase JS client with generated types; SQL migrations in `supabase/migrations`
- **Maps:** MapLibre GL JS (via `react-map-gl/maplibre`), free basemap (OpenFreeMap or MapTiler free key via env var); Esri World Imagery as an optional satellite layer
- **Forms/validation:** react-hook-form + zod
- **Data fetching:** Server Components + Server Actions; TanStack Query only where live client refresh is needed
- **Charts:** Recharts
- **Email:** Resend (with React Email templates)
- **SMS/WhatsApp:** provider interface with Termii (SMS) and WhatsApp Cloud API implementations; console/log driver in development
- **PDF reports:** @react-pdf/renderer
- **Testing:** Vitest (unit), Playwright (key flows)
- **Deploy:** Vercel (web), Supabase cloud
- **Errors:** Sentry (optional, env-gated)

All secrets in environment variables; provide `.env.example`.

## 3. Brand and design

- Name: **Oline Industries**. Tagline: **"Nigeria's eyes in the sky."**
- Feel: serious, modern defence-tech, calm and trustworthy — not flashy.
- Colours: deep navy `#0E1626` (dark background), warm off-white `#F3F0E9` (light background), amber accent `#F2A93B` (primary actions, alerts), teal `#3FB8AF` (secondary, "verified"), status colours: critical `#E5484D`, high `#F2A93B`, medium `#E6C34A`, low `#3FB8AF`.
- Type: **Space Grotesk** for headings, **Inter** for body.
- Dark mode by default in the app; landing page uses navy hero + light sections.
- Accessible: WCAG AA contrast, keyboard navigation, visible focus, alt text, never colour alone for meaning.
- Fully responsive — many Nigerian users are on phones. Field team screens must work one-handed on a mobile browser with slow internet (lazy-load images, small payloads).

## 4. Information architecture (routes)

```
/                         Landing page (public)
/solutions/oil            Oil & pipeline monitoring (public)
/solutions/security       National security (public, "coming soon" waitlist)
/responsible-use          Responsible use policy (public)
/about                    About + contact (public)
/demo                     Request a demo form (public)
/privacy, /terms          Legal pages (public, placeholder text)

/login                    Email + password, magic link
/signup                   Create organisation account (pending approval)
/invite/[token]           Accept invite, set password
/forgot-password, /reset-password

/app                      Customer app (auth required)
/app/map                  Live alerts map (default home)
/app/alerts               Alerts table with filters
/app/alerts/[id]          Alert detail + verification
/app/areas                Watch areas list
/app/areas/new            Draw or upload a watch area
/app/areas/[id]           Area detail, stats, edit
/app/reports              Weekly reports list + generate PDF
/app/team                 Members, roles, invites (org admins)
/app/settings             Org profile, notification rules, API keys
/app/profile              User profile, password, 2FA, notification prefs

/admin                    Oline staff console (super_admin only)
/admin/organisations      All orgs; approve/suspend; plan & km quota
/admin/organisations/[id] Org detail, areas, usage, impersonate (read-only view)
/admin/alerts             Global alert review queue (QA before release)
/admin/demo-requests      Leads from /demo, status pipeline
/admin/waitlist           Security waitlist signups
/admin/users              All users
/admin/scans              Pipeline scan runs log (from ingest API)
/admin/audit              Audit log viewer
/admin/system             Feature flags, ingest API keys, health

/api/ingest/alerts        POST — pipeline pushes alerts (HMAC/API-key auth)
/api/ingest/scans         POST — pipeline reports scan runs
/api/v1/alerts            GET — customer API (org API key), paginated
/api/webhooks/test        POST — send a test webhook
```

## 5. Roles and permissions

| Role | Scope | Can |
|---|---|---|
| `super_admin` | Oline staff | Everything in `/admin`; view any org (read-only); approve orgs; release alerts |
| `oline_analyst` | Oline staff | Review queue in `/admin/alerts`; cannot change billing/orgs |
| `org_admin` | One organisation | Manage team, areas, notification rules, API keys, reports |
| `analyst` | One organisation | View map/alerts/areas/reports; verify alerts; add notes |
| `field` | One organisation | Mobile-friendly alert list + detail; verify with note/photo; no settings |
| `viewer` | One organisation | Read-only |

Enforce with **Supabase Row Level Security** on every table (users only see rows of their own `org_id`; staff roles via a `is_staff()` SQL function). Also check roles in server actions. Never trust the client.

## 6. Data model (Postgres + PostGIS)

Create migrations for:

- `organisations` — id, name, slug, type (`pipeline_contractor`, `oil_company`, `government`, `insurer`, `ngo`, `other`), status (`pending`, `active`, `suspended`), plan (`pilot`, `standard`, `enterprise`), km_quota, country, created_at
- `profiles` — id (= auth.users.id), org_id, full_name, phone, role, notification_prefs jsonb, last_seen_at
- `invites` — id, org_id, email, role, token (hashed), expires_at, accepted_at, invited_by
- `watch_areas` — id, org_id, name, kind (`pipeline_corridor`, `zone`, `facility`), geom geometry(Geometry,4326), buffer_m, length_km (computed for corridors), area_km2, active, scan_frequency_days, created_by
- `scans` — id, area_id (nullable), started_at, finished_at, status, sources text[], images_processed, alerts_created, model_version, error
- `alerts` — id, org_id, area_id, scan_id, type (`illegal_refinery`, `pipeline_tap`, `oil_spill`, `vessel_cluster`, `clearing`, `heat_anomaly`, `other`), severity (`critical`, `high`, `medium`, `low`), confidence numeric(0–1), location geometry(Point,4326), distance_to_asset_m, detected_at, image_before_date, image_after_date, summary, status (`new`, `under_review`, `confirmed`, `false_alarm`, `resolved`), released (bool — staff QA gate), released_at, released_by, model_version, raw jsonb
- `alert_images` — id, alert_id, kind (`before`, `after`, `heat`, `radar`, `field_photo`), storage_path, captured_at, source
- `alert_events` — id, alert_id, actor_id, action (`viewed`, `status_changed`, `note_added`, `assigned`, `photo_added`), from_status, to_status, note, created_at
- `notification_rules` — id, org_id, min_severity, alert_types text[], channels text[] (`email`, `sms`, `whatsapp`, `webhook`), recipients jsonb, quiet_hours jsonb, active
- `notifications` — id, alert_id, channel, recipient, status, provider_id, error, sent_at
- `api_keys` — id, org_id (null for ingest keys), name, prefix, key_hash, scope (`customer_read`, `ingest`), last_used_at, revoked_at
- `webhooks` — id, org_id, url, secret, active, last_status
- `reports` — id, org_id, period_start, period_end, storage_path, generated_at
- `demo_requests` — id, name, company, role, email, phone, area_of_interest, message, status (`new`, `contacted`, `meeting`, `pilot`, `won`, `lost`), source, created_at
- `waitlist` — id, email, name, organisation, interest, created_at
- `audit_log` — id, actor_id, org_id, action, entity, entity_id, metadata jsonb, ip, created_at

Indexes: GiST on all geometry columns; btree on (org_id, status, detected_at). Storage buckets: `alert-images` (private, signed URLs), `reports` (private), `field-photos` (private).

## 7. Pages in detail

### 7.1 Landing page `/`
Sections, in order:
1. **Nav:** logo, Solutions (Oil, Security), Responsible use, About, Login, **Request a demo** (amber button).
2. **Hero:** headline "Nigeria's eyes in the sky." Sub: "AI that reads satellite images to stop oil theft and spot threats before they strike." CTAs: Request a demo / See how it works. Visual: a stylised satellite-image panel of the Niger Delta with animated alert pins (use a static image placeholder at `/public/hero-delta.jpg` + CSS animation; no copyrighted imagery).
3. **Problem stat strip:** "$6.85B lost to crude oil theft in the first 8 months of 2025" (source: Niger Delta Roundtable via AllAfrica, Mar 2026) + "580+ Navy anti-theft operations in one quarter of 2026" (ThisDay, Jul 2026) + "$450M lost to illegal fishing every year". Show the sources in small text.
4. **How it works:** 5 steps — Collect, Compare, Detect, Alert, Verify — with icons.
5. **Before/after slider:** interactive comparison component with two placeholder images and a caption "Illustrative example".
6. **Use cases:** cards — Pipeline & refinery monitoring (Available now), Oil spill detection (Available now), Illegal fishing (Coming soon), Forest & border security (Coming soon).
7. **Why Oline:** Nigerian-built and controlled · Priced in naira · Local intelligence · Human verification built in.
8. **Responsible use** teaser linking to the policy.
9. **Final CTA band** (amber): "See your corridor from space" → Request a demo.
10. **Footer:** links, contact email placeholder, Lagos/Abuja, © Oline Industries.

SEO: metadata, Open Graph image, sitemap, robots. Lighthouse ≥ 90 on mobile.

### 7.2 Request a demo `/demo`
Fields: full name, company, role, work email, phone/WhatsApp, organisation type, area to monitor (free text), approx. km, message. zod validation, honeypot + rate limit. Save to `demo_requests`, email a confirmation to the requester and a notification to the Oline team inbox. Success screen with next steps.

### 7.3 Auth
- `/signup`: creates a user **and** an organisation in `pending` status; shows "We'll review and activate your account within 1 business day." Notify admins.
- Pending/suspended orgs can log in but see only a status page.
- Invites: org admins invite by email + role; token link to `/invite/[token]`.
- Magic link and password login; password reset; optional TOTP 2FA (required for `org_admin` and staff).
- After login: staff → `/admin`, others → `/app/map`.

### 7.4 Customer app shell
Left sidebar (collapsible; bottom tab bar on mobile): Map, Alerts, Watch areas, Reports, Team, Settings. Top bar: org name, global search (alerts by id/place), notifications bell (new released alerts), user menu. Show a small "Unverified alerts are AI flags, not confirmed incidents" notice in the footer of every app page.

### 7.5 Map `/app/map`
- Full-screen MapLibre map; basemap toggle (streets / satellite).
- Layers: watch areas (outlined polygons / corridor lines with buffer), alerts as pins coloured by severity and shaped by status, optional heatmap of the last 90 days.
- Filters panel: date range, severity, type, status, area.
- Click pin → side panel with summary, thumbnail, confidence, "Open alert".
- Realtime: subscribe to new released alerts for the org (Supabase Realtime) and toast them.

### 7.6 Alerts list `/app/alerts`
Table with sorting, filters, pagination, CSV export: ID, type, severity, confidence %, area, distance to pipeline, detected, status, assignee. Bulk actions for admins/analysts: assign, change status.

### 7.7 Alert detail `/app/alerts/[id]`
- Header: type, severity badge, status, confidence, detected date, area, coordinates (copy button), "Open in Google Maps" link.
- **Before / after** image comparison slider (signed URLs), plus heat/radar tabs if present.
- Mini map centred on the point with the asset line.
- Timeline from `alert_events`.
- **Verify panel:** buttons Confirmed / False alarm / Under review / Resolved; required note when changing; optional field photo upload (compress client-side); optional GPS capture from the phone.
- Every status change writes `alert_events` and `audit_log`.

### 7.8 Watch areas
- List with km/area, active toggle, alerts in last 30 days.
- New: draw polygon or line on the map (use `@mapbox/mapbox-gl-draw` compatible with MapLibre or `terra-draw`), set buffer for corridors, OR upload KML/GeoJSON/zipped shapefile (parse client-side with `@tmcw/togeojson` and `shpjs`). Validate geometry; compute length/area with PostGIS. Enforce the org's `km_quota`.
- Detail: map, stats chart (alerts per week by severity), edit, deactivate.

### 7.9 Reports
List of weekly reports; "Generate now" for a date range → PDF with summary counts, top hotspots, map snapshot placeholder, alert table; store in `reports` bucket; email to org admins weekly (scheduled via Vercel Cron).

### 7.10 Team (org_admin)
Members table with role change and remove; pending invites with resend/revoke; invite dialog.

### 7.11 Settings (org_admin)
- Organisation profile.
- **Notification rules** builder: minimum severity, alert types, channels, recipients (users or phone numbers), quiet hours (but critical always sends). "Send test" button.
- **API keys:** create (show once), list by prefix, revoke.
- **Webhooks:** URL + secret, test button, last delivery status. Sign payloads with HMAC-SHA256.

### 7.12 Admin console `/admin` (staff only)
- **Overview dashboard:** active orgs, pending approvals, total km monitored, alerts this week (released vs pending QA), confirmation rate (confirmed ÷ verified), demo requests pipeline, last scan status. Use Recharts.
- **Organisations:** table; approve/suspend; set plan and km quota; view as org (read-only, logged).
- **Alert review queue:** new alerts arrive `released = false`; analyst views images, adjusts severity/type, writes summary, then **Release** (sends notifications) or **Reject**. Keyboard shortcuts for fast review.
- **Demo requests:** kanban by status with notes.
- **Waitlist**, **Users**, **Scans** (run log with errors), **Audit log** (filterable), **System** (feature flags, ingest keys, health checks for DB/storage/email/SMS).

### 7.13 Ingest API (for the Python pipeline)
`POST /api/ingest/alerts` — auth with `Authorization: Bearer <ingest key>` (hashed in `api_keys`, scope `ingest`) **and** HMAC signature header over the body. Accepts a batch:
```json
{
  "scan_id": "uuid-or-null",
  "model_version": "rules-v0",
  "alerts": [{
    "area_id": "uuid",
    "type": "illegal_refinery",
    "severity": "high",
    "confidence": 0.82,
    "lon": 6.95, "lat": 4.78,
    "distance_to_asset_m": 420,
    "detected_at": "2026-11-20T09:00:00Z",
    "image_before_date": "2026-11-10",
    "image_after_date": "2026-11-20",
    "summary": "New dark-stained clearing with persistent heat signature",
    "images": [{"kind": "before", "url_or_base64": "..."}, {"kind": "after", "url_or_base64": "..."}],
    "raw": {}
  }]
}
```
Validate with zod; dedupe (same area, type, within 100 m and 14 days → append to existing alert); store images in Storage; insert with `released=false`; return created/merged ids. `POST /api/ingest/scans` records scan runs. Rate-limit and log everything.

## 8. Notifications
On **release** of an alert, match the org's `notification_rules` and send via the configured channels; record each in `notifications`. Message template (SMS/WhatsApp, under 300 chars): `OLINE ALERT [HIGH] Possible illegal refinery, Area: Trans-Niger KP 42, 420 m from pipeline. Confidence 82%. Unverified AI flag. View: <short link>`. Email uses a branded template with thumbnail and button. Retries with backoff; failures visible in admin.

## 9. Seed data
A seed script creating: 1 staff super_admin, 2 demo orgs ("Delta Pipeline Security Ltd" — pipeline_contractor; "Bonny Energy" — oil_company) with users in every role; 3 watch areas in Rivers/Bayelsa/Delta (realistic coordinates around 4.4–5.6°N, 5.5–7.5°E, including one ~200 km corridor line); ~120 alerts over the last 90 days with mixed types/severities/statuses (most released, ~10 pending QA); placeholder before/after images (generated solid-colour or noise PNGs — no copyrighted images); demo requests and waitlist rows; scan runs. Label all seed alerts "DEMO DATA" in the UI when `NEXT_PUBLIC_DEMO_MODE=true`.

## 10. Security and compliance requirements
- RLS on every table; tests that prove org A cannot read org B.
- Server-side role checks in every server action and route handler.
- Signed, short-lived URLs for images and reports.
- Rate limiting on auth, demo form and APIs; hCaptcha/Turnstile on public forms.
- Audit log for logins, exports, status changes, role changes, impersonation, key creation.
- 2FA for org admins and staff. Session timeout configurable.
- Security headers (CSP, HSTS, frame-ancestors none), no secrets in the client bundle.
- Privacy page referencing Nigeria Data Protection Act 2023 (placeholder legal text clearly marked for lawyer review).
- **Responsible use built into the product:** every alert shows "AI flag — requires human verification"; no feature may present an unverified alert as a confirmed incident.

## 11. Build phases (do them in order; stop and show me after each)
1. **Foundation:** repo, Next.js, Tailwind, shadcn, Supabase project, migrations, RLS, types, env, layout, theme, fonts.
2. **Public site:** landing page, solutions, responsible use, about, demo form, waitlist, SEO.
3. **Auth & orgs:** signup → pending org, login, invites, roles, 2FA, route protection, status page.
4. **Seed data + Map:** seed script, `/app/map` with layers, filters, realtime.
5. **Alerts:** list, detail, before/after slider, verification flow, events, field photo upload.
6. **Watch areas:** draw/upload, PostGIS computations, quota.
7. **Admin console:** overview, orgs, review queue with release, demo kanban, users, audit, system.
8. **Ingest API + notifications:** ingest endpoints, dedupe, storage, release → email/SMS/WhatsApp/webhooks.
9. **Reports & settings:** PDF reports, cron, notification rules, API keys, webhooks, customer API.
10. **Hardening:** tests (Vitest + Playwright for signup, login, verify alert, admin release, ingest), accessibility pass, mobile pass, performance, README with setup and deploy steps.

## 12. Definition of done
- `pnpm dev` runs locally against Supabase with seed data; `pnpm test` and `pnpm e2e` pass.
- A new org can sign up → admin approves → org admin invites a field user → pipeline posts an alert via ingest API → analyst releases it → field user gets SMS/WhatsApp (log driver in dev) → verifies it on a phone → it appears confirmed on the map and in the weekly PDF.
- Lighthouse mobile ≥ 90 on the landing page; no RLS leaks; README explains every env var.

## 13. How to work
- Ask me before adding paid services not listed here.
- Keep components small and typed; no `any`.
- Write clear commit messages per phase.
- When something is ambiguous, choose the simplest secure option and note it in `DECISIONS.md`.
