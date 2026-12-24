-- Pengaturan tampilan cetak rapor A4 (font, ukuran, margin, jarak, opsi huruf)
-- Idempoten: aman dijalankan ulang di Supabase SQL Editor.

alter table public.smf_pengaturan
  add column if not exists rapor_print_config jsonb not null default
    '{"font_family":"dm_sans","heading_font_family":"plus_jakarta","table_font_pt":9,"heading_font_pt":10,"identity_font_pt":9.5,"footer_font_pt":8,"line_height":1.35,"margin_top_mm":10,"margin_x_mm":12,"margin_bottom_mm":16,"cell_padding_y_mm":1.5,"ttd_space_mm":18,"tanggapan_height_mm":22,"nama_ortu_uppercase":true,"nama_wali_uppercase":false,"show_footer":true,"table_header_bg":true}'::jsonb;
