-- Migrasi Tambahan: Mode Katrol Khusus Siswa Non-Remidi (Saklar Global & Override per Kelas x Mapel)
-- Aman dijalankan ulang (idempotent).

alter table public.smf_pengaturan
  add column if not exists katrol_hanya_non_remidi boolean not null default false;

alter table public.smf_katrol_nilai
  add column if not exists mode_non_remidi text not null default 'default';
