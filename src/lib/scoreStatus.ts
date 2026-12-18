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

export function computeClientNilaiAkhir(
  sas: number | null,
  rt: number | null,
  rph: number | null,
  hanyaSas: boolean
): number | null {
  if (hanyaSas) return sas;
  if (sas !== null && rt !== null && rph !== null) {
    return Math.round((sas + rt + rph) / 3);
  }
  return null;
}

export function computeClientEffectiveNilaiAkhir(
  nilaiMurni: number | null,
  nilaiRemidi: number | null | undefined,
  kkm: number
): number | null {
  if (nilaiMurni === null || nilaiMurni === undefined) return null;
  if (nilaiMurni >= kkm) return nilaiMurni;
  if (nilaiRemidi === null || nilaiRemidi === undefined) return nilaiMurni;
  return Math.min(kkm, Math.max(nilaiMurni, nilaiRemidi));
}

