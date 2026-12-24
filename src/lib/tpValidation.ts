export interface TpValidationResult {
  valid: boolean;
  reason?: string;
  suggested?: string;
}

const SUBJECT_PREFIX_RE =
  /^(?:peserta\s+didik|para\s+siswa|para\s+murid|siswa|murid|pelajar|santri|anak|ananda|anda|ia|dia|kami|kita|mereka|guru|saya|aku)\b[\s,:-]*/i;

const ABILITY_PREFIX_RE =
  /^(?:sudah|telah|belum|mulai|dapat|bisa|mampu|harus|wajib|perlu|hendaknya|hendaklah|sebaiknya|akan|berhasil|mencoba|berusaha)\b[\s,:-]*/i;

const WRAPPER_PHRASE_RE =
  /^(?:menunjukkan\s+(?:penguasaan|kemampuan|pemahaman|keterampilan)(?:\s+yang\s+(?:baik|sangat\s+baik|cukup|kurang))?\s+(?:dalam|pada|terhadap)\s+)/i;

const NON_VERB_ME_BER_WORDS = new Set([
  'mereka',
  'merupakan',
  'menjadi',
  'memang',
  'menurut',
  'melalui',
  'menuju',
  'mengenai',
  'menjelang',
  'bersama',
  'berdasarkan',
  'berbagai',
  'berikut',
  'berbeda',
  'berita',
  'berapa',
  'berawal',
  'berakhir',
  'bernilai',
  'bermakna',
  'berfungsi',
  'berperan',
  'berasal',
  'berisi',
  'berupa',
  'berhubungan',
  'bertujuan',
  'berjudul',
  'bernama',
  'berwarna',
  'berbentuk',
  'memiliki',
  'mendapat',
  'mendapatkan',
]);

const EXTRA_ACTIVE_VERBS = new Set([
  'belajar',
  'bekerja',
  'berdoa',
]);

const ACTIVE_VERB_RE = /^(?:me[a-z]{3,}|ber[a-z]{3,})$/i;

function lowerFirstIfSafe(text: string): string {
  if (!text) return '';
  if (
    text.length >= 2 &&
    text[0] === text[0].toUpperCase() &&
    text[1] === text[1].toUpperCase()
  ) {
    return text;
  }
  return text[0].toLowerCase() + text.slice(1);
}

function stripLeadingWrappers(raw: string): string {
  let s = raw.trim().replace(/\s+/g, ' ');
  for (let i = 0; i < 4; i++) {
    const prev = s;
    s = s
      .replace(SUBJECT_PREFIX_RE, '')
      .replace(WRAPPER_PHRASE_RE, '')
      .replace(ABILITY_PREFIX_RE, '')
      .trim();
    if (s === prev) break;
  }
  return lowerFirstIfSafe(s);
}

function getFirstToken(text: string): {raw: string; clean: string} {
  const m = text.trim().match(/^([^\s,.;:!?()"]+)/);
  const raw = m ? m[1] : '';
  const clean = raw.toLowerCase().replace(/[^a-z-]/g, '');
  return {raw, clean};
}

export function validateTpDeskripsi(rawInput: string): TpValidationResult {
  const trimmed = String(rawInput || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return {valid: false, reason: 'Deskripsi TP wajib diisi.'};
  }
  if (trimmed.length > 400) {
    return {valid: false, reason: 'Deskripsi TP maksimal 400 karakter.'};
  }

  // Check redundant wrapper phrase like "menunjukkan penguasaan dalam ..."
  if (WRAPPER_PHRASE_RE.test(trimmed)) {
    const candidate = stripLeadingWrappers(trimmed);
    const sug = candidate && validateTpDeskripsiInternal(candidate) ? candidate : undefined;
    return {
      valid: false,
      reason:
        'TP tidak perlu diawali frasa "menunjukkan penguasaan/kemampuan". Langsung awali dengan kata kerja aktif (mis. memahami, menjelaskan, menerapkan).',
      suggested: sug,
    };
  }

  // Check subject starter
  const subjMatch = trimmed.match(SUBJECT_PREFIX_RE);
  if (subjMatch) {
    const matched = subjMatch[0].trim().replace(/[,:-]+$/, '');
    const candidate = stripLeadingWrappers(trimmed);
    const sug = candidate && validateTpDeskripsiInternal(candidate) ? candidate : undefined;
    return {
      valid: false,
      reason: `TP tidak boleh diawali subjek ("${matched}"). Langsung awali dengan kata kerja aktif (mis. memahami, menjelaskan, mengidentifikasi).`,
      suggested: sug,
    };
  }

  // Check ability / modal / filler starter
  const abilMatch = trimmed.match(ABILITY_PREFIX_RE);
  if (abilMatch) {
    const matched = abilMatch[0].trim().replace(/[,:-]+$/, '');
    const candidate = stripLeadingWrappers(trimmed);
    const sug = candidate && validateTpDeskripsiInternal(candidate) ? candidate : undefined;
    return {
      valid: false,
      reason: `TP tidak boleh diawali kata kemampuan/bantu ("${matched}"). Langsung awali dengan kata kerja aktif (mis. memahami, menerapkan, mempraktikkan).`,
      suggested: sug,
    };
  }

  const {raw, clean} = getFirstToken(trimmed);
  if (!validateTpDeskripsiInternal(trimmed)) {
    if (/^di[a-z]{3,}$/i.test(clean)) {
      return {
        valid: false,
        reason: `Kata "${raw}" berbentuk pasif. Awali TP dengan kata kerja aktif (mis. memahami, menjelaskan, menerapkan, berdiskusi).`,
      };
    }
    return {
      valid: false,
      reason: `Kata awal "${raw || trimmed}" belum berupa kata kerja aktif. Gunakan awalan kata kerja aktif (me-/ber-, mis. memahami, mengidentifikasi, menganalisis, mempraktikkan, berdiskusi).`,
    };
  }

  return {valid: true};
}

function validateTpDeskripsiInternal(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (SUBJECT_PREFIX_RE.test(trimmed)) return false;
  if (ABILITY_PREFIX_RE.test(trimmed)) return false;
  if (WRAPPER_PHRASE_RE.test(trimmed)) return false;
  const {clean} = getFirstToken(trimmed);
  if (!clean) return false;
  if (EXTRA_ACTIVE_VERBS.has(clean)) return true;
  if (NON_VERB_ME_BER_WORDS.has(clean)) return false;
  return ACTIVE_VERB_RE.test(clean);
}
