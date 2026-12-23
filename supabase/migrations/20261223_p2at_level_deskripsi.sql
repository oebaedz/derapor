-- Migrasi Deskripsi P2AT Berbasis Level Progres (terpisah dari kelas_program)
-- Idempoten: aman dijalankan ulang di Supabase SQL Editor.

create table if not exists public.smf_program_level_deskripsi (
  id uuid primary key default gen_random_uuid(),
  kelas_program text not null,
  level text not null,
  deskripsi_mentah text not null,
  urutan integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kelas_program, level)
);

create index if not exists idx_smf_program_level_deskripsi_kelas
  on public.smf_program_level_deskripsi (kelas_program, urutan, level);

alter table public.smf_program_level_deskripsi enable row level security;

drop policy if exists "Service role full access smf_program_level_deskripsi"
  on public.smf_program_level_deskripsi;
create policy "Service role full access smf_program_level_deskripsi"
  on public.smf_program_level_deskripsi for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

alter table public.smf_rapor_program
  add column if not exists level_program text not null default '';

alter table public.smf_pengaturan
  add column if not exists template_deskripsi_p2at jsonb not null default
    '{"Sangat Baik":"Murid menunjukkan penguasaan yang sangat baik dalam {deskripsi}.","Baik":"Murid menunjukkan penguasaan yang baik dalam {deskripsi}.","Cukup":"Murid mulai mampu {deskripsi}, dan perlu penguatan lebih lanjut."}'::jsonb;
