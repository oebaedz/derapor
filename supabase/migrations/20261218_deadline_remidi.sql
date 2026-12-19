-- Tambah kolom pengingat deadline remidi (soft deadline, penutupan tetap manual via saklar input_remidi_dibuka)
alter table public.smf_pengaturan
  add column if not exists deadline_remidi text not null default '';
