-- Migrasi: Kolom Terpisah Nilai Remidi (Mentok KKM)
-- Jalankan di Supabase SQL Editor

alter table public.smf_nilai
  add column if not exists nilai_remidi integer check (nilai_remidi is null or (nilai_remidi >= 0 and nilai_remidi <= 100));
