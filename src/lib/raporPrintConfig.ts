export type RaporPrintFontKey =
  | 'dm_sans'
  | 'arial'
  | 'tahoma'
  | 'calibri'
  | 'times';

export type RaporHeadingFontKey = 'same' | 'plus_jakarta';
export type LegerSortMode = 'nis' | 'rank';
export type LabelMapPresetKey = 'standar_8' | 'kecil_12' | 'besar_6' | 'custom';

export interface LegerPrintConfig {
  sort_by: LegerSortMode;
  show_nis: boolean;
  show_absensi: boolean;
  show_summary_rows: boolean;
  font_pt: number;
}

export interface LabelMapPrintConfig {
  preset: LabelMapPresetKey;
  cols: number;
  width_mm: number;
  height_mm: number;
  gap_mm: number;
  font_pt: number;
  show_header: boolean;
  show_nis_nisn: boolean;
  show_kelas: boolean;
  show_wali: boolean;
  show_ta: boolean;
  show_ortu: boolean;
  show_no_urut: boolean;
}

export interface TandaTerimaPrintConfig {
  show_nama_ortu: boolean;
}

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
  leger?: LegerPrintConfig;
  label_map?: LabelMapPrintConfig;
  tanda_terima?: TandaTerimaPrintConfig;
}

export const DEFAULT_LEGER_PRINT_CONFIG: LegerPrintConfig = {
  sort_by: 'nis',
  show_nis: true,
  show_absensi: true,
  show_summary_rows: true,
  font_pt: 8.5,
};

export const DEFAULT_LABEL_MAP_PRINT_CONFIG: LabelMapPrintConfig = {
  preset: 'standar_8',
  cols: 2,
  width_mm: 90,
  height_mm: 60,
  gap_mm: 4,
  font_pt: 9,
  show_header: true,
  show_nis_nisn: true,
  show_kelas: true,
  show_wali: true,
  show_ta: true,
  show_ortu: false,
  show_no_urut: false,
};

export const LABEL_MAP_PRESETS: Array<{
  id: Exclude<LabelMapPresetKey, 'custom'>;
  label: string;
  desc: string;
  patch: Pick<LabelMapPrintConfig, 'preset' | 'cols' | 'width_mm' | 'height_mm' | 'gap_mm' | 'font_pt'>;
}> = [
  {
    id: 'standar_8',
    label: 'Standar (8/A4)',
    desc: '90 × 60 mm, 2 kolom',
    patch: {preset: 'standar_8', cols: 2, width_mm: 90, height_mm: 60, gap_mm: 4, font_pt: 9},
  },
  {
    id: 'kecil_12',
    label: 'Kecil (12/A4)',
    desc: '90 × 41 mm, 2 kolom',
    patch: {preset: 'kecil_12', cols: 2, width_mm: 90, height_mm: 41, gap_mm: 3, font_pt: 7.5},
  },
  {
    id: 'besar_6',
    label: 'Besar (6/A4)',
    desc: '90 × 82 mm, 2 kolom',
    patch: {preset: 'besar_6', cols: 2, width_mm: 90, height_mm: 82, gap_mm: 5, font_pt: 10},
  },
];

export const DEFAULT_TANDA_TERIMA_PRINT_CONFIG: TandaTerimaPrintConfig = {
  show_nama_ortu: false,
};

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
  leger: {...DEFAULT_LEGER_PRINT_CONFIG},
  label_map: {...DEFAULT_LABEL_MAP_PRINT_CONFIG},
  tanda_terima: {...DEFAULT_TANDA_TERIMA_PRINT_CONFIG},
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

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

export function normalizeLegerPrintConfig(raw: unknown): LegerPrintConfig {
  const obj = asRecord(raw);
  if (!obj) return {...DEFAULT_LEGER_PRINT_CONFIG};
  return {
    sort_by: obj.sort_by === 'rank' ? 'rank' : 'nis',
    show_nis:
      typeof obj.show_nis === 'boolean' ? obj.show_nis : DEFAULT_LEGER_PRINT_CONFIG.show_nis,
    show_absensi:
      typeof obj.show_absensi === 'boolean'
        ? obj.show_absensi
        : DEFAULT_LEGER_PRINT_CONFIG.show_absensi,
    show_summary_rows:
      typeof obj.show_summary_rows === 'boolean'
        ? obj.show_summary_rows
        : DEFAULT_LEGER_PRINT_CONFIG.show_summary_rows,
    font_pt: clampNum(obj.font_pt, 6.5, 10.5, DEFAULT_LEGER_PRINT_CONFIG.font_pt),
  };
}

export function normalizeLabelMapPrintConfig(raw: unknown): LabelMapPrintConfig {
  const obj = asRecord(raw);
  if (!obj) return {...DEFAULT_LABEL_MAP_PRINT_CONFIG};
  const presetRaw = String(obj.preset || '').trim();
  const preset: LabelMapPresetKey =
    presetRaw === 'standar_8' ||
    presetRaw === 'kecil_12' ||
    presetRaw === 'besar_6' ||
    presetRaw === 'custom'
      ? presetRaw
      : DEFAULT_LABEL_MAP_PRINT_CONFIG.preset;
  const cols = Math.round(clampNum(obj.cols, 1, 3, DEFAULT_LABEL_MAP_PRINT_CONFIG.cols));
  return {
    preset,
    cols,
    width_mm: clampNum(obj.width_mm, 50, 190, DEFAULT_LABEL_MAP_PRINT_CONFIG.width_mm),
    height_mm: clampNum(obj.height_mm, 30, 130, DEFAULT_LABEL_MAP_PRINT_CONFIG.height_mm),
    gap_mm: clampNum(obj.gap_mm, 1.5, 12, DEFAULT_LABEL_MAP_PRINT_CONFIG.gap_mm),
    font_pt: clampNum(obj.font_pt, 6.5, 13, DEFAULT_LABEL_MAP_PRINT_CONFIG.font_pt),
    show_header:
      typeof obj.show_header === 'boolean'
        ? obj.show_header
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_header,
    show_nis_nisn:
      typeof obj.show_nis_nisn === 'boolean'
        ? obj.show_nis_nisn
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_nis_nisn,
    show_kelas:
      typeof obj.show_kelas === 'boolean'
        ? obj.show_kelas
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_kelas,
    show_wali:
      typeof obj.show_wali === 'boolean'
        ? obj.show_wali
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_wali,
    show_ta:
      typeof obj.show_ta === 'boolean' ? obj.show_ta : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_ta,
    show_ortu:
      typeof obj.show_ortu === 'boolean'
        ? obj.show_ortu
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_ortu,
    show_no_urut:
      typeof obj.show_no_urut === 'boolean'
        ? obj.show_no_urut
        : DEFAULT_LABEL_MAP_PRINT_CONFIG.show_no_urut,
  };
}

export function normalizeTandaTerimaPrintConfig(raw: unknown): TandaTerimaPrintConfig {
  const obj = asRecord(raw);
  if (!obj) return {...DEFAULT_TANDA_TERIMA_PRINT_CONFIG};
  return {
    show_nama_ortu:
      typeof obj.show_nama_ortu === 'boolean'
        ? obj.show_nama_ortu
        : DEFAULT_TANDA_TERIMA_PRINT_CONFIG.show_nama_ortu,
  };
}

export function computeLabelMapPerPage(cfg: Pick<LabelMapPrintConfig, 'cols' | 'height_mm' | 'gap_mm'>): number {
  // Printable A4 Portrait inner height (~277mm) minus header bar (~15mm) = ~262mm
  const rows = Math.max(1, Math.floor((262 + cfg.gap_mm) / (cfg.height_mm + cfg.gap_mm)));
  return Math.max(1, Math.max(1, Math.min(3, Math.round(cfg.cols))) * rows);
}

export function normalizeRaporPrintConfig(raw: unknown): RaporPrintConfig {
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      obj = asRecord(parsed);
    } catch {
      obj = null;
    }
  } else {
    obj = asRecord(raw);
  }
  if (!obj) {
    return {
      ...DEFAULT_RAPOR_PRINT_CONFIG,
      leger: {...DEFAULT_LEGER_PRINT_CONFIG},
      label_map: {...DEFAULT_LABEL_MAP_PRINT_CONFIG},
      tanda_terima: {...DEFAULT_TANDA_TERIMA_PRINT_CONFIG},
    };
  }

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
    leger: normalizeLegerPrintConfig(obj.leger),
    label_map: normalizeLabelMapPrintConfig(obj.label_map),
    tanda_terima: normalizeTandaTerimaPrintConfig(obj.tanda_terima),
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
