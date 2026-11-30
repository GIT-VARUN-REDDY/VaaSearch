# Nivaas

A property, stay and living marketplace (Stay · Rent · Buy · Sell · Lease · Services), India-first.
MERN + TypeScript monorepo: `server/` (Express, Mongoose, Zod) and `client/` (React, Vite, one hand-written plain-CSS design system, no UI framework).

> **Status: early foundation. Not production-ready.** Read "Verification status" before relying on anything.

## Verification status (honest report)

The authoring environment had package installs disabled and no MongoDB, so **the server has never been started and the repo has never been type-checked, linted or built with its real toolchain.**

| Area | State |
|---|---|
| Pure logic: NL parser, booking state machine, date-range/inventory maths, webhook HMAC, EMI/yield calculators, roommate score, listing quality, refund policy, attribute validation, INR formatting | **29 tests executed and passing**, but under a minimal stand-in for Vitest, not the real runner |
| Syntax of every `.ts`/`.tsx` file | Checked with the TypeScript compiler (parse only). **Not type-checked**: no `@types/*` or framework packages were available |
| Client UI in a real browser | **Rendered in headless Chromium** (desktop 1440 px and phone 390 px, light and dark) against an **in-memory mock API**, with minimal stand-ins for `react-router-dom`, `@tanstack/react-query` and `zustand`, and React 19 instead of the declared React 18. Exercised end to end: plain-words search, listing, sign-in with return-to, stay booking, demo payment to *confirmed*, owner listing submit, admin moderation, command palette, theme toggle. No horizontal overflow or console errors on any route. This proves the UI code and styling, **not** the real library integrations or the real server |
| Express routes, Mongoose models and transactions, payments service, offers, admin | **Written, never executed.** Expect type, lint and runtime errors on first run |
| `server/src/test/api.test.ts` (auth, moderation, concurrent double-booking, webhook forgery/duplicates, refund, offers) | **Written, never run.** Needs `npm install`; uses an in-memory MongoDB replica set |
| Razorpay adapter | Written from public API docs; **never tested against a real account**. The default is a clearly-labelled demo provider |
| Accessibility audit, cross-browser (Safari/Firefox), real-device checks, Lighthouse | **Not done.** Semantics, labels, focus styles and reduced-motion handling are written in, but not audited |

## What exists

**Server** (`server/src/modules`)
- **auth**: register/login, single-use refresh rotation, logout, role guard; admin cannot be self-registered.
- **categories**: database-driven taxonomy with per-category attribute schemas (e.g. land: survey number, zoning, conversion status), validated on listing create/update.
- **properties**: CRUD, address-visibility (rounded coordinates when hidden), re-moderation on edit, rooms/inventory, similar listings, listing-quality score with reasons.
- **search**: filters, radius and bounding-box queries, bounded pagination, published-only; rule-based natural-language parser.
- **bookings**: lifecycle `pending → payment_pending → confirmed → active → completed`, `cancelled → refunded`. Instant (stay) vs owner-approval (rent) workflows. Double-booking prevention by locking the room document inside a MongoDB transaction; holds expire; Idempotency-Key support; cancellation refunds by policy.
- **payments**: provider adapter (demo + Razorpay), one open order per booking, **webhook is the only way a payment becomes paid** (HMAC over raw body, duplicate-event protection, event log, amount check, late-payment auto-refund, refund tracking). Demo mode drives the same signed path.
- **enquiries/offers**: enquiries and visit requests; turn-based offer negotiation with an explicit "not a legal transfer" notice.
- **notifications**: in-app only.
- **admin** (admin-only): listing moderation with required reasons, user activation, identity-status changes, refund queue, audit log, real database counts.
- **Seed** (`npm run seed`, refuses production): categories, fictional "[DEMO]" listings, and six dev-only accounts (`customer@demo.nivaas.test`, owner, agent, builder, service_provider, admin; password in `seed.ts` or `SEED_DEMO_PASSWORD`).

**Client** (`client/src`)
- **Design system** (`styles/index.css`, plain CSS with custom properties): midnight-navy / ivory / silver palette with a blue accent and emerald success colour, glass surfaces, light and dark themes, one easing curve and a spring curve used everywhere, and a `prefers-reduced-motion` block that switches animation off.
- **Motion** (`hooks/fx.ts`, `hooks/useTheme.ts`), all dependency-free: staggered headline reveal, scroll-reveal via IntersectionObserver, pointer tilt/glare and magnetic buttons through event delegation, scroll-progress bar and parallax through requestAnimationFrame CSS variables, and a circular View Transitions wave when the theme changes (instant swap where unsupported).
- **Layout**: floating glass header, mobile bottom dock, **command palette** (Ctrl/⌘ K), footer with the verification disclaimer.
- **Pages**: home, search (plain-words box, filters, chips showing what was understood), property detail (gallery, facts, trust information, booking / enquiry / offer panels), My activity (bookings with pay and cancel, enquiries, offers), sign-in/register with inline validation, **list a property** (category-driven fields, add rooms), **owner dashboard** (listings, booking requests, enquiries, offers), **admin dashboard** (moderation queue with required rejection reasons, platform counts), notifications. Error boundary, lazy routes, skeleton / empty / error states. Listings without photos show a gradient placeholder, never a broken image.
- The list form needs map coordinates. A small hand-entered table of approximate city centres (`utils/cities.ts`) pre-fills the pin when the city is known, says so on screen, and can be edited or replaced with the browser's location. Public listings round coordinates to about 1 km unless the owner opts in to the exact spot. This is not a geocoder.

## Not built (do not assume these work)

Image/video **uploads** (listings accept https photo URLs only) · email verification, password reset, OTP, admin MFA · maps, clustering, draw-to-search, commute search · rental management, tenancies, rent schedules, **recurring mandates**, payouts, invoices · booking extensions · messaging and push/email notifications · AI assistant/LLM layer, image similarity · roommate matching *UI/API* (only the scoring function exists) · social feed · services marketplace · dashboards for builders, agents and service operators, and CRM · reviews, complaints, disputes, fraud flags, duplicate-listing detection · Sell and Services screens · Three.js/GSAP scenes · SEO/prerendering/sitemap · Playwright tests · Redis/queues · most Mongoose indexes were declared but never created against a real database.

Security gaps to close before any real use: CSRF review (tokens are bearer-based; refresh token sits in localStorage), upload validation (no uploads yet), per-account lockout, dependency audit.

## Getting started

```bash
docker compose up -d            # MongoDB (replica set, needed for transactions) + Redis
cp server/.env.example server/.env   # set the two JWT secrets (openssl rand -hex 48)
npm install
npm run typecheck && npm run lint && npm test   # fix whatever this reports first
npm -w server run seed          # dev-only demo data
npm run dev                     # API :4000, client :5173
```

Transactions (planned for booking inventory) require a replica set; Atlas provides one, and the compose file starts a single-node set locally.

## API (current), all under `/api/v1`

Responses: `{ success, data }` or `{ success: false, error: { code, message } }`.

- `auth`: `POST register | login | refresh | logout`, `GET me`
- `categories`: `GET /`, `POST /` (admin)
- `search`: `GET /`, `POST /parse`
- `properties`: `POST /`, `GET /mine`, `GET /:id`, `PATCH /:id`, `GET /:id/rooms`, `POST /:id/rooms`, `GET /:id/similar`, `GET /:id/quality`
- `bookings`: `POST /` (Idempotency-Key), `GET /mine | /received | /:id | /availability/:roomId`, `POST /:id/accept | reject | cancel | check-in | complete`
- `payments`: `POST /initiate`, `GET /mine`, `POST /webhook` (raw body, signed), `POST /demo/simulate` (demo mode only, disabled in production)
- `properties/:id/enquiries`, `properties/:id/offers`, `enquiries/mine|received`, `enquiries/:id/respond`, `offers/mine|received`, `offers/:id/act`
- `notifications`: `GET /`, `POST /read-all`, `POST /:id/read`
- `admin`: `GET properties|users|refunds|audit|stats`, `POST properties/:id/moderate`, `POST users/:id/active|verification`
- `GET /health`, `GET /integrations` (reports `not_configured` / `configured_untested`)
