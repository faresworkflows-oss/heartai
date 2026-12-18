# Syncing with `risper25/heartai` (frontend + backend)

Notes for joining this fork (`faresworkflows-oss/heartai`, the version that is deployed) with
Risper's repo (`risper25/heartai`) and Risper's separate FastAPI backend repo.

_Last updated: 2026-12-18_

## 1. Where each repo stands

| | `faresworkflows-oss/heartai` (live) | `risper25/heartai` |
|---|---|---|
| Layout | frontend at the repo root | frontend in `heart-ai-frontend/` (commit `dd8a7c8`) |
| Backend | none yet | FastAPI moved to a separate repo (commit `326ff23`) |
| Supabase | self-hosted on Coolify, schema in `supabase/migrations/` | Alembic migration `video_jobs` |
| Auth | email magic link live (Supabase Auth + Resend) | backend verifies the Supabase bearer token |
| Extras | favicon/app icons, manifest, DEPLOYMENT docs | |

**Ready-made bridge:** branch **`sync/risper-layout`** in this fork is Risper's latest `main`
plus all of our work, moved into `heart-ai-frontend/`. It merges into `risper25/main` without
conflicts.

## 2. Build bug in `risper25/main`

`heart-ai-frontend/src/main.tsx` imports `../App`, and `heart-ai-frontend/tsconfig.json` includes
`App.tsx`, but `App.tsx` was left at the **repo root**. `npm run build` inside
`heart-ai-frontend/` therefore fails. `sync/risper-layout` fixes this by moving `App.tsx` to
`heart-ai-frontend/App.tsx`, along with `.env.example`, because Vite reads env files from the
frontend folder.

When Coolify deploys that layout, set the frontend resource's **Base Directory** to
`/heart-ai-frontend`.

## 3. Database: one schema, owned by Supabase migrations

The live database already has (see `supabase/migrations/20261217000000_init.sql`):

`profiles`, `packages`, `orders`, `credit_ledger`, `videos`, `webhook_events`, the view
`credit_balances`, the private storage bucket `videos`, and three backend-only functions:

| Function (call with the **service_role** key) | Does |
|---|---|
| `start_video(p_user_id, p_child_name, p_behaviour, p_script)` → video id | locks the user, checks balance ≥ 1, inserts `videos` row, spends 1 credit, all in one step |
| `fail_video(p_video_id, p_error)` | marks failed and refunds the credit **once** |
| `grant_purchase(p_user_id, p_package_id, p_provider, p_provider_order_id, p_amount_cents, p_currency)` | records the order and adds credits; idempotent (safe on webhook retries) |

### Problems with the backend's `video_jobs` table as written

1. **No `user_id` column.** `GET /videos/{job_id}` returns any user's job to any signed-in user
   who has the id, and there is no way to list "my videos".
2. **No RLS.** A table created by Alembic in `public` on Supabase is reachable through the
   REST API with the **public anon key** (Supabase grants `anon` access to new `public` tables
   by default). Anyone could read or write all jobs.
3. **No credits.** Creating a job doesn't spend a credit, so videos are free and unlimited.
4. **It duplicates `videos`**, which already has `status`, `child_name`, `behaviour`, `script`,
   `heygen_video_id`, `storage_path`, `error`.

### Proposal

- Use the existing **`videos`** table. Drop the `video_jobs` Alembic migration, or point
  Alembic only at the backend's own non-public tables.
- `POST /videos`: verify the token (already done in `require_user`), then
  `rpc("start_video", {...})`. The Postgres error `insufficient_credits` → HTTP 402.
- On HeyGen success: download the MP4 → upload to storage `videos/<user_id>/<video_id>.mp4` →
  update `videos.status='completed'`, `storage_path`, `completed_at`.
  Status values: `queued` → `processing` → `completed` / `failed`.
- On HeyGen failure / timeout: `rpc("fail_video", {...})`.
- `GET /videos/{id}`: load where `id = :id and user_id = :caller`, and return a **signed URL**
  (HeyGen links expire, so never store them as the final URL).
- Payments (Square): webhook `payment.updated` → verify HMAC → `rpc("grant_purchase", ...)`.
  Square credentials live only in the backend's Coolify env.

Any new table must ship as a SQL migration in `supabase/migrations/` **with RLS enabled**, and
must revoke `insert/update/delete` from `anon` and `authenticated`.

## 4. Backend environment (Coolify, never in git)

```
SUPABASE_URL=https://api.theheartai.com
SUPABASE_ANON_KEY=<public anon key>
SUPABASE_SERVICE_ROLE_KEY=<secret: Coolify only>
SUPABASE_VIDEO_BUCKET=videos
DATABASE_URL=<postgres URL on the internal Docker network: Coolify only>
CORS_ORIGINS=https://santa.theheartai.com,http://localhost:5173
HEYGEN_API_KEY=<secret>
ANTHROPIC_API_KEY=<secret>
AUTH_ENABLED=true
```

Planned domain: `https://backend.theheartai.com` (or a path on `api.`). The frontend then gets
`VITE_API_URL` as a **Buildtime** variable.

## 5. Suggested order

1. Agree with Risper on the schema above.
2. Merge `sync/risper-layout` into `risper25/main` (PR) **and** into this fork's `main`. Set
   Base Directory `/heart-ai-frontend` in Coolify in the same deploy.
3. Pick one repo as the source of truth for Coolify (currently this fork).
4. Backend repo gets a Dockerfile/Nixpacks deploy on Coolify with the env above.
5. Wire the frontend's Generate button to `POST /videos` with the user's access token.
