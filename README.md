# Northstar: Santa Message Studio

Personalized video messages from Santa, delivered as a FaceTime-style "incoming call".
Parents enter their child's name, choose *nice list* or *a few mischiefs*, edit Santa's
script, and receive a video. Each video costs one credit; credits are sold in packs.

**Target market:** US parents · **Launch:** Christmas 2026

- **Live (staging):** https://heartai.187.127.254.239.sslip.io
- **Repo:** `faresworkflows-oss/heartai` (fork of `risper25/heartai`)

---

## Features

| Feature | Status |
|---|---|
| Personalized Good/Naughty scripts with an editable message (≤ 500 chars) | ✅ |
| Incoming Santa call with ringtone, answer/decline, camera & mic permission flow | ✅ |
| Video library with FaceTime-style replay | ✅ |
| Sign in / sign up with an email magic link (Supabase Auth + Resend) | ✅ live |
| Sign in with Google | ⏸ removed for launch; re-add with `signInWithOAuth` once a Google OAuth client exists |
| Credit balance read from the database | ✅ |
| Real video generation (HeyGen via backend) | ⏳ backend step |
| Real checkout (merchant of record, e.g. Lemon Squeezy) | ⏳ payments step |

The camera is shown **locally only**; it is never transmitted or recorded. Ending the call
stops the media tracks. Camera access requires HTTPS (or `localhost`).

## Tech stack

- **Frontend:** React 19 + Vite 6 + TypeScript (static site)
- **Auth, database, storage:** Supabase, **self-hosted on Coolify**
- **Hosting:** Coolify on a Hostinger VPS (KVM 2, US East), with automatic Let's Encrypt HTTPS
- **Planned backend:** FastAPI on the same Coolify (HeyGen + payment webhooks)

```
Browser ── HTTPS ──► Coolify proxy ──► Frontend (static, built from this repo)
   │                              └──► Supabase (Auth · Postgres · Storage)
   └── anon key only (RLS-limited)         ▲
                                           │ service_role key (server only)
                     FastAPI backend ──────┘──► HeyGen · Payment provider webhooks
```

## Run locally

```bash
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
| `VITE_SUPABASE_URL` | Supabase API URL, e.g. `https://supabase.187.127.254.239.sslip.io` |
| `VITE_SUPABASE_ANON_KEY` | Supabase **anon** (public) key. RLS limits what it can read |
| `VITE_API_URL` | FastAPI backend base URL (empty = mock generation) |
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

## Authentication setup (server side)

Configured on the Supabase service in Coolify (auth container environment):

- **Site URL** → the frontend URL; **redirect allow-list** → frontend URL + `http://localhost:5173`
- **Email:** custom SMTP (Resend) is needed for real users, because the built-in mailer is rate-limited
- **Google:** OAuth client from Google Cloud Console; callback
  `https://<supabase-domain>/auth/v1/callback`

Both Resend and a published Google OAuth app require a **real domain** (not `sslip.io`).

## Deployment

Coolify watches `main` on `faresworkflows-oss/heartai` through a GitHub App and redeploys on
every push.

| Setting | Value |
|---|---|
| Build pack | Nixpacks, static site |
| Install / Build | `npm ci` / `npm run build` |
| Publish directory | `/dist` |
| Domain | Protocol **https** (set in the Protocol dropdown, not typed into the domain field) |

## Roadmap to launch

1. Buy the real domain; move the frontend and Supabase to it
2. Nightly off-site database backups (Coolify → Backups → S3-compatible storage)
3. Auth server config: Site URL, redirects, Resend SMTP, Google OAuth
4. FastAPI backend: HeyGen generation, credit spending, video storage
5. Payments: merchant-of-record checkout + webhook → `grant_purchase`
6. Terms, Privacy Policy (children's names, camera), Refund Policy
7. End-to-end test with two accounts (RLS) and test-mode payments
