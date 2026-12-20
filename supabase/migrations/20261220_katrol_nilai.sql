-- Pengaturan Katrol / Up Nilai Kolektif per Kelas x Mapel (Khusus Admin)
create table if not exists public.smf_katrol_nilai (
  id uuid primary key default gen_random_uuid(),
  kelas text not null,
  mapel_id uuid not null references public.smf_mapel(id) on delete cascade,
  poin_tambah integer not null default 0 check (poin_tambah >= 0 and poin_tambah <= 100),
  batas_atas integer not null default 100 check (batas_atas >= 1 and batas_atas <= 100),
  diubah_oleh uuid references public.smf_profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (kelas, mapel_id)
);

create index if not exists idx_smf_katrol_nilai_kelas_mapel
  on public.smf_katrol_nilai (kelas, mapel_id);

alter table public.smf_katrol_nilai enable row level security;

drop policy if exists "Service role full access smf_katrol_nilai" on public.smf_katrol_nilai;
create policy "Service role full access smf_katrol_nilai"
  on public.smf_katrol_nilai for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
