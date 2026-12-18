import {getExamShortCode} from './examLabel';
import {getNilaiAkhirStatus} from './scoreStatus';
import type {LegerResponse, RemidiItem} from '../types';

function computeColWidths(rows: Array<Array<string | number>>, minWidth = 6, maxWidth = 42) {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, colIdx) => {
      const len = String(cell ?? '').length;
      if (!widths[colIdx] || len + 2 > widths[colIdx]) {
        widths[colIdx] = len + 2;
      }
    });
  }
  return widths.map((w) => ({wch: Math.min(maxWidth, Math.max(minWidth, w))}));
}

export async function exportLegerToExcel(leger: LegerResponse, remidiItems: RemidiItem[]) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const examCode = getExamShortCode(leger.pengaturan?.judul_sumatif);
  const isAllClasses = leger.kelas === 'ALL' || Boolean(leger.is_all_classes);

  // Sheet 1: Leger Nilai Akhir
  const legerHeaders = [
    'No',
    'Kelas',
    'Nama Siswa',
    ...leger.mapel_list.map((m) => m.nama),
    'Mapel Terisi',
  ];
  const legerRows = leger.students.map((st, idx) => {
    const mapelVals = leger.mapel_list.map((m) => {
      const c = st.nilai_by_mapel[m.id];
      if (!c || c.hidden) return '';
      return c.nilai_akhir !== null ? c.nilai_akhir : '';
    });
    return [idx + 1, st.kelas, st.nama, ...mapelVals, `${st.terisi_mapel}/${st.total_mapel}`];
  });
  const legerAoa = [legerHeaders, ...legerRows];
  const wsLeger = XLSX.utils.aoa_to_sheet(legerAoa);
  wsLeger['!cols'] = computeColWidths(legerAoa);
  const legerSheetName = isAllClasses ? 'Leger Semua Kelas' : `Leger ${leger.kelas}`.slice(0, 31);
  XLSX.utils.book_append_sheet(wb, wsLeger, legerSheetName);

  // Sheet 2: Rincian Ujian / RT / RPH / Remidi
  const detailHeaders = [
    'No',
    'Kelas',
    'Nama Siswa',
    'Mata Pelajaran',
    examCode,
    'RT',
    'RPH',
    'Nilai Murni',
    'Nilai Remidi',
    'Nilai Akhir',
    'KKM',
    'Keterangan',
  ];
  const detailRows: Array<Array<string | number>> = [];
  let rowCounter = 1;
  for (const st of leger.students) {
    for (const m of leger.mapel_list) {
      const c = st.nilai_by_mapel[m.id];
      if (c?.hidden) continue;
      const status = getNilaiAkhirStatus(c?.nilai_akhir, m.kkm);
      const ket =
        status === 'empty'
          ? 'Belum Lengkap'
          : status === 'dekat_kkm'
            ? 'Dekat KKM (1-3 poin)'
            : status === 'remidi'
              ? 'Remidi'
              : c?.tuntas_remidi
                ? 'Tuntas (Remidi)'
                : 'Tuntas';
      detailRows.push([
        rowCounter++,
        st.kelas,
        st.nama,
        m.nama,
        c?.sas ?? '',
        m.hanya_sas ? '-' : (c?.rt ?? ''),
        m.hanya_sas ? '-' : (c?.rph ?? ''),
        c?.nilai_akhir_murni ?? c?.nilai_akhir ?? '',
        c?.nilai_remidi ?? '',
        c?.nilai_akhir ?? '',
        m.kkm,
        ket,
      ]);
    }
  }
  const detailAoa = [detailHeaders, ...detailRows];
  const wsDetail = XLSX.utils.aoa_to_sheet(detailAoa);
  wsDetail['!cols'] = computeColWidths(detailAoa);
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian Nilai');

  // Sheet 3: Daftar Remidi (per siswa x mapel)
  const remidiHeaders = [
    'No',
    'Kelas',
    'Nama Siswa',
    'Mata Pelajaran',
    'Nilai Murni',
    'Nilai Remidi',
    'Nilai Akhir',
    'KKM',
    'Status',
  ];
  const classRemidi = isAllClasses ? remidiItems : remidiItems.filter((r) => r.kelas === leger.kelas);
  const remidiRows = classRemidi.map((r, i) => {
    const status = getNilaiAkhirStatus(r.nilai_akhir, r.kkm);
    const diff = r.kkm - r.nilai_akhir;
    return [
      i + 1,
      r.kelas,
      r.siswa_nama,
      r.mapel_nama,
      r.nilai_akhir_murni ?? r.nilai_akhir,
      r.nilai_remidi ?? '',
      r.nilai_akhir,
      r.kkm,
      status === 'dekat_kkm' ? `Dekat KKM (-${diff})` : `Remidi (-${diff})`,
    ];
  });
  const remidiAoa = [remidiHeaders, ...remidiRows];
  const wsRemidi = XLSX.utils.aoa_to_sheet(remidiAoa);
  wsRemidi['!cols'] = computeColWidths(remidiAoa);
  XLSX.utils.book_append_sheet(wb, wsRemidi, 'Daftar Remidi');

  // Sheet 4: Daftar Siswa Remidi (per siswa dengan kolom daftar mapel + KKM)
  const siswaRemidiHeaders = [
    'No',
    'Kelas',
    'Nama Siswa',
    'Jml Remidi',
    ...leger.mapel_list.map((m) => `${m.nama} (KKM ${m.kkm})`),
    'Daftar Mapel Remidi',
  ];
  const siswaRemidiRows: Array<Array<string | number>> = [];
  let siswaRemidiNo = 1;
  for (const st of leger.students) {
    const remidiSummary: string[] = [];
    const mapelCols: Array<string | number> = [];
    let remidiCount = 0;

    for (const m of leger.mapel_list) {
      const c = st.nilai_by_mapel[m.id];
      if (!c || c.hidden || c.nilai_akhir === null || c.nilai_akhir >= m.kkm) {
        mapelCols.push('');
      } else {
        remidiCount++;
        mapelCols.push(c.nilai_akhir);
        remidiSummary.push(`${m.nama} (${c.nilai_akhir} / KKM ${m.kkm})`);
      }
    }

    if (remidiCount > 0) {
      siswaRemidiRows.push([
        siswaRemidiNo++,
        st.kelas,
        st.nama,
        remidiCount,
        ...mapelCols,
        remidiSummary.join(', '),
      ]);
    }
  }
  const siswaRemidiAoa = [siswaRemidiHeaders, ...siswaRemidiRows];
  const wsSiswaRemidi = XLSX.utils.aoa_to_sheet(siswaRemidiAoa);
  wsSiswaRemidi['!cols'] = computeColWidths(siswaRemidiAoa, 8, 56);
  XLSX.utils.book_append_sheet(wb, wsSiswaRemidi, 'Daftar Siswa Remidi');

  const filename = isAllClasses
    ? 'Leger_Nilai_Semua_Kelas.xlsx'
    : `Leger_Nilai_${leger.kelas.replace(/\s+/g, '_')}.xlsx`;
  XLSX.writeFile(wb, filename);
}
