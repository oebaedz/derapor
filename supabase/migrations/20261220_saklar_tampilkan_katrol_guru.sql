-- Saklar tampilkan nilai akhir setelah katrol di menu Input Nilai Guru
alter table public.smf_pengaturan
  add column if not exists tampilkan_katrol_guru boolean not null default false;
