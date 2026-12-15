export type NilaiAkhirStatus = 'empty' | 'tuntas' | 'dekat_kkm' | 'remidi';

/**
 * Menentukan status warna nilai akhir terhadap KKM:
 * - 'tuntas': nilai >= KKM
 * - 'dekat_kkm': selisih 1 s.d. 3 poin di bawah KKM (mis. KKM 75 -> 72, 73, 74) -> biru
 * - 'remidi': lebih dari 3 poin di bawah KKM (mis. KKM 75 -> <= 71) -> merah
 * - 'empty': belum ada nilai akhir
 */
export function getNilaiAkhirStatus(
  nilaiAkhir: number | null | undefined,
  kkm: number
): NilaiAkhirStatus {
  if (nilaiAkhir === null || nilaiAkhir === undefined || !Number.isFinite(nilaiAkhir)) {
    return 'empty';
  }
  if (nilaiAkhir >= kkm) {
    return 'tuntas';
  }
  if (nilaiAkhir >= kkm - 3) {
    return 'dekat_kkm';
  }
  return 'remidi';
}

export function isNearKkmScore(
  nilaiAkhir: number | null | undefined,
  kkm: number
): boolean {
  return getNilaiAkhirStatus(nilaiAkhir, kkm) === 'dekat_kkm';
}
