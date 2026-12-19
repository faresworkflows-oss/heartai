# HeartAI: Northstar Santa Message Studio

Personalized Santa video "calls" for US parents. 1 credit = 1 video. Launch: Christmas 2026.
Start here; deeper docs: `README.md`, `docs/DEPLOYMENT.md` (server, DNS, Coolify, auth env),
`docs/RISPER-SYNC.md` (Risper's repo/backend, schema contract). Don't re-explore the codebase
for facts these files already state.

## Live
- Frontend: https://santa.theheartai.com (Coolify static site, built from `main` of `faresworkflows-oss/heartai`)
- Supabase (self-hosted, Envoy gateway): https://api.theheartai.com
- Coolify auto-deploy is **off**: after pushing to `main`, the owner presses Redeploy.

## Code map (frontend in `heart-ai-frontend/` on this branch)
- `heart-ai-frontend/App.tsx`: the whole UI (create form, call screen, library, credits modal), auth state
- `heart-ai-frontend/src/components/SignInModal.tsx`: password sign-in/sign-up, forgot password, magic link; Google removed for launch
- `heart-ai-frontend/src/components/SetPasswordModal.tsx`: new-password screen after a reset link (`PASSWORD_RECOVERY`)
- `heart-ai-frontend/src/lib/supabase.ts`: client (null when env unset → **demo mode**: 3 local credits, mock everything), `fetchBalance()`
- `heart-ai-frontend/src/services/hygen.ts`: video generation (mock unless `VITE_API_URL` set)
- `supabase/migrations/20261217000000_init.sql`: schema, RLS, RPCs (already applied to prod)
- `supabase/migrations/20261219000000_checkout_sessions.sql`: pending Square checkouts (run once in Studio)
- `heart-ai-frontend/src/lib/payments.ts` + `payments/` (FastAPI): Square checkout link + signed webhook → `grant_purchase`; tests: `cd payments && python -m pytest -q tests`
- Branch `sync/risper-layout`: same code moved into `heart-ai-frontend/` (Risper's layout); needs Coolify Base Directory `/heart-ai-frontend`

## Commands
```
cd heart-ai-frontend
npm install
npm run dev     # http://localhost:5173
npm run build   # tsc -b && vite build; run before every push
```
Env (`.env.local`, Buildtime in Coolify): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_PAYMENTS_URL`, `VITE_API_URL`.

## Rules
- Secrets (Supabase service_role, Resend, HeyGen, Square) live **only** in Coolify backend env. Never in
  `VITE_*`, git or chat. The anon key is public.
- Browsers never write to the DB. Credits change only via `start_video` / `fail_video` / `grant_purchase`
  (service_role). New tables: SQL migration with RLS on, and revoke writes from anon/authenticated.
- Work on a branch; the owner approves pushes to `main`, deploys, and anything sent to risper25.
- Payments = Square (hosted Payment Links + webhook), built in `payments/`; sandbox first, production keys only at launch.
