-- HeartAI / Northstar: initial schema
-- DRAFT FOR REVIEW. Run once in Supabase Studio > SQL Editor after review.
--
-- Rules:
--   * Parents can READ only their own rows (RLS).
--   * The browser never writes money or credit data. All writes go through
--     the backend using the service_role key, via the functions at the bottom.
--   * Balance = SUM(credit_ledger.delta). There is no mutable "credits" column.

-- ───────────────────────── Types ─────────────────────────
create type public.behaviour     as enum ('good', 'naughty');
create type public.video_status  as enum ('queued', 'processing', 'completed', 'failed');
create type public.ledger_reason as enum ('purchase', 'video', 'refund', 'bonus', 'admin', 'reversal');
create type public.order_status  as enum ('paid', 'refunded');

-- ───────────────────────── Tables ─────────────────────────

-- One row per signed-up parent, created automatically on sign-up.
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  email            text,
  marketing_opt_in boolean not null default false,
  created_at       timestamptz not null default now()
);

-- Credit packs. Real prices live here, not in the frontend.
create table public.packages (
  id                  text primary key,                 -- 'one' | 'three' | 'five'
  title               text not null,
  credits             int  not null check (credits > 0),
  price_cents         int  not null check (price_cents >= 0),
  currency            text not null default 'usd',
  checkout_variant_id text,                             -- payment provider's product/variant id
  featured            boolean not null default false,
  active              boolean not null default true,
  sort_order          int not null default 0
);

-- One row per completed payment. Kept even if the user is deleted (accounting).
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid references auth.users (id) on delete set null,
  package_id        text not null references public.packages (id),
  provider          text not null,                    -- 'lemonsqueezy' | 'paddle' | 'stripe'
  provider_order_id text not null,
  amount_cents      int  not null check (amount_cents >= 0),
  currency          text not null default 'usd',
  credits           int  not null check (credits > 0),
  status            public.order_status not null default 'paid',
  created_at        timestamptz not null default now(),
  unique (provider, provider_order_id)                -- a payment can never be counted twice
);

-- Each Santa video request.
create table public.videos (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  child_name       text not null check (char_length(child_name) between 1 and 50),
  behaviour        public.behaviour not null,
  script           text not null check (char_length(script) between 1 and 500),
  status           public.video_status not null default 'queued',
  heygen_video_id  text unique,
  storage_path     text,                              -- path in the private 'videos' bucket
  duration_seconds int,
  error            text,
  created_at       timestamptz not null default now(),
  completed_at     timestamptz
);

-- Every credit movement. Balance = sum(delta).
create table public.credit_ledger (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  delta      int  not null check (delta <> 0),
  reason     public.ledger_reason not null,
  order_id   uuid references public.orders (id) on delete set null,
  video_id   uuid references public.videos (id) on delete set null,
  note       text,
  created_at timestamptz not null default now()
);

-- Raw payment webhooks: idempotency + debugging. Backend-only.
create table public.webhook_events (
  id           uuid primary key default gen_random_uuid(),
  provider     text not null,
  event_id     text not null,
  event_type   text,
  payload      jsonb not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  error        text,
  unique (provider, event_id)
);

-- ───────────────────────── Indexes ─────────────────────────
create index videos_user_created_idx on public.videos (user_id, created_at desc);
create index ledger_user_idx         on public.credit_ledger (user_id);
create index orders_user_idx         on public.orders (user_id);
-- One purchase credit per order, one refund per failed video:
create unique index ledger_one_purchase_per_order on public.credit_ledger (order_id) where reason = 'purchase';
create unique index ledger_one_refund_per_video   on public.credit_ledger (video_id) where reason = 'refund';

-- ───────────────────────── Balance view ─────────────────────────
create view public.credit_balances
with (security_invoker = true) as          -- respects RLS: users see only their own
select user_id, coalesce(sum(delta), 0)::int as balance
from public.credit_ledger
group by user_id;

-- ───────────────────────── Seed: packs ─────────────────────────
insert into public.packages (id, title, credits, price_cents, featured, sort_order) values
  ('one',   'A little magic',   1,  499, false, 1),
  ('three', 'Santa''s favorite', 3, 1199, true,  2),
  ('five',  'Workshop bundle',  5, 1799, false, 3);

-- ───────────────────────── Row-level security ─────────────────────────
alter table public.profiles       enable row level security;
alter table public.packages       enable row level security;
alter table public.orders         enable row level security;
alter table public.videos         enable row level security;
alter table public.credit_ledger  enable row level security;
alter table public.webhook_events enable row level security;   -- no policies = backend only

create policy "packages: anyone reads active"
  on public.packages for select to anon, authenticated using (active);

create policy "profiles: read own"
  on public.profiles for select to authenticated using (id = (select auth.uid()));

create policy "orders: read own"
  on public.orders for select to authenticated using (user_id = (select auth.uid()));

create policy "videos: read own"
  on public.videos for select to authenticated using (user_id = (select auth.uid()));

create policy "ledger: read own"
  on public.credit_ledger for select to authenticated using (user_id = (select auth.uid()));

-- Defence in depth: browsers can't write even if a policy is added by mistake.
revoke insert, update, delete on all tables in schema public from anon, authenticated;

-- ───────────────────────── Sign-up trigger ─────────────────────────
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Backend functions ─────────────────────────

-- Spend 1 credit and create the video row, atomically. Raises 'insufficient_credits'.
create function public.start_video(
  p_user_id uuid, p_child_name text, p_behaviour public.behaviour, p_script text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_balance int;
  v_video_id uuid;
begin
  -- serialise per user so two clicks can't spend the same credit
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select coalesce(sum(delta), 0) into v_balance
  from public.credit_ledger where user_id = p_user_id;

  if v_balance < 1 then
    raise exception 'insufficient_credits';
  end if;

  insert into public.videos (user_id, child_name, behaviour, script)
  values (p_user_id, p_child_name, p_behaviour, p_script)
  returning id into v_video_id;

  insert into public.credit_ledger (user_id, delta, reason, video_id)
  values (p_user_id, -1, 'video', v_video_id);

  return v_video_id;
end;
$$;

-- Mark a video failed and give the credit back (once only).
create function public.fail_video(p_video_id uuid, p_error text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  update public.videos
     set status = 'failed', error = p_error, completed_at = now()
   where id = p_video_id
  returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'video_not_found';
  end if;

  insert into public.credit_ledger (user_id, delta, reason, video_id, note)
  values (v_user_id, 1, 'refund', p_video_id, 'automatic refund: generation failed')
  on conflict (video_id) where reason = 'refund' do nothing;
end;
$$;

-- Called by the payment webhook. Returns true if credits were granted,
-- false if this order was already processed (safe to call twice).
create function public.grant_purchase(
  p_user_id uuid, p_package_id text, p_provider text, p_provider_order_id text,
  p_amount_cents int, p_currency text default 'usd'
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_credits int;
  v_order_id uuid;
begin
  select credits into v_credits from public.packages where id = p_package_id;
  if v_credits is null then
    raise exception 'unknown_package %', p_package_id;
  end if;

  insert into public.orders (user_id, package_id, provider, provider_order_id, amount_cents, currency, credits)
  values (p_user_id, p_package_id, p_provider, p_provider_order_id, p_amount_cents, p_currency, v_credits)
  on conflict (provider, provider_order_id) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    return false;   -- duplicate webhook
  end if;

  insert into public.credit_ledger (user_id, delta, reason, order_id)
  values (p_user_id, v_credits, 'purchase', v_order_id);

  return true;
end;
$$;

-- Only the backend (service_role) may call these.
revoke execute on function public.start_video(uuid, text, public.behaviour, text)            from public, anon, authenticated;
revoke execute on function public.fail_video(uuid, text)                                      from public, anon, authenticated;
revoke execute on function public.grant_purchase(uuid, text, text, text, int, text)           from public, anon, authenticated;
grant  execute on function public.start_video(uuid, text, public.behaviour, text)            to service_role;
grant  execute on function public.fail_video(uuid, text)                                      to service_role;
grant  execute on function public.grant_purchase(uuid, text, text, text, int, text)           to service_role;

-- ───────────────────────── Storage ─────────────────────────
-- Private bucket for finished videos. No user policies: the backend creates
-- short-lived signed URLs with the service_role key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 104857600, array['video/mp4'])
on conflict (id) do nothing;
