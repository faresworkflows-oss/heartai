# Northstar: Santa Message Studio

Personalized video messages from Santa, delivered as a FaceTime-style "incoming call".
Parents enter their child's name, choose *nice list* or *a few mischiefs*, edit Santa's
script, and receive a video. Each video costs one credit; credits are sold in packs.

**Target market:** US parents · **Launch:** Christmas 2026

- **Live:** https://santa.theheartai.com
- **API (Supabase):** https://api.theheartai.com
- **Repo:** `faresworkflows-oss/heartai` (fork of `risper25/heartai`; deployed from this fork)
- **Docs:** [Deployment & infrastructure](docs/DEPLOYMENT.md) · [Syncing with Risper's repo & backend](docs/RISPER-SYNC.md)

---

## Features

| Feature | Status |
|---|---|
| Personalized Good/Naughty scripts with an editable message (≤ 500 chars) | ✅ |
| Incoming Santa call with ringtone, answer/decline, camera & mic permission flow | ✅ |
| Video library with FaceTime-style replay | ✅ |
| Email + password sign-up / sign-in, forgot-password reset, magic link as an option (Supabase Auth + Resend) | ✅ |
| Sign in with Google | ⏸ removed for launch; re-add with `signInWithOAuth` once a Google OAuth client exists |
| Credit balance read from the database | ✅ |
| Real video generation (HeyGen via backend) | ⏳ backend step |
| Real checkout: Square hosted Payment Links + signed webhook (`payments/`) | ✅ code done · ⏳ deploy (sandbox) |

The camera is shown **locally only**; it is never transmitted or recorded. Ending the call
stops the media tracks. Camera access requires HTTPS (or `localhost`).

## Repository layout

| Path | Contents |
|---|---|
| `heart-ai-frontend/` | React + Vite app (deployed to `santa.theheartai.com`) |
| `supabase/migrations/` | Database schema, RLS and backend functions |
| `docs/` | Deployment and sync notes |
| backend | FastAPI, kept in Risper's separate backend repo |

## Tech stack

- **Frontend:** React 19 + Vite 6 + TypeScript (static site)
- **Auth, database, storage:** Supabase, **self-hosted on Coolify**
- **Hosting:** Coolify on a Hostinger VPS (KVM 2, US East), with automatic Let's Encrypt HTTPS
- **Email:** Resend (SMTP for Supabase Auth), domain `theheartai.com`
- **Planned backend:** FastAPI on the same Coolify (HeyGen + Square webhooks), see [docs/RISPER-SYNC.md](docs/RISPER-SYNC.md)

```
Browser ── HTTPS ──► Coolify proxy ──► Frontend (static, built from this repo)
   │                              └──► Supabase (Auth · Postgres · Storage)
   └── anon key only (RLS-limited)         ▲
                                           │ service_role key (server only)
                     FastAPI backend ──────┘──► HeyGen · Square webhooks
```

## Run locally

```bash
cd heart-ai-frontend
npm install
cp .env.example .env.local   # optional, see below
npm run dev                  # http://localhost:5173
```

- **Without Supabase variables** the app runs in **demo mode**: no sign-in, 3 local credits,
  mock generation and mock checkout, exactly like the original prototype.
- **With Supabase variables** sign-in is required to create videos, open the library, or
  buy credits, and the balance comes from the database.

## Environment variables

All `VITE_*` variables are **baked in at build time**. In Coolify, mark them as *Buildtime*
and redeploy after changing them.

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Supabase API URL, `https://api.theheartai.com` |
| `VITE_SUPABASE_ANON_KEY` | Supabase **anon** (public) key. RLS limits what it can read |
| `VITE_API_URL` | FastAPI backend base URL (empty = mock generation) |
| `VITE_PAYMENTS_URL` | Payments service URL, e.g. `https://pay.theheartai.com` (empty = "checkout coming soon") |
| `VITE_SANTA_GOOD_VIDEO_URL` / `VITE_SANTA_NAUGHTY_VIDEO_URL` | Optional demo clip overrides (default `/videos/santa.mp4`) |

> ⚠️ **Never** put the Supabase `service_role` key, HeyGen keys, or payment secrets in the
> frontend, in `VITE_*` variables, or in this repo. They belong only in the backend's
> environment variables in Coolify.

## Database (Supabase)

Schema: [`supabase/migrations/20261217000000_init.sql`](supabase/migrations/20261217000000_init.sql).
It has been applied to the self-hosted instance. To set up a fresh instance, run it once in
Supabase Studio → **SQL Editor**.

| Table | Holds |
|---|---|
| `profiles` | One row per user, created automatically on sign-up |
| `packages` | Credit packs and their real prices (1 / $4.99, 3 / $11.99, 5 / $17.99) |
| `orders` | One row per payment; `(provider, provider_order_id)` is unique, so it can't be counted twice |
| `credit_ledger` | Every credit movement; **balance = sum of `delta`** |
| `videos` | Each Santa video request and its status |
| `webhook_events` | Raw payment webhooks (backend only) |
| `credit_balances` (view) | Per-user balance; respects RLS |

**Security model**

- Row-level security is on for every table. Users can **only read their own** rows; `packages`
  is readable by everyone; `webhook_events` is backend-only.
- Browsers **cannot write** anything (insert/update/delete revoked for `anon` and `authenticated`).
- All writes go through backend-only functions (`service_role`):
  - `start_video(...)`: atomically checks the balance, spends 1 credit, and creates the video
  - `fail_video(...)`: marks a video failed and refunds the credit once
  - `grant_purchase(...)`: records an order and adds its credits; safe to call twice
- Finished videos go to the private `videos` storage bucket and are served via short-lived signed URLs.

## Authentication

**Email + password** (min 8 characters; new accounts confirm their email first), **forgot password** (emailed
reset link → "Choose a new password" screen via the `PASSWORD_RECOVERY` event), and an optional **magic link**. Supabase Auth sends it through
Resend from `Santa at HeartAI <santa@theheartai.com>`. Google sign-in is paused until a Google
OAuth client exists.

The exact auth variables, DNS records and Coolify settings are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Deployment

Coolify builds `main` of `faresworkflows-oss/heartai` as a static site (Base Directory
`/heart-ai-frontend`, `npm ci`, `npm run build`, publish `/dist`) and serves it at `https://santa.theheartai.com`. Auto-deploy
is off, so press **Redeploy** after pushing. Full details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Roadmap to launch

1. ~~Real domain~~ ✅ `santa.` / `api.theheartai.com` · ~~Resend email~~ ✅ · ~~Magic-link login~~ ✅
2. Redirect root `theheartai.com` → `santa.`; Coolify dashboard on its own domain
3. Nightly off-site database backups (Coolify → Backups → S3-compatible storage)
4. Merge with Risper's layout and backend ([docs/RISPER-SYNC.md](docs/RISPER-SYNC.md))
5. FastAPI backend: HeyGen generation via `start_video` / `fail_video`, private video storage
6. Payments: deploy `payments/` with Square sandbox, test, then production keys
7. Terms, Privacy Policy (children's names, camera), Refund Policy
8. End-to-end test with two accounts (RLS) and Square sandbox payments
