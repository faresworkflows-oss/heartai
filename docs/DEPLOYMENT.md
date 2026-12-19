# Deployment & infrastructure

How HeartAI is hosted today, and how to rebuild it from scratch.
**No secrets are stored in this file.** Values shown as `<…>` live only in Coolify.

_Last updated: 2026-12-18_

## Live addresses

| What | URL |
|---|---|
| Santa app (frontend) | https://santa.theheartai.com |
| Supabase API (Auth · REST · Storage) | https://api.theheartai.com |
| Supabase Studio | https://api.theheartai.com (behind basic auth) |
| Coolify dashboard | http://187.127.254.239:8000 (to move to `coolify.theheartai.com`) |

## Server

| Item | Value |
|---|---|
| Provider | Hostinger VPS **KVM 2**, Boston (US East) |
| Hostname / IP | `srv1616830.hstgr.cloud` / `187.127.254.239` |
| OS | Hostinger **Coolify** template (Ubuntu) |
| Coolify | v4.7.x, project **HeartAI**, environment **production** |
| Proxy / TLS | Traefik with automatic Let's Encrypt certificates |
| Owner | Client Hostinger account; team members have admin access |

> Do **not** use "Change OS" in hPanel: it wipes Coolify, Supabase and the database.

## DNS (Hostinger, domain `theheartai.com`)

| Type | Name | Value | Purpose |
|---|---|---|---|
| A | `@` | 187.127.254.239 | root domain (to redirect to `santa`) |
| A | `www` | 187.127.254.239 | |
| A | `santa` | 187.127.254.239 | frontend |
| A | `api` | 187.127.254.239 | Supabase gateway |
| A | `coolify` | 187.127.254.239 | Coolify dashboard (planned) |
| TXT | `resend._domainkey` | `p=MIGfMA0…` (from Resend) | Resend DKIM |
| CNAME | `send` | `send.forge.rmta.net` | Resend sending (SPF/bounces) |
| CNAME | `rsend` | `rsend.forge.rmta.net` | Resend sending |
| MX / TXT | `@`, `_dmarc`, … | Hostinger mail | **existing mailbox records; leave unchanged** |

There must be no `ALIAS @` record next to the `A @` record (Hostinger rejects the combination).

## Coolify resource 1: frontend (`heartai`)

| Setting | Value |
|---|---|
| Source | GitHub App `heartai-coolify` → `faresworkflows-oss/heartai`, branch `main` |
| Build pack | Nixpacks, **static site** |
| Install / Build | `npm ci` / `npm run build` |
| Publish directory | `/dist` |
| Port | 3000 |
| Domain | `https://santa.theheartai.com` (choose **https** in the Protocol dropdown; don't type `https://` into the Domain field) |
| Auto-deploy | currently **off**: click **Redeploy** after pushing to `main` |

**Environment variables** (both marked **Buildtime**, because Vite bakes them in at build time):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://api.theheartai.com` |
| `VITE_SUPABASE_ANON_KEY` | `<anon key>`: the **public** key (`SERVICE_SUPABASEANON_KEY` on the Supabase service) |

If Risper's folder layout is adopted (`heart-ai-frontend/`), set **Base Directory** to
`/heart-ai-frontend` in the same deploy.

## Coolify resource 2: Supabase (one-click service)

The Coolify 4.7 Supabase template uses **Envoy** as the gateway (not Kong).

| Setting | Value |
|---|---|
| Gateway domain | **Supabase Envoy** → `https://api.theheartai.com`, port **8000** |
| Studio login | basic auth: *Admin · User / Admin · Password* on the service's **General** page |
| Schema | [`supabase/migrations/20261217000000_init.sql`](../supabase/migrations/20261217000000_init.sql), run once in Studio → SQL Editor (applied 2026-12-17) |

**Auth environment variables set on the service.** In the Environment Variables page, edit
the rows tagged **"Used by Compose"**. Rows tagged **"Derived in Compose"** update themselves.

| Variable | Value |
|---|---|
| `GOTRUE_SITE_URL` | `https://santa.theheartai.com` |
| redirect allow-list (`ADDITIONAL_REDIRECT_URLS` / `GOTRUE_URI_ALLOW_LIST`) | `https://santa.theheartai.com,http://localhost:5173` |
| `API_EXTERNAL_URL` | `https://api.theheartai.com` |
| `SMTP_HOST` | `smtp.resend.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | `resend` |
| `SMTP_PASS` | `<Resend API key>` (secret) |
| `SMTP_ADMIN_EMAIL` | `santa@theheartai.com` |
| `SMTP_SENDER_NAME` | `Santa at HeartAI` |
| `ENABLE_EMAIL_SIGNUP` | `true` |
| `ENABLE_EMAIL_AUTOCONFIRM` | `false` (users must click the emailed link) |
| `ENABLE_PHONE_SIGNUP` | `false` (to set: there is no SMS provider) |

Click **Restart current version** after changing any of these.

**Keys:**

- `SERVICE_SUPABASEANON_KEY`: public; used by the frontend.
- `SERVICE_SUPABASESERVICE_KEY`: **secret**; only for the backend's Coolify environment. Never
  in the frontend, a `VITE_*` variable, git or chat.

## Coolify resource 3: payments service (`payments/`, Square)

Small FastAPI app: `POST /checkout` (creates a Square payment link) and `POST /webhooks/square`
(verifies Square's signature, then calls `grant_purchase`). Code: [`payments/app.py`](../payments/app.py).

| Setting | Value |
|---|---|
| Source | same repo/branch as the frontend, **Base Directory** `/payments` |
| Build pack | **Dockerfile** (`payments/Dockerfile`) |
| Port | 8000 |
| Domain | `https://pay.theheartai.com` (DNS: A `pay` → 187.127.254.239) |
| Health check | `GET /health` → `{"ok": true, "square_environment": "sandbox"}` |

**Environment variables (runtime, all set in Coolify only):**

| Name | Value |
|---|---|
| `SUPABASE_URL` | `https://api.theheartai.com` |
| `SUPABASE_SERVICE_ROLE_KEY` | `<secret>`: `SERVICE_SUPABASESERVICE_KEY` from the Supabase service |
| `SQUARE_ENVIRONMENT` | `sandbox` (switch to `production` at launch) |
| `SQUARE_ACCESS_TOKEN` | `<secret>`: Square Developer → Credentials (Sandbox/Production) |
| `SQUARE_LOCATION_ID` | Square Developer → Locations |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | `<secret>`: Square Developer → Webhooks → subscription |
| `SQUARE_WEBHOOK_URL` | `https://pay.theheartai.com/webhooks/square` (must match Square exactly) |
| `FRONTEND_URL` | `https://santa.theheartai.com` |
| `CORS_ORIGINS` | `https://santa.theheartai.com,http://localhost:5173` |

**Square webhook subscription:** URL `https://pay.theheartai.com/webhooks/square`, events
`payment.created` and `payment.updated`.

**Frontend:** add `VITE_PAYMENTS_URL=https://pay.theheartai.com` (Buildtime) to the HeartAI app and
redeploy. Without it, the Buy buttons show "Secure checkout is coming very soon".

**Database:** run [`supabase/migrations/20261219000000_checkout_sessions.sql`](../supabase/migrations/20261219000000_checkout_sessions.sql)
once in Studio → SQL Editor before the first checkout.

**Going live:** swap the three Square values to Production (token, location, webhook key on a
production subscription), set `SQUARE_ENVIRONMENT=production`, then redeploy.

## Email: Resend

- Account and API key created on 2026-12-18; domain `theheartai.com` verified (region us-east-1).
- API key: **Sending access**, restricted to `theheartai.com`; stored only in `SMTP_PASS`.
- Receiving is **off** (Hostinger mail keeps handling the mailbox).
- Tested 2026-12-18: the signup email landed in the Gmail **Primary** inbox.

## Verify after a change

```bash
curl -I https://santa.theheartai.com                    # 200
curl -s -o /dev/null -w '%{http_code}' https://api.theheartai.com/auth/v1/health   # 401 without key = up
curl -s -H "apikey: <anon key>" https://api.theheartai.com/auth/v1/settings
#   → "email":true, "mailer_autoconfirm":false, "google":false
curl -s -H "apikey: <anon key>" "https://api.theheartai.com/rest/v1/packages?select=id,price_cents"
```

## Still to do

1. Root `theheartai.com` + `www` → redirect to `santa.theheartai.com`
2. Coolify dashboard on `https://coolify.theheartai.com`, then close port 8000 in the firewall
3. Nightly off-site database backups (Coolify → Backups → S3-compatible: Cloudflare R2 / Backblaze B2)
4. Set `ENABLE_PHONE_SIGNUP=false`
5. Santa-branded auth email templates
6. Video backend (FastAPI): see [RISPER-SYNC.md](RISPER-SYNC.md)
7. Square: deploy `payments/` (sandbox), test, then switch to production
8. Re-add the SSH key on the server (wiped by the Coolify OS reinstall)
