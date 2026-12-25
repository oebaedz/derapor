-- Aktif/nonaktif Program Unggulan (Utama: Kitab Kuning/Tahfizh & KANVAS) serta Ekstrakurikuler per rombel/kelas (kebutuhan sekolah cabang)
-- Idempoten: aman dijalankan berulang kali di Supabase SQL Editor.

alter table public.smf_kelas
  add column if not exists program_aktif boolean not null default true;

alter table public.smf_kelas
  add column if not exists program_utama_aktif boolean not null default true;

alter table public.smf_kelas
  add column if not exists program_kanvas_aktif boolean not null default true;

alter table public.smf_kelas
  add column if not exists ekskul_aktif boolean not null default true;
