-- Migrasi Fitur Prioritas Tinggi Cetak Rapor & Log Aktivitas
-- Aman dijalankan berulang (idempoten).

-- 1. Keputusan kenaikan kelas / kelulusan (Semester Genap) pada smf_rapor_catatan
alter table public.smf_rapor_catatan
  add column if not exists keputusan_naik text not null default '';

-- 2. Tabel Status Kesiapan & Pengesahan Rapor per Kelas (Sign-off Wali & Panitia)
create table if not exists public.smf_rapor_status_kelas (
  kelas text primary key references public.smf_kelas(nama) on update cascade on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'siap_cetak', 'sudah_dicetak')),
  disahkan_oleh uuid references public.smf_profiles(id) on delete set null,
  disahkan_oleh_nama text not null default '',
  disahkan_pada timestamptz,
  dicetak_oleh uuid references public.smf_profiles(id) on delete set null,
  dicetak_oleh_nama text not null default '',
  dicetak_pada timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.smf_rapor_status_kelas enable row level security;

drop policy if exists "Service role full access smf_rapor_status_kelas" on public.smf_rapor_status_kelas;
create policy "Service role full access smf_rapor_status_kelas"
  on public.smf_rapor_status_kelas for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- 3. Tabel Log Aktivitas / Riwayat Perubahan Nilai & Rapor
create table if not exists public.smf_activity_logs (
  id uuid primary key default gen_random_uuid(),
  kategori text not null check (kategori in ('nilai', 'rapor_status', 'identitas', 'pengaturan')),
  aksi text not null,
  pelaku_id uuid references public.smf_profiles(id) on delete set null,
  pelaku_nama text not null,
  pelaku_role text not null default '',
  kelas text not null default '',
  siswa_id uuid references public.smf_siswa(id) on delete set null,
  siswa_nama text not null default '',
  mapel_id uuid references public.smf_mapel(id) on delete set null,
  mapel_nama text not null default '',
  ringkasan text not null,
  detail jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now()
);

create index if not exists idx_smf_activity_logs_dibuat_pada
  on public.smf_activity_logs (dibuat_pada desc);

create index if not exists idx_smf_activity_logs_kategori
  on public.smf_activity_logs (kategori, dibuat_pada desc);

create index if not exists idx_smf_activity_logs_kelas
  on public.smf_activity_logs (kelas, dibuat_pada desc);

alter table public.smf_activity_logs enable row level security;

drop policy if exists "Service role full access smf_activity_logs" on public.smf_activity_logs;
create policy "Service role full access smf_activity_logs"
  on public.smf_activity_logs for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
