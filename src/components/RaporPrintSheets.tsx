import {Fragment, useMemo} from 'react';
import {formatTanggalIndo} from '../lib/dateFormat';
import {
  getRaporFontCss,
  getRaporHeadingFontCss,
  normalizeRaporPrintConfig,
  type RaporPrintConfig,
} from '../lib/raporPrintConfig';
import type {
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

export type RaporDocMode = 'rapor' | 'label_map' | 'tanda_terima';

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

  if (docMode === 'label_map') {
    const pages = chunkArray(students, 8);
    return (
      <div className="space-y-6 print:space-y-0">
        {pages.map((pageStudents, pageIdx) => (
          <section
            key={`label-page-${pageIdx}`}
            className="rapor-sheet-page rapor-sheet-fixed bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] text-black flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-black pb-2 mb-4 text-[10px] text-black">
              <div className="font-bold uppercase">
                Label Map Rapor — {pengaturan.nama_sekolah}
              </div>
              <div className="tabular-nums font-medium">
                Kelas {kelas} · {semester} {tahunAjaran} · Hal {pageIdx + 1}/{pages.length}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {pageStudents.map((s) => {
                const nisNisnLabel =
                  [(s.nis || '').trim(), (s.nisn || '').trim()].filter(Boolean).join(' / ') || '-';
                return (
                  <div
                    key={s.id}
                    className="rapor-avoid-break border-[1.5px] border-dashed border-black rounded-md p-4 flex flex-col justify-between min-h-[60mm] text-black"
                  >
                    <div className="flex items-center gap-2.5 border-b border-black pb-2">
                      {pengaturan.logo_url && (
                        <img
                          src={pengaturan.logo_url}
                          alt={pengaturan.nama_sekolah}
                          className="w-8 h-8 object-contain shrink-0"
                        />
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="text-[9px] font-bold uppercase tracking-wider">
                          Dokumen Rapor Peserta Didik
                        </div>
                        <div className="text-[10.5px] font-bold uppercase truncate">
                          {pengaturan.nama_sekolah}
                        </div>
                      </div>
                    </div>

                    <div className="my-3 space-y-1 text-center">
                      <div className="text-[9px] font-medium uppercase tracking-wider">
                        Nama Peserta Didik
                      </div>
                      <div className="font-display text-[13.5px] font-bold uppercase leading-snug">
                        {s.nama}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-2 border-t border-black text-[10px]">
                      <div className="tabular-nums">
                        <span>NIS/NISN: </span>
                        <span className="font-semibold">{nisNisnLabel}</span>
                      </div>
                      <div className="text-right">
                        <span>Kelas: </span>
                        <span className="font-bold">{s.kelas}</span>
                      </div>
                      <div className="col-span-2 truncate">
                        Wali Kelas: {namaWali} · TA {tahunAjaran}
                      </div>
                    </div>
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
    const pages = chunkArray(students, 20);
    let globalCounter = 0;
    return (
      <div className="space-y-6 print:space-y-0">
        {pages.map((pageStudents, pageIdx) => {
          const isLastPage = pageIdx === pages.length - 1;
          return (
            <section
              key={`tt-page-${pageIdx}`}
              className="rapor-sheet-page rapor-sheet-fixed bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] shrink-0 min-h-[297mm] px-[12mm] py-[10mm] text-black text-[11px] flex flex-col justify-between"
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
                        Nama Peserta Didik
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
                          <td className="border border-black px-2" />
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
                    <div className="font-bold underline">{namaWali}</div>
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

                        {/* C. Program Unggulan */}
                        <div className="rapor-avoid-break mb-4">
                          <div className="rp-section-title font-bold mb-1.5">
                            C. Program Unggulan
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
                              <tr className="align-middle">
                                <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                  1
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
                              <tr className="align-middle">
                                <td className="border border-black py-1.5 px-1.5 text-center tabular-nums">
                                  2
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
                            </tbody>
                          </table>
                        </div>

                        {/* D. Ekstrakurikuler */}
                        <div className="rapor-avoid-break mb-4">
                          <div className="rp-section-title font-bold mb-1.5">
                            D. Ekstrakurikuler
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

                        {/* E–H & Blok Tanda Tangan dijaga bersama agar tanda tangan tidak yatim */}
                        <div className="rapor-avoid-break">
                          {/* E. Ketidakhadiran & F. Catatan Wali Kelas */}
                          <div className="grid grid-cols-12 gap-4 items-stretch mb-4">
                            <div className="col-span-5 flex flex-col">
                              <div className="rp-section-title font-bold mb-1.5">
                                E. Ketidakhadiran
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
                                F. Catatan Wali Kelas
                              </div>
                              <div className="rp-table flex-1 border border-black p-2.5 whitespace-pre-line min-h-[78px]">
                                {(sCatatan?.catatan_wali || '').trim() || '-'}
                              </div>
                            </div>
                          </div>

                          {/* G. Keputusan Kenaikan Kelas / Kelulusan (Semester Genap) */}
                          {showKeputusanBox && (
                            <div className="mb-4">
                              <div className="rp-section-title font-bold mb-1.5">
                                G. Keputusan Kenaikan Kelas / Kelulusan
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
                              {showKeputusanBox ? 'H.' : 'G.'} Tanggapan Orang Tua / Wali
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
