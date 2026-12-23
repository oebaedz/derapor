export const DEFAULT_P2AT_TEMPLATES: Record<string, string> = {
  'Sangat Baik': 'Murid menunjukkan penguasaan yang sangat baik dalam {deskripsi}.',
  Baik: 'Murid menunjukkan penguasaan yang baik dalam {deskripsi}.',
  Cukup: 'Murid mulai mampu {deskripsi}, dan perlu penguatan lebih lanjut.',
};

export function normalizeP2atTemplates(raw: unknown): Record<string, string> {
  const result: Record<string, string> = {...DEFAULT_P2AT_TEMPLATES};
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
  if (!obj) return result;
  for (const [k, v] of Object.entries(obj)) {
    const key = String(k || '').trim().slice(0, 60);
    const val = String(v ?? '').trim().slice(0, 400);
    if (key && val) {
      result[key] = val;
    }
  }
  return result;
}

export function cleanRawDeskripsiP2at(raw: string): string {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/[.!;:,]+$/g, '').trim();
  const stripped = s
    .replace(/^(?:murid|siswa|peserta\s+didik)\s+(?:telah\s+|sudah\s+)?(?:mampu|dapat|bisa)\s+/i, '')
    .replace(/^(?:telah\s+|sudah\s+)?(?:mampu|dapat|bisa)\s+/i, '')
    .trim();
  if (stripped) {
    s = stripped;
  }
  if (s.length > 0 && /^[A-Z]/.test(s)) {
    const secondChar = s.charAt(1);
    const isAcronym = secondChar && secondChar === secondChar.toUpperCase() && /[A-Z]/.test(secondChar);
    if (!isAcronym) {
      s = s.charAt(0).toLowerCase() + s.slice(1);
    }
  }
  return s.replace(/[.!;:,]+$/g, '').trim();
}

export function resolveP2atTemplate(
  predikat: string,
  templates?: Record<string, string> | null
): string {
  const map = normalizeP2atTemplates(templates);
  const pTrim = (predikat || '').trim();
  const pLower = pTrim.toLowerCase();

  for (const [key, val] of Object.entries(map)) {
    if (key.trim().toLowerCase() === pLower && val.trim()) {
      return val.trim();
    }
  }
  if (pLower.includes('sangat baik')) return map['Sangat Baik'] || DEFAULT_P2AT_TEMPLATES['Sangat Baik'];
  if (pLower.includes('baik')) return map.Baik || DEFAULT_P2AT_TEMPLATES.Baik;
  if (pLower.includes('cukup') || pLower.includes('kurang') || pLower.includes('perlu')) {
    return map.Cukup || DEFAULT_P2AT_TEMPLATES.Cukup;
  }
  return `Murid menunjukkan penguasaan yang ${pLower || 'baik'} dalam {deskripsi}.`;
}

export function composeP2atDeskripsi(params: {
  rawDeskripsi: string;
  predikat: string;
  level?: string;
  kelasProgram?: string;
  templates?: Record<string, string> | null;
}): string {
  const core = cleanRawDeskripsiP2at(params.rawDeskripsi);
  const pred = (params.predikat || '').trim();
  if (!core || !pred) return '';

  const tpl = resolveP2atTemplate(pred, params.templates);
  let out = tpl
    .replace(/\{deskripsi\}/gi, core)
    .replace(/\{predikat\}/gi, pred)
    .replace(/\{level\}/gi, (params.level || '').trim())
    .replace(/\{kelas_program\}/gi, (params.kelasProgram || '').trim())
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;!?])/g, '$1')
    .replace(/,\s*\./g, '.')
    .replace(/\.{2,}/g, '.')
    .trim();

  if (out) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
    if (!/[.!?]$/.test(out)) out += '.';
  }
  return out;
}
