import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  Edit3,
  Image as ImageIcon,
  Lock,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache} from '../lib/api';
import {getRemidiDeadlineStatus} from '../lib/deadline';
import {getExamShortCode} from '../lib/examLabel';
import {exportLegerToExcel} from '../lib/excelExport';
import {hasPermission} from '../lib/permissions';
import {
  generateRemidiGuruRekapPng,
  type RemidiGuruSummaryRow,
} from '../lib/rekapImageCanvas';
import {
  computeClientEffectiveNilaiAkhir,
  computeClientNilaiAkhir,
  getNilaiAkhirStatus,
} from '../lib/scoreStatus';
import {readNavViewState, readViewState, writeViewState} from '../lib/viewStateCache';
import type {
  KelasItem,
  LegerCell,
  LegerResponse,
  MapelItem,
  PengaturanData,
  RemidiItem,
  SessionUser,
} from '../types';
import {useToast} from './ToastProvider';
import {WaliWahaModal} from './WaliWahaModal';

interface Props {
  user: SessionUser;
  pengaturan?: PengaturanData;
  initialKelas?: string;
  navKey?: string;
  isPopRestore?: boolean;
  onSelectedKelasChange?: (kelas: string) => void;
}

interface SelectedCellModal {
  siswaId: string;
  siswaNama: string;
  siswaKelas: string;
  mapel: MapelItem;
  cell: LegerCell;
}

type RemidiViewMode = 'siswa' | 'guru';
type RemidiStatusFilter = 'masih' | 'sudah_nilai' | 'belum_nilai' | 'tuntas' | 'semua';

interface LegerUiState {
  subTab: 'leger' | 'remidi';
  selectedKelas: string;
  searchQuery: string;
  filterRemidiMapel: string;
  remidiViewMode?: RemidiViewMode;
  remidiStatusFilter?: RemidiStatusFilter;
}

const LEGER_VIEW_KEY = 'leger_remidi';

export function LegerRemidiView({
  user,
  pengaturan,
  initialKelas,
  navKey,
  isPopRestore,
  onSelectedKelasChange,
}: Props) {
  const toast = useToast();
  const defaultUiState: LegerUiState = {
    subTab: 'leger',
    selectedKelas: initialKelas || 'ALL',
    searchQuery: '',
    filterRemidiMapel: '',
    remidiViewMode: 'siswa',
    remidiStatusFilter: 'masih',
  };
  const resolvedInitialUi = isPopRestore
    ? readNavViewState(navKey, LEGER_VIEW_KEY, defaultUiState)
    : initialKelas
      ? defaultUiState
      : readViewState(LEGER_VIEW_KEY, defaultUiState);

  const initialTargetKelas = resolvedInitialUi.selectedKelas || 'ALL';
  const initialLegerUrl =
    initialTargetKelas === 'ALL'
      ? '/api/leger?kelas=ALL'
      : `/api/leger?kelas=${encodeURIComponent(initialTargetKelas)}`;
  const initialRemidiUrl =
    initialTargetKelas === 'ALL'
      ? '/api/remidi?include_tuntas=true'
      : `/api/remidi?include_tuntas=true&kelas=${encodeURIComponent(initialTargetKelas)}`;
  const initialLegerCache = getApiCache<LegerResponse>(initialLegerUrl);
  const initialRemidiCache = getApiCache<{items: RemidiItem[]}>(initialRemidiUrl);

  const [subTab, setSubTab] = useState<'leger' | 'remidi'>(resolvedInitialUi.subTab);
  const [kelasList, setKelasList] = useState<KelasItem[]>(
    () => initialLegerCache?.accessible_kelas ?? []
  );
  const [selectedKelas, setSelectedKelas] = useState<string>(initialTargetKelas);
  const [searchQuery, setSearchQuery] = useState(resolvedInitialUi.searchQuery);
  const [leger, setLeger] = useState<LegerResponse | null>(() => initialLegerCache ?? null);
  const [remidiList, setRemidiList] = useState<RemidiItem[]>(
    () => initialRemidiCache?.items ?? []
  );
  const [filterRemidiMapel, setFilterRemidiMapel] = useState<string>(
    resolvedInitialUi.filterRemidiMapel
  );
  const [remidiViewMode, setRemidiViewMode] = useState<RemidiViewMode>(
    resolvedInitialUi.remidiViewMode || 'siswa'
  );
  const [remidiStatusFilter, setRemidiStatusFilter] = useState<RemidiStatusFilter>(
    resolvedInitialUi.remidiStatusFilter || 'masih'
  );
  const [loading, setLoading] = useState(() => !initialLegerCache);
  const [error, setError] = useState('');

  // Modal state for cell inspect/edit
  const [selectedCell, setSelectedCell] = useState<SelectedCellModal | null>(null);
  const [editSas, setEditSas] = useState('');
  const [editRt, setEditRt] = useState('');
  const [editRph, setEditRph] = useState('');
  const [editRemidi, setEditRemidi] = useState('');
  const [savingCell, setSavingCell] = useState(false);
  const [cellSaveError, setCellSaveError] = useState('');
  const [showShareWahaModal, setShowShareWahaModal] = useState(false);

  useEffect(() => {
    if (isPopRestore && navKey) {
      const snap = readNavViewState<LegerUiState>(navKey, LEGER_VIEW_KEY, {
        subTab: 'leger',
        selectedKelas: initialKelas || 'ALL',
        searchQuery: '',
        filterRemidiMapel: '',
        remidiViewMode: 'siswa',
        remidiStatusFilter: 'masih',
      });
      setSubTab(snap.subTab);
      setSelectedKelas(snap.selectedKelas || 'ALL');
      setSearchQuery(snap.searchQuery || '');
      setFilterRemidiMapel(snap.filterRemidiMapel || '');
      setRemidiViewMode(snap.remidiViewMode || 'siswa');
      setRemidiStatusFilter(snap.remidiStatusFilter || 'masih');
      return;
    }
    if (initialKelas) {
      setSelectedKelas(initialKelas);
    }
  }, [initialKelas, navKey, isPopRestore]);

  useEffect(() => {
    writeViewState(
      LEGER_VIEW_KEY,
      {
        subTab,
        selectedKelas,
        searchQuery,
        filterRemidiMapel,
        remidiViewMode,
        remidiStatusFilter,
      },
      navKey
    );
  }, [
    subTab,
    selectedKelas,
    searchQuery,
    filterRemidiMapel,
    remidiViewMode,
    remidiStatusFilter,
    navKey,
  ]);

  const loadData = useCallback(async (kelasName = 'ALL', force = false) => {
    const isAll = !kelasName || kelasName === 'ALL';
    const legerUrl = isAll
      ? '/api/leger?kelas=ALL'
      : `/api/leger?kelas=${encodeURIComponent(kelasName)}`;
    const remidiUrl = isAll
      ? '/api/remidi?include_tuntas=true'
      : `/api/remidi?include_tuntas=true&kelas=${encodeURIComponent(kelasName)}`;

    const cachedLeger = !force ? getApiCache<LegerResponse>(legerUrl) : undefined;
    const cachedRemidi = !force ? getApiCache<{items: RemidiItem[]}>(remidiUrl) : undefined;

    if (cachedLeger) {
      setLeger(cachedLeger);
      setKelasList(cachedLeger.accessible_kelas || []);
      if (cachedRemidi) setRemidiList(cachedRemidi.items);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');

    try {
      const [legerRes, remidiRes] = await Promise.all([
        apiFetchCached<LegerResponse>(legerUrl, {
          force,
          onRevalidated: (fresh) => {
            setLeger(fresh);
            setKelasList(fresh.accessible_kelas || []);
          },
        }),
        apiFetchCached<{items: RemidiItem[]}>(remidiUrl, {
          force,
          onRevalidated: (fresh) => setRemidiList(fresh.items),
        }),
      ]);
      setLeger(legerRes);
      setKelasList(legerRes.accessible_kelas || []);
      setRemidiList(remidiRes.items);
    } catch (err) {
      if (!cachedLeger) {
        setLeger(null);
        setError(err instanceof Error ? err.message : 'Gagal memuat leger kelas.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(selectedKelas || 'ALL', false);
  }, [selectedKelas, loadData]);

  const openCellModal = (
    siswaId: string,
    siswaNama: string,
    siswaKelas: string,
    mapel: MapelItem,
    cell: LegerCell
  ) => {
    setSelectedCell({siswaId, siswaNama, siswaKelas, mapel, cell});
    setEditSas(cell.sas !== null ? String(cell.sas) : '');
    setEditRt(cell.rt !== null ? String(cell.rt) : '');
    setEditRph(cell.rph !== null ? String(cell.rph) : '');
    setEditRemidi(
      cell.nilai_remidi !== null && cell.nilai_remidi !== undefined
        ? String(cell.nilai_remidi)
        : ''
    );
    setCellSaveError('');
  };

  const canEditSelectedCellRtRph = useMemo(() => {
    if (!leger || !selectedCell) return false;
    if (selectedCell.mapel.hanya_sas) return false;
    if (selectedCell.cell.can_edit_rt_rph !== undefined) {
      return selectedCell.cell.can_edit_rt_rph;
    }
    return leger.editable_mapel_ids.includes(selectedCell.mapel.id);
  }, [leger, selectedCell]);

  const canEditSelectedCellRemidi = useMemo(() => {
    if (!selectedCell) return false;
    return Boolean(selectedCell.cell.can_edit_remidi);
  }, [selectedCell]);

  const modalPreview = useMemo(() => {
    if (!selectedCell) {
      return {
        murni: null as number | null,
        remidi: null as number | null,
        final: null as number | null,
        showRemidi: false,
      };
    }
    const parseInput = (raw: string, fallback: number | null) => {
      const trimmed = raw.trim();
      if (trimmed === '') return null;
      const n = Number(trimmed);
      return Number.isFinite(n) && n >= 0 && n <= 100 ? n : fallback;
    };
    const sasVal = leger?.can_edit_sas
      ? parseInput(editSas, selectedCell.cell.sas)
      : selectedCell.cell.sas;
    const rtVal = canEditSelectedCellRtRph
      ? parseInput(editRt, selectedCell.cell.rt)
      : selectedCell.cell.rt;
    const rphVal = canEditSelectedCellRtRph
      ? parseInput(editRph, selectedCell.cell.rph)
      : selectedCell.cell.rph;
    const murni = computeClientNilaiAkhir(
      sasVal,
      rtVal,
      rphVal,
      selectedCell.mapel.hanya_sas
    );
    const remidiVal = canEditSelectedCellRemidi
      ? parseInput(editRemidi, selectedCell.cell.nilai_remidi ?? null)
      : (selectedCell.cell.nilai_remidi ?? null);
    const final = computeClientEffectiveNilaiAkhir(
      murni,
      remidiVal,
      selectedCell.mapel.kkm
    );
    const showRemidi =
      (murni !== null && murni < selectedCell.mapel.kkm) ||
      (selectedCell.cell.nilai_remidi !== null && selectedCell.cell.nilai_remidi !== undefined) ||
      editRemidi.trim() !== '';
    return {murni, remidi: remidiVal, final, showRemidi};
  }, [
    selectedCell,
    leger?.can_edit_sas,
    canEditSelectedCellRtRph,
    canEditSelectedCellRemidi,
    editSas,
    editRt,
    editRph,
    editRemidi,
  ]);

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCell || !leger) return;
    setCellSaveError('');

    const parseModalNum = (raw: string, label: string): {ok: boolean; val: number | null} => {
      const t = raw.trim();
      if (t === '') return {ok: true, val: null};
      if (!/^\d+$/.test(t)) {
        setCellSaveError(`${label} harus angka bulat 0–100.`);
        return {ok: false, val: null};
      }
      const n = Number(t);
      if (n < 0 || n > 100) {
        setCellSaveError(`${label} harus bernilai antara 0 sampai 100.`);
        return {ok: false, val: null};
      }
      return {ok: true, val: n};
    };

    const body: Record<string, unknown> = {
      siswa_id: selectedCell.siswaId,
      mapel_id: selectedCell.mapel.id,
    };
    if (leger.can_edit_sas) {
      const p = parseModalNum(editSas, examCode);
      if (!p.ok) return;
      body.sas = p.val;
    }
    if (canEditSelectedCellRtRph) {
      const pRt = parseModalNum(editRt, 'Nilai RT');
      if (!pRt.ok) return;
      const pRph = parseModalNum(editRph, 'Nilai RPH');
      if (!pRph.ok) return;
      body.rt = pRt.val;
      body.rph = pRph.val;
    }
    if (canEditSelectedCellRemidi) {
      const pRem = parseModalNum(editRemidi, 'Nilai Remidi');
      if (!pRem.ok) return;
      const prevRem = selectedCell.cell.nilai_remidi ?? null;
      if (pRem.val !== prevRem) {
        body.nilai_remidi = pRem.val;
      }
    }

    setSavingCell(true);
    try {
      await apiFetch('/api/nilai', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast.success(`Nilai ${selectedCell.siswaNama} (${selectedCell.mapel.nama}) diperbarui.`);
      setSelectedCell(null);
      await loadData(selectedKelas, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan perubahan nilai.';
      setCellSaveError(msg);
      toast.error(msg);
    } finally {
      setSavingCell(false);
    }
  };

  const activeRemidiList = useMemo(
    () => remidiList.filter((r) => r.nilai_akhir < r.kkm),
    [remidiList]
  );

  const handleExportExcel = async () => {
    if (!leger) return;
    await exportLegerToExcel(leger, activeRemidiList);
    toast.success(
      leger.kelas === 'ALL' || leger.is_all_classes
        ? 'File Excel Leger Semua Kelas berhasil diunduh.'
        : `File Excel Leger Kelas ${leger.kelas} berhasil diunduh.`
    );
  };

  const isAllClasses = selectedKelas === 'ALL' || Boolean(leger?.is_all_classes);

  const filteredStudents = useMemo(() => {
    if (!leger) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leger.students;
    return leger.students.filter(
      (st) => st.nama.toLowerCase().includes(q) || st.kelas.toLowerCase().includes(q)
    );
  }, [leger, searchQuery]);

  const baseFilteredRemidi = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return remidiList.filter((r) => {
      if (filterRemidiMapel && r.mapel_id !== filterRemidiMapel) return false;
      if (q) {
        const guruText = (r.guru_names || []).join(' ').toLowerCase();
        if (
          !r.siswa_nama.toLowerCase().includes(q) &&
          !r.kelas.toLowerCase().includes(q) &&
          !r.mapel_nama.toLowerCase().includes(q) &&
          !guruText.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [remidiList, filterRemidiMapel, searchQuery]);

  const remidiCounts = useMemo(() => {
    let masih = 0;
    let sudahNilai = 0;
    let belumNilai = 0;
    let tuntas = 0;
    for (const r of baseFilteredRemidi) {
      const hasNilaiRem = r.nilai_remidi !== null && r.nilai_remidi !== undefined;
      const isStillBelow = r.nilai_akhir < r.kkm;
      const isTuntas = Boolean(r.tuntas_remidi) || (!isStillBelow && Boolean(r.perlu_remidi));
      if (isStillBelow) masih++;
      if (hasNilaiRem) sudahNilai++;
      else if (isStillBelow) belumNilai++;
      if (isTuntas) tuntas++;
    }
    return {masih, sudahNilai, belumNilai, tuntas, semua: baseFilteredRemidi.length};
  }, [baseFilteredRemidi]);

  const filteredRemidi = useMemo(() => {
    return baseFilteredRemidi.filter((r) => {
      const hasNilaiRem = r.nilai_remidi !== null && r.nilai_remidi !== undefined;
      const isStillBelow = r.nilai_akhir < r.kkm;
      const isTuntas = Boolean(r.tuntas_remidi) || (!isStillBelow && Boolean(r.perlu_remidi));
      if (remidiStatusFilter === 'masih') return isStillBelow;
      if (remidiStatusFilter === 'sudah_nilai') return hasNilaiRem;
      if (remidiStatusFilter === 'belum_nilai') return !hasNilaiRem && isStillBelow;
      if (remidiStatusFilter === 'tuntas') return isTuntas;
      return true;
    });
  }, [baseFilteredRemidi, remidiStatusFilter]);

  const remidiByGuru = useMemo(() => {
    interface GuruCellAgg {
      kelas: string;
      mapelId: string;
      mapelNama: string;
      total: number;
      sudahInput: number;
      belumInput: number;
      tuntas: number;
      masihRemidi: number;
    }
    interface GuruAgg {
      guruNama: string;
      total: number;
      sudahInput: number;
      belumInput: number;
      tuntas: number;
      masihRemidi: number;
      cells: Map<string, GuruCellAgg>;
    }
    const groups = new Map<string, GuruAgg>();
    for (const r of baseFilteredRemidi) {
      const owners =
        r.guru_names && r.guru_names.length > 0
          ? r.guru_names
          : [r.hanya_sas ? 'Mapel Khusus Ujian (Admin)' : 'Belum Ada Pengampu'];
      const hasNilaiRem = r.nilai_remidi !== null && r.nilai_remidi !== undefined;
      const isStillBelow = r.nilai_akhir < r.kkm;
      const isTuntas = Boolean(r.tuntas_remidi) || (!isStillBelow && Boolean(r.perlu_remidi));
      const cKey = `${r.kelas}|${r.mapel_id}`;

      for (const owner of owners) {
        let g = groups.get(owner);
        if (!g) {
          g = {
            guruNama: owner,
            total: 0,
            sudahInput: 0,
            belumInput: 0,
            tuntas: 0,
            masihRemidi: 0,
            cells: new Map(),
          };
          groups.set(owner, g);
        }
        g.total++;
        if (hasNilaiRem) g.sudahInput++;
        else if (isStillBelow) g.belumInput++;
        if (isTuntas) g.tuntas++;
        if (isStillBelow) g.masihRemidi++;

        let c = g.cells.get(cKey);
        if (!c) {
          c = {
            kelas: r.kelas,
            mapelId: r.mapel_id,
            mapelNama: r.mapel_nama,
            total: 0,
            sudahInput: 0,
            belumInput: 0,
            tuntas: 0,
            masihRemidi: 0,
          };
          g.cells.set(cKey, c);
        }
        c.total++;
        if (hasNilaiRem) c.sudahInput++;
        else if (isStillBelow) c.belumInput++;
        if (isTuntas) c.tuntas++;
        if (isStillBelow) c.masihRemidi++;
      }
    }

    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        cellList: Array.from(g.cells.values()).sort(
          (a, b) => a.kelas.localeCompare(b.kelas) || a.mapelNama.localeCompare(b.mapelNama)
        ),
      }))
      .sort((a, b) => {
        if (b.belumInput !== a.belumInput) return b.belumInput - a.belumInput;
        return a.guruNama.localeCompare(b.guruNama);
      });
  }, [baseFilteredRemidi]);

  const remidiGuruSummary = useMemo(() => {
    let selesai = 0;
    let sebagian = 0;
    let belum = 0;
    for (const g of remidiByGuru) {
      if (g.belumInput === 0) selesai++;
      else if (g.sudahInput > 0) sebagian++;
      else belum++;
    }
    return {total: remidiByGuru.length, selesai, sebagian, belum};
  }, [remidiByGuru]);

  const effectivePengaturan = useMemo(() => {
    if (!leger?.pengaturan && !pengaturan) return undefined;
    return {
      ...(leger?.pengaturan || pengaturan!),
      ...(pengaturan?.waha_groups ? {waha_groups: pengaturan.waha_groups} : {}),
    };
  }, [leger?.pengaturan, pengaturan]);
  const canSeeAllMonitoring = hasPermission(user, effectivePengaturan, 'monitoring.kelengkapan_all');
  const isTeacherViewingOwnMapelsOnly =
    !canSeeAllMonitoring && user.role === 'guru' && leger && (isAllClasses || user.kelas_wali !== leger.kelas);
  const examCode = getExamShortCode(effectivePengaturan?.judul_sumatif);
  const effectiveKelasForWa = !isAllClasses
    ? leger?.kelas || selectedKelas
    : user.kelas_wali || '';
  const hasShareWaPerm = hasPermission(user, effectivePengaturan, 'wa.share_rekap_image');
  const canSendClassWa =
    Boolean(effectiveKelasForWa) &&
    hasShareWaPerm &&
    (canSeeAllMonitoring || user.kelas_wali === effectiveKelasForWa);
  const canSendGuruWa =
    hasShareWaPerm &&
    (canSeeAllMonitoring || (!isAllClasses && Boolean(user.kelas_wali && user.kelas_wali === selectedKelas)));
  const remidiGuruKelasForWa = isAllClasses ? 'ALL' : leger?.kelas || selectedKelas;
  const remidiGuruKelasLabel = isAllClasses
    ? 'Semua Kelas'
    : `Kelas ${leger?.kelas || selectedKelas}`;
  const remidiGuruMapelLabel = useMemo(() => {
    if (!filterRemidiMapel || !leger) return undefined;
    return leger.mapel_list.find((m) => m.id === filterRemidiMapel)?.nama;
  }, [filterRemidiMapel, leger]);
  const remidiGuruDeadlineStatus = useMemo(
    () =>
      getRemidiDeadlineStatus(
        leger?.pengaturan.deadline_remidi ?? pengaturan?.deadline_remidi,
        leger?.pengaturan.input_remidi_dibuka ?? pengaturan?.input_remidi_dibuka ?? true
      ),
    [
      leger?.pengaturan.deadline_remidi,
      leger?.pengaturan.input_remidi_dibuka,
      pengaturan?.deadline_remidi,
      pengaturan?.input_remidi_dibuka,
    ]
  );
  const remidiGuruImageRows: RemidiGuruSummaryRow[] = useMemo(
    () =>
      remidiByGuru.map((g) => ({
        guruNama: g.guruNama,
        total: g.total,
        sudahInput: g.sudahInput,
        belumInput: g.belumInput,
        tuntas: g.tuntas,
        masihRemidi: g.masihRemidi,
        cellLabels: g.cellList.map((c) => `${c.kelas} ${c.mapelNama} (${c.sudahInput}/${c.total})`),
      })),
    [remidiByGuru]
  );
  const handleDownloadRemidiGuruPng = () => {
    if (!effectivePengaturan || remidiGuruImageRows.length === 0) return;
    const sender =
      user.role === 'admin'
        ? `Admin (${user.nama})`
        : user.kelas_wali && !isAllClasses
          ? `Wali Kelas ${user.kelas_wali} (${user.nama})`
          : user.nama;
    const dataUrl = generateRemidiGuruRekapPng({
      kelasLabel: remidiGuruKelasLabel,
      mapelLabel: remidiGuruMapelLabel,
      pengaturan: effectivePengaturan,
      rows: remidiGuruImageRows,
      senderLabel: sender,
      deadlineText: remidiGuruDeadlineStatus.has_deadline
        ? remidiGuruDeadlineStatus.detail_text
        : undefined,
    });
    if (!dataUrl) {
      toast.error('Gagal membuat gambar monitoring remidi per guru.');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `monitoring-remidi-guru-${isAllClasses ? 'semua-kelas' : (leger?.kelas || selectedKelas).replace(/\s+/g, '_')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success('Gambar monitoring remidi per guru berhasil diunduh.');
  };
  const panitiaHasEditableMapels =
    user.role === 'panitia' && Boolean(leger && leger.editable_mapel_ids.length > 0);

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Top Control Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-base sm:text-2xl font-bold text-slate-900">
            Leger &amp; Daftar Remidi
          </h1>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {isTeacherViewingOwnMapelsOnly
                ? 'Menampilkan kelas dan mata pelajaran yang terhubung dengan akun Anda'
                : `Ketuk sel nilai untuk melihat rincian ${examCode}, RT, dan RPH`}
            </span>
            {leger && (
              <>
                <span aria-hidden="true">·</span>
                {user.role === 'panitia' ? (
                  <span className="text-slate-600 font-medium">
                    {panitiaHasEditableMapels
                      ? 'Mode Panitia (Edit Mapel Diampu · Pantau Lainnya)'
                      : 'Mode Panitia (Hanya Baca)'}
                  </span>
                ) : leger.can_edit_all_rt_rph ? (
                  <span className="text-teal-700 font-semibold">
                    {user.role === 'admin'
                      ? 'Mode Edit Admin Aktif'
                      : !leger.pengaturan.input_dibuka
                        ? 'Input Utama Ditutup — Hak Edit Wali Kelas Aktif'
                        : 'Input Dibuka — Hak Edit Wali Kelas Aktif'}
                    {user.role !== 'admin' && !(leger.pengaturan.input_remidi_dibuka ?? true)
                      ? ' · Remidi Ditutup'
                      : ''}
                  </span>
                ) : !leger.pengaturan.input_dibuka ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" />
                      Input Utama Ditutup
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        (leger.pengaturan.input_remidi_dibuka ?? true)
                          ? 'text-teal-700 font-semibold'
                          : 'text-slate-500 font-medium'
                      }
                    >
                      {(leger.pengaturan.input_remidi_dibuka ?? true)
                        ? 'Input Remidi Dibuka'
                        : 'Input Remidi Ditutup'}
                    </span>
                  </span>
                ) : (
                  <span>
                    Input Sedang Dibuka
                    {!(leger.pengaturan.input_remidi_dibuka ?? true) ? ' · Remidi Ditutup' : ''}
                  </span>
                )}
                {(() => {
                  const remSt = getRemidiDeadlineStatus(
                    leger.pengaturan.deadline_remidi ?? pengaturan?.deadline_remidi,
                    leger.pengaturan.input_remidi_dibuka ?? true
                  );
                  if (!remSt.has_deadline) return null;
                  return (
                    <span
                      title={remSt.detail_text}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                        remSt.tone === 'rose'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : remSt.tone === 'amber'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <CalendarClock className="w-3 h-3 shrink-0" />
                      <span>{remSt.detail_text}</span>
                    </span>
                  );
                })()}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <div className="relative flex-1 sm:flex-none sm:w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa / kelas..."
              className="w-full min-h-[40px] sm:min-h-[44px] pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {kelasList.length > 0 && (
            <select
              value={selectedKelas}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedKelas(next);
                onSelectedKelasChange?.(next);
              }}
              aria-label="Filter Kelas"
              className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="ALL">Semua Kelas ({kelasList.length})</option>
              {kelasList.map((k) => (
                <option key={k.id} value={k.nama}>
                  Kelas {k.nama}
                  {user.kelas_wali === k.nama ? ' (Wali Anda)' : ''}
                </option>
              ))}
            </select>
          )}

          {hasShareWaPerm && (
            <button
              type="button"
              disabled={!leger || !canSendClassWa}
              onClick={() => canSendClassWa && setShowShareWahaModal(true)}
              title={
                !canSendClassWa
                  ? 'Pilih salah satu kelas pada filter untuk membagikan rekap WA per kelas'
                  : `Bagikan rekap WA Kelas ${effectiveKelasForWa}`
              }
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl border border-teal-700 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs sm:text-sm font-semibold disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              <span>Share WA{isAllClasses && effectiveKelasForWa ? ` (${effectiveKelasForWa})` : ''}</span>
            </button>
          )}

          <button
            type="button"
            disabled={!leger || leger.students.length === 0}
            onClick={handleExportExcel}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Excel</span>
          </button>
        </div>
      </div>

      {/* Sub-view Switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('leger')}
            className={`min-h-[36px] sm:min-h-[38px] px-3 sm:px-4 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'leger'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tabel Leger ({filteredStudents.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('remidi')}
            className={`min-h-[36px] sm:min-h-[38px] px-3 sm:px-4 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'remidi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monitoring Remidi ({remidiCounts.masih})
          </button>
        </div>

        {subTab === 'leger' && (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] sm:text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
              Tuntas via Remidi (ᴿ)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-blue-100 border border-blue-300 inline-block" />
              1–3 poin di bawah KKM
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-red-100 border border-red-300 inline-block" />
              Remidi (&gt; 3 poin di bawah KKM)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-amber-100 border border-amber-300 inline-block" />
              Belum Lengkap
            </span>
          </div>
        )}
      </div>

      {leger?.remidi_migration_required && user.role === 'admin' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Kolom Nilai Remidi belum aktif di database:</span>{' '}
            Jalankan migrasi{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">
              supabase/migrations/20261217_nilai_remidi.sql
            </code>{' '}
            di SQL Editor Supabase agar fitur input nilai remidi dapat digunakan.
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : !leger ? null : subTab === 'leger' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {filteredStudents.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
              {leger.students.length === 0
                ? isAllClasses
                  ? 'Belum ada siswa terdaftar.'
                  : `Belum ada siswa terdaftar di kelas ${leger.kelas}.`
                : 'Tidak ada siswa yang cocok dengan pencarian.'}
            </div>
          ) : (
            <div className="overflow-x-auto" data-scroll-cache-id="leger-table">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] sm:text-xs font-semibold text-slate-700">
                    <th className="py-2.5 px-3 sticky left-0 z-10 bg-slate-50 border-r border-slate-200 min-w-[160px] sm:min-w-[195px]">
                      {isAllClasses ? 'Siswa & Kelas' : 'Nama Siswa'}
                    </th>
                    {leger.mapel_list.map((m) => (
                      <th
                        key={m.id}
                        className="py-2.5 px-2 text-center whitespace-nowrap min-w-[68px] sm:min-w-[74px]"
                      >
                        <div>{m.nama}</div>
                        <div className="text-[10px] font-normal text-slate-400 font-mono">
                          KKM {m.kkm}
                        </div>
                      </th>
                    ))}
                    <th className="py-2.5 px-2.5 text-center whitespace-nowrap">Terisi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px] sm:text-sm">
                  {filteredStudents.map((st, idx) => (
                    <tr key={st.siswa_id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 sticky left-0 z-10 bg-white border-r border-slate-200 font-medium text-slate-900">
                        <div className="flex items-baseline gap-1.5 max-w-[175px] sm:max-w-[215px]">
                          <span className="font-mono text-[10px] sm:text-[11px] text-slate-400 tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="truncate">{st.nama}</div>
                            {isAllClasses && (
                              <div className="text-[10px] font-semibold text-teal-700 leading-tight">
                                Kelas {st.kelas}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      {leger.mapel_list.map((m) => {
                        const cell = st.nilai_by_mapel[m.id];
                        if (cell?.hidden) {
                          return (
                            <td key={m.id} className="p-1 text-center text-slate-300 font-mono text-xs">
                              ·
                            </td>
                          );
                        }
                        const scoreStatus = getNilaiAkhirStatus(cell?.nilai_akhir, m.kkm);
                        const isEmpty = scoreStatus === 'empty';
                        const isNearKkm = scoreStatus === 'dekat_kkm';
                        const isFarRemidi = scoreStatus === 'remidi';
                        const isCellBelowKkm = isNearKkm || isFarRemidi;
                        const isTuntasRemidi = Boolean(cell?.tuntas_remidi);
                        const hasRemidiNote =
                          cell?.nilai_remidi !== null && cell?.nilai_remidi !== undefined;

                        return (
                          <td key={m.id} className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                cell && openCellModal(st.siswa_id, st.nama, st.kelas, m, cell)
                              }
                              className={`w-full min-h-[36px] sm:min-h-[40px] px-1.5 rounded-lg font-mono text-xs sm:text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                                isNearKkm
                                  ? 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                                  : isFarRemidi
                                    ? 'bg-red-50 text-red-800 border border-red-200 hover:bg-red-100'
                                    : isTuntasRemidi
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                      : isEmpty
                                        ? 'bg-amber-50/70 text-slate-400 border border-amber-200/70 hover:bg-amber-100/70'
                                        : 'text-slate-900 hover:bg-slate-100'
                              }`}
                              title={`${st.nama} (${st.kelas}) — ${m.nama}${
                                isNearKkm
                                  ? ` (Selisih ${m.kkm - (cell?.nilai_akhir ?? 0)} poin dari KKM)`
                                  : ''
                              }${
                                hasRemidiNote
                                  ? ` (Murni ${cell?.nilai_akhir_murni ?? '—'} · Remidi ${cell?.nilai_remidi} → ${cell?.nilai_akhir ?? '—'})`
                                  : ''
                              }`}
                            >
                              {isEmpty ? '—' : cell?.nilai_akhir}
                              {isCellBelowKkm ? '*' : isTuntasRemidi ? 'ᴿ' : ''}
                            </button>
                          </td>
                        );
                      })}
                      <td className="py-2 px-2.5 text-center font-mono text-[11px] sm:text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {st.terisi_mapel}/{st.total_mapel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Monitoring Remidi: Per Siswa & Per Guru */
        <div className="space-y-3">
          {/* View Mode Switcher + Mapel Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setRemidiViewMode('siswa')}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  remidiViewMode === 'siswa'
                    ? 'bg-white text-teal-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Per Siswa ({baseFilteredRemidi.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setRemidiViewMode('guru')}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  remidiViewMode === 'guru'
                    ? 'bg-white text-teal-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>Per Guru ({remidiByGuru.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {remidiViewMode === 'guru' && remidiGuruImageRows.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadRemidiGuruPng}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>Unduh PNG</span>
                  </button>
                  {canSendGuruWa && (
                    <button
                      type="button"
                      onClick={() => setShowShareWahaModal(true)}
                      className="min-h-[38px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Share Img WA</span>
                    </button>
                  )}
                </>
              )}

              <select
                value={filterRemidiMapel}
                onChange={(e) => setFilterRemidiMapel(e.target.value)}
                aria-label="Filter Mata Pelajaran Remidi"
                className="w-full sm:w-auto min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="">Semua Mata Pelajaran</option>
                {leger.mapel_list.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama} (KKM {m.kkm})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {remidiViewMode === 'siswa' ? (
            <>
              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {id: 'masih', label: 'Masih Remidi', count: remidiCounts.masih, tone: 'red'},
                    {
                      id: 'sudah_nilai',
                      label: 'Sudah Ada Nilai',
                      count: remidiCounts.sudahNilai,
                      tone: 'teal',
                    },
                    {
                      id: 'belum_nilai',
                      label: 'Belum Ada Nilai',
                      count: remidiCounts.belumNilai,
                      tone: 'amber',
                    },
                    {
                      id: 'tuntas',
                      label: 'Tuntas Remidi',
                      count: remidiCounts.tuntas,
                      tone: 'emerald',
                    },
                    {
                      id: 'semua',
                      label: 'Semua Riwayat',
                      count: remidiCounts.semua,
                      tone: 'slate',
                    },
                  ] as const
                ).map((chip) => {
                  const active = remidiStatusFilter === chip.id;
                  const activeClass =
                    chip.tone === 'red'
                      ? 'bg-red-700 border-red-700 text-white'
                      : chip.tone === 'teal'
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : chip.tone === 'amber'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : chip.tone === 'emerald'
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-slate-800 border-slate-800 text-white';
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setRemidiStatusFilter(chip.id)}
                      className={`min-h-[32px] px-2.5 sm:px-3 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? activeClass
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {chip.label} ({chip.count})
                    </button>
                  );
                })}
              </div>

              {filteredRemidi.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500">
                  Tidak ada data siswa pada filter ini.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="divide-y divide-slate-100">
                    {filteredRemidi.map((item, i) => {
                      const hasNilaiRem =
                        item.nilai_remidi !== null && item.nilai_remidi !== undefined;
                      const isStillBelow = item.nilai_akhir < item.kkm;
                      const isTuntas =
                        Boolean(item.tuntas_remidi) ||
                        (!isStillBelow && Boolean(item.perlu_remidi));
                      const isNearKkm =
                        isStillBelow &&
                        getNilaiAkhirStatus(item.nilai_akhir, item.kkm) === 'dekat_kkm';
                      const diff = item.kkm - item.nilai_akhir;

                      return (
                        <div
                          key={`${item.siswa_id}|${item.mapel_id}`}
                          className="p-3.5 sm:p-4 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-xs sm:text-sm text-slate-900 flex flex-wrap items-center gap-1.5">
                              <span className="truncate">
                                {i + 1}. {item.siswa_nama}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700">
                                {item.kelas}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] sm:text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className="font-medium text-slate-700">{item.mapel_nama}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">KKM {item.kkm}</span>
                              {item.guru_names && item.guru_names.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Pengampu: {item.guru_names.join(', ')}</span>
                                </>
                              )}
                            </div>
                            <div className="mt-1 text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {!item.hanya_sas && (
                                <span className="text-slate-500">
                                  {examCode} {item.sas ?? '—'} / RT {item.rt ?? '—'} / RPH{' '}
                                  {item.rph ?? '—'}
                                </span>
                              )}
                              <span>
                                Murni <strong>{item.nilai_akhir_murni ?? '—'}</strong>
                              </span>
                              {hasNilaiRem ? (
                                <span className="text-teal-800 font-semibold">
                                  Remidi {item.nilai_remidi}
                                </span>
                              ) : (
                                <span className="text-amber-700">Remidi: belum diisi</span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`font-mono text-base sm:text-lg font-bold tabular-nums ${
                                isTuntas
                                  ? 'text-emerald-700'
                                  : isNearKkm
                                    ? 'text-blue-700'
                                    : 'text-red-700'
                              }`}
                            >
                              {item.nilai_akhir}
                            </div>
                            {isTuntas ? (
                              <div className="text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" />
                                Tuntas Remidi
                              </div>
                            ) : hasNilaiRem ? (
                              <div
                                className={`text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 ${
                                  isNearKkm ? 'text-blue-700' : 'text-red-700'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                Belum KKM (-{diff})
                              </div>
                            ) : (
                              <div
                                className={`text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 ${
                                  isNearKkm ? 'text-blue-700' : 'text-red-700'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {isNearKkm ? `Dekat KKM (-${diff})` : `Remidi (-${diff})`}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Per Guru Monitoring */
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                    Guru Terkait
                  </div>
                  <div className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                    {remidiGuruSummary.total}
                  </div>
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl p-3">
                  <div className="text-[10px] sm:text-[11px] text-emerald-700 font-medium">
                    Selesai Input
                  </div>
                  <div className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-emerald-700 tabular-nums">
                    {remidiGuruSummary.selesai}
                  </div>
                </div>
                <div className="bg-white border border-amber-200 rounded-xl p-3">
                  <div className="text-[10px] sm:text-[11px] text-amber-800 font-medium">
                    Sebagian
                  </div>
                  <div className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-amber-700 tabular-nums">
                    {remidiGuruSummary.sebagian}
                  </div>
                </div>
                <div className="bg-white border border-rose-200 rounded-xl p-3">
                  <div className="text-[10px] sm:text-[11px] text-rose-700 font-medium">
                    Belum Input
                  </div>
                  <div className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-rose-700 tabular-nums">
                    {remidiGuruSummary.belum}
                  </div>
                </div>
              </div>

              {remidiByGuru.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500">
                  Belum ada data remidi pada filter ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {remidiByGuru.map((g) => {
                    const pct = g.total > 0 ? Math.round((g.sudahInput / g.total) * 100) : 0;
                    const isDone = g.belumInput === 0;
                    const isPartial = g.sudahInput > 0 && g.belumInput > 0;
                    return (
                      <div
                        key={g.guruNama}
                        className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                              {g.guruNama}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-600">
                              Input {g.sudahInput}/{g.total} · Belum {g.belumInput} · Tuntas{' '}
                              {g.tuntas}
                              {g.masihRemidi > 0 ? ` · <KKM ${g.masihRemidi}` : ''}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide ${
                              isDone
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : isPartial
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-rose-50 border-rose-200 text-rose-700'
                            }`}
                          >
                            {isDone ? 'Selesai' : isPartial ? 'Sebagian' : 'Belum Input'}
                          </span>
                        </div>

                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              isDone
                                ? 'bg-emerald-600'
                                : isPartial
                                  ? 'bg-amber-500'
                                  : 'bg-rose-400'
                            }`}
                            style={{width: `${pct}%`}}
                          />
                        </div>

                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50 overflow-hidden">
                          {g.cellList.map((c) => {
                            const cDone = c.belumInput === 0;
                            return (
                              <div
                                key={`${c.kelas}|${c.mapelId}`}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs"
                              >
                                <div className="min-w-0 truncate">
                                  <span className="font-semibold text-slate-800">{c.kelas}</span>
                                  <span className="mx-1.5 text-slate-300">·</span>
                                  <span className="text-slate-700">{c.mapelNama}</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`font-mono tabular-nums font-semibold ${
                                      cDone
                                        ? 'text-emerald-700'
                                        : c.sudahInput > 0
                                          ? 'text-amber-700'
                                          : 'text-rose-700'
                                    }`}
                                  >
                                    {c.sudahInput}/{c.total}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFilterRemidiMapel(c.mapelId);
                                      setSearchQuery(c.kelas);
                                      setRemidiStatusFilter(cDone ? 'sudah_nilai' : 'semua');
                                      setRemidiViewMode('siswa');
                                    }}
                                    className="text-[10px] sm:text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                                  >
                                    Lihat
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cell Detail & Quick Edit Sheet / Modal */}
      {selectedCell && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] sm:text-xs text-slate-500">
                  Kelas {selectedCell.siswaKelas} · {selectedCell.mapel.nama} · KKM {selectedCell.mapel.kkm}
                </div>
                <h3 className="mt-0.5 font-display text-base sm:text-lg font-bold text-slate-900">
                  {selectedCell.siswaNama}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label="Tutup detail nilai"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCell} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mb-1">{examCode}</div>
                  {leger?.can_edit_sas ? (
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editSas}
                      onChange={(e) => setEditSas(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      className="w-full min-h-[36px] text-center font-mono font-bold text-sm sm:text-base bg-white border border-slate-300 rounded-lg tabular-nums"
                    />
                  ) : (
                    <div className="font-mono font-bold text-base sm:text-lg text-slate-900 tabular-nums">
                      {selectedCell.cell.sas ?? '—'}
                    </div>
                  )}
                </div>

                {!selectedCell.mapel.hanya_sas && (
                  <>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mb-1 whitespace-nowrap">
                        RT
                      </div>
                      {canEditSelectedCellRtRph ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editRt}
                          onChange={(e) => setEditRt(e.target.value.replace(/\D/g, '').slice(0, 3))}
                          className="w-full min-h-[36px] text-center font-mono font-bold text-sm sm:text-base bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      ) : (
                        <div className="font-mono font-bold text-base sm:text-lg text-slate-900 tabular-nums">
                          {selectedCell.cell.rt ?? '—'}
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mb-1 whitespace-nowrap">
                        RPH
                      </div>
                      {canEditSelectedCellRtRph ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editRph}
                          onChange={(e) =>
                            setEditRph(e.target.value.replace(/\D/g, '').slice(0, 3))
                          }
                          className="w-full min-h-[36px] text-center font-mono font-bold text-sm sm:text-base bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      ) : (
                        <div className="font-mono font-bold text-base sm:text-lg text-slate-900 tabular-nums">
                          {selectedCell.cell.rph ?? '—'}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {modalPreview.showRemidi && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700">
                      Nilai Remidi (Mentok KKM {selectedCell.mapel.kkm})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Nilai murni tetap terjaga ({modalPreview.murni ?? '—'})
                    </div>
                  </div>
                  {canEditSelectedCellRemidi ? (
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editRemidi}
                      onChange={(e) => setEditRemidi(e.target.value.replace(/\D/g, '').slice(0, 3))}
                      placeholder="0–100"
                      className="w-24 min-h-[38px] text-center font-mono font-bold text-sm sm:text-base bg-white border border-teal-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  ) : (
                    <div className="font-mono font-bold text-base sm:text-lg text-slate-900 tabular-nums px-2">
                      {selectedCell.cell.nilai_remidi ?? '—'}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-600 font-medium">Nilai Akhir</span>
                  {modalPreview.murni !== null &&
                    modalPreview.final !== null &&
                    modalPreview.final !== modalPreview.murni && (
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Nilai Murni: {modalPreview.murni}
                      </div>
                    )}
                </div>
                {(() => {
                  const previewVal = modalPreview.final;
                  const modalStatus = getNilaiAkhirStatus(previewVal, selectedCell.mapel.kkm);
                  const isModalNear = modalStatus === 'dekat_kkm';
                  const isModalRemidi = modalStatus === 'remidi';
                  const isModalTuntasRemidi = Boolean(
                    modalPreview.murni !== null &&
                      modalPreview.murni < selectedCell.mapel.kkm &&
                      previewVal !== null &&
                      previewVal >= selectedCell.mapel.kkm
                  );
                  return (
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span
                        className={`text-base sm:text-lg font-bold ${
                          isModalNear
                            ? 'text-blue-700'
                            : isModalRemidi
                              ? 'text-red-700'
                              : isModalTuntasRemidi
                                ? 'text-emerald-700'
                                : 'text-slate-900'
                        }`}
                      >
                        {previewVal ?? '—'}
                      </span>
                      {isModalNear && previewVal !== null ? (
                        <span className="font-sans text-xs font-semibold text-blue-700">
                          · Dekat KKM (-{selectedCell.mapel.kkm - previewVal})
                        </span>
                      ) : isModalRemidi ? (
                        <span className="font-sans text-xs font-semibold text-red-700">· Remidi</span>
                      ) : isModalTuntasRemidi ? (
                        <span className="font-sans text-xs font-semibold text-emerald-700">
                          · Tuntas (Remidi)
                        </span>
                      ) : null}
                    </div>
                  );
                })()}
              </div>

              {cellSaveError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {cellSaveError}
                </p>
              )}

              {(leger?.can_edit_sas ||
                canEditSelectedCellRtRph ||
                (canEditSelectedCellRemidi && modalPreview.showRemidi)) ? (
                <button
                  type="submit"
                  disabled={savingCell}
                  className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>{savingCell ? 'Menyimpan...' : 'Simpan Perubahan Nilai'}</span>
                </button>
              ) : (
                <p className="text-[11px] sm:text-xs text-slate-500 text-center">
                  {selectedCell.mapel.hanya_sas
                    ? `Mapel ini hanya menggunakan ${examCode} yang dikelola sesuai izin ${examCode}.`
                    : user.role === 'panitia' && !leger?.can_edit_all_rt_rph
                      ? 'Peran Panitia hanya dapat mengubah mapel yang Anda ampu sesuai izin dan jadwal mapel.'
                      : leger?.pengaturan.input_dibuka
                        ? 'Nilai ini terkunci oleh batas waktu mapel atau izin akun Anda.'
                        : 'Anda tidak memiliki hak ubah pada sel nilai ini.'}
                </p>
              )}
            </form>
          </div>
        </div>
      )}

      {(canSendClassWa || (subTab === 'remidi' && remidiViewMode === 'guru' && canSendGuruWa)) && (
        <WaliWahaModal
          open={showShareWahaModal}
          initialMode="image"
          initialImageTemplate={
            subTab === 'remidi'
              ? remidiViewMode === 'guru'
                ? 'remidi_guru'
                : 'remidi'
              : 'kelengkapan'
          }
          kelas={
            subTab === 'remidi' && remidiViewMode === 'guru'
              ? remidiGuruKelasForWa
              : effectiveKelasForWa
          }
          user={user}
          pengaturan={effectivePengaturan}
          remidiItems={activeRemidiList}
          remidiGuruRows={remidiGuruImageRows}
          remidiGuruKelasLabel={remidiGuruKelasLabel}
          remidiGuruMapelLabel={remidiGuruMapelLabel}
          remidiGuruDeadlineText={
            remidiGuruDeadlineStatus.has_deadline
              ? remidiGuruDeadlineStatus.detail_text
              : undefined
          }
          onClose={() => setShowShareWahaModal(false)}
        />
      )}
    </div>
  );
}
