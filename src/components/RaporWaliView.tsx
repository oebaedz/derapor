import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Eye,
  FileText,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tags,
  Trash2,
  Unlock,
  UserCog,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {apiFetch, apiFetchCached, getApiCache} from '../lib/api';
import {formatTanggalIndo, toDateInputValue} from '../lib/dateFormat';
import {checkEydText, getEffectiveEydConfig} from '../lib/eydChecker';
import {composeP2atDeskripsi} from '../lib/p2atDeskripsi';
import {hasPermission} from '../lib/permissions';
import {
  computeLabelMapPerPage,
  DEFAULT_LABEL_MAP_PRINT_CONFIG,
  DEFAULT_LEGER_PRINT_CONFIG,
  DEFAULT_TANDA_TERIMA_PRINT_CONFIG,
  LABEL_MAP_PRESETS,
  normalizeRaporPrintConfig,
  type RaporPrintConfig,
} from '../lib/raporPrintConfig';
import {readNavViewState, readViewState, writeViewState} from '../lib/viewStateCache';
import type {
  PengaturanData,
  RaporCatatanItem,
  RaporCetakDataResponse,
  RaporEkskulItem,
  RaporKelasResponse,
  RaporKelasStatusItem,
  RaporKelasStatusType,
  RaporProfilLulusanItem,
  RaporProgramItem,
  SessionUser,
  SiswaIdentitas,
} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {
  RaporPrintSheets,
  type RaporDocMode,
  type RaporPrintSections,
} from './RaporPrintSheets';
import {RaporPrintSettingsPanel} from './RaporPrintSettingsPanel';
import {EydHint} from './EydHint';
import {useToast} from './ToastProvider';

interface Props {
  user: SessionUser;
  pengaturan?: PengaturanData;
  initialKelas?: string;
  initialPageMode?: 'isian' | 'cetak';
  navKey?: string;
  isPopRestore?: boolean;
  onPageModeChange?: (mode: 'isian' | 'cetak', currentKelas?: string) => void;
  onSelectedKelasChange?: (kelas: string) => void;
  onUnsavedChange?: (dirty: boolean) => void;
}

type RaporPageMode = 'isian' | 'cetak';
type RaporSubTab = 'profil' | 'program_ekskul' | 'absensi_catatan';

interface DimensiMeta {
  kode: number;
  nama: string;
  templateBsh: string;
}

const DIMENSI_PROFIL_LULUSAN: DimensiMeta[] = [
  {
    kode: 1,
    nama: 'Keimanan dan Ketakwaan terhadap Tuhan YME',
    templateBsh:
      'Membiasakan berdoa sebelum dan sesudah kegiatan, menunjukkan sikap hormat terhadap perbedaan keyakinan, serta menjaga integritas dalam tugas sekolah.',
  },
  {
    kode: 2,
    nama: 'Kewargaan',
    templateBsh:
      'Menghargai aturan bersama di kelas dan lingkungan sekolah, peduli pada ketertiban umum, serta mengenal identitas budaya daerah dan nasional.',
  },
  {
    kode: 3,
    nama: 'Penalaran Kritis',
    templateBsh:
      'Mampu mengajukan pertanyaan relevan, membandingkan informasi dari beberapa sumber, dan menguji alasan sebelum menarik kesimpulan dalam pembelajaran.',
  },
  {
    kode: 4,
    nama: 'Kreativitas',
    templateBsh:
      'Mampu menghasilkan gagasan orisinal, mengolah bahan sederhana menjadi karya fungsional, dan mempresentasikan solusi alternatif saat mengerjakan proyek kelompok.',
  },
  {
    kode: 5,
    nama: 'Kolaborasi',
    templateBsh:
      'Berperan aktif dalam diskusi kelompok, mendengarkan pendapat teman secara terbuka, membagi tugas secara adil, dan membantu anggota tim menyelesaikan target.',
  },
  {
    kode: 6,
    nama: 'Kemandirian',
    templateBsh:
      'Mampu mengatur jadwal belajar, menyelesaikan tugas individu tepat waktu, dan mengevaluasi kesalahan sendiri dengan pendampingan minimal.',
  },
  {
    kode: 7,
    nama: 'Kesehatan',
    templateBsh:
      'Menjaga kebersihan diri dan lingkungan belajar, memilih konsumsi yang lebih seimbang, serta mengikuti aktivitas fisik dan manajemen waktu istirahat dengan cukup baik.',
  },
  {
    kode: 8,
    nama: 'Komunikasi',
    templateBsh:
      'Mampu menyampaikan gagasan secara jelas dalam tulisan dan percakapan sehari-hari; terus berlatih berbicara terstruktur di depan audiens yang lebih luas.',
  },
];

const PROFIL_PREDIKAT_OPTIONS = [
  'Mulai Berkembang',
  'Sedang Berkembang',
  'Berkembang Sesuai Harapan',
  'Sangat Berkembang',
];

const PROGRAM_PREDIKAT_OPTIONS = ['Sangat Baik', 'Baik', 'Cukup'];
const EKSKUL_PREDIKAT_OPTIONS = ['Sangat Baik', 'Baik', 'Cukup', 'Kurang'];

interface ProfilFormRow {
  dimensi_kode: number;
  predikat: string;
  deskripsi: string;
}

interface EkskulFormRow {
  ekskul_id?: string | null;
  nama_ekskul: string;
  predikat: string;
  keterangan: string;
}

interface StudentDraft {
  profil: ProfilFormRow[];
  utamaProgram: '' | 'Kitab Kuning' | 'Tahfizh';
  utamaKelas: string;
  utamaLevel: string;
  utamaPredikat: string;
  utamaKeterangan: string;
  kanvasKelas: string;
  kanvasPredikat: string;
  kanvasKeterangan: string;
  ekskul: EkskulFormRow[];
}

interface BatchCatatanRow {
  siswa_id: string;
  sakit: number;
  izin: number;
  tanpa_keterangan: number;
  catatan_wali: string;
  keputusan_naik: string;
}

function isIdentityComplete(s: SiswaIdentitas): boolean {
  const hasId = Boolean((s.nis || '').trim() || (s.nisn || '').trim());
  return Boolean(
    hasId &&
      (s.jenis_kelamin || '').trim() &&
      (s.tempat_lahir || '').trim() &&
      (s.tanggal_lahir || '').trim() &&
      (s.agama || '').trim() &&
      (s.alamat || '').trim() &&
      ((s.nama_ayah || '').trim() || (s.nama_ibu || '').trim())
  );
}

function buildStudentDraft(
  siswaId: string,
  bundle: RaporKelasResponse | null
): StudentDraft {
  const profilMap = new Map<number, RaporProfilLulusanItem>();
  for (const p of bundle?.profil_lulusan || []) {
    if (p.siswa_id === siswaId) profilMap.set(p.dimensi_kode, p);
  }

  const profil: ProfilFormRow[] = DIMENSI_PROFIL_LULUSAN.map((d) => {
    const existing = profilMap.get(d.kode);
    return {
      dimensi_kode: d.kode,
      predikat: existing?.predikat || '',
      deskripsi: existing?.deskripsi || '',
    };
  });

  const progRows = (bundle?.program_unggulan || []).filter((p) => p.siswa_id === siswaId);
  const utama = progRows.find((p) => p.kategori === 'utama');
  const kanvas = progRows.find((p) => p.kategori === 'kanvas');

  const ekskulRows = (bundle?.ekskul || [])
    .filter((e) => e.siswa_id === siswaId)
    .sort((a, b) => a.urutan - b.urutan)
    .map((e) => ({
      ekskul_id: e.ekskul_id ?? null,
      nama_ekskul: e.nama_ekskul,
      predikat: e.predikat,
      keterangan: e.keterangan,
    }));

  return {
    profil,
    utamaProgram:
      utama?.program === 'Kitab Kuning' || utama?.program === 'Tahfizh'
        ? utama.program
        : '',
    utamaKelas: utama?.kelas_program || '',
    utamaLevel: utama?.level_program || '',
    utamaPredikat: utama?.predikat || '',
    utamaKeterangan: utama?.keterangan || '',
    kanvasKelas: kanvas?.kelas_program || '',
    kanvasPredikat: kanvas?.predikat || '',
    kanvasKeterangan: kanvas?.keterangan || '',
    ekskul: ekskulRows,
  };
}

function buildBatchMap(
  students: SiswaIdentitas[],
  catatanList: RaporCatatanItem[]
): Record<string, BatchCatatanRow> {
  const byId = new Map(catatanList.map((c) => [c.siswa_id, c]));
  const result: Record<string, BatchCatatanRow> = {};
  for (const s of students) {
    const existing = byId.get(s.id);
    result[s.id] = {
      siswa_id: s.id,
      sakit: existing?.sakit ?? 0,
      izin: existing?.izin ?? 0,
      tanpa_keterangan: existing?.tanpa_keterangan ?? 0,
      catatan_wali: existing?.catatan_wali || '',
      keputusan_naik: existing?.keputusan_naik || '',
    };
  }
  return result;
}

interface RaporUiState {
  selectedKelas: string;
  subTab: RaporSubTab;
  selectedSiswaId: string;
  docMode: RaporDocMode;
  previewZoom: 'fit' | '75' | '100';
  showHealthDetail: boolean;
  printSections: RaporPrintSections;
}

const RAPOR_VIEW_KEY = 'rapor_wali';
const RAPOR_PRINT_DRAFT_KEY = 'ns_rapor_print_draft_v1';

function readStoredPrintDraft(): RaporPrintConfig | null {
  try {
    const raw = window.localStorage.getItem(RAPOR_PRINT_DRAFT_KEY);
    if (!raw) return null;
    return normalizeRaporPrintConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function RaporWaliView({
  user,
  pengaturan: pengaturanProp,
  initialKelas,
  initialPageMode = 'isian',
  navKey,
  isPopRestore,
  onPageModeChange,
  onSelectedKelasChange,
  onUnsavedChange,
}: Props) {
  const toast = useToast();
  const fallbackUiState: RaporUiState = {
    selectedKelas: initialKelas || user.kelas_wali || '',
    subTab: 'profil',
    selectedSiswaId: '',
    docMode: 'rapor',
    previewZoom: '100',
    showHealthDetail: false,
    printSections: {cover: true, identitas: true, rapor: true},
  };
  const resolvedUi = isPopRestore
    ? readNavViewState(navKey, RAPOR_VIEW_KEY, fallbackUiState)
    : initialKelas
      ? fallbackUiState
      : readViewState(RAPOR_VIEW_KEY, fallbackUiState);
  const defaultKelas = resolvedUi.selectedKelas || initialKelas || user.kelas_wali || '';

  const buildUrl = (kelas: string) =>
    `/api/rapor/kelas-data${kelas ? `?kelas=${encodeURIComponent(kelas)}` : ''}`;

  const [selectedKelas, setSelectedKelas] = useState<string>(defaultKelas);
  const [data, setData] = useState<RaporKelasResponse | null>(
    () => getApiCache<RaporKelasResponse>(buildUrl(defaultKelas)) ?? null
  );
  const [loading, setLoading] = useState(
    () => !getApiCache<RaporKelasResponse>(buildUrl(defaultKelas))
  );
  const [error, setError] = useState('');

  const [pageMode, setPageMode] = useState<RaporPageMode>(initialPageMode);
  const [subTab, setSubTab] = useState<RaporSubTab>(resolvedUi.subTab);
  const [selectedSiswaId, setSelectedSiswaId] = useState<string>(resolvedUi.selectedSiswaId);
  const [draft, setDraft] = useState<StudentDraft>(() => buildStudentDraft('', null));
  const [dirty, setDirty] = useState(false);
  const [savingStudent, setSavingStudent] = useState(false);
  const [descUndoMap, setDescUndoMap] = useState<Record<string, {prev: string; label: string}>>({});
  const [descBlurred, setDescBlurred] = useState<Record<string, boolean>>({});
  const [descSaveAttempted, setDescSaveAttempted] = useState(false);

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarFilter, setSidebarFilter] = useState<'semua' | 'belum'>('semua');
  const [batchSearch, setBatchSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState<'semua' | 'kosong' | 'eyd'>('semua');
  const [batchUndoMap, setBatchUndoMap] = useState<Record<string, {prev: string; label: string}>>({});
  const [printSearch, setPrintSearch] = useState('');
  const [printFilter, setPrintFilter] = useState<'semua' | 'siap' | 'belum'>('semua');

  const [batchRows, setBatchRows] = useState<Record<string, BatchCatatanRow>>({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [cetakData, setCetakData] = useState<RaporCetakDataResponse | null>(null);
  const [loadingCetak, setLoadingCetak] = useState(false);
  const [cetakError, setCetakError] = useState('');
  const [printPreviewStudentIds, setPrintPreviewStudentIds] = useState<string[] | null>(null);
  const [selectedPrintIds, setSelectedPrintIds] = useState<string[]>([]);
  const [docMode, setDocMode] = useState<RaporDocMode>(resolvedUi.docMode);
  const [previewZoom, setPreviewZoom] = useState<'fit' | '75' | '100'>(resolvedUi.previewZoom);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showHealthDetail, setShowHealthDetail] = useState(resolvedUi.showHealthDetail);
  const [identitasModalSiswa, setIdentitasModalSiswa] = useState<SiswaIdentitas | null>(null);
  const [identitasForm, setIdentitasForm] = useState({
    nis: '',
    nisn: '',
    jenis_kelamin: '',
    tempat_lahir: '',
    tanggal_lahir: '',
    agama: '',
    status_keluarga: '',
    anak_ke: '',
    alamat: '',
    sekolah_asal: '',
    diterima_kelas: '',
    diterima_tanggal: '',
    nama_ayah: '',
    nama_ibu: '',
    pekerjaan_ayah: '',
    pekerjaan_ibu: '',
  });
  const [savingIdentitas, setSavingIdentitas] = useState(false);
  const [printSections, setPrintSections] = useState<RaporPrintSections>(
    resolvedUi.printSections
  );
  const [showPrintSettings, setShowPrintSettings] = useState(false);
  const [printConfigOverride, setPrintConfigOverride] = useState<RaporPrintConfig | null>(() =>
    readStoredPrintDraft()
  );
  const [savingPrintConfig, setSavingPrintConfig] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const effectivePengaturan = data?.pengaturan || pengaturanProp;
  const schoolPrintConfig = useMemo(
    () => normalizeRaporPrintConfig(effectivePengaturan?.rapor_print_config),
    [effectivePengaturan?.rapor_print_config]
  );
  const effectivePrintConfig = printConfigOverride ?? schoolPrintConfig;
  const printConfigDirty =
    JSON.stringify(effectivePrintConfig) !== JSON.stringify(schoolPrintConfig);
  const hasMonitoringAll =
    user.role === 'admin' || hasPermission(user, effectivePengaturan, 'monitoring.kelengkapan_all');
  const activeKelasName = data?.kelas || selectedKelas || user.kelas_wali || '';
  const activeKelasMeta = useMemo(
    () => data?.accessible_kelas.find((k) => k.nama === activeKelasName),
    [data?.accessible_kelas, activeKelasName]
  );
  const isProgramUtamaAktif =
    (activeKelasMeta?.program_utama_aktif ?? (activeKelasMeta?.program_aktif !== false)) !== false;
  const isProgramKanvasAktif =
    (activeKelasMeta?.program_kanvas_aktif ?? (activeKelasMeta?.program_aktif !== false)) !== false;
  const isProgramAktif = isProgramUtamaAktif || isProgramKanvasAktif;
  const isEkskulAktif = activeKelasMeta?.ekskul_aktif !== false;
  const showProgramEkskulTab = isProgramAktif || isEkskulAktif;
  const programEkskulTabLabel =
    isProgramAktif && isEkskulAktif
      ? 'Program & Ekskul'
      : isProgramUtamaAktif && isProgramKanvasAktif
        ? 'Program Unggulan'
        : isProgramUtamaAktif
          ? 'Program Utama'
          : isProgramKanvasAktif
            ? 'Program KANVAS'
            : 'Ekstrakurikuler';
  const canIsiRapor =
    hasPermission(user, effectivePengaturan, 'rapor.isi_non_mapel') &&
    (hasMonitoringAll || (Boolean(user.kelas_wali) && user.kelas_wali === activeKelasName));
  const canEditIdentitas =
    user.role === 'admin' ||
    (hasPermission(user, effectivePengaturan, 'rapor.edit_identitas') &&
      (hasMonitoringAll || (Boolean(user.kelas_wali) && user.kelas_wali === activeKelasName)));
  const canCetakRapor = hasPermission(user, effectivePengaturan, 'rapor.cetak');
  const kelasStatus: RaporKelasStatusType = data?.kelas_status?.status || 'draft';
  const isStatusLocked = kelasStatus !== 'draft' && user.role !== 'admin';
  const canAccessActiveKelas =
    hasMonitoringAll || (Boolean(user.kelas_wali) && user.kelas_wali === activeKelasName);
  const canEditProgramWali =
    isProgramAktif &&
    hasPermission(user, effectivePengaturan, 'rapor.edit_program_wali') &&
    canAccessActiveKelas &&
    !isStatusLocked;
  const canEditEkskulWali =
    isEkskulAktif &&
    hasPermission(user, effectivePengaturan, 'rapor.edit_ekskul_wali') &&
    canAccessActiveKelas &&
    !isStatusLocked;
  const isProgramReadOnly = !canEditProgramWali;
  const isEkskulReadOnly = !canEditEkskulWali;
  const readOnly = !canIsiRapor || isStatusLocked;
  const canSaveCurrentSubTab =
    subTab === 'profil' ? !readOnly : !isProgramReadOnly || !isEkskulReadOnly;
  const programEkskulSaveLabel =
    canEditProgramWali && canEditEkskulWali
      ? 'Simpan Program & Ekskul'
      : canEditEkskulWali
        ? 'Simpan Ekskul'
        : 'Simpan Program';

  useEffect(() => {
    if (!showProgramEkskulTab && subTab === 'program_ekskul') {
      setSubTab('profil');
    }
  }, [showProgramEkskulTab, subTab]);

  const handleChangePrintConfig = useCallback((next: RaporPrintConfig) => {
    const normalized = normalizeRaporPrintConfig(next);
    setPrintConfigOverride(normalized);
    try {
      window.localStorage.setItem(RAPOR_PRINT_DRAFT_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const handleResetPrintToSchoolDefault = useCallback(() => {
    setPrintConfigOverride(null);
    try {
      window.localStorage.removeItem(RAPOR_PRINT_DRAFT_KEY);
    } catch {
      // Ignore storage errors
    }
    toast.success('Tampilan cetak dikembalikan ke default sekolah.');
  }, [toast]);

  const handleSavePrintConfigGlobal = useCallback(async () => {
    if (user.role !== 'admin') return;
    setSavingPrintConfig(true);
    try {
      const payload = normalizeRaporPrintConfig(effectivePrintConfig);
      const res = await apiFetch<{pengaturan: PengaturanData}>('/api/admin/pengaturan', {
        method: 'PATCH',
        body: JSON.stringify({rapor_print_config: payload}),
      });
      setData((prev) => (prev ? {...prev, pengaturan: res.pengaturan} : prev));
      setPrintConfigOverride(null);
      try {
        window.localStorage.removeItem(RAPOR_PRINT_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
      toast.success('Pengaturan tampilan cetak rapor disimpan permanen untuk semua akun.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan tampilan cetak rapor.'
      );
    } finally {
      setSavingPrintConfig(false);
    }
  }, [user.role, effectivePrintConfig, toast]);

  useEffect(() => {
    const nextMode = !canCetakRapor && initialPageMode === 'cetak' ? 'isian' : initialPageMode;
    setPageMode(nextMode);
  }, [initialPageMode, canCetakRapor]);

  useEffect(() => {
    if (isPopRestore && navKey) {
      const snap = readNavViewState<RaporUiState>(navKey, RAPOR_VIEW_KEY, {
        selectedKelas: initialKelas || user.kelas_wali || '',
        subTab: 'profil',
        selectedSiswaId: '',
        docMode: 'rapor',
        previewZoom: '100',
        showHealthDetail: false,
        printSections: {cover: true, identitas: true, rapor: true},
      });
      if (snap.selectedKelas) setSelectedKelas(snap.selectedKelas);
      setSubTab(snap.subTab);
      if (snap.selectedSiswaId) setSelectedSiswaId(snap.selectedSiswaId);
      setDocMode(snap.docMode);
      setPreviewZoom(snap.previewZoom);
      setShowHealthDetail(snap.showHealthDetail);
      setPrintSections(snap.printSections);
    }
  }, [isPopRestore, navKey, initialKelas, user.kelas_wali]);

  useEffect(() => {
    writeViewState<RaporUiState>(
      RAPOR_VIEW_KEY,
      {
        selectedKelas,
        subTab,
        selectedSiswaId,
        docMode,
        previewZoom,
        showHealthDetail,
        printSections,
      },
      navKey
    );
  }, [
    selectedKelas,
    subTab,
    selectedSiswaId,
    docMode,
    previewZoom,
    showHealthDetail,
    printSections,
    navKey,
  ]);

  useEffect(() => {
    setPrintPreviewStudentIds(null);
    setCetakData(null);
    setCetakError('');
  }, [data?.kelas]);

  useEffect(() => {
    const list = data?.students || [];
    setSelectedPrintIds(list.map((s) => s.id));
  }, [data?.kelas, data?.students]);

  const loadCetakData = useCallback(async (kelasName: string, force = false) => {
    if (!kelasName) return null;
    setLoadingCetak(true);
    setCetakError('');
    try {
      const url = `/api/rapor/cetak-data?kelas=${encodeURIComponent(kelasName)}`;
      const res = await apiFetchCached<RaporCetakDataResponse>(url, {
        force,
        onRevalidated: (fresh) => setCetakData(fresh),
      });
      setCetakData(res);
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data nilai & capaian cetak rapor.';
      setCetakError(msg);
      return null;
    } finally {
      setLoadingCetak(false);
    }
  }, []);

  useEffect(() => {
    if (pageMode === 'cetak' && canCetakRapor && data?.kelas) {
      void loadCetakData(data.kelas, true);
    }
  }, [pageMode, canCetakRapor, data?.kelas, loadCetakData]);

  const savedCatatanById = useMemo(
    () => new Map((data?.catatan || []).map((c) => [c.siswa_id, c])),
    [data?.catatan]
  );

  const changedBatchRows = useMemo(() => {
    const result: BatchCatatanRow[] = [];
    for (const s of data?.students || []) {
      const row = batchRows[s.id];
      if (!row) continue;
      const prev = savedCatatanById.get(s.id);
      const prevSakit = prev?.sakit ?? 0;
      const prevIzin = prev?.izin ?? 0;
      const prevAlpha = prev?.tanpa_keterangan ?? 0;
      const prevCatatan = (prev?.catatan_wali || '').trim();
      const prevKeputusan = (prev?.keputusan_naik || '').trim();
      if (
        row.sakit !== prevSakit ||
        row.izin !== prevIzin ||
        row.tanpa_keterangan !== prevAlpha ||
        row.catatan_wali.trim() !== prevCatatan ||
        row.keputusan_naik.trim() !== prevKeputusan
      ) {
        result.push(row);
      }
    }
    return result;
  }, [data?.students, batchRows, savedCatatanById]);

  const batchDirty = changedBatchRows.length > 0;

  const hasUnsavedRef = useRef(false);
  useEffect(() => {
    const isDirty = (dirty || batchDirty) && !readOnly;
    hasUnsavedRef.current = isDirty;
    onUnsavedChange?.(isDirty);
  }, [dirty, batchDirty, readOnly, onUnsavedChange]);

  useEffect(() => {
    return () => {
      onUnsavedChange?.(false);
    };
  }, [onUnsavedChange]);

  const applyBundle = useCallback(
    (bundle: RaporKelasResponse, preserveSelection = true) => {
      setData(bundle);
      if (bundle.kelas && bundle.kelas !== selectedKelas) {
        setSelectedKelas(bundle.kelas);
      }
      setSelectedSiswaId((prevId) => {
        if (preserveSelection && prevId && bundle.students.some((s) => s.id === prevId)) {
          return prevId;
        }
        return bundle.students[0]?.id || '';
      });
      setBatchRows(buildBatchMap(bundle.students, bundle.catatan));
    },
    [selectedKelas]
  );

  useEffect(() => {
    let active = true;
    const url = buildUrl(selectedKelas);
    const cached = getApiCache<RaporKelasResponse>(url);
    if (cached) {
      applyBundle(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');

    apiFetchCached<RaporKelasResponse>(url, {
      onRevalidated: (fresh) => {
        if (!active || hasUnsavedRef.current) return;
        applyBundle(fresh);
      },
    })
      .then((res) => {
        if (!active) return;
        applyBundle(res);
      })
      .catch((err) => {
        if (!active || cached) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data rapor wali kelas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKelas]);

  useEffect(() => {
    if (!selectedSiswaId || !data) return;
    setDraft(buildStudentDraft(selectedSiswaId, data));
    setDirty(false);
    setDescUndoMap({});
    setDescBlurred({});
    setDescSaveAttempted(false);
  }, [selectedSiswaId, data]);

  const students = data?.students || [];
  const selectedIndex = students.findIndex((s) => s.id === selectedSiswaId);
  const currentStudent = selectedIndex >= 0 ? students[selectedIndex] : null;
  const templateMassalAktif = Boolean(data?.pengaturan?.template_massal_aktif);

  const programKelasOptions = useMemo(() => {
    const kitab: string[] = [];
    const tahfizh: string[] = [];
    const kanvas: string[] = [];
    for (const pk of data?.program_kelas || []) {
      if (!pk.aktif) continue;
      if (pk.program === 'Kitab Kuning') kitab.push(pk.nama);
      else if (pk.program === 'Tahfizh') tahfizh.push(pk.nama);
      else if (pk.program === 'KANVAS') kanvas.push(pk.nama);
    }
    return {kitab, tahfizh, kanvas};
  }, [data?.program_kelas]);

  const studentProgressMap = useMemo(() => {
    const map = new Map<
      string,
      {profilCount: number; hasProgram: boolean; ekskulCount: number; hasCatatan: boolean}
    >();
    if (!data) return map;

    const profilCountBySiswa = new Map<string, number>();
    for (const p of data.profil_lulusan) {
      if (p.predikat.trim() && p.deskripsi.trim()) {
        profilCountBySiswa.set(p.siswa_id, (profilCountBySiswa.get(p.siswa_id) || 0) + 1);
      }
    }

    const progBySiswa = new Map<string, {utama?: RaporProgramItem; kanvas?: RaporProgramItem}>();
    for (const pr of data.program_unggulan) {
      const entry = progBySiswa.get(pr.siswa_id) || {};
      if (pr.kategori === 'utama') entry.utama = pr;
      if (pr.kategori === 'kanvas') entry.kanvas = pr;
      progBySiswa.set(pr.siswa_id, entry);
    }

    const ekskulCountBySiswa = new Map<string, number>();
    for (const e of data.ekskul) {
      ekskulCountBySiswa.set(e.siswa_id, (ekskulCountBySiswa.get(e.siswa_id) || 0) + 1);
    }

    const catatanSet = new Set<string>();
    for (const c of data.catatan) {
      if (c.catatan_wali.trim()) {
        catatanSet.add(c.siswa_id);
      }
    }

    const konversiSource = data.program_konversi_source || null;

    for (const s of data.students) {
      const progEntry = progBySiswa.get(s.id);
      const effectiveUtamaPredikat = konversiSource
        ? konversiSource.by_siswa[s.id]?.predikat || ''
        : progEntry?.utama?.predikat || '';
      const hasUtamaOk = Boolean(
        progEntry?.utama &&
          (progEntry.utama.program === 'Kitab Kuning' || progEntry.utama.program === 'Tahfizh') &&
          progEntry.utama.kelas_program.trim() &&
          effectiveUtamaPredikat.trim() &&
          progEntry.utama.keterangan.trim()
      );
      const hasKanvasOk = Boolean(
        progEntry?.kanvas &&
          progEntry.kanvas.kelas_program.trim() &&
          progEntry.kanvas.predikat.trim() &&
          progEntry.kanvas.keterangan.trim()
      );
      map.set(s.id, {
        profilCount: profilCountBySiswa.get(s.id) || 0,
        hasProgram: (!isProgramUtamaAktif || hasUtamaOk) && (!isProgramKanvasAktif || hasKanvasOk),
        ekskulCount: ekskulCountBySiswa.get(s.id) || 0,
        hasCatatan: catatanSet.has(s.id),
      });
    }
    return map;
  }, [data, isProgramUtamaAktif, isProgramKanvasAktif]);

  const classSummary = useMemo(() => {
    let profilComplete = 0;
    let programCount = 0;
    let catatanCount = 0;
    for (const s of students) {
      const p = studentProgressMap.get(s.id);
      if (!p) continue;
      if (p.profilCount === 8) profilComplete++;
      if (p.hasProgram) programCount++;
      if (p.hasCatatan) catatanCount++;
    }
    return {
      total: students.length,
      profilComplete,
      programCount,
      catatanCount,
    };
  }, [students, studentProgressMap]);

  const academicProgressInfo = useMemo(() => {
    if (!cetakData || cetakData.kelas !== data?.kelas) {
      return {
        totalMapel: 0,
        filledBySiswa: new Map<string, number>(),
        capaianBySiswa: new Map<string, number>(),
        loaded: false,
      };
    }
    const academicMapels = cetakData.excluded_konversi_mapel_id
      ? cetakData.mapel_list.filter((m) => m.id !== cetakData.excluded_konversi_mapel_id)
      : cetakData.mapel_list;
    const academicIds = new Set(academicMapels.map((m) => m.id));
    const filledBySiswa = new Map<string, number>();
    for (const n of cetakData.nilai) {
      if (!academicIds.has(n.mapel_id)) continue;
      if (n.nilai_akhir !== null) {
        filledBySiswa.set(n.siswa_id, (filledBySiswa.get(n.siswa_id) || 0) + 1);
      }
    }
    const capaianBySiswa = new Map<string, number>();
    for (const c of cetakData.capaian_mapel) {
      if (!academicIds.has(c.mapel_id)) continue;
      if ((c.deskripsi_capaian || '').trim()) {
        capaianBySiswa.set(c.siswa_id, (capaianBySiswa.get(c.siswa_id) || 0) + 1);
      }
    }
    return {
      totalMapel: academicMapels.length,
      filledBySiswa,
      capaianBySiswa,
      loaded: true,
    };
  }, [cetakData, data?.kelas]);

  const isStudentPrintReady = useCallback(
    (s: SiswaIdentitas): boolean => {
      const p = studentProgressMap.get(s.id);
      const totalMapel = academicProgressInfo.totalMapel;
      const nilaiOk =
        !academicProgressInfo.loaded ||
        totalMapel === 0 ||
        (academicProgressInfo.filledBySiswa.get(s.id) || 0) === totalMapel;
      const capaianOk =
        !academicProgressInfo.loaded ||
        totalMapel === 0 ||
        (academicProgressInfo.capaianBySiswa.get(s.id) || 0) === totalMapel;
      return Boolean(
        isIdentityComplete(s) &&
          p &&
          p.profilCount === 8 &&
          (!isProgramAktif || p.hasProgram) &&
          p.hasCatatan &&
          nilaiOk &&
          capaianOk
      );
    },
    [studentProgressMap, academicProgressInfo, isProgramAktif]
  );

  const readyToPrintCount = useMemo(
    () => students.filter((s) => isStudentPrintReady(s)).length,
    [students, isStudentPrintReady]
  );

  const sidebarFilteredStudents = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (
        q &&
        !s.nama.toLowerCase().includes(q) &&
        !(s.nisn || '').toLowerCase().includes(q) &&
        !(s.nis || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (sidebarFilter === 'belum') {
        const p = studentProgressMap.get(s.id);
        const complete =
          subTab === 'profil'
            ? Boolean(p && p.profilCount === 8)
            : isProgramAktif
              ? Boolean(p && p.hasProgram)
              : Boolean(p && p.ekskulCount > 0);
        if (complete) return false;
      }
      return true;
    });
  }, [students, sidebarSearch, sidebarFilter, studentProgressMap, subTab, isProgramAktif]);

  const catatanEydActive = useMemo(
    () => getEffectiveEydConfig(effectivePengaturan?.eyd_config, 'catatan_wali').aktif,
    [effectivePengaturan?.eyd_config]
  );

  const batchEydStats = useMemo(() => {
    const issueSet = new Set<string>();
    const fixableList: Array<{siswa_id: string; prevText: string; fixedText: string}> = [];
    if (!catatanEydActive) {
      return {issueSet, fixableList};
    }
    const eydCfg = effectivePengaturan?.eyd_config;
    for (const s of students) {
      const text = batchRows[s.id]?.catatan_wali || '';
      if (!text.trim()) continue;
      const res = checkEydText(text, eydCfg, 'catatan_wali');
      if (res.issues.length > 0) {
        issueSet.add(s.id);
      }
      if (res.canAutoFix) {
        fixableList.push({siswa_id: s.id, prevText: text, fixedText: res.fixedText});
      }
    }
    return {issueSet, fixableList};
  }, [students, batchRows, effectivePengaturan?.eyd_config, catatanEydActive]);

  const batchFilteredStudents = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (
        q &&
        !s.nama.toLowerCase().includes(q) &&
        !(s.nisn || '').toLowerCase().includes(q) &&
        !(s.nis || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (batchFilter === 'kosong') {
        const cat = (batchRows[s.id]?.catatan_wali || '').trim();
        if (cat.length > 0) return false;
      } else if (batchFilter === 'eyd') {
        if (!batchEydStats.issueSet.has(s.id)) return false;
      }
      return true;
    });
  }, [students, batchSearch, batchFilter, batchRows, batchEydStats.issueSet]);

  const batchEmptyCount = useMemo(() => {
    let count = 0;
    for (const s of students) {
      if (!(batchRows[s.id]?.catatan_wali || '').trim()) count++;
    }
    return count;
  }, [students, batchRows]);

  const printFilteredStudents = useMemo(() => {
    const q = printSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (
        q &&
        !s.nama.toLowerCase().includes(q) &&
        !(s.nisn || '').toLowerCase().includes(q) &&
        !(s.nis || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (printFilter === 'siap' && !isStudentPrintReady(s)) return false;
      if (printFilter === 'belum' && isStudentPrintReady(s)) return false;
      return true;
    });
  }, [students, printSearch, printFilter, isStudentPrintReady]);

  const prePrintHealth = useMemo(() => {
    const metadataIssues: string[] = [];
    const detailItems: Array<{siswaNama: string; mapelNama: string; pesan: string}> = [];
    if (!data) {
      return {metadataIssues, detailItems, totalIssues: 0};
    }
    if (!(data.pengaturan.nama_kepsek || '').trim()) {
      metadataIssues.push('Nama Kepala Sekolah belum diisi di Profil Sekolah.');
    }
    if (!(data.pengaturan.tanggal_rapor || '').trim()) {
      metadataIssues.push('Tanggal Cetak Rapor belum diisi di Profil Sekolah.');
    }
    if (cetakData && cetakData.kelas === data.kelas && !(cetakData.wali_kelas?.nama || '').trim()) {
      metadataIssues.push(`Wali Kelas ${data.kelas} belum dipetakan pada akun guru.`);
    }

    if (cetakData && cetakData.kelas === data.kelas) {
      const academicMapels = cetakData.excluded_konversi_mapel_id
        ? cetakData.mapel_list.filter((m) => m.id !== cetakData.excluded_konversi_mapel_id)
        : cetakData.mapel_list;
      const mapelById = new Map(academicMapels.map((m) => [m.id, m]));
      const studentById = new Map(data.students.map((s) => [s.id, s]));
      const nilaiByKey = new Map(
        cetakData.nilai.map((n) => [`${n.siswa_id}|${n.mapel_id}`, n])
      );
      const capaianByKey = new Map(
        cetakData.capaian_mapel.map((c) => [`${c.siswa_id}|${c.mapel_id}`, (c.deskripsi_capaian || '').trim()])
      );

      for (const s of data.students) {
        for (const m of academicMapels) {
          const n = nilaiByKey.get(`${s.id}|${m.id}`);
          const cap = capaianByKey.get(`${s.id}|${m.id}`) || '';
          if (n && n.nilai_akhir === 0) {
            detailItems.push({
              siswaNama: s.nama,
              mapelNama: m.nama,
              pesan: 'Nilai Akhir bernilai 0 (periksa kembali jika typo).',
            });
          } else if (n && n.nilai_akhir !== null && !cap) {
            detailItems.push({
              siswaNama: s.nama,
              mapelNama: m.nama,
              pesan: `Nilai Akhir ${n.nilai_akhir} sudah ada, tetapi Capaian Kompetensi masih kosong.`,
            });
          } else if (n && !m.hanya_sas) {
            const hasSas = n.sas !== null;
            const hasRtRph = n.rt !== null && n.rph !== null;
            if ((hasSas && !hasRtRph) || (!hasSas && (n.rt !== null || n.rph !== null))) {
              detailItems.push({
                siswaNama: s.nama,
                mapelNama: m.nama,
                pesan: 'Komponen nilai belum lengkap (sebagian ASAS / RT / RPH kosong).',
              });
            }
          }
          if (n && n.nilai_akhir !== null && cap) {
            const lower = cap.toLowerCase();
            if (n.nilai_akhir >= m.kkm + 10 && lower.includes('perlu bimbingan') && !lower.includes('menunjukkan penguasaan')) {
              detailItems.push({
                siswaNama: s.nama,
                mapelNama: m.nama,
                pesan: `Nilai ${n.nilai_akhir} jauh di atas KKM (${m.kkm}), tetapi narasi hanya menyebut perlu bimbingan.`,
              });
            } else if (n.nilai_akhir < m.kkm && !lower.includes('bimbingan')) {
              detailItems.push({
                siswaNama: s.nama,
                mapelNama: m.nama,
                pesan: `Nilai ${n.nilai_akhir} di bawah KKM (${m.kkm}), tetapi narasi belum mencantumkan bimbingan.`,
              });
            }
          }
          void mapelById;
          void studentById;
        }
      }
    }

    return {
      metadataIssues,
      detailItems,
      totalIssues: metadataIssues.length + detailItems.length,
    };
  }, [data, cetakData]);

  const previewStudents = useMemo(() => {
    if (!printPreviewStudentIds || !data?.students) return null;
    const idSet = new Set(printPreviewStudentIds);
    return data.students.filter((s) => idSet.has(s.id));
  }, [printPreviewStudentIds, data?.students]);

  const updateDraft = (updater: (prev: StudentDraft) => StudentDraft) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const applyAllProfilTemplate = (overwriteFilled: boolean) => {
    if (!templateMassalAktif) return;
    updateDraft((prev) => ({
      ...prev,
      profil: prev.profil.map((row) => {
        const meta = DIMENSI_PROFIL_LULUSAN.find((d) => d.kode === row.dimensi_kode)!;
        if (!overwriteFilled && row.predikat && row.deskripsi.trim()) {
          return row;
        }
        const predikat = row.predikat || 'Berkembang Sesuai Harapan';
        return {
          ...row,
          predikat,
          deskripsi: row.deskripsi.trim() ? row.deskripsi : meta.templateBsh,
        };
      }),
    }));
    toast.info('Template deskripsi Profil Lulusan diterapkan. Silakan sesuaikan bila perlu.');
  };

  const applySingleProfilTemplate = (kode: number) => {
    if (!templateMassalAktif) return;
    const meta = DIMENSI_PROFIL_LULUSAN.find((d) => d.kode === kode);
    if (!meta) return;
    updateDraft((prev) => ({
      ...prev,
      profil: prev.profil.map((r) =>
        r.dimensi_kode === kode
          ? {
              ...r,
              predikat: r.predikat || 'Berkembang Sesuai Harapan',
              deskripsi: meta.templateBsh,
            }
          : r
      ),
    }));
  };

  const saveDescUndo = (key: string, prev: string, label: string) => {
    setDescUndoMap((old) => ({...old, [key]: {prev, label}}));
  };

  const clearDescUndo = (key: string) => {
    setDescUndoMap((old) => {
      if (!(key in old)) return old;
      const next = {...old};
      delete next[key];
      return next;
    });
  };

  const handleSaveStudent = async (advanceNext = false): Promise<boolean> => {
    if (!currentStudent || subTab === 'absensi_catatan') return false;
    if (subTab === 'profil' && readOnly) return false;
    if (subTab === 'program_ekskul' && !canEditProgramWali && !canEditEkskulWali) return false;
    setDescSaveAttempted(true);

    if (subTab === 'profil') {
      const missingProfilDesc = draft.profil.find(
        (p) =>
          (p.predikat.trim() && !p.deskripsi.trim()) ||
          (!p.predikat.trim() && p.deskripsi.trim())
      );
      if (missingProfilDesc) {
        const meta = DIMENSI_PROFIL_LULUSAN.find((m) => m.kode === missingProfilDesc.dimensi_kode);
        toast.error(
          !missingProfilDesc.deskripsi.trim()
            ? `Deskripsi capaian wajib diisi untuk dimensi ${meta?.nama || missingProfilDesc.dimensi_kode}.`
            : `Pilih predikat untuk dimensi ${meta?.nama || missingProfilDesc.dimensi_kode}.`
        );
        return false;
      }
    }

    if (subTab === 'program_ekskul' && canEditProgramWali) {
      if (isProgramUtamaAktif) {
        if (
          !draft.utamaProgram &&
          (draft.utamaKelas.trim() || draft.utamaPredikat.trim() || draft.utamaKeterangan.trim())
        ) {
          toast.error('Pilih Program Utama (Kitab Kuning atau Tahfizh) terlebih dahulu.');
          return false;
        }
        const konversiPred =
          data?.program_konversi_source
            ? data.program_konversi_source.by_siswa[currentStudent.id]?.predikat || ''
            : draft.utamaPredikat;
        if (draft.utamaProgram && (draft.utamaKelas.trim() || konversiPred.trim()) && !draft.utamaKeterangan.trim()) {
          toast.error(`Keterangan capaian Program Utama (${draft.utamaProgram}) wajib diisi.`);
          return false;
        }
      }
      if (isProgramKanvasAktif) {
        if (
          (draft.kanvasKelas.trim() || draft.kanvasPredikat.trim()) &&
          !draft.kanvasKeterangan.trim()
        ) {
          toast.error('Keterangan capaian program KANVAS wajib diisi.');
          return false;
        }
      }
    }

    if (subTab === 'program_ekskul' && canEditEkskulWali) {
      const invalidEk = draft.ekskul.find(
        (e) =>
          (e.nama_ekskul.trim() || e.predikat.trim() || e.keterangan.trim()) &&
          (!e.nama_ekskul.trim() || !e.predikat.trim() || !e.keterangan.trim())
      );
      if (invalidEk) {
        toast.error('Nama kegiatan, predikat, dan keterangan ekstrakurikuler wajib diisi lengkap.');
        return false;
      }
    }

    setSavingStudent(true);
    try {
      const konversiLockedPredikat =
        data?.program_konversi_source
          ? data.program_konversi_source.by_siswa[currentStudent.id]?.predikat || ''
          : null;

      const payload =
        subTab === 'profil'
          ? {
              profil_lulusan: draft.profil.map((p) => ({
                dimensi_kode: p.dimensi_kode,
                predikat: p.predikat,
                deskripsi: p.deskripsi,
              })),
            }
          : {
              ...(canEditProgramWali
                ? {
                    program_unggulan: {
                      ...(isProgramUtamaAktif
                        ? {
                            utama: draft.utamaProgram
                              ? {
                                  program: draft.utamaProgram,
                                  kelas_program: draft.utamaKelas,
                                  level_program: draft.utamaLevel,
                                  predikat:
                                    konversiLockedPredikat !== null
                                      ? konversiLockedPredikat
                                      : draft.utamaPredikat,
                                  keterangan: draft.utamaKeterangan,
                                }
                              : null,
                          }
                        : {}),
                      ...(isProgramKanvasAktif
                        ? {
                            kanvas:
                              draft.kanvasKelas.trim() ||
                              draft.kanvasPredikat.trim() ||
                              draft.kanvasKeterangan.trim()
                                ? {
                                    kelas_program: draft.kanvasKelas,
                                    predikat: draft.kanvasPredikat,
                                    keterangan: draft.kanvasKeterangan,
                                  }
                                : null,
                          }
                        : {}),
                    },
                  }
                : {}),
              ...(canEditEkskulWali
                ? {ekskul: draft.ekskul.filter((e) => e.nama_ekskul.trim().length > 0)}
                : {}),
            };

      const saved = await apiFetch<{
        siswa_id: string;
        profil_lulusan: RaporProfilLulusanItem[];
        program_unggulan: RaporProgramItem[];
        ekskul: RaporEkskulItem[];
        catatan: RaporCatatanItem | null;
      }>(`/api/rapor/siswa/${encodeURIComponent(currentStudent.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ...(subTab === 'profil'
            ? {
                profil_lulusan: [
                  ...prev.profil_lulusan.filter((p) => p.siswa_id !== currentStudent.id),
                  ...saved.profil_lulusan,
                ],
              }
            : {
                ...(canEditProgramWali
                  ? {
                      program_unggulan: [
                        ...prev.program_unggulan.filter((p) => p.siswa_id !== currentStudent.id),
                        ...saved.program_unggulan,
                      ],
                    }
                  : {}),
                ...(canEditEkskulWali
                  ? {
                      ekskul: [
                        ...prev.ekskul.filter((e) => e.siswa_id !== currentStudent.id),
                        ...saved.ekskul,
                      ],
                    }
                  : {}),
              }),
        };
      });

      setDirty(false);
      toast.success(
        subTab === 'profil'
          ? `Dimensi Profil ${currentStudent.nama} disimpan.`
          : canEditProgramWali && canEditEkskulWali
            ? `Program & Ekskul ${currentStudent.nama} disimpan.`
            : canEditEkskulWali
              ? `Ekskul ${currentStudent.nama} disimpan.`
              : `Program Unggulan ${currentStudent.nama} disimpan.`
      );

      if (advanceNext && selectedIndex >= 0 && selectedIndex < students.length - 1) {
        setSelectedSiswaId(students[selectedIndex + 1].id);
      }
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data rapor siswa.');
      return false;
    } finally {
      setSavingStudent(false);
    }
  };

  const currentKanvasSavedRow = useMemo(() => {
    if (!currentStudent || !data) return null;
    return (
      data.program_unggulan.find(
        (p) => p.siswa_id === currentStudent.id && p.kategori === 'kanvas'
      ) || null
    );
  }, [currentStudent, data]);

  const savedKanvasMentors = useMemo(() => {
    const map = data?.kanvas_mentors_by_kelas || {};
    const target = (currentKanvasSavedRow?.kelas_program || '').trim().toLowerCase();
    if (!target) return [];
    const found = Object.entries(map).find(([k]) => k.trim().toLowerCase() === target);
    return found ? found[1] : [];
  }, [data?.kanvas_mentors_by_kelas, currentKanvasSavedRow?.kelas_program]);

  const currentKanvasMentors = useMemo(() => {
    if (savedKanvasMentors.length > 0) return savedKanvasMentors;
    const map = data?.kanvas_mentors_by_kelas || {};
    const target = draft.kanvasKelas.trim().toLowerCase();
    if (!target) return [];
    const found = Object.entries(map).find(([k]) => k.trim().toLowerCase() === target);
    return found ? found[1] : [];
  }, [savedKanvasMentors, data?.kanvas_mentors_by_kelas, draft.kanvasKelas]);

  const handleSelectStudent = (nextId: string) => {
    if (nextId === selectedSiswaId) return;
    if (dirty && !readOnly) {
      setConfirmState({
        title: 'Perubahan Siswa Belum Disimpan',
        message:
          'Ada perubahan isian rapor siswa ini yang belum disimpan. Batalkan untuk tetap mengedit, atau buang perubahan dan pindah ke siswa lain.',
        confirmLabel: 'Buang & Pindah Siswa',
        onConfirm: () => {
          setConfirmState(null);
          setSelectedSiswaId(nextId);
        },
      });
      return;
    }
    setSelectedSiswaId(nextId);
  };

  const resetUnsavedDrafts = () => {
    if (selectedSiswaId && data) {
      setDraft(buildStudentDraft(selectedSiswaId, data));
      setDirty(false);
    }
    if (data) {
      setBatchRows(buildBatchMap(data.students, data.catatan));
    }
  };

  const handleSwitchPageMode = (nextMode: RaporPageMode) => {
    if (nextMode === pageMode) return;
    if ((dirty || batchDirty) && !readOnly) {
      setConfirmState({
        title: 'Perubahan Belum Disimpan',
        message:
          'Ada perubahan isian rapor yang belum disimpan. Batalkan untuk kembali menyimpan, atau buang perubahan dan pindah sub-tab.',
        confirmLabel: 'Buang & Pindah',
        onConfirm: () => {
          setConfirmState(null);
          resetUnsavedDrafts();
          setPageMode(nextMode);
          onPageModeChange?.(nextMode, activeKelasName || selectedKelas);
        },
      });
      return;
    }
    setPageMode(nextMode);
    onPageModeChange?.(nextMode, activeKelasName || selectedKelas);
  };

  const handleSwitchSubTab = (nextTab: RaporSubTab) => {
    if (nextTab === subTab) return;
    if ((dirty || batchDirty) && !readOnly) {
      setConfirmState({
        title: 'Perubahan Tab Belum Disimpan',
        message:
          'Ada perubahan yang belum disimpan di tab ini. Batalkan untuk kembali menyimpan, atau buang perubahan dan pindah tab.',
        confirmLabel: 'Buang & Pindah Tab',
        onConfirm: () => {
          setConfirmState(null);
          resetUnsavedDrafts();
          setSubTab(nextTab);
        },
      });
      return;
    }
    setSubTab(nextTab);
  };

  const handleOpenStudentTab = (siswaId: string, targetTab: RaporSubTab) => {
    if ((dirty || batchDirty) && !readOnly) {
      setConfirmState({
        title: 'Perubahan Belum Disimpan',
        message:
          'Ada perubahan yang belum disimpan. Batalkan untuk kembali menyimpan, atau buang perubahan dan pindah ke siswa/tab yang dipilih.',
        confirmLabel: 'Buang & Lanjut',
        onConfirm: () => {
          setConfirmState(null);
          resetUnsavedDrafts();
          setPageMode('isian');
          onPageModeChange?.('isian', activeKelasName || selectedKelas);
          if (targetTab !== 'absensi_catatan') {
            setSelectedSiswaId(siswaId);
          }
          setSubTab(targetTab);
        },
      });
      return;
    }
    setPageMode('isian');
    onPageModeChange?.('isian', activeKelasName || selectedKelas);
    if (targetTab !== 'absensi_catatan') {
      setSelectedSiswaId(siswaId);
    }
    setSubTab(targetTab);
  };

  const handleOpenStudentProfil = (siswaId: string) => {
    handleOpenStudentTab(siswaId, 'profil');
  };

  const handleSelectKelas = (nextKelas: string) => {
    if (nextKelas === selectedKelas) return;
    if ((dirty || batchDirty) && !readOnly) {
      setConfirmState({
        title: 'Perubahan Belum Disimpan',
        message:
          'Ada perubahan rapor yang belum disimpan di kelas ini. Batalkan untuk tetap mengedit, atau buang perubahan dan pindah kelas.',
        confirmLabel: 'Buang & Pindah Kelas',
        onConfirm: () => {
          setConfirmState(null);
          setDirty(false);
          setSelectedKelas(nextKelas);
          onSelectedKelasChange?.(nextKelas);
        },
      });
      return;
    }
    setSelectedKelas(nextKelas);
    onSelectedKelasChange?.(nextKelas);
  };

  const handleSaveBatch = async () => {
    if (!data?.kelas || readOnly) return;
    if (changedBatchRows.length === 0) {
      toast.info('Tidak ada perubahan absensi atau catatan untuk disimpan.');
      return;
    }
    setSavingBatch(true);
    try {
      const res = await apiFetch<{saved: number}>('/api/rapor/kelas/batch-catatan', {
        method: 'POST',
        body: JSON.stringify({kelas: data.kelas, rows: changedBatchRows}),
      });
      setData((prev) => {
        if (!prev) return prev;
        const merged = new Map(prev.catatan.map((c) => [c.siswa_id, c]));
        for (const r of changedBatchRows) {
          merged.set(r.siswa_id, {
            siswa_id: r.siswa_id,
            sakit: r.sakit,
            izin: r.izin,
            tanpa_keterangan: r.tanpa_keterangan,
            catatan_wali: r.catatan_wali.trim(),
            keputusan_naik: r.keputusan_naik.trim(),
          });
        }
        return {...prev, catatan: Array.from(merged.values())};
      });
      toast.success(`Absensi & catatan wali untuk ${res.saved} siswa yang diubah berhasil disimpan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data kelas.');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleFillEmptySampleCatatan = () => {
    if (!templateMassalAktif || readOnly) return;
    const sample =
      'Pertahankan semangat belajar, kedisiplinan, dan akhlak baik di sekolah maupun di rumah.';
    let updatedCount = 0;
    setBatchRows((prev) => {
      const next = {...prev};
      for (const s of students) {
        const cur = next[s.id] || {
          siswa_id: s.id,
          sakit: 0,
          izin: 0,
          tanpa_keterangan: 0,
          catatan_wali: '',
          keputusan_naik: '',
        };
        if (!cur.catatan_wali.trim()) {
          next[s.id] = {...cur, catatan_wali: sample};
          updatedCount++;
        }
      }
      return next;
    });
    if (updatedCount > 0) {
      toast.info(`Contoh catatan diterapkan ke ${updatedCount} siswa yang masih kosong.`);
    } else {
      toast.info('Semua siswa sudah memiliki catatan wali.');
    }
  };

  const handleFillDefaultKeputusan = (valueText: string) => {
    if (readOnly || !valueText.trim()) return;
    let updatedCount = 0;
    setBatchRows((prev) => {
      const next = {...prev};
      for (const s of students) {
        const cur = next[s.id] || {
          siswa_id: s.id,
          sakit: 0,
          izin: 0,
          tanpa_keterangan: 0,
          catatan_wali: '',
          keputusan_naik: '',
        };
        if (!cur.keputusan_naik.trim()) {
          next[s.id] = {...cur, keputusan_naik: valueText.trim()};
          updatedCount++;
        }
      }
      return next;
    });
    if (updatedCount > 0) {
      toast.info(`Keputusan "${valueText}" diisi untuk ${updatedCount} siswa yang masih kosong.`);
    } else {
      toast.info('Semua siswa sudah memiliki teks keputusan kenaikan/kelulusan.');
    }
  };

  const handleChangeKelasStatus = async (nextStatus: RaporKelasStatusType) => {
    if (!data?.kelas) return;
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<{kelas_status: RaporKelasStatusItem}>('/api/rapor/kelas-status', {
        method: 'PUT',
        body: JSON.stringify({kelas: data.kelas, status: nextStatus}),
      });
      setData((prev) => (prev ? {...prev, kelas_status: res.kelas_status} : prev));
      if (nextStatus === 'siap_cetak') {
        toast.success(`Rapor Kelas ${data.kelas} disahkan Siap Cetak & dikunci dari perubahan non-admin.`);
      } else if (nextStatus === 'sudah_dicetak') {
        toast.success(`Rapor Kelas ${data.kelas} ditandai Sudah Dicetak.`);
      } else {
        toast.info(`Kunci Rapor Kelas ${data.kelas} dibuka kembali ke Draft untuk revisi.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status rapor kelas.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const openIdentitasModal = (s: SiswaIdentitas) => {
    setIdentitasModalSiswa(s);
    setIdentitasForm({
      nis: s.nis || '',
      nisn: s.nisn || '',
      jenis_kelamin: s.jenis_kelamin || '',
      tempat_lahir: s.tempat_lahir || '',
      tanggal_lahir: s.tanggal_lahir || '',
      agama: s.agama || '',
      status_keluarga: s.status_keluarga || '',
      anak_ke: s.anak_ke || '',
      alamat: s.alamat || '',
      sekolah_asal: s.sekolah_asal || '',
      diterima_kelas: s.diterima_kelas || '',
      diterima_tanggal: s.diterima_tanggal || '',
      nama_ayah: s.nama_ayah || '',
      nama_ibu: s.nama_ibu || '',
      pekerjaan_ayah: s.pekerjaan_ayah || '',
      pekerjaan_ibu: s.pekerjaan_ibu || '',
    });
  };

  const handleSaveIdentitas = async (e: FormEvent) => {
    e.preventDefault();
    if (!identitasModalSiswa || !canEditIdentitas) return;
    setSavingIdentitas(true);
    try {
      const res = await apiFetch<{siswa: SiswaIdentitas}>(
        `/api/admin/siswa/${encodeURIComponent(identitasModalSiswa.id)}/identitas`,
        {
          method: 'PATCH',
          body: JSON.stringify(identitasForm),
        }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((item) =>
                item.id === res.siswa.id ? {...item, ...res.siswa} : item
              ),
            }
          : prev
      );
      toast.success(`Identitas ${res.siswa.nama} berhasil diperbarui.`);
      setIdentitasModalSiswa(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan identitas siswa.');
    } finally {
      setSavingIdentitas(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="h-8 w-56 rounded-lg bg-slate-100 animate-pulse" />
        <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const canSwitchKelas = data.accessible_kelas.length > 1;
  const filledProfilInDraft = draft.profil.filter(
    (p) => p.predikat.trim() && p.deskripsi.trim()
  ).length;
  const activeUtamaClassOptions =
    draft.utamaProgram === 'Kitab Kuning'
      ? programKelasOptions.kitab
      : draft.utamaProgram === 'Tahfizh'
        ? programKelasOptions.tahfizh
        : [];
  const activeKanvasClassOptions = programKelasOptions.kanvas;
  const konversiSource = data.program_konversi_source || null;
  const currentKonversiInfo =
    konversiSource && currentStudent ? konversiSource.by_siswa[currentStudent.id] || null : null;
  const isKanvasLockedByMentor = isProgramReadOnly;
  const levelBankRows = data.program_level_deskripsi || [];
  const normKelasKey = draft.utamaKelas.trim().toLowerCase();
  const activeUtamaLevelRows = normKelasKey
    ? levelBankRows.filter((b) => b.kelas_program.trim().toLowerCase() === normKelasKey)
    : [];
  const effectiveUtamaPredikat = konversiSource
    ? (currentKonversiInfo?.predikat || '').trim()
    : draft.utamaPredikat.trim();
  const findLevelBankRow = (kelasNama: string, levelNama: string) => {
    const kKey = kelasNama.trim().toLowerCase();
    const lKey = levelNama.trim().toLowerCase();
    if (!kKey || !lKey) return null;
    return (
      levelBankRows.find(
        (b) =>
          b.kelas_program.trim().toLowerCase() === kKey &&
          b.level.trim().toLowerCase() === lKey
      ) || null
    );
  };
  const composeFromBankRow = (
    kelasNama: string,
    levelNama: string,
    predikatVal: string
  ): string => {
    const row = findLevelBankRow(kelasNama, levelNama);
    if (!row?.deskripsi_mentah || !predikatVal.trim()) return '';
    return composeP2atDeskripsi({
      rawDeskripsi: row.deskripsi_mentah,
      predikat: predikatVal,
      level: row.level,
      kelasProgram: row.kelas_program,
      templates: effectivePengaturan?.template_deskripsi_p2at,
    });
  };
  const composedUtamaFromBank = composeFromBankRow(
    draft.utamaKelas,
    draft.utamaLevel,
    effectiveUtamaPredikat
  );

  const hasAnySectionChecked =
    docMode !== 'rapor' || printSections.cover || printSections.identitas || printSections.rapor;

  const handleOpenPrintPreview = async (targetIds: string[], modeOverride?: RaporDocMode) => {
    const activeDocMode = modeOverride ?? docMode;
    if (activeDocMode === 'rapor' && !printSections.cover && !printSections.identitas && !printSections.rapor) {
      toast.info('Pilih minimal satu bagian cetakan (Cover, Identitas, atau Rapor A–G).');
      return;
    }
    if (targetIds.length === 0) {
      toast.info('Pilih minimal satu siswa untuk dicetak.');
      return;
    }
    if (!data?.kelas) return;
    const [freshRapor, loadedCetak] = await Promise.all([
      apiFetchCached<RaporKelasResponse>(buildUrl(data.kelas), {force: true}).catch(() => null),
      loadCetakData(data.kelas, true),
    ]);
    if (freshRapor) {
      applyBundle(freshRapor, true);
    }
    if (!loadedCetak) {
      toast.error('Data nilai rapor belum dapat dimuat untuk pratinjau cetak.');
      return;
    }
    if (modeOverride) {
      setDocMode(modeOverride);
    }
    setPrintPreviewStudentIds(targetIds);
  };

  return (
    <div className="space-y-4 sm:space-y-5 print:space-y-0">
      {/* Header Toolbar + Page Sub-Tabs (Isian Rapor / Cetak Rapor) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 space-y-2.5 sm:space-y-3.5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-900">
              Rapor Siswa {data.kelas ? `— Kelas ${data.kelas}` : ''}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span>{classSummary.total} siswa aktif</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  classSummary.total > 0 && classSummary.profilComplete === classSummary.total
                    ? 'font-semibold text-emerald-700'
                    : 'font-medium text-amber-700'
                }
              >
                Profil 8/8: {classSummary.profilComplete}/{classSummary.total}
              </span>
              {isProgramAktif && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      classSummary.total > 0 && classSummary.programCount === classSummary.total
                        ? 'font-semibold text-emerald-700'
                        : 'font-medium text-amber-700'
                    }
                  >
                    Program: {classSummary.programCount}/{classSummary.total}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span
                className={
                  classSummary.total > 0 && classSummary.catatanCount === classSummary.total
                    ? 'font-semibold text-emerald-700'
                    : 'font-medium text-amber-700'
                }
              >
                Catatan: {classSummary.catatanCount}/{classSummary.total}
              </span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto shrink-0">
            {canSwitchKelas && (
              <select
                value={data.kelas}
                onChange={(e) => handleSelectKelas(e.target.value)}
                aria-label="Pilih Kelas"
                className="w-full sm:w-auto min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {data.accessible_kelas.map((k) => (
                  <option key={k.id} value={k.nama}>
                    Kelas {k.nama}
                  </option>
                ))}
              </select>
            )}

            {canCetakRapor && (
              <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                {(
                  [
                    {id: 'isian', label: 'Isian Rapor', icon: FileText},
                    {id: 'cetak', label: 'Cetak Rapor', icon: Printer},
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = pageMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => handleSwitchPageMode(mode.id)}
                      className={`min-h-[38px] sm:min-h-[36px] px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-teal-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {pageMode === 'isian' && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div
              className={`w-full sm:w-auto grid ${
                showProgramEkskulTab ? 'grid-cols-3' : 'grid-cols-2'
              } sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl`}
            >
              {(
                [
                  {id: 'profil', label: 'Dimensi Profil'},
                  ...(showProgramEkskulTab
                    ? ([{id: 'program_ekskul', label: programEkskulTabLabel}] as const)
                    : []),
                  {id: 'absensi_catatan', label: 'Absensi & Catatan'},
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSwitchSubTab(t.id)}
                  className={`min-h-[38px] sm:min-h-[34px] px-1.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-sm font-semibold leading-tight transition-colors inline-flex items-center justify-center text-center cursor-pointer ${
                    subTab === t.id
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {data.migration_required && (
          <div className="p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              {user.role === 'admin' ? (
                <>
                  <span className="font-semibold">Migrasi tabel rapor diperlukan di Supabase:</span>{' '}
                  Jalankan file <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/20261208_rapor_fase1_fase3.sql</code> di SQL Editor Supabase agar data Profil Lulusan, Program Unggulan, Ekstrakurikuler, dan Absensi dapat disimpan.
                </>
              ) : (
                <span>
                  Fitur penyimpanan rapor sedang disiapkan oleh Admin. Silakan coba lagi setelah aktivasi selesai.
                </span>
              )}
            </div>
          </div>
        )}

        {(data.status_migration_required || data.keputusan_migration_required) && (
          <div className="p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              {user.role === 'admin' ? (
                <>
                  <span className="font-semibold">Migrasi fitur pengesahan, keputusan kenaikan &amp; log aktivitas diperlukan:</span>{' '}
                  Jalankan <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/20261212_rapor_cetak_audit_log.sql</code> di Supabase SQL Editor.
                </>
              ) : (
                <span>
                  Fitur pengesahan dan keputusan kenaikan sedang disiapkan oleh Admin.
                </span>
              )}
            </div>
          </div>
        )}

        {user.role === 'admin' && !data.pengaturan.menu_rapor_aktif && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Mode Persiapan Admin:</span> Menu Rapor saat ini masih dinonaktifkan untuk Wali Kelas &amp; Panitia agar tetap fokus input nilai. Anda tetap dapat mengisi atau menguji data rapor dari sini.
          </div>
        )}

        {/* Workflow Status & Pengesahan Rapor Kelas (disembunyikan saat pratinjau A4 agar fokus) */}
        {!(pageMode === 'cetak' && previewStudents && cetakData) && (
        <div
          className={`p-3 sm:p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
            kelasStatus === 'sudah_dicetak'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : kelasStatus === 'siap_cetak'
                ? 'bg-teal-50 border-teal-200 text-teal-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {kelasStatus === 'draft' ? (
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-semibold">
                Status Rapor Kelas {data.kelas}:{' '}
                <span className="uppercase">
                  {kelasStatus === 'sudah_dicetak'
                    ? 'Sudah Dicetak'
                    : kelasStatus === 'siap_cetak'
                      ? 'Siap Cetak (Terkunci)'
                      : 'Draft (Sedang Diisi)'}
                </span>
              </div>
              <div className="text-[11px] opacity-85 mt-0.5">
                {kelasStatus === 'draft'
                  ? 'Wali Kelas dan guru masih dapat melengkapi isian rapor sebelum disahkan siap cetak.'
                  : kelasStatus === 'siap_cetak'
                    ? `Disahkan oleh ${data.kelas_status?.disahkan_oleh_nama || 'Wali/Admin'}${
                        data.kelas_status?.disahkan_pada
                          ? ` · ${formatTanggalIndo(data.kelas_status.disahkan_pada)}`
                          : ''
                      }. Perubahan non-admin dikunci.`
                    : `Dicetak oleh ${data.kelas_status?.dicetak_oleh_nama || 'Panitia/Admin'}${
                        data.kelas_status?.dicetak_pada
                          ? ` · ${formatTanggalIndo(data.kelas_status.dicetak_pada)}`
                          : ''
                      }. Perubahan non-admin dikunci.`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {kelasStatus === 'draft' && (canIsiRapor || user.role === 'admin') && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleChangeKelasStatus('siap_cetak')}
                className="min-h-[34px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Sahkan &amp; Kunci (Siap Cetak)</span>
              </button>
            )}
            {kelasStatus === 'siap_cetak' && canCetakRapor && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleChangeKelasStatus('sudah_dicetak')}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Tandai Sudah Dicetak</span>
              </button>
            )}
            {kelasStatus !== 'draft' && (canIsiRapor || user.role === 'admin') && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleChangeKelasStatus('draft')}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Buka Kunci (Revisi)</span>
              </button>
            )}
          </div>
        </div>
        )}

        {!canIsiRapor && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Mode <span className="font-semibold text-slate-800">Hanya-Baca</span>. Anda dapat memantau{canCetakRapor ? ' atau mencetak' : ''} data rapor ini, namun izin ubah isian non-mapel belum diaktifkan untuk akun Anda.
          </div>
        )}
      </div>

      {students.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            Belum ada siswa aktif di Kelas {data.kelas || '-'}
          </p>
          <p className="text-xs text-slate-500">
            Tambahkan atau impor data siswa melalui menu Admin &rarr; Master Akademik &rarr; Data Siswa terlebih dahulu.
          </p>
        </div>
      ) : pageMode === 'cetak' && canCetakRapor ? (
        /* PAGE MODE: CETAK RAPOR (KESIAPAN & CETAK A4 PER SISWA / PER KELAS) */
        previewStudents && cetakData ? (
          <div className="space-y-4 print:space-y-0">
            <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3 print:hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPrintPreviewStudentIds(null)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali</span>
                  </button>
                  <div className="min-w-0">
                    <div className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      {docMode === 'leger'
                        ? `Pratinjau Leger & Ranking — Kelas ${data.kelas} (${previewStudents.length} Siswa)`
                        : docMode === 'label_map'
                          ? `Pratinjau Label Map Rapor — Kelas ${data.kelas} (${previewStudents.length} Siswa)`
                          : docMode === 'tanda_terima'
                            ? `Pratinjau Tanda Terima Rapor — Kelas ${data.kelas} (${previewStudents.length} Siswa)`
                            : previewStudents.length === 1
                              ? `Pratinjau Rapor A4 — ${previewStudents[0].nama}`
                              : `Pratinjau Cetak Kelas ${data.kelas} (${previewStudents.length} Siswa)`}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {docMode === 'leger'
                        ? 'Gunakan ukuran kertas A4 Landscape saat mencetak atau menyimpan PDF.'
                        : 'Gunakan ukuran kertas A4 Portrait saat mencetak atau menyimpan PDF.'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {kelasStatus === 'siap_cetak' && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleChangeKelasStatus('sudah_dicetak')}
                      className="min-h-[38px] px-3 rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Tandai Dicetak</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!hasAnySectionChecked}
                    onClick={() => window.print()}
                    className="w-full sm:w-auto min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak / PDF</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-700">
                {docMode === 'rapor' ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="font-semibold text-slate-500">Bagian:</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={printSections.cover}
                        onChange={(e) =>
                          setPrintSections((prev) => ({...prev, cover: e.target.checked}))
                        }
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>Cover</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={printSections.identitas}
                        onChange={(e) =>
                          setPrintSections((prev) => ({...prev, identitas: e.target.checked}))
                        }
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>Identitas</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={printSections.rapor}
                        onChange={(e) =>
                          setPrintSections((prev) => ({...prev, rapor: e.target.checked}))
                        }
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>Rapor A–G</span>
                    </label>
                  </div>
                ) : docMode === 'leger' ? (
                  (() => {
                    const legerCfg = {
                      ...DEFAULT_LEGER_PRINT_CONFIG,
                      ...(effectivePrintConfig.leger ?? {}),
                    };
                    return (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                          <span className="text-[11px] font-semibold text-slate-500 px-1.5">Urut:</span>
                          {(
                            [
                              {id: 'nis', label: 'NIS'},
                              {id: 'rank', label: 'Ranking'},
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                handleChangePrintConfig({
                                  ...effectivePrintConfig,
                                  leger: {...legerCfg, sort_by: opt.id},
                                })
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                legerCfg.sort_by === opt.id
                                  ? 'bg-white text-teal-800 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={legerCfg.show_nis}
                            onChange={(e) =>
                              handleChangePrintConfig({
                                ...effectivePrintConfig,
                                leger: {...legerCfg, show_nis: e.target.checked},
                              })
                            }
                            className="w-3.5 h-3.5 accent-teal-700"
                          />
                          <span>NIS/NISN</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={legerCfg.show_absensi}
                            onChange={(e) =>
                              handleChangePrintConfig({
                                ...effectivePrintConfig,
                                leger: {...legerCfg, show_absensi: e.target.checked},
                              })
                            }
                            className="w-3.5 h-3.5 accent-teal-700"
                          />
                          <span>S/I/A</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={legerCfg.show_summary_rows}
                            onChange={(e) =>
                              handleChangePrintConfig({
                                ...effectivePrintConfig,
                                leger: {...legerCfg, show_summary_rows: e.target.checked},
                              })
                            }
                            className="w-3.5 h-3.5 accent-teal-700"
                          />
                          <span>Statistik</span>
                        </label>
                      </div>
                    );
                  })()
                ) : docMode === 'label_map' ? (
                  (() => {
                    const labelCfg = {
                      ...DEFAULT_LABEL_MAP_PRINT_CONFIG,
                      ...(effectivePrintConfig.label_map ?? {}),
                    };
                    const perPage = computeLabelMapPerPage(labelCfg);
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-500">Ukuran:</span>
                        <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                          {LABEL_MAP_PRESETS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                handleChangePrintConfig({
                                  ...effectivePrintConfig,
                                  label_map: {...labelCfg, ...p.patch},
                                })
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                labelCfg.preset === p.id
                                  ? 'bg-white text-teal-800 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {p.id === 'standar_8' ? '8/A4' : p.id === 'kecil_12' ? '12/A4' : '6/A4'}
                            </button>
                          ))}
                        </div>
                        <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {labelCfg.width_mm}×{labelCfg.height_mm} mm ({perPage}/hal)
                        </span>
                      </div>
                    );
                  })()
                ) : (
                  (() => {
                    const ttCfg = {
                      ...DEFAULT_TANDA_TERIMA_PRINT_CONFIG,
                      ...(effectivePrintConfig.tanda_terima ?? {}),
                    };
                    return (
                      <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={ttCfg.show_nama_ortu}
                          onChange={(e) =>
                            handleChangePrintConfig({
                              ...effectivePrintConfig,
                              tanda_terima: {...ttCfg, show_nama_ortu: e.target.checked},
                            })
                          }
                          className="w-4 h-4 accent-teal-700"
                        />
                        <span>Tampilkan Nama Ortu / Wali</span>
                      </label>
                    );
                  })()
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPrintSettings((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      showPrintSettings
                        ? 'bg-teal-700 text-white border-teal-700'
                        : printConfigDirty
                          ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Atur Tampilan</span>
                    {printConfigDirty && !showPrintSettings && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    )}
                  </button>

                  <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                    <ZoomIn className="w-3.5 h-3.5 text-slate-500 mx-1.5" />
                    {(
                      [
                        {id: 'fit', label: 'Fit'},
                        {id: '75', label: '75%'},
                        {id: '100', label: '100%'},
                      ] as const
                    ).map((z) => (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setPreviewZoom(z.id)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          previewZoom === z.id
                            ? 'bg-white text-teal-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {z.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {showPrintSettings && (
                <RaporPrintSettingsPanel
                  config={effectivePrintConfig}
                  docMode={docMode}
                  isAdmin={user.role === 'admin'}
                  saving={savingPrintConfig}
                  dirty={printConfigDirty}
                  migrationRequired={effectivePengaturan?.rapor_print_config_migration_required}
                  hasLocalOverride={printConfigOverride !== null}
                  onChange={handleChangePrintConfig}
                  onSaveGlobal={handleSavePrintConfigGlobal}
                  onResetToSchoolDefault={handleResetPrintToSchoolDefault}
                  onClose={() => setShowPrintSettings(false)}
                />
              )}
            </div>

            {!hasAnySectionChecked ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500 print:hidden">
                Centang minimal satu bagian cetakan di atas untuk menampilkan pratinjau A4.
              </div>
            ) : (
              <div className="bg-slate-200/70 p-2.5 sm:p-6 rounded-2xl overflow-x-auto print:bg-white print:p-0 print:rounded-none print:overflow-visible">
                <div
                  className={
                    previewZoom === '75'
                      ? 'rapor-zoom-75 flex justify-center print:block'
                      : previewZoom === 'fit'
                        ? 'rapor-zoom-fit flex justify-center print:block'
                        : 'flex justify-center print:block'
                  }
                >
                  <RaporPrintSheets
                    students={previewStudents}
                    raporData={data}
                    cetakData={cetakData}
                    dimensiMeta={DIMENSI_PROFIL_LULUSAN}
                    sections={printSections}
                    docMode={docMode}
                    printConfig={effectivePrintConfig}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500">
                Siap Cetak Penuh
              </div>
              <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-teal-700 tabular-nums">
                {readyToPrintCount}
                <span className="text-sm font-normal text-slate-400">/{students.length}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Identitas, nilai, capaian, profil, program &amp; catatan lengkap
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500">
                Identitas Hal. 1 Lengkap
              </div>
              <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {students.filter((s) => isIdentityComplete(s)).length}
                <span className="text-sm font-normal text-slate-400">/{students.length}</span>
              </div>
              <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500">
                NIS/NISN, TTL, agama, alamat &amp; ortu lengkap
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500">
                Semester &amp; Tahun Ajaran
              </div>
              <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 truncate">
                {data.pengaturan.semester || 'Ganjil'} · {data.pengaturan.tahun_ajaran || '2026/2027'}
              </div>
              <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 truncate">
                Tgl Rapor:{' '}
                {formatTanggalIndo(data.pengaturan.tanggal_rapor) ||
                  data.pengaturan.tanggal_rapor ||
                  '—'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500">
                Penandatangan Sekolah
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold text-slate-900 truncate">
                {data.pengaturan.nama_kepsek || 'Belum diatur'}
              </div>
              <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 truncate">
                Wali:{' '}
                {loadingCetak && !cetakData
                  ? 'Memuat...'
                  : cetakData?.wali_kelas?.nama || 'Belum dipetakan'}{' '}
                · {data.pengaturan.kota_ttd || 'Kraksaan'}
              </div>
            </div>
          </div>

          {cetakError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-center justify-between gap-2">
              <span>{cetakError}</span>
              <button
                type="button"
                onClick={() => void loadCetakData(data.kelas, true)}
                className="text-xs font-semibold underline shrink-0 cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* Pre-Print Health Check (Validasi Anomali Nilai & Metadata) */}
          {cetakData && (
            <section
              className={`rounded-2xl border p-3.5 sm:p-4 ${
                prePrintHealth.totalIssues === 0
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  {prePrintHealth.totalIssues === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs">
                    <div className="font-bold">
                      {prePrintHealth.totalIssues === 0
                        ? 'Pemeriksaan Pra-Cetak Aman'
                        : `Pemeriksaan Pra-Cetak: Ditemukan ${prePrintHealth.totalIssues} Catatan / Anomali`}
                    </div>
                    <div className="text-[11px] opacity-85 mt-0.5">
                      {prePrintHealth.totalIssues === 0
                        ? 'Penandatangan lengkap dan tidak ditemukan anomali nilai 0, capaian kosong, atau narasi kontradiktif.'
                        : 'Disarankan memeriksa anomali berikut (nilai 0, capaian kosong, atau narasi tidak selaras KKM) sebelum mencetak massal.'}
                    </div>
                  </div>
                </div>

                {prePrintHealth.totalIssues > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowHealthDetail((v) => !v)}
                    className="self-start sm:self-auto inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg border border-amber-300 bg-white text-[11px] font-semibold text-amber-900 cursor-pointer shrink-0"
                  >
                    <span>{showHealthDetail ? 'Sembunyikan Rincian' : 'Lihat Rincian'}</span>
                    {showHealthDetail ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {showHealthDetail && prePrintHealth.totalIssues > 0 && (
                <div className="mt-3 pt-2.5 border-t border-amber-200/80 space-y-2 text-[11px]">
                  {prePrintHealth.metadataIssues.map((msg, idx) => (
                    <div key={`meta-${idx}`} className="font-medium text-amber-900">
                      • {msg}
                    </div>
                  ))}
                  {prePrintHealth.detailItems.length > 0 && (
                    <div className="max-h-48 overflow-y-auto divide-y divide-amber-200/60 bg-white/70 rounded-xl border border-amber-200">
                      {prePrintHealth.detailItems.slice(0, 40).map((item, idx) => (
                        <div key={`anom-${idx}`} className="px-3 py-1.5 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {item.siswaNama} — <span className="text-teal-800">{item.mapelNama}</span>
                          </span>
                          <span className="text-amber-900">{item.pesan}</span>
                        </div>
                      ))}
                      {prePrintHealth.detailItems.length > 40 && (
                        <div className="px-3 py-1.5 text-center text-slate-500">
                          ...dan {prePrintHealth.detailItems.length - 40} temuan lainnya.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Print Configuration Card (murni pilihan dokumen & komponen, tanpa tombol ganda) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    {id: 'rapor', label: 'Rapor A4', icon: Printer},
                    {id: 'leger', label: 'Leger & Ranking', icon: Award},
                    {id: 'label_map', label: 'Label Map', icon: Tags},
                    {id: 'tanda_terima', label: 'Tanda Terima', icon: ClipboardList},
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = docMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setDocMode(mode.id)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-teal-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {docMode === 'rapor' && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-500">Komponen:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={printSections.cover}
                      onChange={(e) =>
                        setPrintSections((prev) => ({...prev, cover: e.target.checked}))
                      }
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>Cover</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={printSections.identitas}
                      onChange={(e) =>
                        setPrintSections((prev) => ({...prev, identitas: e.target.checked}))
                      }
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>Identitas (Hal. 1)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={printSections.rapor}
                      onChange={(e) =>
                        setPrintSections((prev) => ({...prev, rapor: e.target.checked}))
                      }
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span>Nilai &amp; Capaian</span>
                  </label>
                </div>
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl">
            <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md rounded-t-2xl px-4 sm:px-5 py-3.5 border-b border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                    Daftar Siswa &amp; Kesiapan Cetak
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Siap penuh {readyToPrintCount}/{students.length} · Klik status Profil, Program, atau Catatan untuk melengkapi.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedPrintIds(students.map((s) => s.id))}
                      className="font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      Pilih Semua
                    </button>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPrintIds(students.filter((s) => isStudentPrintReady(s)).map((s) => s.id))
                      }
                      className="font-semibold text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                    >
                      Siap ({readyToPrintCount})
                    </button>
                    {selectedPrintIds.length > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setSelectedPrintIds([])}
                          className="font-medium text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                        >
                          Kosongkan
                        </button>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={loadingCetak || !hasAnySectionChecked || selectedPrintIds.length === 0}
                    onClick={() => void handleOpenPrintPreview(selectedPrintIds)}
                    className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>
                      {loadingCetak
                        ? 'Memuat...'
                        : `Pratinjau & Cetak (${selectedPrintIds.length})`}
                    </span>
                  </button>
                </div>
              </div>

              {(!hasAnySectionChecked || selectedPrintIds.length === 0) && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                  {!hasAnySectionChecked
                    ? 'Centang minimal satu komponen rapor di atas untuk mengaktifkan tombol cetak.'
                    : 'Centang minimal satu siswa (atau klik Siap / Pilih Semua) untuk membuka pratinjau cetak.'}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={printSearch}
                    onChange={(e) => setPrintSearch(e.target.value)}
                    placeholder="Cari nama / NISN siswa..."
                    className="w-full min-h-[34px] pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      {id: 'semua', label: `Semua (${students.length})`},
                      {id: 'siap', label: `Siap (${readyToPrintCount})`},
                      {id: 'belum', label: `Belum (${Math.max(0, students.length - readyToPrintCount)})`},
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPrintFilter(f.id)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold text-center whitespace-nowrap cursor-pointer transition-colors ${
                        printFilter === f.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {printFilteredStudents.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                Tidak ada siswa yang sesuai pencarian atau filter.
              </div>
            ) : (
            <>
            <div className="lg:hidden divide-y divide-slate-100">
              {printFilteredStudents.map((s, idx) => {
                const p = studentProgressMap.get(s.id);
                const nilaiFilled = academicProgressInfo.filledBySiswa.get(s.id) || 0;
                const capaianFilled = academicProgressInfo.capaianBySiswa.get(s.id) || 0;
                const totalMapel = academicProgressInfo.totalMapel;
                const ready = isStudentPrintReady(s);
                const checked = selectedPrintIds.includes(s.id);
                return (
                  <div key={s.id} className="p-3.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedPrintIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          );
                        }}
                        aria-label={`Pilih cetak ${s.nama}`}
                        className="mt-0.5 w-4 h-4 accent-teal-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                            {idx + 1}.
                          </span>
                          {s.nama}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-600">
                          {academicProgressInfo.loaded && (
                            <>
                              <span>Mapel {nilaiFilled}/{totalMapel}</span>
                              <span>·</span>
                              <span>Capaian {capaianFilled}/{totalMapel}</span>
                              <span>·</span>
                            </>
                          )}
                          <span>Profil {p?.profilCount ?? 0}/8</span>
                          {isProgramAktif && (
                            <>
                              <span>·</span>
                              <span>{p?.hasProgram ? 'Prog OK' : 'Prog —'}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{isIdentityComplete(s) ? 'Id OK' : 'Id —'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canEditIdentitas && (
                        <button
                          type="button"
                          onClick={() => openIdentitasModal(s)}
                          title="Edit Identitas Halaman 1"
                          className="min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border border-slate-200 bg-white text-slate-700 cursor-pointer"
                        >
                          Id
                        </button>
                      )}
                      {!ready && (
                        <button
                          type="button"
                          onClick={() => handleOpenStudentProfil(s.id)}
                          className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border border-amber-200 bg-amber-50 text-amber-800 cursor-pointer"
                        >
                          {readOnly ? 'Lihat' : 'Lengkapi'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={loadingCetak || !hasAnySectionChecked}
                        onClick={() => void handleOpenPrintPreview([s.id])}
                        className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={students.length > 0 && selectedPrintIds.length === students.length}
                        onChange={(e) =>
                          setSelectedPrintIds(e.target.checked ? students.map((s) => s.id) : [])
                        }
                        aria-label="Pilih semua siswa"
                        className="w-4 h-4 accent-teal-700"
                      />
                    </th>
                    <th className="py-2.5 px-2 w-10 text-center">No</th>
                    <th className="py-2.5 px-3">Nama Siswa</th>
                    <th className="py-2.5 px-3 text-center">Identitas</th>
                    <th className="py-2.5 px-3 text-center">Nilai</th>
                    <th className="py-2.5 px-3 text-center">Capaian</th>
                    <th className="py-2.5 px-3 text-center">Profil</th>
                    {isProgramAktif && <th className="py-2.5 px-3 text-center">Program</th>}
                    <th className="py-2.5 px-3 text-center">Catatan</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-4 text-right">Cetak A4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {printFilteredStudents.map((s, idx) => {
                    const p = studentProgressMap.get(s.id);
                    const nilaiFilled = academicProgressInfo.filledBySiswa.get(s.id) || 0;
                    const capaianFilled = academicProgressInfo.capaianBySiswa.get(s.id) || 0;
                    const totalMapel = academicProgressInfo.totalMapel;
                    const ready = isStudentPrintReady(s);
                    const idOk = isIdentityComplete(s);
                    const checked = selectedPrintIds.includes(s.id);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedPrintIds((prev) =>
                                e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                              );
                            }}
                            aria-label={`Pilih cetak ${s.nama}`}
                            className="w-4 h-4 accent-teal-700"
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{s.nama}</div>
                          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {s.nis || s.nisn ? [s.nis, s.nisn].filter(Boolean).join(' / ') : 'NIS/NISN —'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {canEditIdentitas ? (
                            <button
                              type="button"
                              onClick={() => openIdentitasModal(s)}
                              className={`text-xs font-semibold hover:underline cursor-pointer ${
                                idOk ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {idOk ? 'Lengkap' : 'Edit Id'}
                            </button>
                          ) : (
                            <span className={idOk ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                              {idOk ? 'Lengkap' : 'Kurang'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          {academicProgressInfo.loaded ? (
                            <span
                              className={
                                totalMapel > 0 && nilaiFilled === totalMapel
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-amber-700'
                              }
                            >
                              {nilaiFilled}/{totalMapel}
                            </span>
                          ) : (
                            <span className="text-slate-400">...</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          {academicProgressInfo.loaded ? (
                            <span
                              className={
                                totalMapel > 0 && capaianFilled === totalMapel
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-amber-700'
                              }
                            >
                              {capaianFilled}/{totalMapel}
                            </span>
                          ) : (
                            <span className="text-slate-400">...</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          <button
                            type="button"
                            onClick={() => handleOpenStudentTab(s.id, 'profil')}
                            title="Buka tab Dimensi Profil siswa ini"
                            className={`text-xs hover:underline cursor-pointer ${
                              p?.profilCount === 8
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700 font-medium'
                            }`}
                          >
                            {p?.profilCount ?? 0}/8
                          </button>
                        </td>
                        {isProgramAktif && (
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenStudentTab(s.id, 'program_ekskul')}
                            title="Buka tab Program & Ekskul siswa ini"
                            className={`text-xs hover:underline cursor-pointer ${
                              p?.hasProgram ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-medium'
                            }`}
                          >
                            {p?.hasProgram ? 'Lengkap' : 'Belum'}
                          </button>
                        </td>
                        )}
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenStudentTab(s.id, 'absensi_catatan')}
                            title="Buka tab Absensi & Catatan"
                            className={`text-xs hover:underline cursor-pointer ${
                              p?.hasCatatan ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-medium'
                            }`}
                          >
                            {p?.hasCatatan ? 'Terisi' : 'Kosong'}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {ready ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              Siap
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenStudentProfil(s.id)}
                              className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              {readOnly ? 'Lihat' : 'Lengkapi'}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={loadingCetak || !hasAnySectionChecked}
                            onClick={() => void handleOpenPrintPreview([s.id])}
                            className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-lg border border-teal-700 text-teal-800 hover:bg-teal-50 disabled:opacity-50 text-xs font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Pratinjau / Cetak</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
            )}
          </section>
        </div>
        )
      ) : subTab === 'absensi_catatan' ? (
        /* SUB-TAB 3: ABSENSI & CATATAN WALI KELAS (PER KELAS) */
        <div className="bg-white border border-slate-200 rounded-2xl">
          <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md rounded-t-2xl px-4 sm:px-5 py-3.5 border-b border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ClipboardCheck className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Ketidakhadiran dan Catatan Wali Kelas
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Catatan terisi {Math.max(0, students.length - batchEmptyCount)}/{students.length} siswa · Kelola absensi dan catatan seluruh kelas sekaligus.
                  </p>
                </div>
              </div>

              {!readOnly && (
                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
                  {data.pengaturan.semester === 'Genap' && (
                    <button
                      type="button"
                      onClick={() => {
                        const kStr = String(data.kelas || '');
                        const naikText = /^9|^IX\b/i.test(kStr)
                          ? 'Lulus dari Satuan Pendidikan'
                          : /^8|^VIII\b/i.test(kStr)
                            ? 'Naik ke Kelas IX'
                            : /^7|^VII\b/i.test(kStr)
                              ? 'Naik ke Kelas VIII'
                              : 'Naik Kelas';
                        handleFillDefaultKeputusan(naikText);
                      }}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Isi Massal Keputusan</span>
                    </button>
                  )}

                  {catatanEydActive && batchEydStats.fixableList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const fixMap = new Map(
                          batchEydStats.fixableList.map((f) => [f.siswa_id, f.fixedText])
                        );
                        setBatchUndoMap((old) => {
                          const next = {...old};
                          for (const f of batchEydStats.fixableList) {
                            next[f.siswa_id] = {prev: f.prevText, label: 'Urungkan perapian'};
                          }
                          return next;
                        });
                        setBatchRows((prev) => {
                          const next = {...prev};
                          for (const [sid, fixed] of fixMap.entries()) {
                            if (next[sid]) {
                              next[sid] = {...next[sid], catatan_wali: fixed};
                            }
                          }
                          return next;
                        });
                        toast.success(
                          `EYD catatan wali dirapikan untuk ${batchEydStats.fixableList.length} siswa. Anda masih bisa mengurungkan per baris.`
                        );
                      }}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Rapikan EYD ({batchEydStats.fixableList.length})</span>
                    </button>
                  )}

                  {templateMassalAktif && (
                    <button
                      type="button"
                      onClick={handleFillEmptySampleCatatan}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-teal-700" />
                      <span>Isi Contoh Kosong</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveBatch}
                    disabled={savingBatch}
                    className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {savingBatch
                        ? 'Menyimpan...'
                        : batchDirty
                          ? `Simpan (${changedBatchRows.length} Siswa)*`
                          : 'Simpan Absensi & Catatan'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  placeholder="Cari nama / NISN siswa..."
                  className="w-full min-h-[34px] pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div
                className={`w-full sm:w-auto grid ${
                  catatanEydActive ? 'grid-cols-3' : 'grid-cols-2'
                } sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl`}
              >
                {(
                  [
                    {id: 'semua', label: `Semua (${students.length})`},
                    {id: 'kosong', label: `Kosong (${batchEmptyCount})`},
                    ...(catatanEydActive
                      ? [{id: 'eyd' as const, label: `Cek EYD (${batchEydStats.issueSet.size})`}]
                      : []),
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBatchFilter(f.id)}
                    className={`min-h-[30px] px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold text-center whitespace-nowrap cursor-pointer transition-colors ${
                      batchFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {batchFilteredStudents.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
              Tidak ada siswa yang sesuai pencarian atau filter.
            </div>
          ) : (
          <>
          {/* Mobile & Tablet Cards (< lg) for Absensi & Catatan */}
          <div className="lg:hidden divide-y divide-slate-200">
            {batchFilteredStudents.map((s, idx) => {
              const row = batchRows[s.id] || {
                siswa_id: s.id,
                sakit: 0,
                izin: 0,
                tanpa_keterangan: 0,
                catatan_wali: '',
                keputusan_naik: '',
              };

              const updateRow = (patch: Partial<BatchCatatanRow>) => {
                if ('catatan_wali' in patch) {
                  setBatchUndoMap((old) => {
                    if (!(s.id in old)) return old;
                    const next = {...old};
                    delete next[s.id];
                    return next;
                  });
                }
                setBatchRows((prev) => ({
                  ...prev,
                  [s.id]: {...row, ...patch},
                }));
              };

              return (
                <div key={s.id} className="p-3.5 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => handleOpenStudentProfil(s.id)}
                        className="text-left font-semibold text-sm text-teal-800 hover:underline cursor-pointer"
                      >
                        <span className="text-slate-400 font-mono text-xs mr-1.5 tabular-nums">
                          {idx + 1}.
                        </span>
                        {s.nama}
                      </button>
                      {s.nisn && (
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                          NISN {s.nisn}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor={`absen-sakit-m-${s.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Sakit
                      </label>
                      <input
                        id={`absen-sakit-m-${s.id}`}
                        type="number"
                        min={0}
                        max={365}
                        disabled={readOnly}
                        value={row.sakit}
                        onChange={(e) =>
                          updateRow({sakit: Math.max(0, Math.round(Number(e.target.value) || 0))})
                        }
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`absen-izin-m-${s.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Izin
                      </label>
                      <input
                        id={`absen-izin-m-${s.id}`}
                        type="number"
                        min={0}
                        max={365}
                        disabled={readOnly}
                        value={row.izin}
                        onChange={(e) =>
                          updateRow({izin: Math.max(0, Math.round(Number(e.target.value) || 0))})
                        }
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`absen-alpha-m-${s.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Alpha
                      </label>
                      <input
                        id={`absen-alpha-m-${s.id}`}
                        type="number"
                        min={0}
                        max={365}
                        disabled={readOnly}
                        value={row.tanpa_keterangan}
                        onChange={(e) =>
                          updateRow({
                            tanpa_keterangan: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor={`catatan-wali-m-${s.id}`}
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Catatan Wali Kelas
                      </label>
                      {!readOnly && row.catatan_wali.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const prevText = row.catatan_wali;
                            setBatchUndoMap((old) => ({
                              ...old,
                              [s.id]: {prev: prevText, label: 'Urungkan reset'},
                            }));
                            setBatchRows((prev) => ({
                              ...prev,
                              [s.id]: {...row, catatan_wali: ''},
                            }));
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                    <textarea
                      id={`catatan-wali-m-${s.id}`}
                      rows={3}
                      disabled={readOnly}
                      value={row.catatan_wali}
                      onChange={(e) => updateRow({catatan_wali: e.target.value})}
                      placeholder="Mis. Pertahankan semangat belajar, kedisiplinan, dan akhlak baik..."
                      className="w-full min-h-[78px] px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                    />
                    <EydHint
                      compact
                      mode="catatan_wali"
                      value={row.catatan_wali}
                      config={effectivePengaturan?.eyd_config}
                      disabled={readOnly}
                      onApplyFix={(fixed) => {
                        setBatchUndoMap((old) => ({
                          ...old,
                          [s.id]: {prev: row.catatan_wali, label: 'Urungkan perapian'},
                        }));
                        setBatchRows((prev) => ({
                          ...prev,
                          [s.id]: {...row, catatan_wali: fixed},
                        }));
                      }}
                      undoValue={batchUndoMap[s.id]?.prev ?? null}
                      undoLabel={batchUndoMap[s.id]?.label}
                      onUndo={() => {
                        const snap = batchUndoMap[s.id];
                        if (!snap) return;
                        setBatchRows((prev) => ({
                          ...prev,
                          [s.id]: {...row, catatan_wali: snap.prev},
                        }));
                        setBatchUndoMap((old) => {
                          const next = {...old};
                          delete next[s.id];
                          return next;
                        });
                      }}
                    />
                  </div>

                  {(data.pengaturan.semester === 'Genap' || row.keputusan_naik) && (
                    <div>
                      <label
                        htmlFor={`keputusan-m-${s.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Keputusan Kenaikan / Kelulusan (Semester Genap)
                      </label>
                      <input
                        id={`keputusan-m-${s.id}`}
                        type="text"
                        disabled={readOnly}
                        value={row.keputusan_naik}
                        onChange={(e) => updateRow({keputusan_naik: e.target.value})}
                        placeholder="Mis. Naik ke Kelas VIII / Lulus dari Satuan Pendidikan"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= lg) */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-2.5 w-10 text-center">No</th>
                  <th className="py-2.5 px-3 min-w-[160px]">Nama Siswa</th>
                  <th className="py-2.5 px-1.5 w-16 text-center">Sakit</th>
                  <th className="py-2.5 px-1.5 w-16 text-center">Izin</th>
                  <th className="py-2.5 px-1.5 w-16 text-center">Alpha</th>
                  <th className="py-2.5 px-3 min-w-[360px]">
                    Catatan Wali Kelas
                  </th>
                  {data.pengaturan.semester === 'Genap' && (
                    <th className="py-2.5 px-3 min-w-[200px]">Keputusan (Genap)</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {batchFilteredStudents.map((s, idx) => {
                  const row = batchRows[s.id] || {
                    siswa_id: s.id,
                    sakit: 0,
                    izin: 0,
                    tanpa_keterangan: 0,
                    catatan_wali: '',
                    keputusan_naik: '',
                  };

                  const updateRow = (patch: Partial<BatchCatatanRow>) => {
                    if ('catatan_wali' in patch) {
                      setBatchUndoMap((old) => {
                        if (!(s.id in old)) return old;
                        const next = {...old};
                        delete next[s.id];
                        return next;
                      });
                    }
                    setBatchRows((prev) => ({
                      ...prev,
                      [s.id]: {...row, ...patch},
                    }));
                  };

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 align-top">
                      <td className="py-2.5 px-2.5 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleOpenStudentProfil(s.id)}
                          className="text-left font-semibold text-teal-800 hover:underline cursor-pointer"
                        >
                          {s.nama}
                        </button>
                        {s.nisn && (
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            NISN {s.nisn}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          disabled={readOnly}
                          value={row.sakit}
                          onChange={(e) =>
                            updateRow({sakit: Math.max(0, Math.round(Number(e.target.value) || 0))})
                          }
                          aria-label={`Sakit ${s.nama}`}
                          className="w-14 mx-auto block px-1.5 py-1.5 rounded-lg border border-slate-200 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          disabled={readOnly}
                          value={row.izin}
                          onChange={(e) =>
                            updateRow({izin: Math.max(0, Math.round(Number(e.target.value) || 0))})
                          }
                          aria-label={`Izin ${s.nama}`}
                          className="w-14 mx-auto block px-1.5 py-1.5 rounded-lg border border-slate-200 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          disabled={readOnly}
                          value={row.tanpa_keterangan}
                          onChange={(e) =>
                            updateRow({
                              tanpa_keterangan: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            })
                          }
                          aria-label={`Tanpa keterangan ${s.nama}`}
                          className="w-14 mx-auto block px-1.5 py-1.5 rounded-lg border border-slate-200 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label
                            htmlFor={`catatan-wali-d-${s.id}`}
                            className="text-[11px] font-medium text-slate-500"
                          >
                            Catatan
                          </label>
                          {!readOnly && row.catatan_wali.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const prevText = row.catatan_wali;
                                setBatchUndoMap((old) => ({
                                  ...old,
                                  [s.id]: {prev: prevText, label: 'Urungkan reset'},
                                }));
                                setBatchRows((prev) => ({
                                  ...prev,
                                  [s.id]: {...row, catatan_wali: ''},
                                }));
                              }}
                              aria-label={`Reset catatan ${s.nama}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                        <textarea
                          id={`catatan-wali-d-${s.id}`}
                          rows={3}
                          disabled={readOnly}
                          value={row.catatan_wali}
                          onChange={(e) => updateRow({catatan_wali: e.target.value})}
                          placeholder="Mis. Pertahankan semangat belajar, kedisiplinan, dan akhlak baik..."
                          className="w-full min-h-[78px] px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                        />
                        <EydHint
                          compact
                          mode="catatan_wali"
                          value={row.catatan_wali}
                          config={effectivePengaturan?.eyd_config}
                          disabled={readOnly}
                          onApplyFix={(fixed) => {
                            setBatchUndoMap((old) => ({
                              ...old,
                              [s.id]: {prev: row.catatan_wali, label: 'Urungkan perapian'},
                            }));
                            setBatchRows((prev) => ({
                              ...prev,
                              [s.id]: {...row, catatan_wali: fixed},
                            }));
                          }}
                          undoValue={batchUndoMap[s.id]?.prev ?? null}
                          undoLabel={batchUndoMap[s.id]?.label}
                          onUndo={() => {
                            const snap = batchUndoMap[s.id];
                            if (!snap) return;
                            setBatchRows((prev) => ({
                              ...prev,
                              [s.id]: {...row, catatan_wali: snap.prev},
                            }));
                            setBatchUndoMap((old) => {
                              const next = {...old};
                              delete next[s.id];
                              return next;
                            });
                          }}
                        />
                      </td>
                      {data.pengaturan.semester === 'Genap' && (
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            disabled={readOnly}
                            value={row.keputusan_naik}
                            onChange={(e) => updateRow({keputusan_naik: e.target.value})}
                            placeholder="Naik Kelas / Lulus..."
                            aria-label={`Keputusan ${s.nama}`}
                            className="w-full min-w-[180px] min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
          )}

          {!readOnly && students.length > 0 && (
            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-end gap-2">
              {templateMassalAktif && (
                <button
                  type="button"
                  onClick={handleFillEmptySampleCatatan}
                  className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-teal-700" />
                  <span>Isi Contoh Catatan (Kosong)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveBatch}
                disabled={savingBatch}
                className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingBatch
                    ? 'Menyimpan...'
                    : batchDirty
                      ? `Simpan Perubahan (${changedBatchRows.length} Siswa)*`
                      : 'Simpan Absensi & Catatan'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* SUB-TAB 1 (DIMENSI PROFIL) & SUB-TAB 2 (PROGRAM & EKSKUL) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Student Selector Column */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Daftar Siswa ({students.length})
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {selectedIndex + 1}/{students.length}
              </span>
            </div>

            {/* Mobile compact selector */}
            <div className="p-3 border-b border-slate-100 lg:hidden flex items-center gap-2">
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() =>
                  selectedIndex > 0 && handleSelectStudent(students[selectedIndex - 1].id)
                }
                aria-label="Siswa sebelumnya"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={selectedSiswaId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                aria-label="Pilih siswa"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
              >
                {students.map((s, i) => {
                  const p = studentProgressMap.get(s.id);
                  const suffix =
                    subTab === 'profil'
                      ? `${p?.profilCount ?? 0}/8`
                      : isProgramAktif
                        ? `${p?.hasProgram ? 'Prog OK' : 'Prog —'}`
                        : `Ekskul ${p?.ekskulCount ?? 0}`;
                  return (
                    <option key={s.id} value={s.id}>
                      {i + 1}. {s.nama} ({suffix})
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={selectedIndex < 0 || selectedIndex >= students.length - 1}
                onClick={() =>
                  selectedIndex < students.length - 1 &&
                  handleSelectStudent(students[selectedIndex + 1].id)
                }
                aria-label="Siswa berikutnya"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Desktop search & filter */}
            <div className="hidden lg:block p-2.5 border-b border-slate-100 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Cari nama / NISN..."
                  className="w-full min-h-[32px] pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(
                  [
                    {id: 'semua', label: 'Semua'},
                    {id: 'belum', label: 'Belum Lengkap'},
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSidebarFilter(f.id)}
                    className={`min-h-[26px] rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                      sidebarFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Desktop scrollable student list */}
            <div className="hidden lg:block max-h-[calc(100vh-340px)] overflow-y-auto divide-y divide-slate-100">
              {sidebarFilteredStudents.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Tidak ada siswa cocok.
                </div>
              ) : (
                sidebarFilteredStudents.map((s) => {
                  const origIdx = students.findIndex((item) => item.id === s.id);
                  const active = s.id === selectedSiswaId;
                  const p = studentProgressMap.get(s.id);
                  const complete =
                    subTab === 'profil'
                      ? Boolean(p && p.profilCount === 8)
                      : isProgramAktif
                        ? Boolean(p && p.hasProgram)
                        : Boolean(p && p.ekskulCount > 0);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectStudent(s.id)}
                      className={`w-full px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        active ? 'bg-teal-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs sm:text-sm truncate ${
                            active ? 'font-bold text-teal-900' : 'font-medium text-slate-800'
                          }`}
                        >
                          <span className="text-slate-400 tabular-nums mr-1.5">{origIdx + 1}.</span>
                          {s.nama}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {subTab === 'profil' ? (
                            <span>Profil {p?.profilCount ?? 0}/8</span>
                          ) : (
                            <>
                              {isProgramAktif && (
                                <span>{p?.hasProgram ? 'Program OK' : 'Program —'}</span>
                              )}
                              {isProgramAktif && isEkskulAktif && (
                                <span aria-hidden="true" className="mx-1 text-slate-300">
                                  ·
                                </span>
                              )}
                              {isEkskulAktif && <span>Ekskul {p?.ekskulCount ?? 0}</span>}
                            </>
                          )}
                        </div>
                      </div>
                      {complete && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Focused Editor */}
          {currentStudent && (
            <div className="lg:col-span-8 xl:col-span-9 space-y-4">
              {/* Sticky Student Action Header */}
              <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 tabular-nums">
                    Siswa ke-{selectedIndex + 1} dari {students.length}
                    {currentStudent.nisn ? ` · NISN ${currentStudent.nisn}` : ''}
                    {currentStudent.nis ? ` · NIS ${currentStudent.nis}` : ''}
                  </div>
                  <h2 className="font-display text-base sm:text-xl font-bold text-slate-900 truncate mt-0.5">
                    {currentStudent.nama}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                  {selectedIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectStudent(students[selectedIndex - 1].id)}
                      title="Siswa sebelumnya"
                      aria-label="Siswa sebelumnya"
                      className="hidden sm:inline-flex min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 items-center justify-center shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}

                  {canEditIdentitas && (
                    <button
                      type="button"
                      onClick={() => openIdentitasModal(currentStudent)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <UserCog className="w-4 h-4 text-teal-700" />
                      <span>Identitas</span>
                    </button>
                  )}

                  {canSaveCurrentSubTab && (
                    <>
                      <button
                        type="button"
                        disabled={savingStudent}
                        onClick={() => void handleSaveStudent(false)}
                        className="flex-1 sm:flex-none min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl border border-teal-700 text-teal-800 hover:bg-teal-50 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-4 h-4 shrink-0" />
                        <span>
                          {savingStudent
                            ? 'Menyimpan...'
                            : subTab === 'profil'
                              ? dirty
                                ? 'Simpan Profil*'
                                : 'Simpan Profil'
                              : dirty
                                ? `${programEkskulSaveLabel}*`
                                : programEkskulSaveLabel}
                        </span>
                      </button>
                      {selectedIndex < students.length - 1 && (
                        <button
                          type="button"
                          disabled={savingStudent}
                          onClick={() => void handleSaveStudent(true)}
                          className="flex-1 sm:flex-none min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <span>Simpan &amp; Lanjut</span>
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {subTab === 'profil' ? (
                /* SUB-TAB 1: DIMENSI PROFIL LULUSAN (8 DIMENSI) */
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Dimensi Profil Lulusan
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Lengkap {filledProfilInDraft}/8 dimensi profil lulusan · Predikat dan deskripsi capaian wajib diisi.
                      </p>
                    </div>
                    {!readOnly && (() => {
                      const eydCfg = effectivePengaturan?.eyd_config;
                      const fixableProfil =
                        eydCfg?.aktif === false
                          ? []
                          : draft.profil
                              .filter((r) => r.deskripsi.trim().length > 0)
                              .map((r) => ({kode: r.dimensi_kode, res: checkEydText(r.deskripsi, eydCfg)}))
                              .filter((x) => x.res.canAutoFix);
                      return (
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
                          {fixableProfil.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setDescUndoMap((old) => {
                                  const next = {...old};
                                  for (const item of fixableProfil) {
                                    const cur = draft.profil.find((p) => p.dimensi_kode === item.kode);
                                    if (cur) {
                                      next[`profil:${item.kode}`] = {
                                        prev: cur.deskripsi,
                                        label: 'Urungkan perapian',
                                      };
                                    }
                                  }
                                  return next;
                                });
                                const fixMap = new Map(fixableProfil.map((i) => [i.kode, i.res.fixedText]));
                                updateDraft((prev) => ({
                                  ...prev,
                                  profil: prev.profil.map((r) =>
                                    fixMap.has(r.dimensi_kode)
                                      ? {...r, deskripsi: fixMap.get(r.dimensi_kode)!}
                                      : r
                                  ),
                                }));
                                toast.success(`EYD dirapikan untuk ${fixableProfil.length} dimensi.`);
                              }}
                              className="w-full sm:w-auto min-h-[38px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                              <span>Rapikan EYD ({fixableProfil.length})</span>
                            </button>
                          )}
                          {templateMassalAktif && (
                            <button
                              type="button"
                              onClick={() => applyAllProfilTemplate(false)}
                              className="w-full sm:w-auto min-h-[38px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                              <span>Isi Template Kosong (BSH)</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {DIMENSI_PROFIL_LULUSAN.map((meta) => {
                      const undoKey = `profil:${meta.kode}`;
                      const row = draft.profil.find((p) => p.dimensi_kode === meta.kode) || {
                        dimensi_kode: meta.kode,
                        predikat: '',
                        deskripsi: '',
                      };
                      const updateProfilRow = (patch: Partial<ProfilFormRow>) => {
                        if ('deskripsi' in patch) clearDescUndo(undoKey);
                        updateDraft((prev) => ({
                          ...prev,
                          profil: prev.profil.map((r) =>
                            r.dimensi_kode === meta.kode ? {...r, ...patch} : r
                          ),
                        }));
                      };

                      return (
                        <div key={meta.kode} className="p-4 sm:px-5 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <label
                              htmlFor={`profil-desc-${meta.kode}`}
                              className="text-sm font-semibold text-slate-900 cursor-pointer"
                            >
                              <span className="text-slate-400 tabular-nums mr-1.5">
                                {meta.kode}.
                              </span>
                              {meta.nama}
                            </label>

                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto shrink-0">
                              <select
                                disabled={readOnly}
                                value={row.predikat}
                                onChange={(e) => updateProfilRow({predikat: e.target.value})}
                                aria-label={`Predikat ${meta.nama}`}
                                className="flex-1 min-w-[150px] sm:flex-none sm:w-auto min-h-[38px] sm:min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                              >
                                <option value="">-- Pilih Predikat --</option>
                                {PROFIL_PREDIKAT_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>

                              {!readOnly && templateMassalAktif && (
                                <button
                                  type="button"
                                  onClick={() => applySingleProfilTemplate(meta.kode)}
                                  title="Isi teks template standar untuk dimensi ini"
                                  className="min-h-[38px] sm:min-h-[36px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Template
                                </button>
                              )}

                              {!readOnly && row.deskripsi.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    saveDescUndo(undoKey, row.deskripsi, 'Urungkan reset');
                                    updateDraft((prev) => ({
                                      ...prev,
                                      profil: prev.profil.map((r) =>
                                        r.dimensi_kode === meta.kode ? {...r, deskripsi: ''} : r
                                      ),
                                    }));
                                  }}
                                  title="Kosongkan deskripsi dimensi ini"
                                  aria-label={`Reset deskripsi ${meta.nama}`}
                                  className="min-h-[38px] sm:min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-xs font-medium text-slate-600 hover:text-red-700 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Reset</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <textarea
                            id={`profil-desc-${meta.kode}`}
                            rows={3}
                            disabled={readOnly}
                            required={Boolean(row.predikat.trim())}
                            value={row.deskripsi}
                            onChange={(e) => updateProfilRow({deskripsi: e.target.value})}
                            onBlur={() =>
                              setDescBlurred((old) => ({...old, [undoKey]: true}))
                            }
                            placeholder={`Capaian / deskripsi perkembangan ${meta.nama.toLowerCase()} (wajib diisi)...`}
                            className={`w-full min-h-[82px] px-3 py-2 rounded-xl border text-xs sm:text-sm text-slate-800 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 ${
                              row.predikat.trim() && !row.deskripsi.trim()
                                ? descSaveAttempted || descBlurred[undoKey]
                                  ? 'border-red-400 bg-red-50/40'
                                  : 'border-amber-300 bg-amber-50/25'
                                : 'border-slate-200'
                            }`}
                          />
                          <EydHint
                            value={row.deskripsi}
                            config={effectivePengaturan?.eyd_config}
                            disabled={readOnly}
                            forceCheck={descSaveAttempted || Boolean(descBlurred[undoKey])}
                            onApplyFix={(fixed) => {
                              saveDescUndo(undoKey, row.deskripsi, 'Urungkan perapian');
                              updateDraft((prev) => ({
                                ...prev,
                                profil: prev.profil.map((r) =>
                                  r.dimensi_kode === meta.kode ? {...r, deskripsi: fixed} : r
                                ),
                              }));
                            }}
                            undoValue={descUndoMap[undoKey]?.prev ?? null}
                            undoLabel={descUndoMap[undoKey]?.label}
                            onUndo={() => {
                              const snap = descUndoMap[undoKey];
                              if (!snap) return;
                              updateDraft((prev) => ({
                                ...prev,
                                profil: prev.profil.map((r) =>
                                  r.dimensi_kode === meta.kode ? {...r, deskripsi: snap.prev} : r
                                ),
                              }));
                              clearDescUndo(undoKey);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {!readOnly && (
                    <div
                      className={`px-4 sm:px-5 py-3.5 border-t border-slate-200 grid ${
                        selectedIndex < students.length - 1 ? 'grid-cols-2' : 'grid-cols-1'
                      } sm:flex sm:flex-wrap items-center justify-end gap-2`}
                    >
                      <button
                        type="button"
                        disabled={savingStudent}
                        onClick={() => void handleSaveStudent(false)}
                        className="w-full sm:w-auto min-h-[40px] px-3 sm:px-4 py-2 rounded-xl border border-teal-700 text-teal-800 hover:bg-teal-50 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-4 h-4 shrink-0" />
                        <span>{savingStudent ? 'Menyimpan...' : 'Simpan Profil'}</span>
                      </button>
                      {selectedIndex < students.length - 1 && (
                        <button
                          type="button"
                          disabled={savingStudent}
                          onClick={() => void handleSaveStudent(true)}
                          className="w-full sm:w-auto min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <span>Simpan &amp; Lanjut</span>
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}
                    </div>
                  )}
                </section>
              ) : (
                /* SUB-TAB 2: PROGRAM UNGGULAN & EKSTRAKURIKULER (conditional per rombel) */
                <div className="space-y-4">
                  {/* PROGRAM UNGGULAN */}
                  {isProgramAktif && (
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Program Unggulan
                          </h3>
                          {isProgramReadOnly && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              <Lock className="w-3 h-3" />
                              Hanya Baca
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {isProgramReadOnly
                            ? 'Diisi oleh guru/mentor program. Hak edit wali kelas diatur di Setting Role & Akses.'
                            : isProgramUtamaAktif && isProgramKanvasAktif
                              ? 'Terdiri dari 2 baris utama yang wajib diisi: pilihan antara Kitab Kuning atau Tahfizh pada Baris 1, serta KANVAS pada Baris 2.'
                              : isProgramUtamaAktif
                                ? 'Program aktif untuk kelas ini: Program Utama (pilihan Kitab Kuning atau Tahfizh). KANVAS dinonaktifkan untuk rombel ini.'
                                : 'Program aktif untuk kelas ini: Program KANVAS. Program Utama (Kitab Kuning / Tahfizh) dinonaktifkan untuk rombel ini.'}
                        </p>
                      </div>
                      {!isProgramReadOnly && (() => {
                        const eydCfg = effectivePengaturan?.eyd_config;
                        if (eydCfg?.aktif === false) return null;
                        const utamaRes =
                          isProgramUtamaAktif && draft.utamaProgram && draft.utamaKeterangan.trim()
                            ? checkEydText(draft.utamaKeterangan, eydCfg)
                            : null;
                        const kanvasRes =
                          isProgramKanvasAktif && !isKanvasLockedByMentor && draft.kanvasKeterangan.trim()
                            ? checkEydText(draft.kanvasKeterangan, eydCfg)
                            : null;
                        const count =
                          (utamaRes?.canAutoFix ? 1 : 0) + (kanvasRes?.canAutoFix ? 1 : 0);
                        if (count === 0) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (utamaRes?.canAutoFix) {
                                saveDescUndo('program:utama', draft.utamaKeterangan, 'Urungkan perapian');
                              }
                              if (kanvasRes?.canAutoFix) {
                                saveDescUndo('program:kanvas', draft.kanvasKeterangan, 'Urungkan perapian');
                              }
                              updateDraft((prev) => ({
                                ...prev,
                                utamaKeterangan: utamaRes?.canAutoFix
                                  ? utamaRes.fixedText
                                  : prev.utamaKeterangan,
                                kanvasKeterangan: kanvasRes?.canAutoFix
                                  ? kanvasRes.fixedText
                                  : prev.kanvasKeterangan,
                              }));
                              toast.success(`EYD dirapikan untuk ${count} deskripsi program.`);
                            }}
                            className="w-full sm:w-auto min-h-[38px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            <span>Rapikan EYD ({count})</span>
                          </button>
                        );
                      })()}
                    </div>

                    <div className="divide-y divide-slate-100">
                      {/* Baris 1: Utama (Kitab Kuning / Tahfizh — wajib pilih salah satu) */}
                      {isProgramUtamaAktif && (
                      <div className="p-4 sm:px-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <Award className="w-4 h-4 text-teal-700 shrink-0" />
                            <span>
                              {isProgramKanvasAktif
                                ? 'Baris 1 · Program Utama (Kitab Kuning / Tahfizh)'
                                : 'Program Utama (Kitab Kuning / Tahfizh)'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto shrink-0">
                            {(['Kitab Kuning', 'Tahfizh'] as const).map((prog) => (
                              <button
                                key={prog}
                                type="button"
                                disabled={isProgramReadOnly}
                                onClick={() =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    utamaProgram: prog,
                                    utamaKelas:
                                      prev.utamaProgram !== prog ? '' : prev.utamaKelas,
                                    utamaLevel:
                                      prev.utamaProgram !== prog ? '' : prev.utamaLevel,
                                  }))
                                }
                                className={`min-h-[34px] sm:min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed ${
                                  draft.utamaProgram === prog
                                    ? 'bg-white text-teal-800 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {prog}
                              </button>
                            ))}
                          </div>
                        </div>

                        {!draft.utamaProgram && (
                          <p className="text-xs text-slate-500">
                            Pilih <strong>Kitab Kuning</strong> atau <strong>Tahfizh</strong> di atas untuk mengisi kelas, level, dan capaian Baris 1.
                          </p>
                        )}

                        {draft.utamaProgram && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                            <div className="sm:col-span-4">
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                Kelas {draft.utamaProgram}
                              </label>
                              {activeUtamaClassOptions.length > 0 ? (
                                <select
                                  disabled={isProgramReadOnly}
                                  value={draft.utamaKelas}
                                  onChange={(e) => {
                                    const nextKelas = e.target.value;
                                    const nextKey = nextKelas.trim().toLowerCase();
                                    const levelStillValid =
                                      Boolean(draft.utamaLevel.trim()) &&
                                      levelBankRows.some(
                                        (b) =>
                                          b.kelas_program.trim().toLowerCase() === nextKey &&
                                          b.level.trim().toLowerCase() ===
                                            draft.utamaLevel.trim().toLowerCase()
                                      );
                                    updateDraft((prev) => ({
                                      ...prev,
                                      utamaKelas: nextKelas,
                                      utamaLevel: levelStillValid ? prev.utamaLevel : '',
                                    }));
                                  }}
                                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                >
                                  <option value="">-- Pilih Kelas --</option>
                                  {draft.utamaKelas &&
                                    !activeUtamaClassOptions.includes(draft.utamaKelas) && (
                                      <option value={draft.utamaKelas}>{draft.utamaKelas}</option>
                                    )}
                                  {activeUtamaClassOptions.map((cls) => (
                                    <option key={cls} value={cls}>
                                      {cls}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <>
                                  <input
                                    type="text"
                                    disabled={isProgramReadOnly}
                                    value={draft.utamaKelas}
                                    onChange={(e) =>
                                      updateDraft((prev) => ({...prev, utamaKelas: e.target.value}))
                                    }
                                    placeholder={
                                      draft.utamaProgram === 'Kitab Kuning'
                                        ? 'Mis. Tahsin / Tashil / Nubdatul Bayan'
                                        : 'Mis. Juz 30 / Juz 29'
                                    }
                                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                  />
                                  <p className="mt-1 text-[11px] text-slate-400">
                                    Daftar kelas dapat diatur oleh Admin di menu Program Unggulan.
                                  </p>
                                </>
                              )}
                            </div>

                            <div className="sm:col-span-4">
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                Level
                              </label>
                              {activeUtamaLevelRows.length > 0 ? (
                                <select
                                  disabled={isProgramReadOnly}
                                  value={draft.utamaLevel}
                                  onChange={(e) => {
                                    const nextLevel = e.target.value;
                                    const prevComposed = composedUtamaFromBank;
                                    const nextComposed = composeFromBankRow(
                                      draft.utamaKelas,
                                      nextLevel,
                                      effectiveUtamaPredikat
                                    );
                                    const shouldAutoFill =
                                      Boolean(nextComposed) &&
                                      (!draft.utamaKeterangan.trim() ||
                                        draft.utamaKeterangan.trim() === prevComposed.trim());
                                    if (shouldAutoFill && draft.utamaKeterangan.trim()) {
                                      saveDescUndo(
                                        'program:utama',
                                        draft.utamaKeterangan,
                                        'Urungkan isi otomatis'
                                      );
                                    }
                                    updateDraft((prev) => ({
                                      ...prev,
                                      utamaLevel: nextLevel,
                                      utamaKeterangan: shouldAutoFill
                                        ? nextComposed
                                        : prev.utamaKeterangan,
                                    }));
                                  }}
                                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                >
                                  <option value="">-- Pilih Level --</option>
                                  {draft.utamaLevel &&
                                    !activeUtamaLevelRows.some(
                                      (b) =>
                                        b.level.trim().toLowerCase() ===
                                        draft.utamaLevel.trim().toLowerCase()
                                    ) && (
                                      <option value={draft.utamaLevel}>{draft.utamaLevel}</option>
                                    )}
                                  {activeUtamaLevelRows.map((b) => (
                                    <option key={b.id} value={b.level}>
                                      {b.level}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <>
                                  <input
                                    type="text"
                                    disabled={isProgramReadOnly}
                                    value={draft.utamaLevel}
                                    onChange={(e) =>
                                      updateDraft((prev) => ({...prev, utamaLevel: e.target.value}))
                                    }
                                    placeholder={
                                      draft.utamaKelas.trim()
                                        ? 'Mis. Level 1 / Jilid 2 (opsional)'
                                        : 'Pilih kelas dahulu'
                                    }
                                    className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                  />
                                  {draft.utamaKelas.trim() && (
                                    <p className="mt-1 text-[11px] text-slate-400">
                                      Opsi level mengikuti Bank Deskripsi P2AT Admin.
                                    </p>
                                  )}
                                </>
                              )}
                            </div>

                            <div className="sm:col-span-4">
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                Predikat {konversiSource ? `(${konversiSource.mapel_nama})` : ''}
                              </label>
                              {konversiSource ? (
                                <div className="space-y-1">
                                  <div className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm flex items-center justify-between gap-2 text-slate-800">
                                    <span
                                      className={`font-semibold truncate ${
                                        currentKonversiInfo?.predikat
                                          ? 'text-teal-900'
                                          : 'text-amber-700 font-normal'
                                      }`}
                                    >
                                      {currentKonversiInfo?.predikat || 'Belum ada nilai'}
                                    </span>
                                    <Lock
                                      className="w-3.5 h-3.5 text-slate-400 shrink-0"
                                      aria-label="Terkunci otomatis"
                                    />
                                  </div>
                                  <p className="text-[11px] text-slate-500 tabular-nums">
                                    {currentKonversiInfo?.nilai !== null &&
                                    currentKonversiInfo?.nilai !== undefined
                                      ? `Nilai ${konversiSource.mapel_nama}: ${currentKonversiInfo.nilai} (otomatis · terkunci)`
                                      : `Menunggu input nilai ${konversiSource.mapel_nama} oleh Admin`}
                                  </p>
                                </div>
                              ) : (
                                <select
                                  disabled={isProgramReadOnly}
                                  value={draft.utamaPredikat}
                                  onChange={(e) => {
                                    const nextPred = e.target.value;
                                    const prevComposed = composedUtamaFromBank;
                                    const nextComposed = composeFromBankRow(
                                      draft.utamaKelas,
                                      draft.utamaLevel,
                                      nextPred
                                    );
                                    const shouldAutoFill =
                                      Boolean(nextComposed) &&
                                      (!draft.utamaKeterangan.trim() ||
                                        draft.utamaKeterangan.trim() === prevComposed.trim());
                                    if (shouldAutoFill && draft.utamaKeterangan.trim()) {
                                      saveDescUndo(
                                        'program:utama',
                                        draft.utamaKeterangan,
                                        'Urungkan isi otomatis'
                                      );
                                    }
                                    updateDraft((prev) => ({
                                      ...prev,
                                      utamaPredikat: nextPred,
                                      utamaKeterangan: shouldAutoFill
                                        ? nextComposed
                                        : prev.utamaKeterangan,
                                    }));
                                  }}
                                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                >
                                  <option value="">-- Pilih Predikat --</option>
                                  {PROGRAM_PREDIKAT_OPTIONS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            <div className="sm:col-span-12">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                <label
                                  htmlFor="program-utama-ket"
                                  className="block text-xs font-medium text-slate-600"
                                >
                                  Keterangan Capaian <span className="text-red-600">*</span>
                                </label>
                                {!isProgramReadOnly && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {composedUtamaFromBank &&
                                      draft.utamaKeterangan.trim() !==
                                        composedUtamaFromBank.trim() && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (draft.utamaKeterangan.trim()) {
                                              saveDescUndo(
                                                'program:utama',
                                                draft.utamaKeterangan,
                                                'Urungkan terapkan level'
                                              );
                                            }
                                            updateDraft((prev) => ({
                                              ...prev,
                                              utamaKeterangan: composedUtamaFromBank,
                                            }));
                                            toast.success(
                                              `Deskripsi dari level ${draft.utamaLevel} diterapkan.`
                                            );
                                          }}
                                          className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 hover:bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800 cursor-pointer"
                                        >
                                          <Sparkles className="w-3 h-3" />
                                          <span>Terapkan dari level</span>
                                        </button>
                                      )}
                                    {draft.utamaKeterangan.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          saveDescUndo('program:utama', draft.utamaKeterangan, 'Urungkan reset');
                                          updateDraft((prev) => ({...prev, utamaKeterangan: ''}));
                                        }}
                                        title="Kosongkan keterangan capaian"
                                        aria-label="Reset keterangan program utama"
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>Reset</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              <textarea
                                id="program-utama-ket"
                                rows={3}
                                disabled={isProgramReadOnly}
                                value={draft.utamaKeterangan}
                                onChange={(e) => {
                                  clearDescUndo('program:utama');
                                  updateDraft((prev) => ({
                                    ...prev,
                                    utamaKeterangan: e.target.value,
                                  }));
                                }}
                                onBlur={() =>
                                  setDescBlurred((old) => ({...old, 'program:utama': true}))
                                }
                                placeholder="Deskripsi capaian wajib diisi..."
                                className={`w-full min-h-[82px] px-3 py-2 rounded-xl border text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 ${
                                  draft.utamaProgram &&
                                  (draft.utamaKelas.trim() || (currentKonversiInfo?.predikat ?? draft.utamaPredikat).trim()) &&
                                  !draft.utamaKeterangan.trim()
                                    ? descSaveAttempted || descBlurred['program:utama']
                                      ? 'border-red-400 bg-red-50/40'
                                      : 'border-amber-300 bg-amber-50/25'
                                    : 'border-slate-200'
                                }`}
                              />
                              <EydHint
                                compact
                                value={draft.utamaKeterangan}
                                config={effectivePengaturan?.eyd_config}
                                disabled={isProgramReadOnly}
                                forceCheck={descSaveAttempted || Boolean(descBlurred['program:utama'])}
                                onApplyFix={(fixed) => {
                                  saveDescUndo('program:utama', draft.utamaKeterangan, 'Urungkan perapian');
                                  updateDraft((prev) => ({...prev, utamaKeterangan: fixed}));
                                }}
                                undoValue={descUndoMap['program:utama']?.prev ?? null}
                                undoLabel={descUndoMap['program:utama']?.label}
                                onUndo={() => {
                                  const snap = descUndoMap['program:utama'];
                                  if (!snap) return;
                                  updateDraft((prev) => ({...prev, utamaKeterangan: snap.prev}));
                                  clearDescUndo('program:utama');
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                      )}

                      {/* Baris 2: KANVAS (Wajib / Utama) */}
                      {isProgramKanvasAktif && (
                      <div className="p-4 sm:px-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <Award className="w-4 h-4 text-teal-700 shrink-0" />
                            <span>
                              {isProgramUtamaAktif ? 'Baris 2 · Program KANVAS' : 'Program KANVAS'}
                            </span>
                          </div>
                          {currentKanvasMentors.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800">
                              <Lock className="w-3 h-3" />
                              <span>
                                Diisi Mentor ({currentKanvasMentors.join(', ')})
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Wajib diisi</span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                          <div className="sm:col-span-6">
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              Kelas KANVAS
                            </label>
                            {isKanvasLockedByMentor ? (
                              <div className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm flex items-center justify-between gap-2 text-slate-800">
                                <span className="font-medium truncate">
                                  {draft.kanvasKelas || '—'}
                                </span>
                                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              </div>
                            ) : activeKanvasClassOptions.length > 0 ? (
                              <select
                                disabled={readOnly}
                                value={draft.kanvasKelas}
                                onChange={(e) =>
                                  updateDraft((prev) => ({...prev, kanvasKelas: e.target.value}))
                                }
                                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                              >
                                <option value="">-- Pilih Kelas --</option>
                                {draft.kanvasKelas &&
                                  !activeKanvasClassOptions.includes(draft.kanvasKelas) && (
                                    <option value={draft.kanvasKelas}>{draft.kanvasKelas}</option>
                                  )}
                                {activeKanvasClassOptions.map((cls) => {
                                  const mentors =
                                    Object.entries(data.kanvas_mentors_by_kelas || {}).find(
                                      ([k]) => k.trim().toLowerCase() === cls.trim().toLowerCase()
                                    )?.[1] || [];
                                  return (
                                    <option key={cls} value={cls}>
                                      {cls}
                                      {mentors.length > 0
                                        ? ` (Mentor: ${mentors.join(', ')})`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            ) : (
                              <>
                                <input
                                  type="text"
                                  disabled={readOnly}
                                  value={draft.kanvasKelas}
                                  onChange={(e) =>
                                    updateDraft((prev) => ({...prev, kanvasKelas: e.target.value}))
                                  }
                                  placeholder="Mis. Dasar / Lanjutan / Karya"
                                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                />
                                <p className="mt-1 text-[11px] text-slate-400">
                                  Daftar kelas KANVAS dapat diatur oleh Admin di menu Program Unggulan.
                                </p>
                              </>
                            )}
                          </div>

                          <div className="sm:col-span-6">
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                              Predikat
                            </label>
                            {isKanvasLockedByMentor ? (
                              <div className="space-y-1">
                                <div className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm flex items-center justify-between gap-2 text-slate-800">
                                  <span
                                    className={`font-semibold truncate ${
                                      draft.kanvasPredikat
                                        ? 'text-teal-900'
                                        : 'text-amber-700 font-normal'
                                    }`}
                                  >
                                    {draft.kanvasPredikat || 'Belum diisi mentor'}
                                  </span>
                                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                </div>
                                {currentKanvasSavedRow?.nilai_angka !== null &&
                                  currentKanvasSavedRow?.nilai_angka !== undefined && (
                                    <p className="text-[11px] text-slate-500 tabular-nums">
                                      Nilai angka mentor: {currentKanvasSavedRow.nilai_angka}
                                    </p>
                                  )}
                              </div>
                            ) : (
                              <select
                                disabled={readOnly}
                                value={draft.kanvasPredikat}
                                onChange={(e) =>
                                  updateDraft((prev) => ({...prev, kanvasPredikat: e.target.value}))
                                }
                                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                              >
                                <option value="">-- Pilih Predikat --</option>
                                {PROGRAM_PREDIKAT_OPTIONS.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="sm:col-span-12">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <label
                                htmlFor="program-kanvas-ket"
                                className="block text-xs font-medium text-slate-600"
                              >
                                Keterangan Capaian <span className="text-red-600">*</span>
                              </label>
                              {!isKanvasLockedByMentor && !readOnly && draft.kanvasKeterangan.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    saveDescUndo('program:kanvas', draft.kanvasKeterangan, 'Urungkan reset');
                                    updateDraft((prev) => ({...prev, kanvasKeterangan: ''}));
                                  }}
                                  title="Kosongkan keterangan capaian KANVAS"
                                  aria-label="Reset keterangan KANVAS"
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset</span>
                                </button>
                              )}
                            </div>
                            {isKanvasLockedByMentor ? (
                              <div className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-700 flex items-start justify-between gap-2 leading-relaxed">
                                <span className="whitespace-pre-wrap break-words">
                                  {draft.kanvasKeterangan || 'Belum ada keterangan dari mentor'}
                                </span>
                                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              </div>
                            ) : (
                              <textarea
                                id="program-kanvas-ket"
                                rows={3}
                                disabled={readOnly}
                                value={draft.kanvasKeterangan}
                                onChange={(e) => {
                                  clearDescUndo('program:kanvas');
                                  updateDraft((prev) => ({
                                    ...prev,
                                    kanvasKeterangan: e.target.value,
                                  }));
                                }}
                                onBlur={() =>
                                  setDescBlurred((old) => ({...old, 'program:kanvas': true}))
                                }
                                placeholder="Deskripsi capaian KANVAS (wajib diisi)..."
                                className={`w-full min-h-[82px] px-3 py-2 rounded-xl border text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 ${
                                  (draft.kanvasKelas.trim() || draft.kanvasPredikat.trim()) &&
                                  !draft.kanvasKeterangan.trim()
                                    ? descSaveAttempted || descBlurred['program:kanvas']
                                      ? 'border-red-400 bg-red-50/40'
                                      : 'border-amber-300 bg-amber-50/25'
                                    : 'border-slate-200'
                                }`}
                              />
                            )}
                            {!isKanvasLockedByMentor && (
                              <EydHint
                                compact
                                value={draft.kanvasKeterangan}
                                config={effectivePengaturan?.eyd_config}
                                disabled={readOnly}
                                forceCheck={descSaveAttempted || Boolean(descBlurred['program:kanvas'])}
                                onApplyFix={(fixed) => {
                                  saveDescUndo('program:kanvas', draft.kanvasKeterangan, 'Urungkan perapian');
                                  updateDraft((prev) => ({...prev, kanvasKeterangan: fixed}));
                                }}
                                undoValue={descUndoMap['program:kanvas']?.prev ?? null}
                                undoLabel={descUndoMap['program:kanvas']?.label}
                                onUndo={() => {
                                  const snap = descUndoMap['program:kanvas'];
                                  if (!snap) return;
                                  updateDraft((prev) => ({...prev, kanvasKeterangan: snap.prev}));
                                  clearDescUndo('program:kanvas');
                                }}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                      )}
                    </div>
                  </section>
                  )}

                  {/* EKSTRAKURIKULER */}
                  {isEkskulAktif && (() => {
                    const pembinaMap = data?.ekskul_pembina_by_nama || {};
                    const getPembinaNames = (ekNama: string): string[] => {
                      const norm = ekNama.trim().toLowerCase();
                      if (!norm) return [];
                      for (const [k, names] of Object.entries(pembinaMap)) {
                        if (k.trim().toLowerCase() === norm) return names;
                      }
                      return [];
                    };

                    return (
                      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-bold text-slate-900">
                                Ekstrakurikuler
                              </h3>
                              {isEkskulReadOnly && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  <Lock className="w-3 h-3" />
                                  Hanya Baca
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {isEkskulReadOnly
                                ? 'Dikelola oleh Pembina Ekstrakurikuler. Hak edit wali kelas diatur di Setting Role & Akses.'
                                : 'Daftar kegiatan ekstrakurikuler yang diikuti siswa (maksimal 10 baris).'}
                            </p>
                          </div>

                          {!isEkskulReadOnly && draft.ekskul.length < 10 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  ekskul: [
                                    ...prev.ekskul,
                                    {ekskul_id: null, nama_ekskul: '', predikat: '', keterangan: ''},
                                  ],
                                }))
                              }
                              className="w-full sm:w-auto min-h-[38px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Tambah Ekskul</span>
                            </button>
                          )}
                        </div>

                        {draft.ekskul.length === 0 ? (
                          <div className="p-5 text-center text-xs text-slate-500">
                            {isEkskulReadOnly
                              ? 'Siswa ini belum terdaftar mengikuti ekstrakurikuler apa pun.'
                              : 'Belum ada kegiatan ekstrakurikuler ditambahkan untuk siswa ini.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {draft.ekskul.map((row, idx) => {
                              const pembinaNames = getPembinaNames(row.nama_ekskul);
                              const updateEkskulRow = (patch: Partial<EkskulFormRow>) => {
                                updateDraft((prev) => ({
                                  ...prev,
                                  ekskul: prev.ekskul.map((item, i) =>
                                    i === idx ? {...item, ...patch} : item
                                  ),
                                }));
                              };
                              return (
                                <div
                                  key={idx}
                                  className="p-4 sm:px-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-start"
                                >
                                  <div className={isEkskulReadOnly ? 'sm:col-span-6' : 'sm:col-span-6'}>
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <label className="block text-xs font-medium text-slate-600">
                                        Kegiatan #{idx + 1}
                                      </label>
                                      {pembinaNames.length > 0 && (
                                        <span className="text-[10px] font-medium text-teal-800 truncate">
                                          Pembina: {pembinaNames.join(', ')}
                                        </span>
                                      )}
                                    </div>
                                    <input
                                      type="text"
                                      disabled={isEkskulReadOnly}
                                      value={row.nama_ekskul}
                                      onChange={(e) =>
                                        updateEkskulRow({nama_ekskul: e.target.value, ekskul_id: null})
                                      }
                                      placeholder="Mis. Pramuka / Futsal / Kaligrafi"
                                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                    />
                                  </div>

                                  <div className={isEkskulReadOnly ? 'sm:col-span-6' : 'sm:col-span-5'}>
                                    <label className="block text-xs font-medium text-slate-600 mb-1">
                                      Predikat
                                    </label>
                                    <select
                                      disabled={isEkskulReadOnly}
                                      value={row.predikat}
                                      onChange={(e) => updateEkskulRow({predikat: e.target.value})}
                                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50"
                                    >
                                      <option value="">-- Pilih Predikat --</option>
                                      {row.predikat && !EKSKUL_PREDIKAT_OPTIONS.includes(row.predikat) && (
                                        <option value={row.predikat}>{row.predikat}</option>
                                      )}
                                      {EKSKUL_PREDIKAT_OPTIONS.map((p) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  {!isEkskulReadOnly && (
                                    <div className="order-last sm:order-none sm:col-span-1 sm:self-end flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setDescUndoMap((old) => {
                                            const next = {...old};
                                            for (const k of Object.keys(next)) {
                                              if (k.startsWith('ekskul:')) delete next[k];
                                            }
                                            return next;
                                          });
                                          updateDraft((prev) => ({
                                            ...prev,
                                            ekskul: prev.ekskul.filter((_, i) => i !== idx),
                                          }));
                                        }}
                                        aria-label={`Hapus ekskul ${idx + 1}`}
                                        className="w-full sm:w-auto min-h-[38px] sm:min-w-[38px] px-3 sm:px-0 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                        <span className="sm:hidden text-xs font-medium">
                                          Hapus Baris
                                        </span>
                                      </button>
                                    </div>
                                  )}

                                  <div className="sm:col-span-12">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <label
                                        htmlFor={`wali-ekskul-ket-${idx}`}
                                        className="block text-xs font-medium text-slate-600"
                                      >
                                        Keterangan {!isEkskulReadOnly && <span className="text-red-600">*</span>}
                                      </label>
                                      {!isEkskulReadOnly && row.keterangan.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            saveDescUndo(`ekskul:${idx}`, row.keterangan, 'Urungkan reset');
                                            updateEkskulRow({keterangan: ''});
                                          }}
                                          title="Kosongkan keterangan ekskul"
                                          aria-label={`Reset keterangan ekskul ${idx + 1}`}
                                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                          <span>Reset</span>
                                        </button>
                                      )}
                                    </div>
                                    <textarea
                                      id={`wali-ekskul-ket-${idx}`}
                                      rows={3}
                                      disabled={isEkskulReadOnly}
                                      value={row.keterangan}
                                      onChange={(e) => {
                                        clearDescUndo(`ekskul:${idx}`);
                                        updateEkskulRow({keterangan: e.target.value});
                                      }}
                                      onBlur={() =>
                                        setDescBlurred((old) => ({...old, [`ekskul:${idx}`]: true}))
                                      }
                                      placeholder={isEkskulReadOnly ? '—' : 'Deskripsi partisipasi (wajib diisi)...'}
                                      className={`w-full min-h-[82px] px-3 py-2 rounded-xl border text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 ${
                                        !isEkskulReadOnly &&
                                        (row.nama_ekskul.trim() || row.predikat.trim()) &&
                                        !row.keterangan.trim()
                                          ? descSaveAttempted || descBlurred[`ekskul:${idx}`]
                                            ? 'border-red-400 bg-red-50/40'
                                            : 'border-amber-300 bg-amber-50/25'
                                          : 'border-slate-200'
                                      }`}
                                    />
                                    <EydHint
                                      compact
                                      value={row.keterangan}
                                      config={effectivePengaturan?.eyd_config}
                                      disabled={isEkskulReadOnly}
                                      forceCheck={descSaveAttempted || Boolean(descBlurred[`ekskul:${idx}`])}
                                      onApplyFix={(fixed) => {
                                        saveDescUndo(`ekskul:${idx}`, row.keterangan, 'Urungkan perapian');
                                        updateEkskulRow({keterangan: fixed});
                                      }}
                                      undoValue={descUndoMap[`ekskul:${idx}`]?.prev ?? null}
                                      undoLabel={descUndoMap[`ekskul:${idx}`]?.label}
                                      onUndo={() => {
                                        const snap = descUndoMap[`ekskul:${idx}`];
                                        if (!snap) return;
                                        updateEkskulRow({keterangan: snap.prev});
                                        clearDescUndo(`ekskul:${idx}`);
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })()}

                  {canSaveCurrentSubTab && (
                    <div
                      className={`bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 grid ${
                        selectedIndex < students.length - 1 ? 'grid-cols-2' : 'grid-cols-1'
                      } sm:flex sm:flex-wrap items-center justify-end gap-2`}
                    >
                      <button
                        type="button"
                        disabled={savingStudent}
                        onClick={() => void handleSaveStudent(false)}
                        className="w-full sm:w-auto min-h-[40px] px-3 sm:px-4 py-2 rounded-xl border border-teal-700 text-teal-800 hover:bg-teal-50 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-4 h-4 shrink-0" />
                        <span>{savingStudent ? 'Menyimpan...' : programEkskulSaveLabel}</span>
                      </button>

                      {selectedIndex < students.length - 1 && (
                        <button
                          type="button"
                          disabled={savingStudent}
                          onClick={() => void handleSaveStudent(true)}
                          className="w-full sm:w-auto min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <span>Simpan &amp; Lanjut</span>
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Edit Identitas Siswa Halaman 1 langsung dari menu Rapor */}
      {identitasModalSiswa && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4 print:hidden"
          onClick={() => setIdentitasModalSiswa(null)}
        >
          <form
            onSubmit={handleSaveIdentitas}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-teal-700">
                  Identitas Rapor Halaman 1 · Kelas {identitasModalSiswa.kelas}
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  {identitasModalSiswa.nama}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIdentitasModalSiswa(null)}
                aria-label="Tutup modal identitas siswa"
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              {(
                [
                  {key: 'nis', label: 'NIS', placeholder: '26001', type: 'text'},
                  {key: 'nisn', label: 'NISN', placeholder: '0123456789', type: 'text'},
                  {key: 'jenis_kelamin', label: 'Jenis Kelamin', placeholder: '', type: 'select'},
                  {key: 'tempat_lahir', label: 'Tempat Lahir', placeholder: 'Probolinggo', type: 'text'},
                  {key: 'tanggal_lahir', label: 'Tanggal Lahir', placeholder: '', type: 'date'},
                  {key: 'agama', label: 'Agama', placeholder: 'Islam', type: 'text'},
                  {key: 'status_keluarga', label: 'Status Dalam Keluarga', placeholder: 'Anak Kandung', type: 'text'},
                  {key: 'anak_ke', label: 'Anak Ke', placeholder: '1', type: 'text'},
                  {key: 'sekolah_asal', label: 'Sekolah Asal', placeholder: 'SDN / MI ...', type: 'text'},
                  {key: 'diterima_kelas', label: 'Diterima Di Kelas', placeholder: 'VII A', type: 'text'},
                  {key: 'diterima_tanggal', label: 'Diterima Pada Tanggal', placeholder: '', type: 'date'},
                  {key: 'nama_ayah', label: 'Nama Ayah', placeholder: 'Nama ayah', type: 'text'},
                  {key: 'nama_ibu', label: 'Nama Ibu', placeholder: 'Nama ibu', type: 'text'},
                  {key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah', placeholder: 'Wiraswasta', type: 'text'},
                  {key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu', placeholder: 'Ibu Rumah Tangga', type: 'text'},
                ] as const
              ).map((field) => {
                const isDate = field.type === 'date';
                const isSelect = field.type === 'select';
                const rawVal = identitasForm[field.key];
                return (
                  <div key={field.key}>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {field.label}
                    </label>
                    {isSelect ? (
                      <select
                        disabled={!canEditIdentitas}
                        value={rawVal}
                        onChange={(e) =>
                          setIdentitasForm((prev) => ({...prev, [field.key]: e.target.value}))
                        }
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100"
                      >
                        <option value="">-- Pilih Jenis Kelamin --</option>
                        <option value="Laki-laki">Laki-laki</option>
                        <option value="Perempuan">Perempuan</option>
                        {rawVal && rawVal !== 'Laki-laki' && rawVal !== 'Perempuan' && (
                          <option value={rawVal}>{rawVal}</option>
                        )}
                      </select>
                    ) : (
                      <input
                        type={field.type}
                        disabled={!canEditIdentitas}
                        value={isDate ? toDateInputValue(rawVal) : rawVal}
                        onChange={(e) =>
                          setIdentitasForm((prev) => ({...prev, [field.key]: e.target.value}))
                        }
                        placeholder={field.placeholder}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm bg-white disabled:bg-slate-100"
                      />
                    )}
                    {isDate && rawVal && (
                      <p className="mt-1 text-[10px] text-slate-500">
                        Tampilan rapor: {formatTanggalIndo(rawVal)}
                      </p>
                    )}
                  </div>
                );
              })}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Alamat Peserta Didik
                </label>
                <input
                  type="text"
                  disabled={!canEditIdentitas}
                  value={identitasForm.alamat}
                  onChange={(e) => setIdentitasForm((prev) => ({...prev, alamat: e.target.value}))}
                  placeholder="Alamat lengkap siswa..."
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIdentitasModalSiswa(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              {canEditIdentitas && (
                <button
                  type="submit"
                  disabled={savingIdentitas}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingIdentitas ? 'Menyimpan...' : 'Simpan Identitas'}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Buang & Lanjutkan'}
        cancelLabel="Batal (Tetap Edit)"
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
