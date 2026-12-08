# HAUP CAR — Car Rental Booking & Management Platform

Next.js 16 (App Router) · TypeScript strict · Tailwind 4 · next-intl (TH/EN) · Supabase (Postgres, Auth, Storage).

## Status
| Phase | State |
|---|---|
| 1 Architecture & setup | Done — builds, lints, type-checks, smoke-tested |
| 2 Database & security | Done — 4 migrations, tested on real PostgreSQL 16 |
| 3 Auth + RBAC (register/login/reset, profile, admin guard, staff & permission management) | Done — DB/unit/build tested; **live Supabase Auth flows not yet exercised** (see below) |
| 4 Customer frontend (home, popular/featured cars, car list/search, car detail + availability calendar + price quote, real contact settings, About/FAQ/Contact/Terms/Privacy, sitemap/robots) | Done — unit/build tested + smoke-tested against a fake REST backend; live Supabase smoke remains pending |
| 5 Car management | Implemented — localized Admin list/create/edit/archive, category management, Storage photo upload/order/primary/delete, RLS and audit migration applied; authenticated staff workflow still needs a browser check |
| 6 Booking system (booking review + create, conflict prevention, confirmation) | Done — DB rules tested on real PostgreSQL 16 incl. 12-session race; UI unit/build/smoke tested; **signed-in browser flow not yet exercised against a live Supabase project** (see Phase 6 notes) |
| 7 Customer dashboard (My Bookings, Booking Detail + self-cancel, Notifications + unread bell, profile already from Phase 3) | Done — DB rules tested on real PostgreSQL 16, unit/build tested, signed-in pages smoke-tested against a fake backend; **not yet exercised against a live Supabase project / real browser** (see Phase 7 notes) |
| 8 Admin back office: Dashboard, Booking management (+approve/reject/cancel/edit/complete, print receipt, CSV), Customers, Calendar (+move booking) | Done — SQL rules tested on real PostgreSQL 16, unit/build tested, pages + forms smoke-tested against a fake backend; **not yet exercised against a live Supabase project / real browser** (see Phase 8 notes) |
| 9 Payment recording/review/refund UI | Implemented — customer slip upload, admin review, staff payment records, audited amendments and refunds; live workflow check pending |
| 10 Maintenance UI, email delivery, audit/reporting | Implemented — maintenance scheduling, Resend outbox worker with bounded retries, admin email queue/retry, aggregate reports + CSV, and read-only audit log; production provider/cron configuration and live workflow verification pending |
| 11 Live Chat (Realtime, assignment, append-only evidence, staff attribution) | Implemented — customer support threads, staff claim/close, immutable messages, sender attribution and permission-gated inbox; live Supabase verification pending |
| 12 Full unit/integration/E2E and security verification | Partial — unit/DB/smoke suites exist; Playwright E2E and live-service flows remain |
| 13 Production deployment and operations | Not started |

**Updated scope (2026-12-08):** LINE OA has been removed. Customer identity documents are uploaded from Profile and are mandatory to book (Thai: driving licence front + national ID front; foreign: driving licence front + passport information page). Pending review is allowed for booking, while staff approval requires verified documents. Live Chat must retain an auditable conversation and identify the staff member on every reply.

## Quick start
```bash
npm install
cp .env.example .env.local        # fill Supabase values
npx supabase start                # local stack (needs Docker) ; or link a hosted dev project
npx supabase db reset             # applies supabase/migrations + seed.sql (DEV ONLY)
npm run admin:create-first        # invites the first super admin (FIRST_ADMIN_EMAIL)
npm run dev                       # http://localhost:3000  -> /th
```
Production: run migrations only (`supabase db push`); never `seed.sql`.

## Verification commands
| Command | What it proves |
|---|---|
| `npm run typecheck` / `npm run lint` | strict TS, ESLint (localStorage/sessionStorage banned) |
| `npm test` | 113 unit tests (i18n parity, DB↔TS permission/error/enum/notification-type sync, validation, TZ, open-redirect, cancel-window + balance maths) |
| `npm run test:db` | applies migrations to a scratch Postgres and runs `supabase/tests/*` incl. 12-session concurrent booking race (needs local PostgreSQL; edit `PSQL` in `run_tests.sh` for your setup) |
| `npm run build` | production build |

## Architecture rules
- **All booking/payment mutations are Postgres RPCs** (`create_booking`, `approve_booking`, `update_booking`, `record_payment`, …). One transaction each; Next.js only calls them.
- **No double booking**: `car_blocks` has `EXCLUDE USING gist (car_id =, period &&) WHERE active`. Bookings *and* maintenance write blocks via triggers. Range = `[pickup, return + buffer)`.
- **Pending and Approved lock; Rejected/Cancelled/Completed release.**
- **Public calendar** = `get_car_availability()` → `(start_at, end_at, kind)` only. `bookings`, `profiles`, `cars` (license plate) are not readable by `anon`.
- **Permissions** = role defaults + per-user overrides (`has_permission()`), enforced in RLS and in every RPC. Roles can't be self-assigned (RLS + trigger); role comes from DB, never signup metadata.
- **Audit/history tables are append-only** (triggers block UPDATE/DELETE even for superusers).
- Error contract: SQL raises stable codes (`BOOKING_CONFLICT`…) → `src/lib/errors.ts` → `messages/*.json` `errors.*`.
- Service-role key only in `src/lib/supabase/admin.ts` (`server-only`).

## Decisions (defaults — change in `system_settings`, no redeploy)
buffer 120 min · deposit 30 % · customer self-cancel ≥ 24 h before pickup · min lead 60 min · max rental 90 days · price = daily × ceil(hours/24) · `admin` role lacks `staff.manage`, `settings.manage`, `audit.view` (grant individually via overrides).

## Known limitations (honest list)
- Admin URL is `/th/admin` / `/en/admin` (locale prefix); `/admin` is not a separate unlocalized app.
- `admin_activity_logs.ip_address` is not filled by the DB (it would be the Next.js server IP); capture it in the Phase 3+ server layer if required.
- Completing a booking early releases the slot immediately (no residual cleaning buffer).
- `src/types/database.ts` not generated yet: run `npm run db:types` after `supabase start`.
- Storage migration (0004) and `scripts/create-first-admin.ts` are **not executed** here (need a real Supabase project). Playwright e2e is not written yet (Phase 12).
- Pricing rules table exists but is not applied yet (v1 = flat daily price).

## Phase 3: Supabase dashboard settings (required once)
1. **Authentication → URL Configuration**: Site URL = `http://localhost:3000`; add Redirect URL `http://localhost:3000/auth/callback`. (Add your production domain too before go-live.)
2. **Authentication → Providers → Email**: for development you may turn **Confirm email OFF** (register then works immediately). Turn it **ON** before production: customers must verify their email before they can book (`create_booking` enforces this).
3. Apply the new migration: `npx supabase db push --remote` (adds `my_role`, `my_permissions`, `list_staff`, `set_user_role`, `set_user_active`, override auditing, last-super-admin guard).
4. First Super Admin: create a user in Dashboard → Authentication → Users (Auto Confirm), then in SQL Editor:
   `update user_roles set role_key = 'super_admin' where user_id = (select id from auth.users where email = 'you@example.com');`

## What Phase 3 added
- Pages: `/{th|en}/login`, `/register`, `/forgot-password`, `/reset-password`, `/profile`, `/admin/dashboard`, `/admin/staff`, `/admin/staff/[id]`; email-link handler `/auth/callback`.
- "Remember me" off => session cookies (no persistence). Post-login redirect only to same-site paths.
- Admin area returns 404 (not 403) to customers/suspended users; permissions are read from the DB per request (`my_permissions()`), never from the browser.
- Staff management (needs `staff.manage`, Super Admin by default): invite/assign roles, suspend/activate (reason required), per-permission allow/deny overrides, all audited. You cannot edit yourself; only a Super Admin can touch Super Admins; the last active Super Admin cannot be demoted or suspended.

## Limitations added in Phase 3
- Rate limiting is in-memory per server instance (best-effort); real protection is Supabase Auth limits (+ WAF later).
- Registering with an already-used email reports "already exists" (needed for the duplicate-email requirement; this reveals which emails are registered).
- Email delivery uses Supabase's built-in mailer (low hourly limit). Custom SMTP/Resend comes in Phase 10.
- Not yet exercised against a real Supabase project: signUp/signIn/reset/invite flows, `/auth/callback` code exchange, "remember me" cookie behaviour. Unit/DB/build/smoke tests cover everything around them.

## Phase 4 notes
- New migration `0006_public_quote.sql`: `public_quote()` lets anonymous visitors check a window + see the price breakdown (no customer data). Apply with `npx supabase db push --remote`.
- Pages: `/{th|en}` (search form, featured cars, why us, process, contact), `/cars` (live availability search by date/time/category), `/cars/[id]` (gallery, specs, TH/EN description, availability calendar, quote), `/about`, `/faq`, `/contact`, `/terms`, `/privacy`, `/sitemap.xml`, `/robots.txt`.
- The calendar shows only colours (available / pending / unavailable / maintenance / partly available). Days are computed in Asia/Bangkok. Customers are never named.
- The quote panel does **not** create bookings yet (Phase 6). Signed-out visitors get a "Sign in to book" link that returns them to the same car and dates.
- Car photos use `public/images/placeholders/car.svg` until images are uploaded (Phase 5, Supabase Storage bucket `car-images`).
- Contact details come from `website_settings` key `contact` (public). Dev seed adds sample values; in production they will be editable in the back office (Phase 10). Until set, the contact page says so.
- Terms/Privacy text is a **generic draft** — have it reviewed for your business and PDPA before go-live.
- Customer reviews and promotions are served from public Supabase tables. Popular cars are ranked by approved/completed booking counts through a privacy-safe public RPC.
- Smoke tests: `tests/support/fake-postgrest.mjs` (tiny PostgREST stand-in) + `tests/support/smoke-customer-pages.py` run against `next start` (see header of each file). They are local aids, not a replacement for Playwright (Phase 12).

## Phase 6 notes

- **Flow**: car detail (pick dates → live price/availability) → `Review booking` (`/cars/[id]/book`) → `createBookingAction` → `create_booking` RPC → `/booking-confirmation/[id]`.
- Signed-out visitors are redirected to login by both `src/proxy.ts` and the page itself; the chosen car **and dates** travel in `next` and are restored after sign-in.
- The review page pre-checks email verification and phone number (friendlier than failing after submit). `create_booking` re-checks both; the database stays the authority for price, booking number, and conflicts.
- Failed attempts return to the car page with `?bookingError=CODE` (only known codes are accepted and shown via `errors.*`). Double submits are blocked in the UI (pending button) and bursts are limited to 10 attempts / 10 min per customer (in-memory, best-effort like the auth limits).
- The confirmation page reads through RLS, so another customer's booking id returns 404. It is `noindex`, disallowed in `robots.txt`, and never in the sitemap.
- New DB tests: `supabase/tests/06_booking_flow.sql` (incomplete profile, status history, admin/customer notifications + one email log per notification, confirmation-page privacy, customers cannot approve/pay their own booking).
- New smoke checks: `smoke-customer-pages.py` (signed-out redirects with dates preserved, error banner, robots/sitemap) and `smoke-booking-flow.py` — a signed-in run that submits the real Server Action form against `next start` with a fake GoTrue + `create_booking` stand-in (review → confirmation, conflict, privacy, incomplete profile, forced/hostile POSTs). Start `fake-postgrest.mjs` and `next start` as described in each file header.

## Limitations added in Phase 6

- The signed-in flow has only been run against the fake backend above, not a real Supabase project or a real browser (register → verify email → book → confirmation). The real RPC rules are covered separately by the DB tests. Do one manual end-to-end pass on a hosted dev project before Phase 7.
- Customers can't yet list or cancel their bookings, or see the confirmation again later except by its URL — that is Phase 7 (My Bookings).
- Notification emails are queued in `notification_logs`; delivery is provided by the Phase 10 outbox worker below.
- The review page shows an estimate; the final price is computed by the database at submit time and shown on the confirmation page.
- `prettier --check` does not pass repo-wide at the moment (pre-existing); run `npm run format` in a dedicated commit rather than mixed with feature work.

## Phase 7 notes

- **Pages** (all `force-dynamic`, `noindex`, sign-in required by both `src/proxy.ts` and the page): `/{th|en}/bookings` (status filter + pagination, 10/page), `/bookings/[id]` (car, period, price, deposit/paid/balance, payments, status history, self-cancel), `/notifications` (all/unread, mark one/all read, 20/page). Header bell shows the unread count; the user menu links to both. The confirmation page now links to the booking detail.
- **Own data only, even for admins.** `bookings` RLS also lets anyone with `booking.view` read every booking, so every customer-area query filters `user_id = <caller>` explicitly (`customer-booking.service.ts`). Opening someone else's booking id returns 404 for everyone, admins included. `admin_note` is never selected.
- **Self-cancel** calls the existing `cancel_booking` RPC (24 h window, history, admin alert, slot release all happen in the database). Because that RPC also lets *staff* cancel anyone's booking, the action first verifies ownership, so a staff user cannot use the customer page to cancel a customer's booking. The button is hidden outside the window (the number comes from new `customer_cancel_hours()`; customers still cannot read `system_settings`).
- **Money** shown to the customer counts only *confirmed* payments (same rule as `recompute_payment_status`); pending slips are shown as "awaiting review". Internal `payment_history` and `booking_revisions` are never shown.
- **Notifications** render from `notifications.types.*` in `messages/*.json` with the booking number from the payload; unknown types fall back to a generic message; only customer-facing types link to a booking (a unit test checks every type the DB can create is translated in TH and EN). Reminders (`pickup_reminder`, `return_reminder`) are translated but nothing creates them yet (Phase 10).
- New migration `20261204200000_customer_dashboard.sql`: `customer_cancel_hours()`, `my_unread_notification_count()`, `mark_all_notifications_read()` (all `authenticated`-only). Apply with `npx supabase db push`.
- Tests: `supabase/tests/07_customer_dashboard.sql` (isolation both ways, payments, notifications tamper/mark-read, cancel rules, slot release, window); `tests/unit/customer-dashboard.test.ts`; `tests/support/smoke-phase7.py` + `fake-phase7.mjs` (55 checks incl. an admin opening the customer pages and a staff user trying to cancel someone else's booking). The fake keeps state, so **restart it before every smoke run**: `node tests/support/fake-phase7.mjs 54398 &` then `next start -p 3114` with `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54398`.

## Limitations added in Phase 7

- Not yet run against a real Supabase project or a real browser (same caveat as Phases 3-6). Do one manual pass: register -> verify -> book -> My bookings -> cancel.
- Customers can submit a private payment slip from booking details; the amount remains pending until staff review it.
- No car photo on the booking cards yet. No realtime push: the bell updates on navigation/refresh.
- In English, amounts print as `THB 2,800.00` (existing `formatTHB` behaviour), in Thai as `฿2,800.00`.
- Customer-visible history shows the `reason` stored with each status change; staff should avoid putting internal remarks into approve/cancel reasons (use the internal admin note instead).
- Rate limits on cancel/mark-read are in-memory per instance, like the other actions.

## Phase 10 notes

- Apply the two Phase 10 migrations with `npx supabase db push --remote`: `20261208000000_email_delivery_worker.sql` and `20261208000001_admin_reports.sql`. The email claim/finish RPCs are service-role-only; admin queue/retry and reports check `notification.manage` / `report.view` in SQL.
- Email delivery uses Resend. Set `RESEND_API_KEY`, a verified-domain `EMAIL_FROM`, and a random `CRON_SECRET` (at least 32 characters) in the deployment environment. `vercel.json` schedules `/api/cron/email-outbox` every five minutes; the route checks `Authorization: Bearer <CRON_SECRET>`. For other hosts, call this route on the same schedule with that header. Without provider credentials, emails stay queued and the worker returns an unavailable response.
- The worker claims at most 20 messages per run, uses provider idempotency keys and a 15-minute lease, and retries with exponential backoff up to 8 attempts. Admins with `notification.manage` can inspect delivery errors and retry a failed message. The admin page does not expose email bodies or identity documents.
- Reports are aggregate-only. Booking/customer counts and top cars are available to `report.view`; payment totals are returned only when the caller also has `payment.view`. CSV export uses the same permission-checked report RPC. Audit history is read-only and requires `audit.view`.
- Phase 10 code is implemented, but the migration still must be applied to the hosted Supabase project, Resend/domain/cron values configured, and a real email delivery plus admin retry checked before production sign-off.

## Phase 8 notes

- **Pages** (all `force-dynamic`; each re-checks its permission, the SQL functions check it again): `/admin/dashboard`, `/admin/bookings` (+`/[id]`, `/[id]/receipt`, `/export`), `/admin/customers` (+`/[id]`), `/admin/calendar`. Side menu shows only what the role may open.
- **Reads go through SECURITY DEFINER RPCs** (`supabase/migrations/20261205000000_admin_dashboard.sql`): `admin_list_bookings` (search/filter/sort/paginate, sort column whitelisted, LIKE wildcards escaped), `admin_booking_detail`, `admin_booking_timeline` (who did what, before/after of edits), `admin_list_customers`, `admin_update_customer`, `admin_dashboard`. Apply with `npx supabase db push`.
- **Writes reuse the Phase 2 functions** (`approve_booking`, `reject_booking`, `cancel_booking`, `update_booking`, `complete_booking`): row lock, status rules, conflict re-check, history, audit log and customer notification all happen in one transaction. Reject/cancel/edit require a reason. Editing or moving a booking re-checks availability and refuses a clash.
- **Dashboard money definitions** (kept separate): *received* = confirmed payments minus confirmed refunds paid in the period; *booked* = total of approved/completed bookings created in the period; *outstanding* = unpaid part of all approved/completed bookings. Without `payment.view` every money figure is `null` in SQL (not just hidden in the UI), and customer lists hide `total_paid`. Utilization = rented hours / (active cars x period hours). Periods are Bangkok days, weeks start Monday, max 366 days; more than 62 days switches the series to months.
- **Calendar**: server-rendered resource timeline (day/week/month; filters car/category/status). Bars include the turnaround buffer. Cancelled bookings are shown only when the "Cancelled" filter is chosen (they hold no block). "Move" in the side panel calls `update_booking` with the same car, a recalculated total and a customer notification.
- **CSV export** is permission-checked in the route and in SQL, capped at 5,000 rows, UTF-8 with BOM (Excel), and neutralises spreadsheet formulas (`=`, `+`, `-`, `@`, tab, CR get a leading apostrophe).
- **Receipt**: `/admin/bookings/[id]/receipt` prints cleanly (admin header/sidebar are `print:hidden`). A PDF is "Print -> Save as PDF"; there is no server-side PDF yet.
- Tests: `supabase/tests/08_admin_dashboard.sql` (permissions, filters, hostile search text, paging, timeline attribution, customer edit + audit, dashboard figures vs direct queries, money gating; mutation-checked), `tests/unit/admin-backoffice.test.ts`, and `tests/support/smoke-phase8.py` + `fake-phase8.mjs` (108 checks: every page for admin/staff/staff-without-payment/customer/signed-out, all booking actions incl. conflicts, CSV, customer edit, dashboard ranges, calendar filters and move). The fake keeps state: **restart it before every smoke run**.

## Limitations added in Phase 8

- Not yet run against a real Supabase project or browser. Do one manual pass as admin: approve -> edit into a clashing slot (should be refused) -> cancel -> export CSV in Excel.
- Maintenance scheduling is available at `/{locale}/admin/maintenance` to staff with `maintenance.manage`; it blocks booking dates in the existing database availability rules and the public car calendar lists the maintenance date/time range. Phase 10 email delivery and reports are implemented; see Phase 10 notes.
- Staff cannot clear an internal note from the edit form (the SQL keeps the old value when the new one is empty).
- Dashboard charts are dependency-free SVG bars (no zoom/tooltip beyond the browser title). Calendar bars are links, not drag-and-drop.
- Customers' `email` is shown to anyone with `booking.view`/`customer.view` (needed to contact them); restrict by removing those permissions per user if needed.

## Phase 9: Payment workflow

- Customers submit a payment method, amount, local payment date/time, optional note, and a JPEG/PNG/PDF slip (max 5 MB) from their booking detail. The file is stored in the private `payment-slips` bucket; the payment stays pending until staff review it. A second slip is hidden while a payment is pending review.
- Staff with `payment.view` can open a short-lived private slip link on the booking detail. Staff with `payment.review` can approve/reject submitted payments and amend a non-rejected amount with a reason. Refunds are recorded as pending and require review before they affect the customer's balance.
- Staff with `payment.record` can record received payments directly; `payment.refund` controls refund creation/review. Database RPCs remain responsible for permissions, overpayment/refund limits, status recomputation, notifications, and immutable payment history/audit.
- No new migration is needed; this UI uses the existing payment RPCs and `payment-slips` bucket. `npm run typecheck` and translation JSON parsing pass. A signed-in browser pass with real Supabase Storage/RPC still needs verification.

## Added work: customer identity documents (implementation complete; deployment verification pending)

- Added migrations `20261206000000_customer_documents.sql` through `20261206000007_document_consent_metadata.sql` for Thai/foreign customer type, passport document type, private upload metadata, required document checks, an approval gate, one-pending-upload-per-slot enforcement, locking verified documents, and a permission-checked review queue with customer identity details. Current requirement is front side only for all required documents.
- Profile now offers identity document uploads with actual file-signature checks (JPEG/PNG/PDF), a 5 MB limit, expiry date, and status display. Files remain in the existing private `customer-documents` bucket.
- `create_booking` checks all required sides and requires each document to remain valid through return time. Pending review is accepted; rejected/missing/expired documents are not. `approve_booking` requires verified documents.
- Admin document review is available at `/{locale}/admin/documents` for `document.review` staff. Review decisions are permission-checked in the database, audited, and rejections create an in-app notification. Opening a document uses a 90-second signed private link and writes a document-access log.
- Migration `20261206000007_document_consent_metadata.sql` records an immutable consent snapshot for each new upload, captures issuing country and a masked document number, and stores the full document number only as AES-256-GCM ciphertext. Existing documents are grandfathered from consent enforcement.
- Set `DOCUMENT_ENCRYPTION_KEY` to a stable Base64-encoded 32-byte key in every server environment before accepting uploads. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`; keep a secure backup because losing it makes stored document numbers unreadable. Never commit the real key.
- Admin document review and customer detail pages show country and masked number; the review queue also shows consent time and version. The customer detail page shows uploaded document images/files to staff with `document.review`, with each access logged.
- Customer type changes remain directly available from the profile before the first upload; an admin approval request workflow is not part of this phase.
- The current migration uses the legacy `approved` status name for a verified document. Validation: `npm run typecheck`, translation JSON parsing, and `git diff --check` pass. A real Supabase migration run and the upload/profile/customer-detail/admin-review browser flow still need verification before production use.

## Phase 11: Live Chat

- Customer page: `/{locale}/chat` remains available directly. A floating mail button opens a compact live chat panel from customer-facing pages; chat is no longer in the main navigation. A customer can start one open conversation at a time, send messages, see the staff member's name and role, and read the latest closed conversation. Closing a conversation is staff-only; the customer can start another afterward.
- Staff inbox: `/{locale}/admin/chat` remains available directly. The admin sidebar no longer has a chat tab; staff with `chat.manage` get a floating mail button that opens a list of separate customer rooms and lets them reply in the selected room. The full inbox retains filters for all rooms, unassigned rooms, rooms assigned to the current staff member, or closed rooms. Staff claim an unassigned conversation; row locking allows only one staff member to claim it. The assignee can reply and close it. Other permitted staff can inspect the transcript but cannot reply to a conversation assigned to someone else.
- Supabase Realtime subscribes to message inserts and conversation updates. Chat messages are append-only and store sender user ID, role, display name, body, and timestamp. Assignment, opening, and closing are also written to the existing append-only admin audit log. Customer RLS is limited to their own conversations; chat staff can read the support inbox.
- Apply the Phase 11 migrations `20261209000000_live_chat.sql`, `20261209000001_live_chat_queue_fix.sql`, and `20261209000002_chat_customer_send_guard.sql` with `npx supabase db push --remote` only after confirming the linked project is the intended dev/production target. The follow-up migrations fix ambiguous message ordering (Postgres `42702`) and keep customer message sending restricted to active customer accounts.
- Validation so far: TypeScript type-check and TH/EN JSON parsing. A local/hosted Supabase migration run and signed-in browser pass (customer sends → staff claims → replies → customer receives in realtime → staff closes → customer starts a new thread) remain before production sign-off.
