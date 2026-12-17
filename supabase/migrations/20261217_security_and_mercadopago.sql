-- ============================================================
-- Aposento Alto — Segurança (Auth + RLS) & Doações Mercado Pago
-- Execute no SQL Editor do projeto Supabase (usecyyevfegavaxughbk)
-- ============================================================

-- 1. Lista de administradores autorizados a ler o Painel Interno
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "admin_users_self_read" on public.admin_users;
create policy "admin_users_self_read"
  on public.admin_users for select
  to authenticated
  using (auth.uid() = user_id);

-- Helper para verificar se o usuário autenticado é admin
create or replace function public.is_aposento_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

-- 2. Tabela de doações voluntárias via Mercado Pago (Semeadores)
create table if not exists public.doacoes_semeadores (
  id uuid primary key default gen_random_uuid(),
  mp_payment_id text not null unique,
  session_id text,
  amount numeric(10, 2) not null check (amount >= 1.00),
  status text not null default 'pending',
  donor_name text,
  donor_email text,
  donor_message text,
  visitor_id text,
  source text default 'direto',
  campaign text default 'nenhuma',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_doacoes_status on public.doacoes_semeadores(status);
create index if not exists idx_doacoes_created_at on public.doacoes_semeadores(created_at desc);

alter table public.doacoes_semeadores enable row level security;

drop policy if exists "doacoes_admin_select" on public.doacoes_semeadores;
create policy "doacoes_admin_select"
  on public.doacoes_semeadores for select
  to authenticated
  using (public.is_aposento_admin());

-- (Inserts/updates vêm apenas das Edge Functions com service_role, que ignora RLS)

-- 3. Proteger leitura de eventos_analytics e newsletter_leads
--    Mantém INSERT público (anon) para rastreio orgânico e captura de e-mails.
alter table if exists public.eventos_analytics enable row level security;
alter table if exists public.newsletter_leads enable row level security;

-- Remove policies antigas de leitura pública se existirem
drop policy if exists "Enable read access for all users" on public.eventos_analytics;
drop policy if exists "eventos_public_select" on public.eventos_analytics;
drop policy if exists "eventos_admin_select" on public.eventos_analytics;
drop policy if exists "eventos_public_insert" on public.eventos_analytics;

create policy "eventos_public_insert"
  on public.eventos_analytics for insert
  to anon, authenticated
  with check (char_length(coalesce(event_name, '')) between 1 and 80);

create policy "eventos_admin_select"
  on public.eventos_analytics for select
  to authenticated
  using (public.is_aposento_admin());

drop policy if exists "Enable read access for all users" on public.newsletter_leads;
drop policy if exists "newsletter_public_select" on public.newsletter_leads;
drop policy if exists "newsletter_admin_select" on public.newsletter_leads;
drop policy if exists "newsletter_public_insert" on public.newsletter_leads;

create policy "newsletter_public_insert"
  on public.newsletter_leads for insert
  to anon, authenticated
  with check (position('@' in coalesce(email, '')) > 1 and char_length(email) <= 160);

create policy "newsletter_admin_select"
  on public.newsletter_leads for select
  to authenticated
  using (public.is_aposento_admin());

-- ============================================================
-- IMPORTANTE: Depois de criar seu usuário em Authentication -> Users,
-- rode o comando abaixo substituindo pelo SEU e-mail:
--
-- insert into public.admin_users (user_id, email)
-- select id, email from auth.users where email = 'SEU-EMAIL@DOMINIO.COM'
-- on conflict (user_id) do nothing;
-- ============================================================
