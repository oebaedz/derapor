export type RaporPrintFontKey =
  | 'dm_sans'
  | 'arial'
  | 'tahoma'
  | 'calibri'
  | 'times';

export type RaporHeadingFontKey = 'same' | 'plus_jakarta';

export interface RaporPrintConfig {
  font_family: RaporPrintFontKey;
  heading_font_family: RaporHeadingFontKey;
  table_font_pt: number;
  heading_font_pt: number;
  identity_font_pt: number;
  footer_font_pt: number;
  line_height: number;
  margin_top_mm: number;
  margin_x_mm: number;
  margin_bottom_mm: number;
  cell_padding_y_mm: number;
  ttd_space_mm: number;
  tanggapan_height_mm: number;
  nama_ortu_uppercase: boolean;
  nama_wali_uppercase: boolean;
  show_footer: boolean;
  table_header_bg: boolean;
}

export const DEFAULT_RAPOR_PRINT_CONFIG: RaporPrintConfig = {
  font_family: 'dm_sans',
  heading_font_family: 'plus_jakarta',
  table_font_pt: 9,
  heading_font_pt: 10,
  identity_font_pt: 9.5,
  footer_font_pt: 8,
  line_height: 1.35,
  margin_top_mm: 10,
  margin_x_mm: 12,
  margin_bottom_mm: 16,
  cell_padding_y_mm: 1.5,
  ttd_space_mm: 18,
  tanggapan_height_mm: 22,
  nama_ortu_uppercase: true,
  nama_wali_uppercase: false,
  show_footer: true,
  table_header_bg: true,
};

export const RAPOR_PRINT_FONT_OPTIONS: Array<{
  key: RaporPrintFontKey;
  label: string;
  css: string;
}> = [
  {
    key: 'dm_sans',
    label: 'DM Sans (Bawaan Aplikasi)',
    css: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: 'arial',
    label: 'Arial / Helvetica (Tegas & Umum)',
    css: 'Arial, Helvetica, ui-sans-serif, sans-serif',
  },
  {
    key: 'calibri',
    label: 'Calibri / Carlito (Rapi & Padat)',
    css: 'Calibri, Carlito, Arial, sans-serif',
  },
  {
    key: 'tahoma',
    label: 'Tahoma / Verdana (Jelas di Kertas)',
    css: 'Tahoma, Verdana, Arial, sans-serif',
  },
  {
    key: 'times',
    label: 'Times New Roman (Resmi Klasik)',
    css: '"Times New Roman", Times, Georgia, serif',
  },
];

export const RAPOR_PRINT_PRESETS: Array<{
  id: string;
  label: string;
  desc: string;
  patch: Partial<RaporPrintConfig>;
}> = [
  {
    id: 'standar',
    label: 'Standar',
    desc: 'Seimbang, DM Sans 9pt',
    patch: {...DEFAULT_RAPOR_PRINT_CONFIG},
  },
  {
    id: 'hemat',
    label: 'Hemat Kertas',
    desc: 'Arial 8pt, padding rapat',
    patch: {
      font_family: 'arial',
      heading_font_family: 'same',
      table_font_pt: 8,
      heading_font_pt: 9,
      identity_font_pt: 8.5,
      footer_font_pt: 7.5,
      line_height: 1.25,
      margin_top_mm: 8,
      margin_x_mm: 10,
      margin_bottom_mm: 14,
      cell_padding_y_mm: 1,
      ttd_space_mm: 15,
      tanggapan_height_mm: 18,
    },
  },
  {
    id: 'jelas',
    label: 'Ekstra Jelas',
    desc: 'Arial 10pt, lega & mudah dibaca',
    patch: {
      font_family: 'arial',
      heading_font_family: 'same',
      table_font_pt: 10,
      heading_font_pt: 10.5,
      identity_font_pt: 10,
      footer_font_pt: 8.5,
      line_height: 1.4,
      margin_top_mm: 10,
      margin_x_mm: 12,
      margin_bottom_mm: 16,
      cell_padding_y_mm: 2,
      ttd_space_mm: 18,
      tanggapan_height_mm: 24,
    },
  },
  {
    id: 'klasik',
    label: 'Klasik Serif',
    desc: 'Times New Roman 9.5pt',
    patch: {
      font_family: 'times',
      heading_font_family: 'same',
      table_font_pt: 9.5,
      heading_font_pt: 10.5,
      identity_font_pt: 10,
      footer_font_pt: 8.5,
      line_height: 1.35,
      margin_top_mm: 10,
      margin_x_mm: 12,
      margin_bottom_mm: 16,
      cell_padding_y_mm: 1.5,
      ttd_space_mm: 18,
      tanggapan_height_mm: 22,
    },
  },
];

const VALID_FONTS = new Set<RaporPrintFontKey>([
  'dm_sans',
  'arial',
  'tahoma',
  'calibri',
  'times',
]);

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)) * 100) / 100;
}

export function normalizeRaporPrintConfig(raw: unknown): RaporPrintConfig {
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      obj = null;
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return {...DEFAULT_RAPOR_PRINT_CONFIG};

  const fontRaw = String(obj.font_family || '').trim() as RaporPrintFontKey;
  const headingRaw = String(obj.heading_font_family || '').trim();

  return {
    font_family: VALID_FONTS.has(fontRaw) ? fontRaw : DEFAULT_RAPOR_PRINT_CONFIG.font_family,
    heading_font_family: headingRaw === 'same' ? 'same' : 'plus_jakarta',
    table_font_pt: clampNum(obj.table_font_pt, 7.5, 11.5, DEFAULT_RAPOR_PRINT_CONFIG.table_font_pt),
    heading_font_pt: clampNum(
      obj.heading_font_pt,
      8.5,
      13,
      DEFAULT_RAPOR_PRINT_CONFIG.heading_font_pt
    ),
    identity_font_pt: clampNum(
      obj.identity_font_pt,
      8,
      12,
      DEFAULT_RAPOR_PRINT_CONFIG.identity_font_pt
    ),
    footer_font_pt: clampNum(
      obj.footer_font_pt,
      6.5,
      9.5,
      DEFAULT_RAPOR_PRINT_CONFIG.footer_font_pt
    ),
    line_height: clampNum(obj.line_height, 1.15, 1.65, DEFAULT_RAPOR_PRINT_CONFIG.line_height),
    margin_top_mm: clampNum(obj.margin_top_mm, 6, 22, DEFAULT_RAPOR_PRINT_CONFIG.margin_top_mm),
    margin_x_mm: clampNum(obj.margin_x_mm, 6, 22, DEFAULT_RAPOR_PRINT_CONFIG.margin_x_mm),
    margin_bottom_mm: clampNum(
      obj.margin_bottom_mm,
      10,
      26,
      DEFAULT_RAPOR_PRINT_CONFIG.margin_bottom_mm
    ),
    cell_padding_y_mm: clampNum(
      obj.cell_padding_y_mm,
      0.8,
      4,
      DEFAULT_RAPOR_PRINT_CONFIG.cell_padding_y_mm
    ),
    ttd_space_mm: clampNum(obj.ttd_space_mm, 12, 28, DEFAULT_RAPOR_PRINT_CONFIG.ttd_space_mm),
    tanggapan_height_mm: clampNum(
      obj.tanggapan_height_mm,
      12,
      40,
      DEFAULT_RAPOR_PRINT_CONFIG.tanggapan_height_mm
    ),
    nama_ortu_uppercase:
      typeof obj.nama_ortu_uppercase === 'boolean'
        ? obj.nama_ortu_uppercase
        : DEFAULT_RAPOR_PRINT_CONFIG.nama_ortu_uppercase,
    nama_wali_uppercase:
      typeof obj.nama_wali_uppercase === 'boolean'
        ? obj.nama_wali_uppercase
        : DEFAULT_RAPOR_PRINT_CONFIG.nama_wali_uppercase,
    show_footer:
      typeof obj.show_footer === 'boolean'
        ? obj.show_footer
        : DEFAULT_RAPOR_PRINT_CONFIG.show_footer,
    table_header_bg:
      typeof obj.table_header_bg === 'boolean'
        ? obj.table_header_bg
        : DEFAULT_RAPOR_PRINT_CONFIG.table_header_bg,
  };
}

export function getRaporFontCss(key: RaporPrintFontKey): string {
  return (
    RAPOR_PRINT_FONT_OPTIONS.find((o) => o.key === key)?.css ||
    RAPOR_PRINT_FONT_OPTIONS[0].css
  );
}

export function getRaporHeadingFontCss(
  headingKey: RaporHeadingFontKey,
  bodyKey: RaporPrintFontKey
): string {
  if (headingKey === 'same') return getRaporFontCss(bodyKey);
  return '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
}
