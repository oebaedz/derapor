import type {
  EydCatatanWaliConfig,
  EydCheckMode,
  EydConfig,
  EydCorrectionRule,
} from '../types';

export const DEFAULT_EYD_PREDIKAT_LIST: string[] = [
  'mampu',
  'menunjukkan',
  'memahami',
  'menguasai',
  'aktif',
  'mengikuti',
  'perlu',
  'sudah',
  'telah',
  'dapat',
  'berhasil',
  'menyelesaikan',
  'memiliki',
  'mulai',
  'menerapkan',
  'membiasakan',
  'terbiasa',
  'menjaga',
  'berperan',
  'berpartisipasi',
  'menghafal',
  'membaca',
  'menulis',
  'meningkatkan',
  'bekerja',
  'disiplin',
  'rajin',
  'kreatif',
  'mandiri',
  'berkembang',
];

export const DEFAULT_EYD_EXCLUDE_LIST: string[] = [
  'KANVAS',
  'Tahfizh',
  'Kitab Kuning',
  'ASAS',
  'P2AT',
  'Pramuka',
  'Hadis',
  'Tajwid',
  'Tilawah',
  'Murojaah',
  'Diniyah',
  "Al-Qur'an",
];

export const DEFAULT_EYD_IMPERATIF_LIST: string[] = [
  'pertahankan',
  'tingkatkan',
  'kembangkan',
  'terus',
  'tetap',
  'tetaplah',
  'biasakan',
  'jaga',
  'perbaiki',
  'perbanyak',
  'kurangi',
  'manfaatkan',
  'optimalkan',
  'lakukan',
  'laksanakan',
  'ikuti',
  'lanjutkan',
  'perhatikan',
  'pelihara',
  'terapkan',
  'amalkan',
  'patuhi',
  'siapkan',
  'persiapkan',
  'hindari',
  'tunjukkan',
  'berusaha',
  'berlatih',
  'berjuang',
  'jadilah',
  'semoga',
  'selamat',
  'mari',
  'ayo',
  'semangat',
  'fokus',
  'disiplin',
  'tekun',
  'rajin',
  'giat',
  'konsisten',
  'lebih',
  'mohon',
  'diharapkan',
  'harapan',
];

export const DEFAULT_EYD_CATATAN_WALI_CONFIG: EydCatatanWaliConfig = {
  aktif: true,
  wajib_awalan_aktif: false,
  awalan_subjek: [],
  cek_predikat_aktif: true,
  kata_imperatif: [...DEFAULT_EYD_IMPERATIF_LIST],
  min_kata_aktif: true,
  min_kata: 5,
  wajib_kapital_awal: true,
  wajib_titik_akhir: true,
  cek_ejaan_dasar: true,
};

export const DEFAULT_EYD_CONFIG: EydConfig = {
  aktif: true,
  wajib_awalan_aktif: true,
  awalan_subjek: ['Murid'],
  cek_predikat_aktif: true,
  kata_kerja_predikat: [...DEFAULT_EYD_PREDIKAT_LIST],
  min_kata_aktif: true,
  min_kata: 5,
  wajib_kapital_awal: true,
  wajib_titik_akhir: true,
  cek_ejaan_dasar: true,
  koreksi_kustom: [],
  exclude_kata: [...DEFAULT_EYD_EXCLUDE_LIST],
  catatan_wali: {
    ...DEFAULT_EYD_CATATAN_WALI_CONFIG,
    awalan_subjek: [],
    kata_imperatif: [...DEFAULT_EYD_IMPERATIF_LIST],
  },
};

// Built-in informal abbreviations, common non-standard KBBI/EYD words, and di- preposition/prefix fixes
const BUILTIN_WORD_FIXES: ReadonlyArray<EydCorrectionRule> = [
  // Singkatan informal
  {salah: 'yg', benar: 'yang'},
  {salah: 'dgn', benar: 'dengan'},
  {salah: 'utk', benar: 'untuk'},
  {salah: 'dlm', benar: 'dalam'},
  {salah: 'tdk', benar: 'tidak'},
  {salah: 'sdh', benar: 'sudah'},
  {salah: 'blm', benar: 'belum'},
  {salah: 'krn', benar: 'karena'},
  {salah: 'tsb', benar: 'tersebut'},
  {salah: 'bbrp', benar: 'beberapa'},
  {salah: 'jgn', benar: 'jangan'},
  {salah: 'skrg', benar: 'sekarang'},
  {salah: 'bgt', benar: 'sangat'},
  {salah: 'pd', benar: 'pada'},
  {salah: 'dr', benar: 'dari'},
  {salah: 'dg', benar: 'dengan'},
  {salah: 'sgt', benar: 'sangat'},
  {salah: 'msh', benar: 'masih'},
  {salah: 'dpt', benar: 'dapat'},
  {salah: 'shg', benar: 'sehingga'},
  {salah: 'smg', benar: 'semoga'},
  {salah: 'lbh', benar: 'lebih'},
  // Kata tidak baku / typo umum rapor
  {salah: 'aktifitas', benar: 'aktivitas'},
  {salah: 'kreatifitas', benar: 'kreativitas'},
  {salah: 'efektifitas', benar: 'efektivitas'},
  {salah: 'produktifitas', benar: 'produktivitas'},
  {salah: 'sportifitas', benar: 'sportivitas'},
  {salah: 'praktek', benar: 'praktik'},
  {salah: 'mepraktikkan', benar: 'mempraktikkan'},
  {salah: 'mempraktekan', benar: 'mempraktikkan'},
  {salah: 'mepraktekan', benar: 'mempraktikkan'},
  {salah: 'mempraktekkan', benar: 'mempraktikkan'},
  {salah: 'analisa', benar: 'analisis'},
  {salah: 'merubah', benar: 'mengubah'},
  {salah: 'trampil', benar: 'terampil'},
  {salah: 'faham', benar: 'paham'},
  {salah: 'nasehat', benar: 'nasihat'},
  {salah: 'resiko', benar: 'risiko'},
  {salah: 'sistim', benar: 'sistem'},
  {salah: 'hakekat', benar: 'hakikat'},
  {salah: 'ijin', benar: 'izin'},
  {salah: 'berfikir', benar: 'berpikir'},
  {salah: 'obyek', benar: 'objek'},
  {salah: 'subyek', benar: 'subjek'},
  {salah: 'sholat', benar: 'salat'},
  {salah: 'kerjasama', benar: 'kerja sama'},
  {salah: 'tanggungjawab', benar: 'tanggung jawab'},
  {salah: 'orangtua', benar: 'orang tua'},
  {salah: 'terimakasih', benar: 'terima kasih'},
  {salah: 'jadual', benar: 'jadwal'},
  {salah: 'apotik', benar: 'apotek'},
  {salah: 'atlit', benar: 'atlet'},
  {salah: 'cidera', benar: 'cedera'},
  {salah: 'detil', benar: 'detail'},
  {salah: 'hadits', benar: 'hadis'},
  {salah: 'hapal', benar: 'hafal'},
  {salah: 'kwalitas', benar: 'kualitas'},
  {salah: 'kwantitas', benar: 'kuantitas'},
  {salah: 'lembab', benar: 'lembap'},
  {salah: 'metoda', benar: 'metode'},
  {salah: 'negri', benar: 'negeri'},
  {salah: 'raport', benar: 'rapor'},
  {salah: 'rapot', benar: 'rapor'},
  {salah: 'standart', benar: 'standar'},
  {salah: 'tehnik', benar: 'teknik'},
  {salah: 'tekhnik', benar: 'teknik'},
  {salah: 'terlanjur', benar: 'telanjur'},
  {salah: 'tahfidz', benar: 'Tahfizh'},
  {salah: 'kadang2', benar: 'kadang-kadang'},
  {salah: 'masing2', benar: 'masing-masing'},
  {salah: 'sehari2', benar: 'sehari-hari'},
  {salah: 'baik2', benar: 'baik-baik'},
  {salah: 'tugas2', benar: 'tugas-tugas'},
  {salah: 'kegiatan2', benar: 'kegiatan-kegiatan'},
  {salah: 'siswa2', benar: 'siswa-siswa'},
  // Kata depan "di" yang salah digabung
  {salah: 'didalam', benar: 'di dalam'},
  {salah: 'diatas', benar: 'di atas'},
  {salah: 'dibawah', benar: 'di bawah'},
  {salah: 'disamping', benar: 'di samping'},
  {salah: 'disini', benar: 'di sini'},
  {salah: 'disitu', benar: 'di situ'},
  {salah: 'disana', benar: 'di sana'},
  {salah: 'dikelas', benar: 'di kelas'},
  {salah: 'disekolah', benar: 'di sekolah'},
  {salah: 'dirumah', benar: 'di rumah'},
  {salah: 'diluar', benar: 'di luar'},
  {salah: 'diantara', benar: 'di antara'},
  {salah: 'didepan', benar: 'di depan'},
  {salah: 'dibelakang', benar: 'di belakang'},
  {salah: 'ditengah', benar: 'di tengah'},
  {salah: 'disetiap', benar: 'di setiap'},
  {salah: 'dilingkungan', benar: 'di lingkungan'},
  {salah: 'dimasyarakat', benar: 'di masyarakat'},
  {salah: 'dimasjid', benar: 'di masjid'},
  {salah: 'dilapangan', benar: 'di lapangan'},
  {salah: 'dikamar', benar: 'di kamar'},
  // Imbuhan "di-" pasif yang salah dipisah
  {salah: 'di lakukan', benar: 'dilakukan'},
  {salah: 'di kerjakan', benar: 'dikerjakan'},
  {salah: 'di tingkatkan', benar: 'ditingkatkan'},
  {salah: 'di capai', benar: 'dicapai'},
  {salah: 'di bimbing', benar: 'dibimbing'},
  {salah: 'di pelajari', benar: 'dipelajari'},
  {salah: 'di sampaikan', benar: 'disampaikan'},
  {salah: 'di pahami', benar: 'dipahami'},
  {salah: 'di ikuti', benar: 'diikuti'},
  {salah: 'di kuasai', benar: 'dikuasai'},
  {salah: 'di selesaikan', benar: 'diselesaikan'},
  {salah: 'di berikan', benar: 'diberikan'},
  {salah: 'di harapkan', benar: 'diharapkan'},
  {salah: 'di biasakan', benar: 'dibiasakan'},
  {salah: 'di terapkan', benar: 'diterapkan'},
  {salah: 'di jaga', benar: 'dijaga'},
  {salah: 'di kembangkan', benar: 'dikembangkan'},
  {salah: 'di latih', benar: 'dilatih'},
  {salah: 'di hafal', benar: 'dihafal'},
  {salah: 'di hafalkan', benar: 'dihafalkan'},
  {salah: 'di peroleh', benar: 'diperoleh'},
  {salah: 'di nilai', benar: 'dinilai'},
  {salah: 'di tuliskan', benar: 'dituliskan'},
  {salah: 'di tulis', benar: 'ditulis'},
  {salah: 'di baca', benar: 'dibaca'},
  {salah: 'di ingat', benar: 'diingat'},
  {salah: 'di pertahankan', benar: 'dipertahankan'},
  {salah: 'di dukung', benar: 'didukung'},
  {salah: 'di arahkan', benar: 'diarahkan'},
  {salah: 'di ulang', benar: 'diulang'},
  {salah: 'di ulangi', benar: 'diulangi'},
  {salah: 'di amalkan', benar: 'diamalkan'},
  {salah: 'di patuhi', benar: 'dipatuhi'},
  {salah: 'di laksanakan', benar: 'dilaksanakan'},
  {salah: 'di tunjukkan', benar: 'ditunjukkan'},
  {salah: 'di ajar', benar: 'diajar'},
  {salah: 'di ajarkan', benar: 'diajarkan'},
  {salah: 'di bentuk', benar: 'dibentuk'},
  {salah: 'di bangun', benar: 'dibangun'},
  {salah: 'di buat', benar: 'dibuat'},
  {salah: 'di gunakan', benar: 'digunakan'},
  {salah: 'di hadapi', benar: 'dihadapi'},
  {salah: 'di hasilkan', benar: 'dihasilkan'},
  {salah: 'di jelaskan', benar: 'dijelaskan'},
  {salah: 'di kelola', benar: 'dikelola'},
  {salah: 'di ketahui', benar: 'diketahui'},
  {salah: 'di lihat', benar: 'dilihat'},
  {salah: 'di mulai', benar: 'dimulai'},
  {salah: 'di perbaiki', benar: 'diperbaiki'},
  {salah: 'di perhatikan', benar: 'diperhatikan'},
  {salah: 'di praktekan', benar: 'dipraktikkan'},
  {salah: 'di praktikkan', benar: 'dipraktikkan'},
  {salah: 'di sebut', benar: 'disebut'},
  {salah: 'di sebutkan', benar: 'disebutkan'},
  {salah: 'di terima', benar: 'diterima'},
];

// Words that may legitimately be followed directly by a digit (avoid false positives like "juz2", "bab2")
const NUMBERED_NOUN_SKIP_SET = new Set<string>([
  'bab',
  'juz',
  'ayat',
  'surat',
  'surah',
  'halaman',
  'hal',
  'kelas',
  'tahap',
  'level',
  'semester',
  'poin',
  'nomor',
  'pasal',
  'bagian',
  'kelompok',
  'paket',
  'modul',
  'materi',
  'pertemuan',
  'minggu',
  'bulan',
  'hari',
  'sesi',
  'tim',
  'regu',
  'sub',
  'versi',
  'edisi',
  'seri',
  'tahun',
  'ruang',
  'gedung',
  'lantai',
  'baris',
  'kolom',
  'gelombang',
  'ujian',
  'ulangan',
  'latihan',
  'soal',
  'opsi',
  'tipe',
  'jenis',
  'model',
  'kode',
  'jalur',
  'zona',
  'blok',
  'grup',
  'rank',
  'juara',
]);

// Common Indonesian words that should be lowercase when appearing mid-sentence
const COMMON_LOWERCASE_WORDS = new Set<string>([
  ...DEFAULT_EYD_PREDIKAT_LIST.map((w) => w.toLowerCase()),
  ...DEFAULT_EYD_IMPERATIF_LIST.map((w) => w.toLowerCase()),
  'dalam', 'dengan', 'untuk', 'pada', 'dari', 'dan', 'atau', 'serta', 'yang', 'juga',
  'tetapi', 'namun', 'karena', 'sehingga', 'agar', 'supaya', 'secara', 'lebih', 'terus',
  'tetap', 'selalu', 'sering', 'kadang', 'belum', 'tidak', 'bukan', 'masih', 'akan',
  'bisa', 'harus', 'bila', 'jika', 'saat', 'ketika', 'sambil', 'tentang', 'melalui',
  'sesuai', 'antara', 'sebagai', 'hingga', 'sampai', 'setelah', 'sebelum', 'selama',
  'tanpa', 'hanya', 'sudah', 'telah', 'sangat', 'cukup', 'kurang', 'baik', 'buruk',
  'cepat', 'tepat', 'benar', 'salah', 'mudah', 'sulit', 'banyak', 'sedikit', 'semua',
  'seluruh', 'setiap', 'beberapa', 'sebagian', 'lain', 'lainnya', 'sendiri', 'bersama',
  'secara', 'saling', 'makin', 'semakin', 'hampir', 'agak', 'cenderung', 'utama',
  'pertama', 'kedua', 'ketiga', 'baru', 'lama', 'besar', 'kecil', 'tinggi', 'rendah',
  'mempraktikkan', 'menjelaskan', 'menyebutkan', 'menyimpulkan', 'mengidentifikasi',
  'menganalisis', 'membuat', 'menyusun', 'menghitung', 'menceritakan', 'menggunakan',
  'mengamati', 'mengenal', 'membedakan', 'membandingkan', 'menampilkan', 'menghargai',
  'menghormati', 'menaati', 'mematuhi', 'membantu', 'menolong', 'mendorong', 'mengajak',
  'mengarahkan', 'mendengarkan', 'menyimak', 'mengungkapkan', 'menyampaikan', 'menerima',
  'mengembangkan', 'mempertahankan', 'memperbaiki', 'memperhatikan', 'melatih', 'mengerjakan',
  'melaksanakan', 'mengamalkan', 'mengikuti', 'menguasai', 'memahami', 'menunjukkan',
  'menyelesaikan', 'memiliki', 'menerapkan', 'membiasakan', 'menjaga', 'berperan',
  'berpartisipasi', 'menghafal', 'membaca', 'menulis', 'meningkatkan', 'bekerja',
  'berusaha', 'berlatih', 'berdiskusi', 'bertanya', 'menjawab', 'berkomunikasi',
  'berinteraksi', 'berkreasi', 'berinovasi', 'beradaptasi', 'bertanggung', 'beribadah',
  'berdoa', 'bersikap', 'berperilaku', 'bersemangat', 'berani', 'berpikir', 'mengikuti',
  'ditingkatkan', 'diperhatikan', 'dikembangkan', 'dibiasakan', 'diterapkan', 'dilatih',
  'dikuasai', 'dipahami', 'diselesaikan', 'diharapkan', 'dipertahankan', 'diikuti',
  'dikerjakan', 'dilakukan', 'dibimbing', 'diarahkan', 'didukung', 'dicapai', 'diberikan',
  'dipelajari', 'disampaikan', 'dijaga', 'dinilai', 'diperoleh', 'ditulis', 'dibaca',
  'diingat', 'diulang', 'diulangi', 'diamalkan', 'dipatuhi', 'dilaksanakan', 'ditunjukkan',
  'dipraktikkan', 'tercapai', 'terlihat', 'tampak', 'terbiasa', 'terlatih', 'terkendali',
  'teratur', 'tertib', 'terampil', 'tekun', 'teliti', 'cermat', 'giat', 'antusias',
  'fokus', 'konsisten', 'jujur', 'peduli', 'sopan', 'santun', 'ramah', 'rendah', 'hati',
  'percaya', 'diri', 'kerja', 'sama', 'tanggung', 'jawab', 'rapi', 'bersih', 'sehat',
  'kuat', 'lancar', 'fasih', 'tegas', 'jelas', 'aktif', 'kreatif', 'mandiri', 'disiplin',
  'rajin', 'kompak', 'kooperatif', 'inovatif', 'produktif', 'positif', 'optimal', 'maksimal',
  'minimal', 'signifikan', 'konsisten', 'rutin', 'sungguh-sungguh', 'masing-masing',
  'teman-teman', 'tugas-tugas', 'kegiatan-kegiatan', 'sehari-hari', 'baik-baik', 'kadang-kadang',
  'siswa', 'murid', 'kelas', 'sekolah', 'rumah', 'kegiatan', 'materi', 'tugas', 'pembelajaran',
  'pelajaran', 'latihan', 'praktik', 'sikap', 'keterampilan', 'pengetahuan', 'kemampuan',
  'pemahaman', 'penguasaan', 'hasil', 'karya', 'proyek', 'semangat', 'nilai', 'capaian',
  'perkembangan', 'bimbingan', 'pendampingan', 'arahan', 'instruksi', 'aturan', 'waktu',
  'teman', 'guru', 'orang', 'tua', 'lingkungan', 'masyarakat', 'masjid', 'lapangan',
  'konsep', 'dasar', 'lanjutan', 'harian', 'mingguan', 'kelompok', 'individu', 'diskusi',
  'presentasi', 'evaluasi', 'ujian', 'prosedur', 'langkah', 'cara', 'teknik', 'metode',
  'hafalan', 'bacaan', 'tulisan', 'perilaku', 'kebiasaan', 'ibadah', 'akhlak', 'adab',
  'karakter', 'prestasi', 'potensi', 'minat', 'bakat', 'keaktifan', 'kehadiran', 'kedisiplinan',
  'kerapian', 'kebersihan', 'ketelitian', 'ketekunan', 'keberanian', 'kejujuran', 'kepedulian',
  'kesopanan', 'kekompakan', 'kreativitas', 'kemandirian', 'motivasi', 'inisiatif', 'empati',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function dedupeStrings(items: unknown, maxLen: number, maxCount: number): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const cleaned = String(item ?? '').trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function normalizeCatatanWaliConfig(raw?: unknown): EydCatatanWaliConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_EYD_CATATAN_WALI_CONFIG,
      awalan_subjek: [],
      kata_imperatif: [...DEFAULT_EYD_IMPERATIF_LIST],
    };
  }
  const obj = raw as Record<string, unknown>;
  const hasAwalan = Object.prototype.hasOwnProperty.call(obj, 'awalan_subjek');
  const hasImperatif = Object.prototype.hasOwnProperty.call(obj, 'kata_imperatif');
  const rawMinKata = Number(obj.min_kata);
  const minKata =
    Number.isFinite(rawMinKata) && rawMinKata >= 1
      ? Math.min(50, Math.round(rawMinKata))
      : DEFAULT_EYD_CATATAN_WALI_CONFIG.min_kata;

  return {
    aktif:
      typeof obj.aktif === 'boolean'
        ? obj.aktif
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.aktif,
    wajib_awalan_aktif:
      typeof obj.wajib_awalan_aktif === 'boolean'
        ? obj.wajib_awalan_aktif
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.wajib_awalan_aktif,
    awalan_subjek: hasAwalan ? dedupeStrings(obj.awalan_subjek, 40, 30) : [],
    cek_predikat_aktif:
      typeof obj.cek_predikat_aktif === 'boolean'
        ? obj.cek_predikat_aktif
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.cek_predikat_aktif,
    kata_imperatif: hasImperatif
      ? dedupeStrings(obj.kata_imperatif, 40, 120)
      : [...DEFAULT_EYD_IMPERATIF_LIST],
    min_kata_aktif:
      typeof obj.min_kata_aktif === 'boolean'
        ? obj.min_kata_aktif
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.min_kata_aktif,
    min_kata: minKata,
    wajib_kapital_awal:
      typeof obj.wajib_kapital_awal === 'boolean'
        ? obj.wajib_kapital_awal
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.wajib_kapital_awal,
    wajib_titik_akhir:
      typeof obj.wajib_titik_akhir === 'boolean'
        ? obj.wajib_titik_akhir
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.wajib_titik_akhir,
    cek_ejaan_dasar:
      typeof obj.cek_ejaan_dasar === 'boolean'
        ? obj.cek_ejaan_dasar
        : DEFAULT_EYD_CATATAN_WALI_CONFIG.cek_ejaan_dasar,
  };
}

export function normalizeEydConfig(raw?: unknown): EydConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_EYD_CONFIG,
      awalan_subjek: [...DEFAULT_EYD_CONFIG.awalan_subjek],
      kata_kerja_predikat: [...DEFAULT_EYD_CONFIG.kata_kerja_predikat],
      koreksi_kustom: [],
      exclude_kata: [...DEFAULT_EYD_CONFIG.exclude_kata],
      catatan_wali: normalizeCatatanWaliConfig(undefined),
    };
  }
  const obj = raw as Record<string, unknown>;
  const hasAwalan = Object.prototype.hasOwnProperty.call(obj, 'awalan_subjek');
  const hasPredikat = Object.prototype.hasOwnProperty.call(obj, 'kata_kerja_predikat');
  const hasExclude = Object.prototype.hasOwnProperty.call(obj, 'exclude_kata');

  const awalanSubjek = hasAwalan
    ? dedupeStrings(obj.awalan_subjek, 40, 30)
    : [...DEFAULT_EYD_CONFIG.awalan_subjek];
  const kataKerjaPredikat = hasPredikat
    ? dedupeStrings(obj.kata_kerja_predikat, 40, 120)
    : [...DEFAULT_EYD_CONFIG.kata_kerja_predikat];
  const excludeKata = hasExclude
    ? dedupeStrings(obj.exclude_kata, 60, 120)
    : [...DEFAULT_EYD_CONFIG.exclude_kata];

  const koreksiKustom: EydCorrectionRule[] = [];
  if (Array.isArray(obj.koreksi_kustom)) {
    const seenSalah = new Set<string>();
    for (const entry of obj.koreksi_kustom) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const salah = String(rec.salah ?? '').trim().slice(0, 60);
      const benar = String(rec.benar ?? '').trim().slice(0, 80);
      if (!salah || !benar) continue;
      const key = salah.toLowerCase();
      if (key === benar.toLowerCase() || seenSalah.has(key)) continue;
      seenSalah.add(key);
      koreksiKustom.push({salah, benar});
      if (koreksiKustom.length >= 120) break;
    }
  }

  const rawMinKata = Number(obj.min_kata);
  const minKata =
    Number.isFinite(rawMinKata) && rawMinKata >= 1
      ? Math.min(50, Math.round(rawMinKata))
      : DEFAULT_EYD_CONFIG.min_kata;

  return {
    aktif: typeof obj.aktif === 'boolean' ? obj.aktif : DEFAULT_EYD_CONFIG.aktif,
    wajib_awalan_aktif:
      typeof obj.wajib_awalan_aktif === 'boolean'
        ? obj.wajib_awalan_aktif
        : DEFAULT_EYD_CONFIG.wajib_awalan_aktif,
    awalan_subjek: awalanSubjek,
    cek_predikat_aktif:
      typeof obj.cek_predikat_aktif === 'boolean'
        ? obj.cek_predikat_aktif
        : DEFAULT_EYD_CONFIG.cek_predikat_aktif,
    kata_kerja_predikat: kataKerjaPredikat,
    min_kata_aktif:
      typeof obj.min_kata_aktif === 'boolean'
        ? obj.min_kata_aktif
        : DEFAULT_EYD_CONFIG.min_kata_aktif,
    min_kata: minKata,
    wajib_kapital_awal:
      typeof obj.wajib_kapital_awal === 'boolean'
        ? obj.wajib_kapital_awal
        : DEFAULT_EYD_CONFIG.wajib_kapital_awal,
    wajib_titik_akhir:
      typeof obj.wajib_titik_akhir === 'boolean'
        ? obj.wajib_titik_akhir
        : DEFAULT_EYD_CONFIG.wajib_titik_akhir,
    cek_ejaan_dasar:
      typeof obj.cek_ejaan_dasar === 'boolean'
        ? obj.cek_ejaan_dasar
        : DEFAULT_EYD_CONFIG.cek_ejaan_dasar,
    koreksi_kustom: koreksiKustom,
    exclude_kata: excludeKata,
    catatan_wali: normalizeCatatanWaliConfig(obj.catatan_wali),
  };
}

export function getEffectiveEydConfig(
  rawConfig?: EydConfig,
  mode: EydCheckMode = 'capaian'
): EydConfig {
  const base = rawConfig ? normalizeEydConfig(rawConfig) : normalizeEydConfig(undefined);
  if (mode !== 'catatan_wali') return base;
  const cw = normalizeCatatanWaliConfig(base.catatan_wali);
  return {
    aktif: base.aktif && cw.aktif,
    wajib_awalan_aktif: cw.wajib_awalan_aktif,
    awalan_subjek: cw.awalan_subjek,
    cek_predikat_aktif: cw.cek_predikat_aktif,
    kata_kerja_predikat: cw.kata_imperatif,
    min_kata_aktif: cw.min_kata_aktif,
    min_kata: cw.min_kata,
    wajib_kapital_awal: cw.wajib_kapital_awal,
    wajib_titik_akhir: cw.wajib_titik_akhir,
    cek_ejaan_dasar: cw.cek_ejaan_dasar,
    koreksi_kustom: base.koreksi_kustom,
    exclude_kata: base.exclude_kata,
    catatan_wali: cw,
  };
}

export interface EydIssue {
  code:
    | 'all_caps'
    | 'spacing'
    | 'spelling'
    | 'reduplication'
    | 'prefix'
    | 'predicate'
    | 'min_words'
    | 'capitalize'
    | 'mid_capitalize'
    | 'ending_period';
  message: string;
  fixable: boolean;
}

export interface EydCheckResult {
  issues: EydIssue[];
  fixedText: string;
  canAutoFix: boolean;
}

function matchReplacementCase(original: string, replacement: string): string {
  // If replacement itself has intentional mixed casing (e.g., "Tahfizh", "KANVAS"), preserve it when original is lower
  const replacementHasUpper = /[A-Z]/.test(replacement);
  if (replacementHasUpper && original === original.toLowerCase()) {
    return replacement;
  }
  if (original === original.toUpperCase() && original.length > 1) {
    return replacementHasUpper ? replacement : replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function maskExcludedTerms(
  input: string,
  excludeTerms: string[]
): {masked: string; tokens: Map<string, string>} {
  const tokens = new Map<string, string>();
  if (excludeTerms.length === 0) return {masked: input, tokens};

  // Match longer phrases first so "Kitab Kuning" wins over "Kitab"
  const sorted = [...excludeTerms].sort((a, b) => b.length - a.length);
  let masked = input;
  let idx = 0;

  for (const term of sorted) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const regex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(trimmed)}(?![\\p{L}\\p{N}])`, 'giu');
    masked = masked.replace(regex, (match) => {
      const placeholder = `\u0000EYDEX${idx++}\u0000`;
      // Preserve canonical term casing if user typed all-lowercase/uppercase inside a non-allcaps sentence
      tokens.set(placeholder, match);
      return placeholder;
    });
  }

  return {masked, tokens};
}

function unmaskExcludedTerms(masked: string, tokens: Map<string, string>): string {
  if (tokens.size === 0) return masked;
  let out = masked;
  for (const [placeholder, original] of tokens.entries()) {
    out = out.replaceAll(placeholder, original);
  }
  return out;
}

export function checkEydText(
  rawText: string,
  rawConfig?: EydConfig,
  mode: EydCheckMode = 'capaian'
): EydCheckResult {
  const config = getEffectiveEydConfig(rawConfig, mode);
  if (!config.aktif || !rawText || rawText.trim().length === 0) {
    return {issues: [], fixedText: rawText, canAutoFix: false};
  }

  const issues: EydIssue[] = [];
  const originalTrimmed = rawText.trim();
  const {masked: initialMasked, tokens} = maskExcludedTerms(originalTrimmed, config.exclude_kata);
  let working = initialMasked;

  const excludeSet = new Set(config.exclude_kata.map((t) => t.toLowerCase()));

  // 1. ALL CAPS check (only on non-excluded letters)
  if (config.cek_ejaan_dasar) {
    const withoutPlaceholders = working.replace(/\u0000EYDEX\d+\u0000/g, ' ');
    const lettersOnly = withoutPlaceholders.replace(/[^\p{L}]/gu, '');
    if (lettersOnly.length >= 8 && lettersOnly === lettersOnly.toUpperCase()) {
      issues.push({
        code: 'all_caps',
        message: 'Hindari penulisan huruf kapital seluruhnya (ALL CAPS).',
        fixable: true,
      });
      // Convert non-placeholder segments to lowercase; sentence casing happens below
      working = working
        .split(/(\u0000EYDEX\d+\u0000)/g)
        .map((part) => (/^\u0000EYDEX\d+\u0000$/.test(part) ? part : part.toLowerCase()))
        .join('');
    }
  }

  // 2. Spacing & basic punctuation cleanup
  if (config.cek_ejaan_dasar) {
    const beforeSpace = working;
    // Collapse multiple spaces
    working = working.replace(/\s{2,}/g, ' ');
    // Remove space before , . ; : ! ?
    working = working.replace(/\s+([,.;:!?])/g, '$1');
    // Ensure single space after , ; : when followed by letter/number (skip URLs/times like 08:30)
    working = working.replace(/([,;:])([\p{L}])/gu, '$1 $2');
    // Ensure space after period when followed by letter (skip abbreviations like d.s. or numbers like 3.5)
    working = working.replace(/(\.)([A-Z\p{Ll}])/gu, (m, dot: string, nextChar: string, offset: number, full: string) => {
      const prevChar = offset > 0 ? full[offset - 1] : '';
      // Avoid breaking short dotted acronyms like "s.d."
      if (prevChar && offset >= 2 && full[offset - 2] === '.') return m;
      return `${dot} ${nextChar}`;
    });
    // Collapse repeated periods (".." -> ".")
    working = working.replace(/\.{2,}/g, '.');
    // Collapse repeated commas (",," -> ",")
    working = working.replace(/,{2,}/g, ',');
    working = working.trim();

    if (working !== beforeSpace) {
      issues.push({
        code: 'spacing',
        message: 'Rapikan spasi ganda atau jarak tanda baca.',
        fixable: true,
      });
    }
  }

  // 3. Built-in + Custom word/phrase corrections (respecting exclude list)
  const combinedRules: EydCorrectionRule[] = [];
  if (config.cek_ejaan_dasar) {
    combinedRules.push(...BUILTIN_WORD_FIXES);
  }
  combinedRules.push(...config.koreksi_kustom);

  const spellingHits: string[] = [];
  const seenFixPairs = new Set<string>();
  // Apply custom rules after built-in so custom rules can override
  const effectiveRulesMap = new Map<string, EydCorrectionRule>();
  for (const rule of combinedRules) {
    if (excludeSet.has(rule.salah.toLowerCase())) continue;
    effectiveRulesMap.set(rule.salah.toLowerCase(), rule);
  }
  const effectiveRules = Array.from(effectiveRulesMap.values()).sort(
    (a, b) => b.salah.length - a.salah.length
  );

  for (const rule of effectiveRules) {
    const regex = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(rule.salah)}(?![\\p{L}\\p{N}])`,
      'giu'
    );
    if (regex.test(working)) {
      regex.lastIndex = 0;
      working = working.replace(regex, (match) => {
        const replaced = matchReplacementCase(match, rule.benar);
        const pairKey = `${match.toLowerCase()}→${replaced.toLowerCase()}`;
        if (!seenFixPairs.has(pairKey) && spellingHits.length < 4) {
          seenFixPairs.add(pairKey);
          spellingHits.push(`"${match}" → "${replaced}"`);
        }
        return replaced;
      });
    }
  }

  if (spellingHits.length > 0) {
    issues.push({
      code: 'spelling',
      message: `Perbaiki ejaan: ${spellingHits.join(', ')}.`,
      fixable: true,
    });
  }

  // 3b. General Indonesian reduplication written with digit "2" / "²" (e.g. masing2 -> masing-masing, teman2nya -> teman-temannya)
  if (config.cek_ejaan_dasar) {
    const redupHits: string[] = [];
    const seenRedup = new Set<string>();
    working = working.replace(
      /(?<![\p{L}\p{N}])([\p{L}]{3,})(?:2|²)(nya|an|kan)?(?![\p{L}\p{N}])/gu,
      (fullMatch, stem: string, suffix: string | undefined) => {
        const lowerStem = stem.toLowerCase();
        if (
          excludeSet.has(fullMatch.toLowerCase()) ||
          excludeSet.has(lowerStem) ||
          NUMBERED_NOUN_SKIP_SET.has(lowerStem)
        ) {
          return fullMatch;
        }
        // Skip acronyms like "TP2" or "CO2" where stem is all uppercase
        if (stem === stem.toUpperCase() && stem.length <= 4) {
          return fullMatch;
        }
        const replacement = `${stem}-${lowerStem}${suffix ? suffix.toLowerCase() : ''}`;
        const key = `${fullMatch.toLowerCase()}→${replacement.toLowerCase()}`;
        if (!seenRedup.has(key) && redupHits.length < 4) {
          seenRedup.add(key);
          redupHits.push(`"${fullMatch}" → "${replacement}"`);
        }
        return replacement;
      }
    );

    if (redupHits.length > 0) {
      issues.push({
        code: 'reduplication',
        message: `Gunakan tanda hubung (-) untuk kata ulang: ${redupHits.join(', ')}.`,
        fixable: true,
      });
    }
  }

  // Unmask before checking subject prefix & predicate & word count so excluded words are visible
  let finalText = unmaskExcludedTerms(working, tokens).trim();

  // 4. Required Subject Prefix check (e.g. "Murid ...")
  if (config.wajib_awalan_aktif && config.awalan_subjek.length > 0) {
    const startsWithAllowed = config.awalan_subjek.some((prefix) => {
      const regex = new RegExp(`^${escapeRegExp(prefix)}(?![\\p{L}\\p{N}-])`, 'iu');
      return regex.test(finalText);
    });
    if (!startsWithAllowed) {
      const preferred = config.awalan_subjek[0];
      const allowedLabel =
        config.awalan_subjek.length === 1
          ? `"${preferred}"`
          : config.awalan_subjek
              .slice(0, 3)
              .map((p) => `"${p}"`)
              .join(' / ');

      // Replace common legacy subject prefixes (longest first) instead of prepending e.g. "Murid siswa ..."
      const legacyPrefixes = ['peserta didik', 'siswa', 'ananda', 'murid'];
      let replacedLegacy: string | null = null;
      for (const candidate of legacyPrefixes) {
        if (config.awalan_subjek.some((p) => p.toLowerCase() === candidate)) continue;
        const legacyRegex = new RegExp(`^(${escapeRegExp(candidate)})(?![\\p{L}\\p{N}-])`, 'iu');
        const match = finalText.match(legacyRegex);
        if (match) {
          replacedLegacy = match[1];
          const rest = finalText.slice(match[0].length);
          finalText = `${preferred}${rest}`.trim();
          break;
        }
      }

      if (replacedLegacy) {
        issues.push({
          code: 'prefix',
          message: `Awal kalimat sebaiknya diawali ${allowedLabel} (ganti "${replacedLegacy}").`,
          fixable: true,
        });
      } else {
        issues.push({
          code: 'prefix',
          message: `Awal kalimat sebaiknya diawali ${allowedLabel}.`,
          fixable: true,
        });

        const firstWord = finalText.split(/\s+/)[0]?.replace(/^["'(]+|[,.;:!?)"']+$/g, '') || '';
        const isFirstWordExcluded =
          excludeSet.has(firstWord.toLowerCase()) ||
          (firstWord.length >= 2 && firstWord === firstWord.toUpperCase() && /[\p{L}]/u.test(firstWord));
        const adjustedRest =
          finalText.length > 0 && !isFirstWordExcluded
            ? finalText[0].toLowerCase() + finalText.slice(1)
            : finalText;
        finalText = `${preferred} ${adjustedRest}`.trim();
      }
    }
  }

  // 5. Capitalization at start of sentence and after period
  if (config.wajib_kapital_awal && finalText.length > 0) {
    const beforeCap = finalText;
    finalText = finalText.replace(/^([\s"'(]*)([\p{Ll}])/u, (_, lead: string, ch: string) => lead + ch.toUpperCase());
    finalText = finalText.replace(/(\.\s+)([\p{Ll}])/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    if (finalText !== beforeCap) {
      issues.push({
        code: 'capitalize',
        message: 'Huruf pertama kalimat wajib kapital.',
        fixable: true,
      });
    }
  }

  // 5b. Stray Title-Case words in the middle of a sentence (e.g. "Siswa mulai Mampu mempraktikkan.")
  // Mask excluded terms again so things like "KANVAS", "Tahfizh", "Kitab Kuning" are untouched
  if (config.cek_ejaan_dasar && finalText.length > 0) {
    const midLowerVocab = new Set<string>(COMMON_LOWERCASE_WORDS);
    for (const pred of config.kata_kerja_predikat) {
      midLowerVocab.add(pred.toLowerCase());
    }
    for (const awalan of config.awalan_subjek) {
      for (const part of awalan.split(/\s+/)) {
        if (part.trim()) midLowerVocab.add(part.trim().toLowerCase());
      }
    }

    const {masked: midMasked, tokens: midTokens} = maskExcludedTerms(finalText, config.exclude_kata);
    const midCapHits: string[] = [];
    const seenMidCap = new Set<string>();
    const sentenceStartRegex = /(?:^|[.!?]\s+)["'(]*$/;

    const midFixed = midMasked.replace(
      /(?<![\p{L}\p{N}-])([A-Z][\p{Ll}]+(?:-[\p{Ll}]+)*)(?![\p{L}\p{N}])/gu,
      (word, _grp: string, offset: number, full: string) => {
        const prefixBefore = full.slice(0, offset);
        if (sentenceStartRegex.test(prefixBefore)) return word;
        const lower = word.toLowerCase();
        if (excludeSet.has(lower)) return word;
        if (!midLowerVocab.has(lower)) return word;
        if (!seenMidCap.has(word) && midCapHits.length < 4) {
          seenMidCap.add(word);
          midCapHits.push(`"${word}" → "${lower}"`);
        }
        return lower;
      }
    );

    if (midCapHits.length > 0) {
      finalText = unmaskExcludedTerms(midFixed, midTokens);
      issues.push({
        code: 'mid_capitalize',
        message: `Huruf kecil untuk kata di tengah kalimat: ${midCapHits.join(', ')}.`,
        fixable: true,
      });
    }
  }

  // 6. Ending punctuation check
  if (config.wajib_titik_akhir && finalText.length > 0) {
    if (!/[.!?]$/.test(finalText)) {
      issues.push({
        code: 'ending_period',
        message:
          mode === 'catatan_wali'
            ? 'Akhiri catatan dengan tanda baca (. atau !).'
            : 'Akhiri kalimat dengan tanda titik (.).',
        fixable: true,
      });
      finalText = `${finalText}.`;
    } else if (mode !== 'catatan_wali' && /!$/.test(finalText)) {
      issues.push({
        code: 'ending_period',
        message: 'Hindari tanda seru (!) pada deskripsi rapor.',
        fixable: true,
      });
      finalText = `${finalText.slice(0, -1)}.`;
    }
  }

  // 7. Predicate / imperative verb heuristic
  const words = originalTrimmed
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (config.cek_predikat_aktif && config.kata_kerja_predikat.length > 0 && words.length >= 2) {
    const normalizedPredSet = new Set(config.kata_kerja_predikat.map((w) => w.toLowerCase()));
    const lowerTextWords = words.map((w) => w.toLowerCase());
    const hasPrefixMatch = config.awalan_subjek.find((prefix) => {
      const regex = new RegExp(`^${escapeRegExp(prefix)}(?![\\p{L}\\p{N}])`, 'iu');
      return regex.test(originalTrimmed);
    });
    const startIdx = hasPrefixMatch ? hasPrefixMatch.trim().split(/\s+/).length : 0;
    const bodyWords = lowerTextWords.slice(startIdx);
    const hasPredicate = bodyWords.some((w) => normalizedPredSet.has(w));
    if (!hasPredicate) {
      issues.push({
        code: 'predicate',
        message:
          mode === 'catatan_wali'
            ? 'Catatan belum memuat kata perintah/saran/motivasi (mis. pertahankan, tingkatkan, biasakan, tetap, semoga).'
            : 'Kalimat belum memuat kata kerja/predikat capaian (mis. mampu, menunjukkan, aktif, memahami).',
        fixable: false,
      });
    }
  }

  // 8. Minimum word count check
  if (config.min_kata_aktif && words.length < config.min_kata) {
    issues.push({
      code: 'min_words',
      message:
        mode === 'catatan_wali'
          ? `Catatan terlalu singkat (${words.length}/${config.min_kata} kata). Lengkapi agar pesan lebih bermakna.`
          : `Deskripsi terlalu singkat (${words.length}/${config.min_kata} kata). Lengkapi agar membentuk kalimat utuh (SPO).`,
      fixable: false,
    });
  }

  const canAutoFix = finalText !== rawText && finalText !== originalTrimmed;

  return {
    issues,
    fixedText: finalText,
    canAutoFix,
  };
}

export function countEydWords(rawText: string): number {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return 0;
  return trimmed
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
}
