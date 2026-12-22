export function computeNilaiAkhir(
  sas: number | null,
  rt: number | null,
  rph: number | null,
  hanyaSas: boolean
): number | null {
  if (hanyaSas) {
    return sas !== null && sas !== undefined ? sas : null;
  }
  if (
    sas !== null &&
    sas !== undefined &&
    rt !== null &&
    rt !== undefined &&
    rph !== null &&
    rph !== undefined
  ) {
    return Math.round((sas + rt + rph) / 3);
  }
  return null;
}

export function computeEffectiveNilaiAkhir(
  nilaiMurni: number | null,
  nilaiRemidi: number | null | undefined,
  kkm: number
): number | null {
  if (nilaiMurni === null || nilaiMurni === undefined) {
    return null;
  }
  if (nilaiMurni >= kkm) {
    return nilaiMurni;
  }
  if (nilaiRemidi === null || nilaiRemidi === undefined) {
    return nilaiMurni;
  }
  return Math.min(kkm, Math.max(nilaiMurni, nilaiRemidi));
}

export type KatrolModeOverride = 'default' | 'non_remidi' | 'pasca_remidi';

export interface KatrolRule {
  poin_tambah: number;
  batas_atas: number;
  hanya_non_remidi?: boolean;
}

export function normalizeKatrolModeOverride(raw: unknown): KatrolModeOverride {
  if (raw === 'non_remidi' || raw === 'pasca_remidi') return raw;
  return 'default';
}

export function resolveKatrolHanyaNonRemidi(
  override: KatrolModeOverride | undefined,
  globalDefault: boolean
): boolean {
  if (override === 'non_remidi') return true;
  if (override === 'pasca_remidi') return false;
  return Boolean(globalDefault);
}

export function applyKatrolNilai(
  nilaiPascaRemidi: number | null,
  kkm: number,
  katrol?: KatrolRule | null,
  nilaiAkhirMurni?: number | null
): number | null {
  if (nilaiPascaRemidi === null || nilaiPascaRemidi === undefined) {
    return null;
  }
  if (!katrol || katrol.poin_tambah <= 0) {
    return nilaiPascaRemidi;
  }
  if (nilaiPascaRemidi < kkm) {
    return nilaiPascaRemidi;
  }
  if (katrol.hanya_non_remidi) {
    const murni = nilaiAkhirMurni !== undefined ? nilaiAkhirMurni : nilaiPascaRemidi;
    if (murni === null || murni < kkm) {
      return nilaiPascaRemidi;
    }
  }
  const rawCap =
    Number.isFinite(katrol.batas_atas) && katrol.batas_atas > 0
      ? Math.round(katrol.batas_atas)
      : 100;
  const cap = Math.min(100, Math.max(kkm, rawCap));
  const boosted = Math.round(nilaiPascaRemidi + katrol.poin_tambah);
  return Math.max(nilaiPascaRemidi, Math.min(cap, boosted));
}

export function computeNilaiBundle(params: {
  sas: number | null;
  rt: number | null;
  rph: number | null;
  nilaiRemidi: number | null | undefined;
  hanyaSas: boolean;
  kkm: number;
  katrol?: KatrolRule | null;
}) {
  const {sas, rt, rph, hanyaSas, kkm, katrol} = params;
  const nilaiRemidi =
    params.nilaiRemidi !== null && params.nilaiRemidi !== undefined ? params.nilaiRemidi : null;
  const nilaiAkhirMurni = computeNilaiAkhir(sas, rt, rph, hanyaSas);
  const nilaiPascaRemidi = computeEffectiveNilaiAkhir(nilaiAkhirMurni, nilaiRemidi, kkm);
  const nilaiAkhir = applyKatrolNilai(nilaiPascaRemidi, kkm, katrol, nilaiAkhirMurni);
  const perluRemidi = nilaiAkhirMurni !== null && nilaiAkhirMurni < kkm;
  const remidi = isRemidi(nilaiPascaRemidi, kkm);
  const tuntasRemidi = perluRemidi && !remidi && nilaiPascaRemidi !== null;
  return {
    nilai_akhir_murni: nilaiAkhirMurni,
    nilai_remidi: nilaiRemidi,
    nilai_akhir: nilaiAkhir,
    remidi,
    perlu_remidi: perluRemidi,
    tuntas_remidi: tuntasRemidi,
    input_lengkap: isInputLengkap(sas, rt, rph, hanyaSas),
  };
}

export function isInputLengkap(
  sas: number | null,
  rt: number | null,
  rph: number | null,
  hanyaSas: boolean
): boolean {
  if (hanyaSas) {
    return sas !== null && sas !== undefined;
  }
  return rt !== null && rt !== undefined && rph !== null && rph !== undefined;
}

export function isRemidi(nilaiAkhir: number | null, kkm: number): boolean {
  return nilaiAkhir !== null && nilaiAkhir < kkm;
}

export function parseScoreValue(raw: unknown): {valid: boolean; value: number | null} {
  if (raw === null || raw === undefined || raw === '') {
    return {valid: true, value: null};
  }
  if (typeof raw === 'string' && raw.trim() === '') {
    return {valid: true, value: null};
  }
  const str = String(raw).trim().replace(',', '.');
  const num = Number(str);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 100) {
    return {valid: false, value: null};
  }
  return {valid: true, value: num};
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
