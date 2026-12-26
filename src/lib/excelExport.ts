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

  // Sheet 2: Leger Tanpa Mapel Konversi (P2AT) + Jumlah, Rata-rata, Rank Kelas
  const excludedMapelId = leger.excluded_konversi_mapel_id || null;
  const rankMapels = excludedMapelId
    ? leger.mapel_list.filter((m) => m.id !== excludedMapelId)
    : leger.mapel_list;
  const mapelCount = rankMapels.length;
  const firstMapelColIdx = 3; // No (0), Kelas (1), Nama Siswa (2), Mapel... (3+)
  const lastMapelColIdx = firstMapelColIdx + mapelCount - 1;
  const jumlahColIdx = firstMapelColIdx + mapelCount + 1; // after 'Mapel Terisi'
  const rataColIdx = jumlahColIdx + 1;
  const rankColIdx = rataColIdx + 1;

  const studentStats = leger.students.map((st, rowIdx) => {
    let sum = 0;
    let count = 0;
    let visibleCount = 0;
    const mapelVals = rankMapels.map((m) => {
      const c = st.nilai_by_mapel[m.id];
      if (!c || c.hidden) return '';
      visibleCount += 1;
      if (typeof c.nilai_akhir !== 'number' || !Number.isFinite(c.nilai_akhir)) {
        return '';
      }
      sum += c.nilai_akhir;
      count += 1;
      return c.nilai_akhir;
    });
    const roundedSum = count > 0 ? Math.round(sum * 100) / 100 : null;
    const roundedAvg = count > 0 ? Math.round((sum / count) * 100) / 100 : null;
    return {
      rowIdx,
      kelas: st.kelas,
      nama: st.nama,
      mapelVals,
      filledLabel: `${count}/${visibleCount}`,
      count,
      sum: roundedSum,
      avg: roundedAvg,
    };
  });

  // Group indices by kelas to compute per-class competition ranking (1, 2, 2, 4) by Rata-rata desc (excluding P2AT)
  const indicesByKelas = new Map<string, number[]>();
  for (const stat of studentStats) {
    const bucket = indicesByKelas.get(stat.kelas);
    if (bucket) bucket.push(stat.rowIdx);
    else indicesByKelas.set(stat.kelas, [stat.rowIdx]);
  }

  const rankByRowIdx = new Map<number, number>();
  const contiguousRangeByKelas = new Map<string, {startRow: number; endRow: number} | null>();

  for (const [kelasKey, indices] of indicesByKelas.entries()) {
    // Check if rows for this class are contiguous (1-based Excel row = rowIdx + 2)
    let isContiguous = indices.length > 0;
    for (let i = 1; i < indices.length; i++) {
      if (indices[i] !== indices[i - 1] + 1) {
        isContiguous = false;
        break;
      }
    }
    contiguousRangeByKelas.set(
      kelasKey,
      isContiguous
        ? {
            startRow: indices[0] + 2,
            endRow: indices[indices.length - 1] + 2,
          }
        : null
    );

    const scored = indices
      .map((i) => studentStats[i])
      .filter((s) => s.avg !== null)
      .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));

    let currentRank = 0;
    let prevAvg: number | null = null;
    scored.forEach((s, pos) => {
      if (prevAvg === null || s.avg !== prevAvg) {
        currentRank = pos + 1;
        prevAvg = s.avg;
      }
      rankByRowIdx.set(s.rowIdx, currentRank);
    });
  }

  const rankHeaders = [
    'No',
    'Kelas',
    'Nama Siswa',
    ...rankMapels.map((m) => m.nama),
    'Mapel Terisi',
    'Jumlah',
    'Rata-rata',
    'Rank Kelas',
  ];
  const rankRows: Array<Array<string | number>> = studentStats.map((s, idx) => [
    idx + 1,
    s.kelas,
    s.nama,
    ...s.mapelVals,
    s.filledLabel,
    s.sum !== null ? s.sum : '',
    s.avg !== null ? s.avg : '',
    rankByRowIdx.get(s.rowIdx) ?? '',
  ]);
  const rankAoa = [rankHeaders, ...rankRows];
  const wsRank = XLSX.utils.aoa_to_sheet(rankAoa);

  if (mapelCount > 0 && studentStats.length > 0) {
    const firstMapelCol = XLSX.utils.encode_col(firstMapelColIdx);
    const lastMapelCol = XLSX.utils.encode_col(lastMapelColIdx);
    const jumlahCol = XLSX.utils.encode_col(jumlahColIdx);
    const rataCol = XLSX.utils.encode_col(rataColIdx);
    const rankCol = XLSX.utils.encode_col(rankColIdx);

    for (const s of studentStats) {
      if (s.sum === null || s.avg === null) continue;
      const excelRow = s.rowIdx + 2;
      const sumAddr = `${jumlahCol}${excelRow}`;
      const avgAddr = `${rataCol}${excelRow}`;
      const rankAddr = `${rankCol}${excelRow}`;
      const mapelRange = `${firstMapelCol}${excelRow}:${lastMapelCol}${excelRow}`;

      wsRank[sumAddr] = {
        t: 'n',
        v: s.sum,
        f: `SUM(${mapelRange})`,
        z: '0.##',
      };
      wsRank[avgAddr] = {
        t: 'n',
        v: s.avg,
        f: `IF(COUNT(${mapelRange})=0,"",AVERAGE(${mapelRange}))`,
        z: '0.00',
      };

      const rankVal = rankByRowIdx.get(s.rowIdx);
      if (rankVal !== undefined) {
        const classRange = contiguousRangeByKelas.get(s.kelas);
        if (classRange) {
          const avgRange = `$${rataCol}$${classRange.startRow}:$${rataCol}$${classRange.endRow}`;
          wsRank[rankAddr] = {
            t: 'n',
            v: rankVal,
            f: `IF(${avgAddr}="","",RANK(${avgAddr},${avgRange},0))`,
            z: '0',
          };
        } else {
          wsRank[rankAddr] = {
            t: 'n',
            v: rankVal,
            z: '0',
          };
        }
      }
    }
  }

  wsRank['!cols'] = computeColWidths(rankAoa);
  if (rankRows.length > 0) {
    const lastCol = XLSX.utils.encode_col(rankHeaders.length - 1);
    wsRank['!autofilter'] = {ref: `A1:${lastCol}${rankAoa.length}`};
  }
  XLSX.utils.book_append_sheet(wb, wsRank, 'Leger & Rank Kelas');

  // Sheet 3: Rincian Ujian / RT / RPH / Remidi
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
