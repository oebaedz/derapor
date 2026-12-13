-- Tambah kolom kelompok pada smf_mapel untuk membedakan Mapel Umum/Wajib vs Muatan Lokal (Mulok)
alter table public.smf_mapel
  add column if not exists kelompok text not null default 'umum';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'smf_mapel_kelompok_check'
      and conrelid = 'public.smf_mapel'::regclass
  ) then
    alter table public.smf_mapel
      add constraint smf_mapel_kelompok_check check (kelompok in ('umum', 'mulok'));
  end if;
end $$;
