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

export function computeNilaiBundle(params: {
  sas: number | null;
  rt: number | null;
  rph: number | null;
  nilaiRemidi: number | null | undefined;
  hanyaSas: boolean;
  kkm: number;
}) {
  const {sas, rt, rph, hanyaSas, kkm} = params;
  const nilaiRemidi =
    params.nilaiRemidi !== null && params.nilaiRemidi !== undefined ? params.nilaiRemidi : null;
  const nilaiAkhirMurni = computeNilaiAkhir(sas, rt, rph, hanyaSas);
  const nilaiAkhir = computeEffectiveNilaiAkhir(nilaiAkhirMurni, nilaiRemidi, kkm);
  const perluRemidi = nilaiAkhirMurni !== null && nilaiAkhirMurni < kkm;
  const remidi = isRemidi(nilaiAkhir, kkm);
  const tuntasRemidi = perluRemidi && !remidi && nilaiAkhir !== null;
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
