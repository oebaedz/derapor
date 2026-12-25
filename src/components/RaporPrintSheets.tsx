import {Fragment, useMemo} from 'react';
import {formatTanggalIndo} from '../lib/dateFormat';
import {
  computeLabelMapPerPage,
  DEFAULT_LABEL_MAP_PRINT_CONFIG,
  DEFAULT_LEGER_PRINT_CONFIG,
  DEFAULT_TANDA_TERIMA_PRINT_CONFIG,
  getRaporFontCss,
  getRaporHeadingFontCss,
  normalizeRaporPrintConfig,
  type RaporPrintConfig,
} from '../lib/raporPrintConfig';
import type {
  MapelItem,
  RaporCatatanItem,
  RaporCetakDataResponse,
  RaporCetakNilaiItem,
  RaporEkskulItem,
  RaporKelasResponse,
  RaporProfilLulusanItem,
  RaporProgramItem,
  SiswaIdentitas,
} from '../types';

export interface RaporPrintSections {
  cover: boolean;
  identitas: boolean;
  rapor: boolean;
}

export type RaporDocMode = 'rapor' | 'leger' | 'label_map' | 'tanda_terima';

interface DimensiMetaItem {
  kode: number;
  nama: string;
}

interface Props {
  students: SiswaIdentitas[];
  raporData: RaporKelasResponse;
  cetakData: RaporCetakDataResponse;
  dimensiMeta: DimensiMetaItem[];
  sections: RaporPrintSections;
  docMode?: RaporDocMode;
  printConfig?: RaporPrintConfig;
}

function inferFase(kelas: string): string {
  const k = kelas.trim().toUpperCase();
  if (/^[789]/.test(k) || /^(VII|VIII|IX)\b/.test(k)) return 'D';
  if (/^[1-6]/.test(k)) return Number(k[0]) <= 2 ? 'A' : Number(k[0]) <= 4 ? 'B' : 'C';
  if (/^1[0-2]/.test(k) || /^(X|XI|XII)\b/.test(k)) return k.startsWith('10') || k === 'X' ? 'E' : 'F';
  return 'D';
}

function formatTtl(tempat?: string, tanggal?: string): string {
  const t = (tempat || '').trim();
  const d = formatTanggalIndo(tanggal);
  if (t && d) return `${t}, ${d}`;
  return t || d || '-';
}

function stripLeadingSmp(schoolName: string): string {
  const trimmed = (schoolName || '').trim();
  const stripped = trimmed.replace(/^(?:SMP|S\.M\.P\.?)\s+/i, '').trim();
  return stripped || trimmed;
}

function hasValidNip(nip?: string): boolean {
  const trimmed = (nip || '').trim();
  return Boolean(trimmed && trimmed !== '-');
}

function getNamaOrangTuaWali(s: SiswaIdentitas): string {
  const clean = (v?: string) => {
    const trimmed = (v || '').trim();
    if (!trimmed || /^[-–—.]+$/.test(trimmed)) return '';
    return trimmed;
  };
  return clean(s.nama_ayah) || clean(s.nama_ibu);
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function escapeCssString(value: string): string {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f<>\\]/g, ' ')
    .replace(/"/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function compareNisAsc(a: SiswaIdentitas, b: SiswaIdentitas): number {
  const na = (a.nis || '').trim();
  const nb = (b.nis || '').trim();
  if (na && !nb) return -1;
  if (!na && nb) return 1;
  if (na && nb) {
    const cmp = na.localeCompare(nb, 'id', {numeric: true, sensitivity: 'base'});
    if (cmp !== 0) return cmp;
  }
  return (a.nama || '').localeCompare(b.nama || '', 'id', {sensitivity: 'base'});
}

function formatDecimalId(val: number | null, digits = 2): string {
  if (val === null || !Number.isFinite(val)) return '-';
  return val.toFixed(digits).replace('.', ',');
}

function shortMapelLabel(mapel: MapelItem): string {
  const raw = (mapel.nama || '').trim();
  const lower = raw.toLowerCase();
  if (lower.includes('pendidikan agama')) return 'PAI';
  if (lower.includes('pendidikan pancasila') || lower === 'ppkn' || lower === 'pkn') return 'PPKn';
  if (lower.includes('bahasa indonesia')) return 'B. Ind';
  if (lower.includes('bahasa inggris')) return 'B. Ing';
  if (lower.includes('bahasa arab')) return 'B. Arab';
  if (lower.includes('bahasa jawa')) return 'B. Jawa';
  if (lower.includes('bahasa madura')) return 'B. Mdr';
  if (lower.includes('ilmu pengetahuan alam') || lower === 'ipa') return 'IPA';
  if (lower.includes('ilmu pengetahuan sosial') || lower === 'ips') return 'IPS';
  if (lower.includes('matematika')) return 'MTK';
  if (lower.includes('informatika')) return 'Inf';
  if (lower.includes('pendidikan jasmani') || lower.includes('penjas') || lower === 'pjok') {
    return 'PJOK';
  }
  if (lower.includes('seni budaya')) return 'Seni';
  if (lower.includes('seni rupa')) return 'S. Rupa';
  if (lower.includes('seni musik')) return 'S. Musik';
  if (lower.includes('prakarya')) return 'Prak';
  return raw;
}

function isP2atMapel(m: MapelItem, excludedId: string | null): boolean {
  if (excludedId && m.id === excludedId) return true;
  return (m.nama || '').trim().toUpperCase() === 'P2AT';
}

export function RaporPrintSheets({
  students,
  raporData,
  cetakData,
  dimensiMeta,
  sections,
  docMode = 'rapor',
  printConfig: printConfigProp,
}: Props) {
  const {pengaturan, kelas} = raporData;
  const printConfig = useMemo(
    () => normalizeRaporPrintConfig(printConfigProp ?? pengaturan.rapor_print_config),
    [printConfigProp, pengaturan.rapor_print_config]
  );
  const bodyFontCss = useMemo(() => getRaporFontCss(printConfig.font_family), [printConfig.font_family]);
  const headingFontCss = useMemo(
    () => getRaporHeadingFontCss(printConfig.heading_font_family, printConfig.font_family),
    [printConfig.heading_font_family, printConfig.font_family]
  );
  const kotaTtd = (pengaturan.kota_ttd || 'Kraksaan').trim();
  const tanggalRapor = formatTanggalIndo(pengaturan.tanggal_rapor) || pengaturan.tanggal_rapor || '-';
  const namaKepsek = (pengaturan.nama_kepsek || '').trim() || '........................................';
  const nipKepsek = (pengaturan.nip_kepsek || '').trim();
  const namaWali = (cetakData.wali_kelas?.nama || '').trim() || '........................................';
  const nipWali = (cetakData.wali_kelas?.nip || '').trim();
  const fase = inferFase(kelas);
  const semester = pengaturan.semester || 'Ganjil';
  const tahunAjaran = pengaturan.tahun_ajaran || '2026/2027';
  const coverSchoolName = stripLeadingSmp(pengaturan.nama_sekolah);

  const academicMapels = useMemo(() => {
    if (!cetakData.excluded_konversi_mapel_id) return cetakData.mapel_list;
    return cetakData.mapel_list.filter((m) => m.id !== cetakData.excluded_konversi_mapel_id);
  }, [cetakData.mapel_list, cetakData.excluded_konversi_mapel_id]);

  const {umumMapels, mulokMapels} = useMemo(() => {
    const umum = academicMapels.filter((m) => m.kelompok !== 'mulok');
    const mulok = academicMapels.filter((m) => m.kelompok === 'mulok');
    return {umumMapels: umum, mulokMapels: mulok};
  }, [academicMapels]);

  const nilaiMap = useMemo(() => {
    const map = new Map<string, RaporCetakNilaiItem>();
    for (const n of cetakData.nilai) {
      map.set(`${n.siswa_id}|${n.mapel_id}`, n);
    }
    return map;
  }, [cetakData.nilai]);

  const capaianMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cetakData.capaian_mapel) {
      map.set(`${c.siswa_id}|${c.mapel_id}`, (c.deskripsi_capaian || '').trim());
    }
    return map;
  }, [cetakData.capaian_mapel]);

  const profilMap = useMemo(() => {
    const map = new Map<string, Map<number, RaporProfilLulusanItem>>();
    for (const p of raporData.profil_lulusan) {
      let inner = map.get(p.siswa_id);
      if (!inner) {
        inner = new Map<number, RaporProfilLulusanItem>();
        map.set(p.siswa_id, inner);
      }
      inner.set(p.dimensi_kode, p);
    }
    return map;
  }, [raporData.profil_lulusan]);

  const programMap = useMemo(() => {
    const map = new Map<string, {utama?: RaporProgramItem; kanvas?: RaporProgramItem}>();
    for (const p of raporData.program_unggulan) {
      const curr = map.get(p.siswa_id) || {};
      if (p.kategori === 'utama') curr.utama = p;
      if (p.kategori === 'kanvas') curr.kanvas = p;
      map.set(p.siswa_id, curr);
    }
    return map;
  }, [raporData.program_unggulan]);

  const ekskulMap = useMemo(() => {
    const map = new Map<string, RaporEkskulItem[]>();
    for (const e of raporData.ekskul) {
      const list = map.get(e.siswa_id) || [];
      list.push(e);
      map.set(e.siswa_id, list);
    }
    for (const [k, list] of map.entries()) {
      map.set(
        k,
        [...list].sort((a, b) => a.urutan - b.urutan)
      );
    }
    return map;
  }, [raporData.ekskul]);

  const catatanMap = useMemo(() => {
    const map = new Map<string, RaporCatatanItem>();
    for (const c of raporData.catatan) {
      map.set(c.siswa_id, c);
    }
    return map;
  }, [raporData.catatan]);

  const legerComputed = useMemo(() => {
    if (docMode !== 'leger') return null;
    const legerCfg = printConfig.leger ?? DEFAULT_LEGER_PRINT_CONFIG;
    const mapels = cetakData.mapel_list.filter(
      (m) => !isP2atMapel(m, cetakData.excluded_konversi_mapel_id)
    );

    const rows = students.map((s) => {
      let sum = 0;
      let count = 0;
      const values = mapels.map((m) => {
        const entry = nilaiMap.get(`${s.id}|${m.id}`);
        const val = typeof entry?.nilai_akhir === 'number' && Number.isFinite(entry.nilai_akhir)
          ? entry.nilai_akhir
          : null;
        if (val !== null) {
          sum += val;
          count += 1;
        }
        return {
          mapelId: m.id,
          val,
          belowKkm: val !== null && val < m.kkm,
        };
      });
      const avg = count > 0 ? sum / count : null;
      const cat = catatanMap.get(s.id);
      return {
        siswa: s,
        values,
        jumlah: count > 0 ? sum : null,
        rataRata: avg,
        rankKey: avg !== null ? Math.round(avg * 100) : null,
        rank: null as number | null,
        sakit: cat?.sakit ?? 0,
        izin: cat?.izin ?? 0,
        alpha: cat?.tanpa_keterangan ?? 0,
      };
    });

    // Competition ranking (1, 2, 2, 4) by Rata-rata descending (2-decimal precision)
    const rankedPool = rows
      .filter((r) => r.rankKey !== null)
      .sort((a, b) => (b.rankKey ?? 0) - (a.rankKey ?? 0));
    rankedPool.forEach((row, idx) => {
      if (idx === 0) {
        row.rank = 1;
      } else if (row.rankKey === rankedPool[idx - 1].rankKey) {
        row.rank = rankedPool[idx - 1].rank;
      } else {
        row.rank = idx + 1;
      }
    });

    const sortedRows = [...rows].sort((a, b) => {
      if (legerCfg.sort_by === 'rank') {
        const ra = a.rank ?? Number.MAX_SAFE_INTEGER;
        const rb = b.rank ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
      }
      return compareNisAsc(a.siswa, b.siswa);
    });

    const stats = mapels.map((m, idx) => {
      const vals = rows
        .map((r) => r.values[idx]?.val)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      if (vals.length === 0) return {avg: null, max: null, min: null};
      const total = vals.reduce((acc, v) => acc + v, 0);
      return {
        avg: total / vals.length,
        max: Math.max(...vals),
        min: Math.min(...vals),
      };
    });

    const jumlahVals = rows
      .map((r) => r.jumlah)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const avgVals = rows
      .map((r) => r.rataRata)
      .filter((v): v is number => v !== null && Number.isFinite(v));

    return {
      mapels,
      rows: sortedRows,
      stats,
      jumlahStat:
        jumlahVals.length > 0
          ? {
              avg: jumlahVals.reduce((a, b) => a + b, 0) / jumlahVals.length,
              max: Math.max(...jumlahVals),
              min: Math.min(...jumlahVals),
            }
          : {avg: null, max: null, min: null},
      avgStat:
        avgVals.length > 0
          ? {
              avg: avgVals.reduce((a, b) => a + b, 0) / avgVals.length,
              max: Math.max(...avgVals),
              min: Math.min(...avgVals),
            }
          : {avg: null, max: null, min: null},
    };
  }, [docMode, printConfig.leger, cetakData.mapel_list, cetakData.excluded_konversi_mapel_id, students, nilaiMap, catatanMap]);

  const raporNamedPageCss = useMemo(() => {
    if (docMode !== 'rapor') return '';
    const scopeCss = `
.rapor-print-scope {
  font-family: ${bodyFontCss};
}
.rapor-print-scope .font-display {
  font-family: ${headingFontCss};
}
.rapor-print-scope .rp-sheet {
  padding: ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm;
}
.rapor-print-scope .rp-sheet-rapor {
  font-size: ${printConfig.table_font_pt}pt;
  line-height: ${printConfig.line_height};
}
.rapor-print-scope .rp-section-title {
  font-family: ${headingFontCss};
  font-size: ${printConfig.heading_font_pt}pt;
}
.rapor-print-scope .rp-table {
  font-size: ${printConfig.table_font_pt}pt;
  line-height: ${printConfig.line_height};
}
.rapor-print-scope .rp-table th,
.rapor-print-scope .rp-table td {
  padding-top: ${printConfig.cell_padding_y_mm}mm;
  padding-bottom: ${printConfig.cell_padding_y_mm}mm;
}
.rapor-print-scope .rp-table tr.bg-neutral-100,
.rapor-print-scope .rp-table tr.bg-neutral-50 {
  background-color: ${printConfig.table_header_bg ? '#f5f5f5' : 'transparent'};
}
.rapor-print-scope .rp-identity {
  font-size: ${printConfig.identity_font_pt}pt;
  line-height: ${printConfig.line_height};
}
.rapor-print-scope .rp-ttd-space {
  height: ${printConfig.ttd_space_mm}mm;
}
.rapor-print-scope .rp-tanggapan-box {
  min-height: ${printConfig.tanggapan_height_mm}mm;
}
@media print {
  .rapor-print-scope .rapor-sheet-page {
    padding: 0 !important;
  }
}
@page rapor-cover-id {
  size: A4 portrait;
  margin: ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm;
}
.rapor-named-cover-id {
  page: rapor-cover-id;
}`;

    if (!sections.rapor) return scopeCss;

    const studentPagesCss = students
      .map((s, idx) => {
        const pageName = `rapor-s-${idx}`;
        if (!printConfig.show_footer) {
          return `
@page ${pageName} {
  size: A4 portrait;
  margin: ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm;
}
.rapor-named-${idx} {
  page: ${pageName};
}`;
        }
        const nisNisn =
          [(s.nis || '').trim(), (s.nisn || '').trim()].filter(Boolean).join(' / ') || '-';
        const leftText = escapeCssString(`${s.nama.toUpperCase()} · NIS/NISN: ${nisNisn}`);
        const rightText = escapeCssString(`Kelas ${s.kelas} · ${semester} ${tahunAjaran}`);
        return `
@page ${pageName} {
  size: A4 portrait;
  margin: ${printConfig.margin_top_mm}mm ${printConfig.margin_x_mm}mm ${printConfig.margin_bottom_mm}mm ${printConfig.margin_x_mm}mm;
  @bottom-left {
    content: "${leftText}";
    font-family: ${bodyFontCss};
    font-size: ${printConfig.footer_font_pt}pt;
    font-weight: 700;
    color: #000000;
    border-top: 0.75pt solid #000000;
    margin-top: 3mm;
    padding-top: 1.5mm;
    vertical-align: top;
    white-space: nowrap;
  }
  @bottom-center {
    content: "";
    border-top: 0.75pt solid #000000;
    margin-top: 3mm;
    padding-top: 1.5mm;
    vertical-align: top;
  }
  @bottom-right {
    content: "${rightText}";
    font-family: ${bodyFontCss};
    font-size: ${printConfig.footer_font_pt}pt;
    font-weight: 500;
    color: #000000;
    border-top: 0.75pt solid #000000;
    margin-top: 3mm;
    padding-top: 1.5mm;
    vertical-align: top;
    white-space: nowrap;
  }
}
.rapor-named-${idx} {
  page: ${pageName};
}`;
      })
      .join('\n');

    return `${scopeCss}\n${studentPagesCss}`;
  }, [docMode, sections.rapor, students, semester, tahunAjaran, printConfig, bodyFontCss, headingFontCss]);

  if (docMode === 'leger' && legerComputed) {
    const legerCfg = printConfig.leger ?? DEFAULT_LEGER_PRINT_CONFIG;
    const {mapels, rows, stats, jumlahStat, avgStat} = legerComputed;
    const legerCss = `
.rapor-leger-scope {
  font-family: ${bodyFontCss};
}
.rapor-leger-scope .font-display {
  font-family: ${headingFontCss};
}
.rapor-leger-scope .leger-table {
  font-size: ${legerCfg.font_pt}pt;
  line-height: 1.2;
}
.rapor-leger-scope .leger-table thead {
  display: table-header-group;
}
.rapor-leger-scope .leger-table tr {
  break-inside: avoid;
  page-break-inside: avoid;
}
.rapor-leger-scope .leger-hdr-bg {
  background-color: ${printConfig.table_header_bg ? '#f3f4f6' : 'transparent'};
}
.rapor-leger-scope .leger-sum-bg {
  background-color: ${printConfig.table_header_bg ? '#f9fafb' : 'transparent'};
}
@page rapor-leger {
  size: A4 landscape;
  margin: 8mm 9mm 9mm 9mm;
}
.rapor-leger-page {
  page: rapor-leger;
}
@media print {
  .rapor-leger-page {
    width: 100% !important;
    min-height: 0 !important;
    padding: 0 !important;
  }
}`;
    const totalCols =
      2 +
      (legerCfg.show_nis ? 1 : 0) +
      mapels.length +
      3 +
      (legerCfg.show_absensi ? 3 : 0);

    return (
      <div className="rapor-leger-scope space-y-6 print:space-y-0">
        <style>{legerCss}</style>
        <section className="rapor-sheet-page rapor-leger-page bg-white border border-slate-300 shadow-xs mx-auto w-[297mm] shrink-0 min-h-[210mm] px-[9mm] py-[8mm] text-black flex flex-col">
          {/* Header Kop Ringkas */}
          <div className="flex items-center gap-3 border-b-2 border-black pb-2 mb-2.5">
            {pengaturan.logo_url && (
              <img
                src={pengaturan.logo_url}
                alt={pengaturan.nama_sekolah}
                className="w-11 h-11 object-contain shrink-0"
              />
            )}
            <div className="flex-1 text-center leading-tight">
              <div className="font-display text-[12pt] font-bold uppercase tracking-wide">
                Leger Nilai dan Peringkat Kelas
              </div>
              <div className="font-display text-[9.5pt] font-bold uppercase mt-0.5">
                {pengaturan.nama_sekolah}
              </div>
              <div className="text-[8.5pt] mt-0.5 tabular-nums">
                Kelas {kelas} · Semester {semester} · Tahun Ajaran {tahunAjaran} · Urut:{' '}
                {legerCfg.sort_by === 'rank' ? 'Peringkat' : 'NIS'} · Peringkat berdasarkan Rata-rata (tanpa P2AT)
              </div>
            </div>
            {pengaturan.logo_url && <div aria-hidden="true" className="w-11 shrink-0" />}
          </div>

          <table className="leger-table w-full border-collapse border border-black text-black">
            <thead>
              <tr className="leger-hdr-bg font-bold text-center">
                <th
                  rowSpan={2}
                  className="border border-black px-1 py-1 w-[7mm] text-center align-middle"
                >
                  No
                </th>
                {legerCfg.show_nis && (
                  <th
                    rowSpan={2}
                    className="border border-black px-1 py-1 w-[19mm] text-center align-middle"
                  >
                    NIS / NISN
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="border border-black px-1.5 py-1 text-left align-middle min-w-[44mm]"
                >
                  Nama Murid
                </th>
                {mapels.length > 0 && (
                  <th
                    colSpan={mapels.length}
                    className="border border-black px-1 py-0.5 text-center"
                  >
                    Mata Pelajaran (Nilai Akhir)
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="border border-black px-1 py-1 w-[12mm] text-center align-middle"
                >
                  Jumlah
                </th>
                <th
                  rowSpan={2}
                  className="border border-black px-1 py-1 w-[12mm] text-center align-middle"
                >
                  Rata²
                </th>
                <th
                  rowSpan={2}
                  className="border border-black px-1 py-1 w-[9mm] text-center align-middle"
                >
                  Rank
                </th>
                {legerCfg.show_absensi && (
                  <th
                    colSpan={3}
                    className="border border-black px-1 py-0.5 text-center w-[20mm]"
                  >
                    Absen
                  </th>
                )}
              </tr>
              <tr className="leger-hdr-bg font-semibold text-center">
                {mapels.map((m) => (
                  <th
                    key={m.id}
                    className="border border-black px-0.5 py-1 text-center align-middle leading-tight"
                    title={`${m.nama} (KKM ${m.kkm})`}
                  >
                    <div className="text-[0.9em]">{shortMapelLabel(m)}</div>
                    <div className="text-[0.72em] font-normal opacity-75 tabular-nums">
                      ({m.kkm})
                    </div>
                  </th>
                ))}
                {legerCfg.show_absensi && (
                  <>
                    <th className="border border-black px-0.5 py-0.5 w-[6.5mm] text-center">S</th>
                    <th className="border border-black px-0.5 py-0.5 w-[6.5mm] text-center">I</th>
                    <th className="border border-black px-0.5 py-0.5 w-[6.5mm] text-center">A</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="border border-black py-4 text-center">
                    Belum ada data siswa.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const nisNisn =
                    [(r.siswa.nis || '').trim(), (r.siswa.nisn || '').trim()]
                      .filter(Boolean)
                      .join(' / ') || '-';
                  return (
                    <tr key={r.siswa.id}>
                      <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums">
                        {idx + 1}
                      </td>
                      {legerCfg.show_nis && (
                        <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums text-[0.85em] whitespace-nowrap">
                          {nisNisn}
                        </td>
                      )}
                      <td className="border border-black px-1.5 py-[0.85mm] font-medium whitespace-nowrap">
                        {r.siswa.nama}
                      </td>
                      {r.values.map((v) => (
                        <td
                          key={v.mapelId}
                          className={`border border-black px-0.5 py-[0.85mm] text-center tabular-nums ${
                            v.belowKkm ? 'font-bold underline decoration-black/80' : ''
                          }`}
                        >
                          {v.val !== null ? formatDecimalId(v.val, Number.isInteger(v.val) ? 0 : 1) : '-'}
                        </td>
                      ))}
                      <td className="border border-black px-1 py-[0.85mm] text-center font-semibold tabular-nums">
                        {r.jumlah !== null
                          ? formatDecimalId(r.jumlah, Number.isInteger(r.jumlah) ? 0 : 1)
                          : '-'}
                      </td>
                      <td className="border border-black px-1 py-[0.85mm] text-center font-semibold tabular-nums">
                        {formatDecimalId(r.rataRata, 2)}
                      </td>
                      <td className="border border-black px-1 py-[0.85mm] text-center font-bold tabular-nums">
                        {r.rank ?? '-'}
                      </td>
                      {legerCfg.show_absensi && (
                        <>
                          <td className="border border-black px-0.5 py-[0.85mm] text-center tabular-nums">
                            {r.sakit > 0 ? r.sakit : '-'}
                          </td>
                          <td className="border border-black px-0.5 py-[0.85mm] text-center tabular-nums">
                            {r.izin > 0 ? r.izin : '-'}
                          </td>
                          <td className="border border-black px-0.5 py-[0.85mm] text-center tabular-nums">
                            {r.alpha > 0 ? r.alpha : '-'}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}

              {legerCfg.show_summary_rows && rows.length > 0 && (
                <>
                  <tr className="leger-sum-bg font-bold">
                    <td
                      colSpan={2 + (legerCfg.show_nis ? 1 : 0)}
                      className="border border-black px-1.5 py-[0.9mm] text-right"
                    >
                      Rata-rata Kelas
                    </td>
                    {stats.map((st, idx) => (
                      <td
                        key={`avg-${mapels[idx].id}`}
                        className="border border-black px-0.5 py-[0.9mm] text-center tabular-nums"
                      >
                        {formatDecimalId(st.avg, 1)}
                      </td>
                    ))}
                    <td className="border border-black px-1 py-[0.9mm] text-center tabular-nums">
                      {formatDecimalId(jumlahStat.avg, 1)}
                    </td>
                    <td className="border border-black px-1 py-[0.9mm] text-center tabular-nums">
                      {formatDecimalId(avgStat.avg, 2)}
                    </td>
                    <td
                      colSpan={1 + (legerCfg.show_absensi ? 3 : 0)}
                      className="border border-black px-1 py-[0.9mm]"
                    />
                  </tr>
                  <tr className="leger-sum-bg font-semibold">
                    <td
                      colSpan={2 + (legerCfg.show_nis ? 1 : 0)}
                      className="border border-black px-1.5 py-[0.85mm] text-right"
                    >
                      Nilai Tertinggi
                    </td>
                    {stats.map((st, idx) => (
                      <td
                        key={`max-${mapels[idx].id}`}
                        className="border border-black px-0.5 py-[0.85mm] text-center tabular-nums"
                      >
                        {st.max !== null ? formatDecimalId(st.max, Number.isInteger(st.max) ? 0 : 1) : '-'}
                      </td>
                    ))}
                    <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums">
                      {jumlahStat.max !== null
                        ? formatDecimalId(jumlahStat.max, Number.isInteger(jumlahStat.max) ? 0 : 1)
                        : '-'}
                    </td>
                    <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums">
                      {formatDecimalId(avgStat.max, 2)}
                    </td>
                    <td
                      colSpan={1 + (legerCfg.show_absensi ? 3 : 0)}
                      className="border border-black px-1 py-[0.85mm]"
                    />
                  </tr>
                  <tr className="leger-sum-bg font-semibold">
                    <td
                      colSpan={2 + (legerCfg.show_nis ? 1 : 0)}
                      className="border border-black px-1.5 py-[0.85mm] text-right"
                    >
                      Nilai Terendah
                    </td>
                    {stats.map((st, idx) => (
                      <td
                        key={`min-${mapels[idx].id}`}
                        className="border border-black px-0.5 py-[0.85mm] text-center tabular-nums"
                      >
                        {st.min !== null ? formatDecimalId(st.min, Number.isInteger(st.min) ? 0 : 1) : '-'}
                      </td>
                    ))}
                    <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums">
                      {jumlahStat.min !== null
                        ? formatDecimalId(jumlahStat.min, Number.isInteger(jumlahStat.min) ? 0 : 1)
                        : '-'}
                    </td>
                    <td className="border border-black px-1 py-[0.85mm] text-center tabular-nums">
                      {formatDecimalId(avgStat.min, 2)}
                    </td>
                    <td
                      colSpan={1 + (legerCfg.show_absensi ? 3 : 0)}
                      className="border border-black px-1 py-[0.85mm]"
                    />
                  </tr>
                </>
              )}
            </tbody>
          </table>

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[7.5pt] text-black/80">
            <div>
              Catatan: Nilai{' '}
              <span className="font-bold underline decoration-black/80">tebal bergaris bawah</span>{' '}
              menunjukkan nilai di bawah KKM. Angka dalam kurung pada kolom mapel adalah KKM.
            </div>
            <div>Jumlah murid: {rows.length}</div>
          </div>

          <div className="rapor-avoid-break pt-4 mt-auto grid grid-cols-2 gap-16 text-[8.5pt] text-black">
            <div className="text-center">
              <div>Mengetahui,</div>
              <div>Kepala Sekolah,</div>
              <div className="h-[14mm]" />
              <div className="font-bold underline">{namaKepsek}</div>
              {hasValidNip(nipKepsek) && (
                <div className="text-[8pt] tabular-nums">NIP. {nipKepsek}</div>
              )}
            </div>
            <div className="text-center">
              <div>
                {kotaTtd}, {tanggalRapor}
              </div>
              <div>Wali Kelas {kelas},</div>
              <div className="h-[14mm]" />
              <div className={`font-bold underline ${printConfig.nama_wali_uppercase ? 'uppercase' : ''}`}>
                {namaWali}
              </div>
              {hasValidNip(nipWali) && (
                <div className="text-[8pt] tabular-nums">NIP. {nipWali}</div>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (docMode === 'label_map') {
    const labelCfg = printConfig.label_map ?? DEFAULT_LABEL_MAP_PRINT_CONFIG;
    const perPage = computeLabelMapPerPage(labelCfg);
    const pages = chunkArray(students, perPage);
    let globalNo = 0;
    const basePt = labelCfg.font_pt;
    const showFooterMeta =
      labelCfg.show_nis_nisn ||
      labelCfg.show_kelas ||
      labelCfg.show_wali ||
      labelCfg.show_ta ||
      labelCfg.show_ortu;

    const labelPageCss = `
.rapor-label-scope {
  font-family: ${bodyFontCss};
}
.rapor-label-scope .font-display {
  font-family: ${headingFontCss};
}
@page rapor-label-portrait {
  size: A4 portrait;
  margin: 10mm 12mm;
}
.rapor-label-page {
  page: rapor-label-portrait;
}`;

    return (
      <div className="rapor-label-scope space-y-6 print:space-y-0">
        <style>{labelPageCss}</style>
        {pages.map((pageStudents, pageIdx) => (
          <section
            key={`label-page-${pageIdx}`}
            className="rapor-sheet-page rapor-sheet-fixed rapor-label-page bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] text-black flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-black pb-1.5 mb-3 text-[8.5pt] text-black">
              <div className="font-bold uppercase">
                Label Map Rapor — {pengaturan.nama_sekolah}
              </div>
              <div className="tabular-nums font-medium">
                Kelas {kelas} · {semester} {tahunAjaran} · {labelCfg.width_mm}×{labelCfg.height_mm} mm · Hal {pageIdx + 1}/{pages.length}
              </div>
            </div>

            <div
              className="grid justify-center"
              style={{
                gridTemplateColumns: `repeat(${labelCfg.cols}, ${labelCfg.width_mm}mm)`,
                gap: `${labelCfg.gap_mm}mm`,
              }}
            >
              {pageStudents.map((s) => {
                const noUrut = ++globalNo;
                const nisNisnLabel =
                  [(s.nis || '').trim(), (s.nisn || '').trim()].filter(Boolean).join(' / ') || '-';
                const namaOrtuLabel = getNamaOrangTuaWali(s) || '-';
                return (
                  <div
                    key={s.id}
                    className="rapor-avoid-break relative border-[1.5px] border-dashed border-black rounded-md flex flex-col justify-between overflow-hidden text-black"
                    style={{
                      width: `${labelCfg.width_mm}mm`,
                      height: `${labelCfg.height_mm}mm`,
                      padding: `${Math.max(2, Math.round(labelCfg.height_mm * 0.06))}mm ${Math.max(2.5, Math.round(labelCfg.width_mm * 0.04))}mm`,
                      fontSize: `${basePt}pt`,
                      lineHeight: 1.25,
                    }}
                  >
                    {labelCfg.show_no_urut && (
                      <span
                        className="absolute top-1 right-1.5 font-bold tabular-nums opacity-75"
                        style={{fontSize: `${Math.max(6.5, basePt - 1.5)}pt`}}
                      >
                        #{String(noUrut).padStart(2, '0')}
                      </span>
                    )}

                    {labelCfg.show_header && (
                      <div className="flex items-center gap-2 border-b border-black pb-1.5 shrink-0">
                        {pengaturan.logo_url && (
                          <img
                            src={pengaturan.logo_url}
                            alt={pengaturan.nama_sekolah}
                            className="object-contain shrink-0"
                            style={{
                              width: `${Math.max(5.5, Math.min(9, labelCfg.height_mm * 0.14))}mm`,
                              height: `${Math.max(5.5, Math.min(9, labelCfg.height_mm * 0.14))}mm`,
                            }}
                          />
                        )}
                        <div className="min-w-0 leading-tight pr-4">
                          <div
                            className="font-bold uppercase tracking-wider"
                            style={{fontSize: `${Math.max(6, basePt * 0.78)}pt`}}
                          >
                            Dokumen Rapor Murid
                          </div>
                          <div
                            className="font-bold uppercase truncate"
                            style={{fontSize: `${Math.max(6.5, basePt * 0.9)}pt`}}
                          >
                            {pengaturan.nama_sekolah}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex-1 flex flex-col justify-center items-center text-center py-1 min-h-0">
                      <div
                        className="font-medium uppercase tracking-wider opacity-80"
                        style={{fontSize: `${Math.max(6, basePt * 0.75)}pt`}}
                      >
                        Nama Murid
                      </div>
                      <div
                        className="font-display font-bold uppercase leading-snug mt-0.5 line-clamp-2"
                        style={{fontSize: `${Math.max(8, basePt * 1.28)}pt`}}
                      >
                        {s.nama}
                      </div>
                    </div>

                    {showFooterMeta && (
                      <div
                        className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1 border-t border-black shrink-0"
                        style={{fontSize: `${Math.max(6.5, basePt * 0.85)}pt`}}
                      >
                        {labelCfg.show_nis_nisn && (
                          <div className={`tabular-nums truncate ${labelCfg.show_kelas ? '' : 'col-span-2'}`}>
                            <span>NIS/NISN: </span>
                            <span className="font-semibold">{nisNisnLabel}</span>
                          </div>
                        )}
                        {labelCfg.show_kelas && (
                          <div className={`truncate ${labelCfg.show_nis_nisn ? 'text-right' : 'col-span-2'}`}>
                            <span>Kelas: </span>
                            <span className="font-bold">{s.kelas}</span>
                          </div>
                        )}
                        {labelCfg.show_ortu && (
                          <div className="col-span-2 truncate">
                            <span>Ortu/Wali: </span>
                            <span className={`font-medium ${printConfig.nama_ortu_uppercase ? 'uppercase' : ''}`}>
                              {namaOrtuLabel}
                            </span>
                          </div>
                        )}
                        {(labelCfg.show_wali || labelCfg.show_ta) && (
                          <div className="col-span-2 truncate">
                            {[
                              labelCfg.show_wali
                                ? `Wali: ${printConfig.nama_wali_uppercase ? namaWali.toUpperCase() : namaWali}`
                                : '',
                              labelCfg.show_ta ? `${semester} ${tahunAjaran}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (docMode === 'tanda_terima') {
    const ttCfg = printConfig.tanda_terima ?? DEFAULT_TANDA_TERIMA_PRINT_CONFIG;
    const pages = chunkArray(students, 20);
    let globalCounter = 0;
    const ttCss = `
.rapor-tt-scope {
  font-family: ${bodyFontCss};
}
.rapor-tt-scope .font-display {
  font-family: ${headingFontCss};
}
@page rapor-tt-portrait {
  size: A4 portrait;
  margin: 10mm 12mm;
}
.rapor-tt-page {
  page: rapor-tt-portrait;
}`;
    return (
      <div className="rapor-tt-scope space-y-6 print:space-y-0">
        <style>{ttCss}</style>
        {pages.map((pageStudents, pageIdx) => {
          const isLastPage = pageIdx === pages.length - 1;
          return (
            <section
              key={`tt-page-${pageIdx}`}
              className="rapor-sheet-page rapor-sheet-fixed rapor-tt-page bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] text-black text-[11px] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-3 border-b-2 border-black pb-2.5 mb-4">
                  {pengaturan.logo_url && (
                    <img
                      src={pengaturan.logo_url}
                      alt={pengaturan.nama_sekolah}
                      className="w-12 h-12 object-contain shrink-0"
                    />
                  )}
                  <div className="flex-1 text-center leading-tight">
                    <div className="font-display text-sm font-bold uppercase tracking-wide">
                      Daftar Tanda Terima Pengambilan Rapor
                    </div>
                    <div className="font-display text-xs font-bold uppercase mt-0.5">
                      {pengaturan.nama_sekolah}
                    </div>
                    <div className="text-[10.5px] mt-0.5 tabular-nums">
                      Kelas {kelas} · Semester {semester} · Tahun Ajaran {tahunAjaran}
                    </div>
                  </div>
                  {pengaturan.logo_url && (
                    <div aria-hidden="true" className="w-12 shrink-0" />
                  )}
                </div>

                <table className="w-full border-collapse border border-black text-[10.5px] text-black">
                  <thead>
                    <tr className="bg-neutral-100 font-bold text-center">
                      <th className="border border-black py-2 px-1.5 w-9 text-center">No</th>
                      <th className="border border-black py-2 px-2 text-center">
                        Nama Murid
                      </th>
                      <th className="border border-black py-2 px-2 w-28 text-center">
                        NIS / NISN
                      </th>
                      <th className="border border-black py-2 px-2 w-24 text-center">
                        Tanggal Ambil
                      </th>
                      <th className="border border-black py-2 px-2 w-36 text-center">
                        Nama Orang Tua / Wali
                      </th>
                      <th className="border border-black py-2 px-2 w-36 text-center">
                        Tanda Tangan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageStudents.map((s) => {
                      const no = ++globalCounter;
                      const isOdd = no % 2 === 1;
                      const nisNisnLabel =
                        [(s.nis || '').trim(), (s.nisn || '').trim()].filter(Boolean).join(' / ') ||
                        '-';
                      const namaOrtu = ttCfg.show_nama_ortu ? getNamaOrangTuaWali(s) : '';
                      return (
                        <tr key={s.id} className="rapor-avoid-break h-[10.5mm]">
                          <td className="border border-black px-1.5 text-center tabular-nums">
                            {no}
                          </td>
                          <td className="border border-black px-2 font-medium">{s.nama}</td>
                          <td className="border border-black px-2 text-center tabular-nums text-[10px]">
                            {nisNisnLabel}
                          </td>
                          <td className="border border-black px-2" />
                          <td
                            className={`border border-black px-2 text-[10px] ${
                              ttCfg.show_nama_ortu && printConfig.nama_ortu_uppercase
                                ? 'uppercase'
                                : ''
                            }`}
                          >
                            {namaOrtu}
                          </td>
                          <td
                            className={`border border-black px-2 text-[10px] align-top pt-1.5 tabular-nums ${
                              isOdd ? 'text-left' : 'text-center'
                            }`}
                          >
                            {no}.
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {isLastPage ? (
                <div className="rapor-avoid-break pt-6 grid grid-cols-2 gap-10 text-[11px] text-black">
                  <div className="text-center">
                    <div>Mengetahui,</div>
                    <div>Kepala Sekolah,</div>
                    <div className="h-[18mm]" />
                    <div className="font-bold underline">{namaKepsek}</div>
                    {hasValidNip(nipKepsek) && (
                      <div className="text-[10.5px] tabular-nums">NIP. {nipKepsek}</div>
                    )}
                  </div>
                  <div className="text-center">
                    <div>
                      {kotaTtd}, {tanggalRapor}
                    </div>
                    <div>Wali Kelas {kelas},</div>
                    <div className="h-[18mm]" />
                    <div
                      className={`font-bold underline ${
                        printConfig.nama_wali_uppercase ? 'uppercase' : ''
                      }`}
                    >
                      {namaWali}
                    </div>
                    {hasValidNip(nipWali) && (
                      <div className="text-[10.5px] tabular-nums">NIP. {nipWali}</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-3 text-right text-[10px] tabular-nums">
                  Halaman {pageIdx + 1} / {pages.length}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="rapor-print-scope space-y-6 print:space-y-0">
      {raporNamedPageCss && <style>{raporNamedPageCss}</style>}
      {students.map((s, studentIdx) => {
        const sProfil = profilMap.get(s.id);
        const sProg = programMap.get(s.id);
        const sEkskul = ekskulMap.get(s.id) || [];
        const sCatatan = catatanMap.get(s.id);
        const konversiInfo = raporData.program_konversi_source?.by_siswa[s.id];

        const hasKonversiAktif = Boolean(raporData.program_konversi_source);
        const utamaPredikat = hasKonversiAktif
          ? (konversiInfo?.predikat || '').trim()
          : (sProg?.utama?.predikat || '').trim();
        const utamaKeterangan = (sProg?.utama?.keterangan || '').trim();

        const nisNisnLabel =
          [(s.nis || '').trim(), (s.nisn || '').trim()].filter(Boolean).join(' / ') || '-';
        const tglDiterima = formatTanggalIndo(s.diterima_tanggal) || '........................';
        const keputusanText = (sCatatan?.keputusan_naik || '').trim();
        const showKeputusanBox = semester === 'Genap' || Boolean(keputusanText);
        const activeKelasMeta = raporData.accessible_kelas.find((k) => k.nama === s.kelas);
        const showProgramUtama =
          (activeKelasMeta?.program_utama_aktif ?? (activeKelasMeta?.program_aktif !== false)) !==
          false;
        const showProgramKanvas =
          (activeKelasMeta?.program_kanvas_aktif ?? (activeKelasMeta?.program_aktif !== false)) !==
          false;
        const showProgramSection = showProgramUtama || showProgramKanvas;
        const showEkskulSection = activeKelasMeta?.ekskul_aktif !== false;
        let nextSecIdx = 2; // 0 = A (Nilai), 1 = B (Profil)
        const nextSecLetter = () => `${String.fromCharCode(65 + nextSecIdx++)}.`;
        const programLetter = showProgramSection ? nextSecLetter() : '';
        const ekskulLetter = showEkskulSection ? nextSecLetter() : '';
        const absensiLetter = nextSecLetter();
        const catatanLetter = nextSecLetter();
        const keputusanLetter = showKeputusanBox ? nextSecLetter() : '';
        const tanggapanLetter = nextSecLetter();

        return (
          <Fragment key={s.id}>
            {sections.cover && (
              <section className="rapor-sheet-page rapor-sheet-cover rapor-named-cover-id rp-sheet bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] flex flex-col justify-between text-center text-black">
                <div className="pt-12 space-y-5">
                  {pengaturan.logo_url && (
                    <div className="flex justify-center">
                      <img
                        src={pengaturan.logo_url}
                        alt={pengaturan.nama_sekolah}
                        className="w-28 h-28 object-contain"
                      />
                    </div>
                  )}
                  <div className="pt-2">
                    <div className="font-display text-[20pt] font-bold tracking-wide uppercase leading-tight">
                      Laporan Hasil Belajar
                    </div>
                    <div className="mt-6 space-y-1.5">
                      <div className="text-[12pt] font-semibold tracking-wide uppercase">
                        Sekolah Menengah Pertama (SMP)
                      </div>
                      <div className="font-display text-[15pt] font-bold tracking-wide uppercase">
                        {coverSchoolName}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="w-full max-w-[125mm] mx-auto space-y-7 my-10">
                  <div className="space-y-2">
                    <div className="text-[9.5pt] font-semibold uppercase tracking-wider">
                      Nama Peserta Didik
                    </div>
                    <div className="w-full min-h-[16mm] border-[1.5px] border-black rounded-md px-5 py-3 flex items-center justify-center font-display text-[13pt] font-bold uppercase tracking-wide leading-snug">
                      {s.nama}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[9.5pt] font-semibold uppercase tracking-wider">
                      NIS / NISN
                    </div>
                    <div className="w-full min-h-[16mm] border-[1.5px] border-black rounded-md px-5 py-3 flex items-center justify-center text-[11.5pt] font-bold tracking-wider tabular-nums">
                      {nisNisnLabel}
                    </div>
                  </div>
                </div>

                <div className="pb-10 space-y-1.5">
                  {pengaturan.npsn && (
                    <div className="text-[10pt] font-bold tracking-wide tabular-nums">
                      NPSN: {pengaturan.npsn}
                    </div>
                  )}
                  <div className="text-[10pt] font-bold tracking-wide">
                    {pengaturan.alamat_sekolah || kotaTtd}
                  </div>
                  <div className="text-[10pt] font-bold uppercase tracking-wide">
                    Tahun Ajaran {tahunAjaran}
                  </div>
                </div>
              </section>
            )}

            {sections.identitas && (
              <section className="rapor-sheet-page rapor-sheet-identitas rapor-named-cover-id rp-sheet bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] text-black rp-identity flex flex-col">
                <div>
                  <div className="text-center border-b-2 border-black pb-3 mb-5">
                    <div className="font-display text-[13.5pt] font-bold uppercase tracking-wide">
                      Identitas Peserta Didik
                    </div>
                    <div className="text-[10pt] font-semibold mt-0.5 uppercase">
                      {pengaturan.nama_sekolah}
                    </div>
                    {(pengaturan.npsn || pengaturan.alamat_sekolah) && (
                      <div className="text-[8.5pt] mt-0.5 tabular-nums">
                        {[
                          pengaturan.npsn ? `NPSN: ${pengaturan.npsn}` : '',
                          pengaturan.alamat_sekolah || '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>

                  <table className="w-full border-collapse rp-identity text-black">
                    <tbody>
                      {[
                        ['1.', 'Nama Lengkap Peserta Didik', s.nama],
                        ['2.', 'Nomor Induk / NISN', nisNisnLabel],
                        ['3.', 'Tempat, Tanggal Lahir', formatTtl(s.tempat_lahir, s.tanggal_lahir)],
                        ['4.', 'Jenis Kelamin', s.jenis_kelamin || '-'],
                        ['5.', 'Agama', s.agama || '-'],
                        ['6.', 'Status dalam Keluarga', s.status_keluarga || '-'],
                        ['7.', 'Anak Ke', s.anak_ke || '-'],
                        ['8.', 'Alamat Peserta Didik', s.alamat || '-'],
                        ['9.', 'Sekolah Asal', s.sekolah_asal || '-'],
                        ['10.', 'Diterima di Sekolah Ini', ''],
                        ['', 'a. Di Kelas', s.diterima_kelas || '-'],
                        ['', 'b. Pada Tanggal', formatTanggalIndo(s.diterima_tanggal) || '-'],
                        ['11.', 'Nama Orang Tua', ''],
                        ['', 'a. Ayah', s.nama_ayah || '-'],
                        ['', 'b. Ibu', s.nama_ibu || '-'],
                        ['12.', 'Pekerjaan Orang Tua', ''],
                        ['', 'a. Ayah', s.pekerjaan_ayah || '-'],
                        ['', 'b. Ibu', s.pekerjaan_ibu || '-'],
                      ].map(([no, label, val], idx) => (
                        <tr key={idx} className="align-top">
                          <td className="py-2 pr-2 w-8 font-medium tabular-nums">{no}</td>
                          <td className="py-2 pr-2 w-60">{label}</td>
                          <td className="py-2 pr-2 w-4 text-center">{val !== '' ? ':' : ''}</td>
                          <td
                            className={`py-2 ${idx === 0 ? 'font-bold uppercase' : ''} ${
                              idx === 1 ? 'tabular-nums' : ''
                            }`}
                          >
                            {val}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rapor-avoid-break mt-10 grid grid-cols-2 items-end gap-8">
                  <div className="flex justify-center">
                    <div className="w-[30mm] h-[40mm] border border-black flex items-center justify-center text-[8.5pt] text-center px-2 leading-snug">
                      Pas Foto
                      <br />3 × 4 cm
                    </div>
                  </div>

                  <div className="justify-self-center w-64 rp-identity text-center">
                    <div>
                      {kotaTtd}, {tglDiterima}
                    </div>
                    <div>Kepala Sekolah,</div>
                    <div className="rp-ttd-space" />
                    <div className="font-bold underline">{namaKepsek}</div>
                    {hasValidNip(nipKepsek) && (
                      <div className="text-[8.5pt] tabular-nums">NIP. {nipKepsek}</div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {sections.rapor && (
              <section
                className={`rapor-sheet-page rapor-named-${studentIdx} rp-sheet rp-sheet-rapor bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 px-[12mm] py-[10mm] text-black`}
              >
                <div className="w-full text-black">
                        {/* Kop Laporan Hasil Belajar */}
                        <div className="flex items-center gap-3 border-b-2 border-black pb-2.5 mb-3.5">
                          {pengaturan.logo_url && (
                            <img
                              src={pengaturan.logo_url}
                              alt={pengaturan.nama_sekolah}
                              className="w-12 h-12 object-contain shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1 text-center leading-tight">
                            <div className="font-display text-[12pt] font-bold uppercase tracking-wide">
                              Laporan Hasil Belajar Peserta Didik
                            </div>
                            <div className="font-display text-[10.5pt] font-bold uppercase mt-0.5">
                              {pengaturan.nama_sekolah}
                            </div>
                            {(pengaturan.alamat_sekolah || pengaturan.npsn) && (
                              <div className="text-[8.5pt] mt-0.5 tabular-nums">
                                {[
                                  pengaturan.npsn ? `NPSN: ${pengaturan.npsn}` : '',
                                  pengaturan.alamat_sekolah || '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>
                          {pengaturan.logo_url && (
                            <div aria-hidden="true" className="w-12 shrink-0" />
                          )}
                        </div>

                        {/* Identitas Singkat Siswa */}
                        <div className="grid grid-cols-[minmax(0,1.52fr)_minmax(0,0.78fr)] gap-x-5 gap-y-1 rp-identity mb-4">
                          <table className="w-full border-collapse text-black">
                            <tbody>
                              <tr className="align-top">
                                <td className="py-0.5 w-[25mm] whitespace-nowrap">Nama Murid</td>
                                <td className="py-0.5 w-3 text-center">:</td>
                                <td
                                  className={`py-0.5 font-bold uppercase whitespace-nowrap ${
                                    s.nama.length > 44
                                      ? 'text-[7pt] tracking-tighter'
                                      : s.nama.length > 37
                                        ? 'text-[7.5pt] tracking-tight'
                                        : s.nama.length > 29
                                          ? 'text-[8.25pt] tracking-tight'
                                          : ''
                                  }`}
                                >
                                  {s.nama}
                                </td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">NIS / NISN</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5 tabular-nums whitespace-nowrap">
                                  {nisNisnLabel}
                                </td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">Sekolah</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5">{pengaturan.nama_sekolah}</td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">Alamat</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5">{pengaturan.alamat_sekolah || '-'}</td>
                              </tr>
                            </tbody>
                          </table>

                          <table className="w-full border-collapse text-black">
                            <tbody>
                              <tr className="align-top">
                                <td className="py-0.5 w-[24mm] whitespace-nowrap">Kelas</td>
                                <td className="py-0.5 w-3 text-center">:</td>
                                <td className="py-0.5 font-semibold whitespace-nowrap">
                                  {s.kelas}
                                </td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">Fase</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5 whitespace-nowrap">{fase}</td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">Semester</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5 whitespace-nowrap">{semester}</td>
                              </tr>
                              <tr className="align-top">
                                <td className="py-0.5 whitespace-nowrap">Tahun Ajaran</td>
                                <td className="py-0.5 text-center">:</td>
                                <td className="py-0.5 tabular-nums whitespace-nowrap">
                                  {tahunAjaran}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* A. Nilai Akademik dan Capaian Kompetensi */}
                        <div className="mb-4">
                          <div className="rapor-heading-keep rp-section-title font-bold mb-1.5">
                            A. Nilai Akademik dan Capaian Kompetensi
                          </div>
                          <table className="rp-table w-full border-collapse border border-black text-black">
                            <thead>
                              <tr className="bg-neutral-100 font-bold text-center">
                                <th className="border border-black py-1.5 px-1.5 w-9 text-center">
                                  No
                                </th>
                                <th className="border border-black py-1.5 px-2 w-[48mm] text-center">
                                  Mata Pelajaran
                                </th>
                                <th className="border border-black py-1.5 px-1.5 w-[20mm] text-center">
                                  Nilai Akhir
                                </th>
                                <th className="border border-black py-1.5 px-2 text-center">
                                  Capaian Kompetensi
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {mulokMapels.length > 0 ? (
                                <>
                                  {umumMapels.length > 0 && (
                                    <tr className="bg-neutral-50 font-bold">
                                      <td
                                        colSpan={4}
                                        className="border border-black py-1 px-2 text-left"
                                      >
                                        1. Mata Pelajaran Umum / Wajib
                                      </td>
                                    </tr>
                                  )}
                                  {umumMapels.map((m, idx) => {
                                    const n = nilaiMap.get(`${s.id}|${m.id}`);
                                    const na = n?.nilai_akhir ?? null;
                                    const capaian = capaianMap.get(`${s.id}|${m.id}`) || '';
                                    const displayMapel = (m.nama_rapor || '').trim() || m.nama;
                                    return (
                                      <tr key={m.id} className="rapor-avoid-break align-middle">
                                        <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                          {idx + 1}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 font-medium">
                                          {displayMapel}
                                        </td>
                                        <td className="border border-black py-1.5 px-1.5 text-center font-bold tabular-nums">
                                          {na !== null ? na : '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                          {capaian || '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                  <tr className="bg-neutral-50 font-bold">
                                    <td
                                      colSpan={4}
                                      className="border border-black py-1 px-2 text-left"
                                    >
                                      2. Muatan Lokal
                                    </td>
                                  </tr>
                                  {mulokMapels.map((m, idx) => {
                                    const n = nilaiMap.get(`${s.id}|${m.id}`);
                                    const na = n?.nilai_akhir ?? null;
                                    const capaian = capaianMap.get(`${s.id}|${m.id}`) || '';
                                    const displayMapel = (m.nama_rapor || '').trim() || m.nama;
                                    return (
                                      <tr key={m.id} className="rapor-avoid-break align-middle">
                                        <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                          {idx + 1}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 font-medium">
                                          {displayMapel}
                                        </td>
                                        <td className="border border-black py-1.5 px-1.5 text-center font-bold tabular-nums">
                                          {na !== null ? na : '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                          {capaian || '-'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </>
                              ) : (
                                academicMapels.map((m, idx) => {
                                  const n = nilaiMap.get(`${s.id}|${m.id}`);
                                  const na = n?.nilai_akhir ?? null;
                                  const capaian = capaianMap.get(`${s.id}|${m.id}`) || '';
                                  const displayMapel = (m.nama_rapor || '').trim() || m.nama;
                                  return (
                                    <tr key={m.id} className="rapor-avoid-break align-middle">
                                      <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                        {idx + 1}
                                      </td>
                                      <td className="border border-black py-1.5 px-2 font-medium">
                                        {displayMapel}
                                      </td>
                                      <td className="border border-black py-1.5 px-1.5 text-center font-bold tabular-nums">
                                        {na !== null ? na : '-'}
                                      </td>
                                      <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                        {capaian || '-'}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* B. Dimensi Profil Lulusan */}
                        <div className="mb-4">
                          <div className="rapor-heading-keep rp-section-title font-bold mb-1.5">
                            B. Dimensi Profil Lulusan
                          </div>
                          <table className="rp-table w-full border-collapse border border-black text-black">
                            <thead>
                              <tr className="bg-neutral-100 font-bold text-center">
                                <th className="border border-black py-1.5 px-1.5 w-9 text-center">
                                  No
                                </th>
                                <th className="border border-black py-1.5 px-2 w-[48mm] text-center">
                                  Dimensi
                                </th>
                                <th className="border border-black py-1.5 px-2 w-[34mm] text-center">
                                  Predikat
                                </th>
                                <th className="border border-black py-1.5 px-2 text-center">
                                  Deskripsi
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {dimensiMeta.map((dim, idx) => {
                                const row = sProfil?.get(dim.kode);
                                return (
                                  <tr key={dim.kode} className="rapor-avoid-break align-middle">
                                    <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 font-medium">
                                      {dim.nama}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 text-center font-medium">
                                      {row?.predikat || '-'}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                      {row?.deskripsi || '-'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Program Unggulan (conditional per rombel) */}
                        {showProgramSection && (
                        <div className="rapor-avoid-break mb-4">
                          <div className="rp-section-title font-bold mb-1.5">
                            {programLetter} Program Unggulan
                          </div>
                          <table className="rp-table w-full border-collapse border border-black text-black">
                            <thead>
                              <tr className="bg-neutral-100 font-bold text-center">
                                <th className="border border-black py-1.5 px-1.5 w-9 text-center">
                                  No
                                </th>
                                <th className="border border-black py-1.5 px-2 w-36 text-center">
                                  Program
                                </th>
                                <th className="border border-black py-1.5 px-2 w-32 text-center">
                                  Kelas / Tingkatan
                                </th>
                                <th className="border border-black py-1.5 px-2 w-28 text-center">
                                  Predikat
                                </th>
                                <th className="border border-black py-1.5 px-2 text-center">
                                  Keterangan
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {(() => {
                                let progRowNo = 1;
                                return (
                                  <>
                                    {showProgramUtama && (
                                      <tr className="align-middle">
                                        <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                          {progRowNo++}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 font-medium">
                                          {sProg?.utama?.program || '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 text-center">
                                          {sProg?.utama?.kelas_program || '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 text-center font-medium">
                                          {utamaPredikat || '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                          {utamaKeterangan || '-'}
                                        </td>
                                      </tr>
                                    )}
                                    {showProgramKanvas && (
                                      <tr className="align-middle">
                                        <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                          {progRowNo++}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 font-medium">
                                          KANVAS
                                        </td>
                                        <td className="border border-black py-1.5 px-2 text-center">
                                          {sProg?.kanvas?.kelas_program || '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 text-center font-medium">
                                          {sProg?.kanvas?.predikat || '-'}
                                        </td>
                                        <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                          {sProg?.kanvas?.keterangan || '-'}
                                        </td>
                                      </tr>
                                    )}
                                  </>
                                );
                              })()}
                            </tbody>
                          </table>
                        </div>
                        )}

                        {/* Ekstrakurikuler (conditional per rombel) */}
                        {showEkskulSection && (
                        <div className="rapor-avoid-break mb-4">
                          <div className="rp-section-title font-bold mb-1.5">
                            {ekskulLetter} Ekstrakurikuler
                          </div>
                          <table className="rp-table w-full border-collapse border border-black text-black">
                            <thead>
                              <tr className="bg-neutral-100 font-bold text-center">
                                <th className="border border-black py-1.5 px-1.5 w-9 text-center">
                                  No
                                </th>
                                <th className="border border-black py-1.5 px-2 w-[48mm] text-center">
                                  Kegiatan Ekstrakurikuler
                                </th>
                                <th className="border border-black py-1.5 px-2 w-28 text-center">
                                  Predikat
                                </th>
                                <th className="border border-black py-1.5 px-2 text-center">
                                  Keterangan
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {sEkskul.length === 0 ? (
                                <tr>
                                  <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                    1
                                  </td>
                                  <td className="border border-black py-1.5 px-2 text-center">-</td>
                                  <td className="border border-black py-1.5 px-2 text-center">-</td>
                                  <td className="border border-black py-1.5 px-2 text-center">-</td>
                                </tr>
                              ) : (
                                sEkskul.map((ex, idx) => (
                                  <tr key={`${ex.nama_ekskul}-${idx}`} className="align-middle">
                                    <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 font-medium">
                                      {ex.nama_ekskul}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 text-center font-medium">
                                      {ex.predikat || '-'}
                                    </td>
                                    <td className="border border-black py-1.5 px-2 leading-snug whitespace-pre-line align-top">
                                      {ex.keterangan || '-'}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        )}

                        {/* Ketidakhadiran–Tanggapan & Blok Tanda Tangan dijaga bersama agar tanda tangan tidak yatim */}
                        <div className="rapor-avoid-break">
                          {/* Ketidakhadiran & Catatan Wali Kelas */}
                          <div className="grid grid-cols-12 gap-4 items-stretch mb-4">
                            <div className="col-span-5 flex flex-col">
                              <div className="rp-section-title font-bold mb-1.5">
                                {absensiLetter} Ketidakhadiran
                              </div>
                              <table className="rp-table w-full border-collapse border border-black text-black flex-1">
                                <tbody>
                                  <tr>
                                    <td className="border border-black py-1.5 px-2.5">Sakit</td>
                                    <td className="border border-black py-1.5 px-2.5 text-center w-24 tabular-nums">
                                      {sCatatan?.sakit ?? 0} hari
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="border border-black py-1.5 px-2.5">Izin</td>
                                    <td className="border border-black py-1.5 px-2.5 text-center tabular-nums">
                                      {sCatatan?.izin ?? 0} hari
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="border border-black py-1.5 px-2.5">
                                      Tanpa Keterangan
                                    </td>
                                    <td className="border border-black py-1.5 px-2.5 text-center tabular-nums">
                                      {sCatatan?.tanpa_keterangan ?? 0} hari
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>

                            <div className="col-span-7 flex flex-col">
                              <div className="rp-section-title font-bold mb-1.5">
                                {catatanLetter} Catatan Wali Kelas
                              </div>
                              <div className="rp-table flex-1 border border-black p-2.5 whitespace-pre-line min-h-[78px]">
                                {(sCatatan?.catatan_wali || '').trim() || '-'}
                              </div>
                            </div>
                          </div>

                          {/* Keputusan Kenaikan Kelas / Kelulusan (Semester Genap) */}
                          {showKeputusanBox && (
                            <div className="mb-4">
                              <div className="rp-section-title font-bold mb-1.5">
                                {keputusanLetter} Keputusan Kenaikan Kelas / Kelulusan
                              </div>
                              <div className="rp-table border border-black px-3 py-2">
                                Berdasarkan pencapaian seluruh kompetensi peserta didik pada
                                semester genap tahun ajaran {tahunAjaran}, peserta didik
                                dinyatakan:{' '}
                                <span className="font-bold underline">
                                  {keputusanText ||
                                    '........................................................'}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Tanggapan Orang Tua / Wali */}
                          <div className="mb-4">
                            <div className="rp-section-title font-bold mb-1.5">
                              {tanggapanLetter} Tanggapan Orang Tua / Wali
                            </div>
                            <div className="rp-tanggapan-box rp-table w-full border border-black p-2.5" />
                          </div>

                          {/* Blok Tanda Tangan (Align Center, tanpa "Mengetahui" pada Orang Tua) */}
                          <div className="pt-3 space-y-5 rp-identity text-black">
                            <div className="grid grid-cols-2 gap-8">
                              <div className="text-center">
                                <div aria-hidden="true">&nbsp;</div>
                                <div>Orang Tua / Wali,</div>
                                <div className="rp-ttd-space" />
                                {(() => {
                                  const namaOrtu = getNamaOrangTuaWali(s);
                                  return namaOrtu ? (
                                    <div
                                      className={`font-bold underline ${
                                        printConfig.nama_ortu_uppercase ? 'uppercase' : ''
                                      }`}
                                    >
                                      {namaOrtu}
                                    </div>
                                  ) : (
                                    <div className="font-bold">
                                      ( .................................... )
                                    </div>
                                  );
                                })()}
                              </div>

                              <div className="text-center">
                                <div>
                                  {kotaTtd}, {tanggalRapor}
                                </div>
                                <div>Wali Kelas {s.kelas},</div>
                                <div className="rp-ttd-space" />
                                <div
                                  className={`font-bold underline ${
                                    printConfig.nama_wali_uppercase ? 'uppercase' : ''
                                  }`}
                                >
                                  {namaWali}
                                </div>
                                {hasValidNip(nipWali) && (
                                  <div className="text-[8.5pt] tabular-nums">NIP. {nipWali}</div>
                                )}
                              </div>
                            </div>

                            <div className="flex justify-center">
                              <div className="w-64 text-center">
                                <div>Mengetahui,</div>
                                <div>Kepala Sekolah,</div>
                                <div className="rp-ttd-space" />
                                <div className="font-bold underline">{namaKepsek}</div>
                                {hasValidNip(nipKepsek) && (
                                  <div className="text-[8.5pt] tabular-nums">
                                    NIP. {nipKepsek}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                </div>
              </section>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
