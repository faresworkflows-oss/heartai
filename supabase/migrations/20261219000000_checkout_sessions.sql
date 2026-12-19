-- Pending Square checkouts: links a Square order to the HeartAI user and credit pack,
-- so the payment webhook knows whom to credit. Backend-only (service_role).

create table public.checkout_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  package_id        text not null references public.packages (id),
  provider          text not null default 'square',
  provider_order_id text not null,                    -- Square order id from the payment link
  payment_link_id   text,
  amount_cents      int  not null check (amount_cents >= 0),
  currency          text not null default 'usd',
  status            text not null default 'pending' check (status in ('pending', 'paid')),
  created_at        timestamptz not null default now(),
  paid_at           timestamptz,
  unique (provider, provider_order_id)
);

create index checkout_sessions_user_idx on public.checkout_sessions (user_id, created_at desc);

alter table public.checkout_sessions enable row level security;   -- no policies = backend only
revoke all on table public.checkout_sessions from anon, authenticated;
