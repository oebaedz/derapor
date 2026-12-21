-- Konfigurasi aturan cek EYD & struktur kalimat deskripsi capaian (lokal, dapat dikustomisasi Admin)
alter table public.smf_pengaturan
  add column if not exists eyd_config jsonb;
