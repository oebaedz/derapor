-- Master Ekstrakurikuler & Pemetaan Pembina Ekskul
create table if not exists public.smf_ekskul (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  urutan integer not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.smf_pembina_ekskul (
  id uuid primary key default gen_random_uuid(),
  pembina_id uuid not null references public.smf_profiles(id) on delete cascade,
  ekskul_id uuid not null references public.smf_ekskul(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (pembina_id, ekskul_id)
);

alter table public.smf_rapor_ekskul
  add column if not exists ekskul_id uuid references public.smf_ekskul(id) on delete set null;

create index if not exists idx_smf_ekskul_aktif_urutan
  on public.smf_ekskul (aktif, urutan, nama);

create index if not exists idx_smf_pembina_ekskul_pembina
  on public.smf_pembina_ekskul (pembina_id);

create index if not exists idx_smf_pembina_ekskul_ekskul
  on public.smf_pembina_ekskul (ekskul_id);

create index if not exists idx_smf_rapor_ekskul_ekskul_id
  on public.smf_rapor_ekskul (ekskul_id);

alter table public.smf_ekskul enable row level security;
alter table public.smf_pembina_ekskul enable row level security;

drop policy if exists "Service role full access smf_ekskul" on public.smf_ekskul;
create policy "Service role full access smf_ekskul"
  on public.smf_ekskul for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "Service role full access smf_pembina_ekskul" on public.smf_pembina_ekskul;
create policy "Service role full access smf_pembina_ekskul"
  on public.smf_pembina_ekskul for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
