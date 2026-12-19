-- Tambah saklar global periode input nilai remidi
alter table public.smf_pengaturan
  add column if not exists input_remidi_dibuka boolean not null default true;
