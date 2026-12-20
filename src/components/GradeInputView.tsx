import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  Loader2,
  Lock,
  Search,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache, setApiCache} from '../lib/api';
import {getMapelDeadlineStatus, getRemidiDeadlineStatus} from '../lib/deadline';
import {getExamShortCode} from '../lib/examLabel';
import {
  computeClientEffectiveNilaiAkhir,
  computeClientNilaiAkhir,
  getNilaiAkhirStatus,
} from '../lib/scoreStatus';
import {readNavViewState, writeViewState} from '../lib/viewStateCache';
import type {GradeRow, MapelItem, PengaturanData} from '../types';
import {CapaianKompetensiPanel} from './CapaianKompetensiPanel';
import {ConfirmDialog} from './ConfirmDialog';
import {useToast} from './ToastProvider';

interface Props {
  kelas: string;
  mapelId: string;
  isAdmin?: boolean;
  navKey?: string;
  onBack: () => void;
  onUnsavedChange?: (dirty: boolean) => void;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
type GradeTabMode = 'nilai' | 'capaian';
type GradeField = 'sas' | 'rt' | 'rph' | 'nilai_remidi';
type GradeDraftEntry = {sas: string; rt: string; rph: string; nilai_remidi: string};

export function GradeInputView({kelas, mapelId, isAdmin = false, navKey, onBack, onUnsavedChange}: Props) {
  const viewKey = `grade_input:${kelas}:${mapelId}`;
  const initialUiState = readNavViewState<{
    search: string;
    filterMode: 'semua' | 'kosong' | 'remidi';
    activeTab: GradeTabMode;
  }>(navKey, viewKey, {
    search: '',
    filterMode: 'semua',
    activeTab: 'nilai',
  });
  const toast = useToast();
  const [mapel, setMapel] = useState<MapelItem | null>(null);
  const [pengaturan, setPengaturan] = useState<PengaturanData | null>(null);
  const [canEditRtRph, setCanEditRtRph] = useState(false);
  const [rtRphEditReason, setRtRphEditReason] = useState('');
  const [canEditSas, setCanEditSas] = useState(false);
  const [canEditRemidi, setCanEditRemidi] = useState(false);
  const [remidiEditReason, setRemidiEditReason] = useState('');
  const [remidiMigrationRequired, setRemidiMigrationRequired] = useState(false);
  const [rows, setRows] = useState<GradeRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, GradeDraftEntry>>({});
  const [cellStatus, setCellStatus] = useState<Record<string, SaveStatus>>({});
  const [cellErrors, setCellErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(initialUiState.search);
  const [filterMode, setFilterMode] = useState<'semua' | 'kosong' | 'remidi'>(initialUiState.filterMode);
  const [savingBack, setSavingBack] = useState(false);
  const [activeTab, setActiveTab] = useState<GradeTabMode>(initialUiState.activeTab);
  const [capaianDirty, setCapaianDirty] = useState(false);

  useEffect(() => {
    writeViewState(viewKey, {search, filterMode, activeTab}, navKey);
  }, [viewKey, search, filterMode, activeTab, navKey]);
  const [capaianSummary, setCapaianSummary] = useState<{
    tpCount: number;
    filledCount: number;
    totalStudents: number;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const rowsRef = useRef<GradeRow[]>([]);
  const draftsRef = useRef<Record<string, GradeDraftEntry>>({});
  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inFlightSavesRef = useRef<Set<Promise<void>>>(new Set());

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    return () => {
      for (const timer of Object.values(saveTimersRef.current)) {
        clearTimeout(timer);
      }
      saveTimersRef.current = {};
    };
  }, []);

  const nilaiUrl = `/api/nilai?kelas=${encodeURIComponent(kelas)}&mapelId=${encodeURIComponent(mapelId)}`;

  useEffect(() => {
    let active = true;
    type NilaiResp = {
      kelas: string;
      mapel: MapelItem;
      pengaturan: PengaturanData;
      can_edit_rt_rph: boolean;
      rt_rph_edit_reason?: string;
      can_edit_sas: boolean;
      can_edit_remidi?: boolean;
      remidi_edit_reason?: string;
      remidi_migration_required?: boolean;
      rows: GradeRow[];
    };

    const applyResponse = (res: NilaiResp, preserveDirtyDrafts: boolean) => {
      setMapel(res.mapel);
      setPengaturan(res.pengaturan);
      setCanEditRtRph(res.can_edit_rt_rph);
      setRtRphEditReason(res.rt_rph_edit_reason || '');
      setCanEditSas(res.can_edit_sas);
      setCanEditRemidi(Boolean(res.can_edit_remidi));
      setRemidiEditReason(res.remidi_edit_reason || '');
      setRemidiMigrationRequired(Boolean(res.remidi_migration_required));
      const prevRowsById = new Map(rowsRef.current.map((r) => [r.siswa_id, r]));
      rowsRef.current = res.rows;
      setRows(res.rows);
      const nextDrafts: Record<string, GradeDraftEntry> = {};
      for (const r of res.rows) {
        const existingDraft = draftsRef.current[r.siswa_id];
        const prevRow = prevRowsById.get(r.siswa_id);
        const isDirty =
          preserveDirtyDrafts &&
          existingDraft &&
          prevRow &&
          (existingDraft.sas !== (prevRow.sas !== null ? String(prevRow.sas) : '') ||
            existingDraft.rt !== (prevRow.rt !== null ? String(prevRow.rt) : '') ||
            existingDraft.rph !== (prevRow.rph !== null ? String(prevRow.rph) : '') ||
            existingDraft.nilai_remidi !==
              (prevRow.nilai_remidi !== null ? String(prevRow.nilai_remidi) : ''));
        nextDrafts[r.siswa_id] = isDirty
          ? existingDraft
          : {
              sas: r.sas !== null ? String(r.sas) : '',
              rt: r.rt !== null ? String(r.rt) : '',
              rph: r.rph !== null ? String(r.rph) : '',
              nilai_remidi: r.nilai_remidi !== null ? String(r.nilai_remidi) : '',
            };
      }
      draftsRef.current = nextDrafts;
      setDrafts(nextDrafts);
    };

    const cached = getApiCache<NilaiResp>(nilaiUrl);
    if (cached) {
      applyResponse(cached, false);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');
    for (const timer of Object.values(saveTimersRef.current)) {
      clearTimeout(timer);
    }
    saveTimersRef.current = {};

    apiFetchCached<NilaiResp>(nilaiUrl, {
      onRevalidated: (fresh) => {
        if (active) applyResponse(fresh, true);
      },
    })
      .then((res) => {
        if (!active) return;
        applyResponse(res, Boolean(cached));
      })
      .catch((err) => {
        if (!active || cached) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar siswa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [nilaiUrl]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !r.nama.toLowerCase().includes(q)) return false;
      if (filterMode === 'kosong' && r.input_lengkap) return false;
      if (filterMode === 'remidi' && !r.remidi && !r.perlu_remidi) return false;
      return true;
    });
  }, [rows, search, filterMode]);

  const stats = useMemo(() => {
    const total = rows.length;
    const lengkap = rows.filter((r) => r.input_lengkap).length;
    const remidi = rows.filter((r) => r.remidi).length;
    const tuntasRemidi = rows.filter((r) => r.tuntas_remidi).length;
    const perluRemidi = rows.filter((r) => r.perlu_remidi).length;
    return {total, lengkap, remidi, tuntasRemidi, perluRemidi};
  }, [rows]);

  const parseDraftNum = (raw: string): {valid: boolean; value: number | null} => {
    const trimmed = raw.trim();
    if (trimmed === '') return {valid: true, value: null};
    if (!/^\d+$/.test(trimmed)) return {valid: false, value: null};
    const num = Number(trimmed);
    if (num < 0 || num > 100) return {valid: false, value: null};
    return {valid: true, value: num};
  };

  const commitField = async (siswaId: string, field: GradeField, rawValue: string) => {
    if (!mapel) return;
    const key = `${siswaId}:${field}`;
    if (saveTimersRef.current[key]) {
      clearTimeout(saveTimersRef.current[key]);
      delete saveTimersRef.current[key];
    }

    const parsed = parseDraftNum(rawValue);
    if (!parsed.valid) {
      setCellStatus((prev) => ({...prev, [key]: 'error'}));
      setCellErrors((prev) => ({...prev, [key]: 'Harus angka 0–100'}));
      toast.error('Nilai harus angka bulat 0 sampai 100.');
      return;
    }

    const currentRow = rowsRef.current.find((r) => r.siswa_id === siswaId);
    if (!currentRow) return;
    if (currentRow[field] === parsed.value) {
      return;
    }

    setCellStatus((prev) => ({...prev, [key]: 'saving'}));
    setCellErrors((prev) => {
      const next = {...prev};
      delete next[key];
      return next;
    });

    const savePromise = (async () => {
      try {
        const res = await apiFetch<{row: GradeRow}>('/api/nilai', {
          method: 'PATCH',
          body: JSON.stringify({
            siswa_id: siswaId,
            mapel_id: mapel.id,
            [field]: parsed.value,
          }),
        });
        setRows((prev) => {
          const next = prev.map((r) => (r.siswa_id === siswaId ? res.row : r));
          rowsRef.current = next;
          if (mapel && pengaturan) {
            setApiCache(nilaiUrl, {
              kelas,
              mapel,
              pengaturan,
              can_edit_rt_rph: canEditRtRph,
              rt_rph_edit_reason: rtRphEditReason,
              can_edit_sas: canEditSas,
              can_edit_remidi: canEditRemidi,
              remidi_edit_reason: remidiEditReason,
              remidi_migration_required: remidiMigrationRequired,
              rows: next,
            });
          }
          return next;
        });
        setCellStatus((prev) => ({...prev, [key]: 'saved'}));
        setTimeout(() => {
          setCellStatus((prev) => (prev[key] === 'saved' ? {...prev, [key]: 'idle'} : prev));
        }, 2000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan';
        setCellStatus((prev) => ({...prev, [key]: 'error'}));
        setCellErrors((prev) => ({
          ...prev,
          [key]: msg,
        }));
        toast.error(msg);
      }
    })();

    inFlightSavesRef.current.add(savePromise);
    try {
      await savePromise;
    } finally {
      inFlightSavesRef.current.delete(savePromise);
    }
  };

  const handleFieldChange = (siswaId: string, field: GradeField, rawInput: string) => {
    const cleaned = rawInput.replace(/[^\d]/g, '').slice(0, 3);
    const nextEntry: GradeDraftEntry = {
      ...(draftsRef.current[siswaId] || {sas: '', rt: '', rph: '', nilai_remidi: ''}),
      [field]: cleaned,
    };
    draftsRef.current = {
      ...draftsRef.current,
      [siswaId]: nextEntry,
    };
    setDrafts((prev) => ({
      ...prev,
      [siswaId]: {
        ...(prev[siswaId] || {sas: '', rt: '', rph: '', nilai_remidi: ''}),
        [field]: cleaned,
      },
    }));

    const key = `${siswaId}:${field}`;
    if (saveTimersRef.current[key]) {
      clearTimeout(saveTimersRef.current[key]);
      delete saveTimersRef.current[key];
    }

    const parsed = parseDraftNum(cleaned);
    if (parsed.valid) {
      saveTimersRef.current[key] = setTimeout(() => {
        delete saveTimersRef.current[key];
        void commitField(siswaId, field, cleaned);
      }, 900);
    }
  };

  const handleSwitchTab = (next: GradeTabMode) => {
    if (next === activeTab) return;
    if (activeTab === 'capaian' && capaianDirty) {
      setConfirmState({
        message:
          'Ada perubahan Capaian Kompetensi yang belum disimpan. Pindah tab tanpa menyimpan?',
        confirmLabel: 'Buang & Pindah Tab',
        onConfirm: () => {
          setConfirmState(null);
          setCapaianDirty(false);
          setActiveTab(next);
        },
      });
      return;
    }
    setActiveTab(next);
  };

  const executeBack = async () => {
    for (const timer of Object.values(saveTimersRef.current)) {
      clearTimeout(timer);
    }
    saveTimersRef.current = {};

    const pendingFlushes: Promise<void>[] = [];
    for (const row of rowsRef.current) {
      const draft = draftsRef.current[row.siswa_id];
      if (!draft) continue;
      const fields: GradeField[] = ['sas', 'rt', 'rph', 'nilai_remidi'];
      for (const field of fields) {
        const editable =
          field === 'sas'
            ? canEditSas
            : field === 'nilai_remidi'
              ? canEditRemidi && (row.perlu_remidi || row.nilai_remidi !== null)
              : canEditRtRph && !mapel?.hanya_sas;
        if (!editable) continue;
        const parsed = parseDraftNum(draft[field]);
        if (parsed.valid && parsed.value !== row[field]) {
          pendingFlushes.push(commitField(row.siswa_id, field, draft[field]));
        }
      }
    }

    if (pendingFlushes.length > 0 || inFlightSavesRef.current.size > 0) {
      setSavingBack(true);
      try {
        await Promise.all([...Array.from(inFlightSavesRef.current), ...pendingFlushes]);
      } finally {
        setSavingBack(false);
      }
    }

    onUnsavedChange?.(false);
    onBack();
  };

  const handleBackClick = () => {
    if (activeTab === 'capaian' && capaianDirty) {
      setConfirmState({
        message:
          'Ada perubahan Capaian Kompetensi yang belum disimpan. Kembali ke daftar kelas tanpa menyimpan?',
        confirmLabel: 'Keluar Tanpa Simpan',
        onConfirm: () => {
          setConfirmState(null);
          setCapaianDirty(false);
          void executeBack();
        },
      });
      return;
    }
    void executeBack();
  };

  const focusNextField = (
    viewport: 'm' | 'd',
    rowIndex: number,
    currentField: 'rt' | 'rph' | 'nilai_remidi'
  ) => {
    if (currentField === 'rt') {
      const nextEl = inputRefs.current[`${viewport}:${filteredRows[rowIndex]?.siswa_id}:rph`];
      nextEl?.focus();
    } else if (currentField === 'rph' && rowIndex + 1 < filteredRows.length) {
      const nextStudent = filteredRows[rowIndex + 1];
      const nextEl = inputRefs.current[`${viewport}:${nextStudent.siswa_id}:rt`];
      nextEl?.focus();
    } else if (currentField === 'nilai_remidi') {
      for (let i = rowIndex + 1; i < filteredRows.length; i++) {
        const candidate = inputRefs.current[`${viewport}:${filteredRows[i].siswa_id}:nilai_remidi`];
        if (candidate && !candidate.disabled) {
          candidate.focus();
          break;
        }
      }
    }
  };

  const activeSaveState = useMemo(() => {
    const values = Object.values(cellStatus);
    if (values.includes('saving')) return 'saving';
    if (values.includes('error')) return 'error';
    if (values.includes('saved')) return 'saved';
    return 'idle';
  }, [cellStatus]);

  const hasPendingNumericDrafts = useMemo(() => {
    if (Object.values(cellStatus).includes('saving') || Object.values(cellStatus).includes('error')) {
      return true;
    }
    for (const row of rows) {
      const draft = drafts[row.siswa_id];
      if (!draft) continue;
      if (canEditSas && draft.sas !== (row.sas !== null ? String(row.sas) : '')) return true;
      if (canEditRtRph && !mapel?.hanya_sas) {
        if (draft.rt !== (row.rt !== null ? String(row.rt) : '')) return true;
        if (draft.rph !== (row.rph !== null ? String(row.rph) : '')) return true;
      }
      if (
        canEditRemidi &&
        (row.perlu_remidi || row.nilai_remidi !== null) &&
        draft.nilai_remidi !== (row.nilai_remidi !== null ? String(row.nilai_remidi) : '')
      ) {
        return true;
      }
    }
    return false;
  }, [cellStatus, rows, drafts, canEditSas, canEditRtRph, canEditRemidi, mapel?.hanya_sas]);

  const showCapaianTab = Boolean(isAdmin || (pengaturan?.input_cp_tp_dibuka ?? true));

  useEffect(() => {
    if (!showCapaianTab && activeTab === 'capaian') {
      setActiveTab('nilai');
      setCapaianDirty(false);
    }
  }, [showCapaianTab, activeTab]);

  useEffect(() => {
    onUnsavedChange?.((showCapaianTab && capaianDirty) || hasPendingNumericDrafts);
  }, [showCapaianTab, capaianDirty, hasPendingNumericDrafts, onUnsavedChange]);

  useEffect(() => {
    return () => {
      onUnsavedChange?.(false);
    };
  }, [onUnsavedChange]);

  const examCode = getExamShortCode(pengaturan?.judul_sumatif);
  const deadlineStatus = useMemo(
    () =>
      getMapelDeadlineStatus({
        tanggal_ujian: mapel?.tanggal_ujian,
        deadline_rt_rph: mapel?.deadline_rt_rph,
        hanya_sas: Boolean(mapel?.hanya_sas),
      }),
    [mapel?.tanggal_ujian, mapel?.deadline_rt_rph, mapel?.hanya_sas]
  );
  const deadlineBadgeClass =
    deadlineStatus.tone === 'rose'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : deadlineStatus.tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : deadlineStatus.tone === 'emerald'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-slate-200 bg-slate-50 text-slate-600';
  const hasScheduleBadge =
    Boolean(pengaturan?.input_dibuka) &&
    Boolean(deadlineStatus.short_badge || deadlineStatus.detail_text);
  const remidiDeadlineStatus = useMemo(
    () =>
      getRemidiDeadlineStatus(
        pengaturan?.deadline_remidi,
        pengaturan?.input_remidi_dibuka ?? true
      ),
    [pengaturan?.deadline_remidi, pengaturan?.input_remidi_dibuka]
  );
  const remidiDeadlineBadgeClass =
    remidiDeadlineStatus.tone === 'rose'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : remidiDeadlineStatus.tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700';
  const showRemidiDeadlineBadge =
    canEditRemidi && stats.remidi > 0 && remidiDeadlineStatus.has_deadline;

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start justify-between gap-2.5 min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <button
                type="button"
                disabled={savingBack}
                onClick={handleBackClick}
                className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] -ml-1 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer disabled:opacity-60"
                aria-label="Kembali ke daftar kelas"
              >
                {savingBack ? (
                  <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                ) : (
                  <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span>Kelas {kelas}</span>
                  {mapel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>KKM {mapel.kkm}</span>
                    </>
                  )}
                  {hasScheduleBadge && (
                    <span
                      title={deadlineStatus.detail_text}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${deadlineBadgeClass}`}
                    >
                      <CalendarClock className="w-3 h-3 shrink-0" />
                      <span>{deadlineStatus.detail_text || deadlineStatus.short_badge}</span>
                    </span>
                  )}
                  {showRemidiDeadlineBadge && (
                    <span
                      title={remidiDeadlineStatus.detail_text}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${remidiDeadlineBadgeClass}`}
                    >
                      <CalendarClock className="w-3 h-3 shrink-0" />
                      <span>{remidiDeadlineStatus.detail_text}</span>
                    </span>
                  )}
                </div>
                <h1 className="font-display text-base sm:text-xl font-bold text-slate-900 leading-snug break-words">
                  {mapel?.nama || 'Memuat...'}
                </h1>
              </div>
            </div>

            {activeTab === 'nilai' && activeSaveState !== 'idle' && (
              <div className="md:hidden text-[11px] font-medium pt-1 shrink-0">
                {activeSaveState === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan...
                  </span>
                )}
                {activeSaveState === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Check className="w-3.5 h-3.5" />
                    Tersimpan
                  </span>
                )}
                {activeSaveState === 'error' && (
                  <span className="inline-flex items-center gap-1 text-red-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Gagal
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Live Autosave Indicator + Mode Switcher */}
          <div className="flex flex-col md:flex-row md:items-center gap-2 shrink-0 w-full md:w-auto">
            {activeTab === 'nilai' && activeSaveState !== 'idle' && (
              <div className="hidden md:flex text-xs font-medium min-h-[26px] items-center">
                {activeSaveState === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan...
                  </span>
                )}
                {activeSaveState === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Check className="w-3.5 h-3.5" />
                    Tersimpan
                  </span>
                )}
                {activeSaveState === 'error' && (
                  <span className="inline-flex items-center gap-1 text-red-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Gagal simpan
                  </span>
                )}
              </div>
            )}

            {showCapaianTab && (
              <div className="w-full md:w-auto grid grid-cols-2 md:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    {id: 'nilai', label: 'Nilai Angka'},
                    {id: 'capaian', label: 'TP & Capaian Kompetensi'},
                  ] as Array<{id: GradeTabMode; label: string}>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchTab(tab.id)}
                    className={`min-h-[38px] md:min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 text-center leading-tight cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Full Names Legend & Summary */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600">
          {activeTab === 'capaian' ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {capaianSummary?.tpCount ?? 0} TP aktif
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {capaianSummary?.filledCount ?? 0}/{capaianSummary?.totalStudents ?? stats.total} siswa
                terisi capaian
              </span>
              {capaianDirty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Perubahan belum disimpan</span>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono tabular-nums">
                {stats.lengkap}/{stats.total} terisi
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-mono tabular-nums ${
                  stats.remidi > 0 ? 'text-red-700 font-semibold' : ''
                }`}
              >
                {stats.remidi} remidi
              </span>
              {stats.tuntasRemidi > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                    {stats.tuntasRemidi} tuntas remidi
                  </span>
                </>
              )}
              {!mapel?.hanya_sas && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500">
                    RT = Rata-rata Tugas · RPH = Rata-rata Penilaian Harian
                  </span>
                </>
              )}
            </div>
          )}

          {activeTab === 'nilai' && !canEditRtRph && (
            <div className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {mapel?.hanya_sas
                  ? `Mapel ini hanya memakai nilai ${examCode}${canEditSas ? ' (dapat diedit)' : ' (diimpor Admin)'}${canEditRemidi ? ' · Nilai Remidi dapat diisi' : remidiEditReason ? ` · ${remidiEditReason}` : ''}`
                  : rtRphEditReason
                    ? `${rtRphEditReason}${canEditSas ? ` · Nilai ${examCode} masih dapat diedit` : ''}${canEditRemidi ? ' · Nilai Remidi terbuka' : remidiEditReason && pengaturan && !(pengaturan.input_remidi_dibuka ?? true) ? ` · ${remidiEditReason}` : ''}`
                    : pengaturan && !pengaturan.input_dibuka
                      ? `Input nilai utama ditutup${canEditRemidi ? ' · Nilai Remidi tetap terbuka' : remidiEditReason ? ` · ${remidiEditReason}` : ' — hanya baca.'}`
                      : canEditRemidi
                        ? 'Nilai utama terkunci · Nilai Remidi terbuka.'
                        : remidiEditReason || 'Mode baca saja.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'capaian' && showCapaianTab ? (
        <CapaianKompetensiPanel
          kelas={kelas}
          mapelId={mapelId}
          onDirtyChange={setCapaianDirty}
          onSummaryChange={setCapaianSummary}
        />
      ) : (
        <>
          {/* Search & Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama siswa..."
                className="w-full min-h-[40px] sm:min-h-[44px] pl-9 pr-3.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

        <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(
            [
              {id: 'semua', label: 'Semua'},
              {id: 'kosong', label: 'Belum Lengkap'},
              {id: 'remidi', label: `Remidi (${stats.remidi})`},
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterMode(t.id)}
              className={`min-h-[36px] sm:min-h-[38px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors text-center whitespace-nowrap cursor-pointer ${
                filterMode === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {remidiMigrationRequired && isAdmin && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Kolom Nilai Remidi belum aktif di database:</span>{' '}
            Jalankan migrasi{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">
              supabase/migrations/20261217_nilai_remidi.sql
            </code>{' '}
            di SQL Editor Supabase agar kolom nilai remidi dapat disimpan permanen.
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
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500">
          Tidak ada data siswa yang cocok.
        </div>
      ) : (
        <>
          {/* Mobile-First Compact List (< md) */}
          <div className="md:hidden bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
            {filteredRows.map((row, idx) => {
              const draft = drafts[row.siswa_id] || {sas: '', rt: '', rph: '', nilai_remidi: ''};
              const dSas = parseDraftNum(draft.sas);
              const dRt = parseDraftNum(draft.rt);
              const dRph = parseDraftNum(draft.rph);
              const dRemidi = parseDraftNum(draft.nilai_remidi);
              const previewMurni =
                mapel && dSas.valid && dRt.valid && dRph.valid
                  ? computeClientNilaiAkhir(dSas.value, dRt.value, dRph.value, mapel.hanya_sas)
                  : row.nilai_akhir_murni;
              const previewRemidi = dRemidi.valid ? dRemidi.value : row.nilai_remidi;
              const showKatrolInInput = Boolean(pengaturan?.tampilkan_katrol_guru);
              const hasDraftChange =
                !dSas.valid ||
                !dRt.valid ||
                !dRph.valid ||
                !dRemidi.valid ||
                dSas.value !== row.sas ||
                dRt.value !== row.rt ||
                dRph.value !== row.rph ||
                dRemidi.value !== row.nilai_remidi;
              const previewPascaRemidi = mapel
                ? computeClientEffectiveNilaiAkhir(previewMurni, previewRemidi, mapel.kkm)
                : row.nilai_akhir_murni;
              const previewFinal =
                showKatrolInInput && !hasDraftChange && row.nilai_akhir !== null
                  ? row.nilai_akhir
                  : previewPascaRemidi;
              const hasKatrolDiff = Boolean(
                showKatrolInInput &&
                  !hasDraftChange &&
                  previewPascaRemidi !== null &&
                  previewFinal !== null &&
                  previewFinal !== previewPascaRemidi
              );
              const katrolBaseLabel =
                previewMurni !== null && previewPascaRemidi !== previewMurni
                  ? `Pasca remidi ${previewPascaRemidi}`
                  : `Murni ${previewPascaRemidi}`;
              const previewStatus = mapel
                ? getNilaiAkhirStatus(previewFinal, mapel.kkm)
                : 'empty';
              const isRowNearKkm = previewStatus === 'dekat_kkm';
              const isRowFarRemidi = previewStatus === 'remidi';
              const isRowStillRemidi = isRowNearKkm || isRowFarRemidi;
              const isRowTuntasRemidi = Boolean(
                mapel &&
                  previewMurni !== null &&
                  previewMurni < mapel.kkm &&
                  previewFinal !== null &&
                  previewFinal >= mapel.kkm
              );
              const showRemidiField = Boolean(
                mapel &&
                  ((previewMurni !== null && previewMurni < mapel.kkm) ||
                    row.nilai_remidi !== null ||
                    draft.nilai_remidi !== '')
              );

              return (
                <div
                  key={row.siswa_id}
                  className={`p-3 space-y-2.5 ${
                    isRowNearKkm
                      ? 'bg-blue-50/45'
                      : isRowFarRemidi
                        ? 'bg-red-50/40'
                        : isRowTuntasRemidi
                          ? 'bg-emerald-50/35'
                          : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-[13px] text-slate-900 leading-snug">
                          {row.nama}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                        <span>{examCode}: {row.sas !== null ? row.sas : '—'}</span>
                        {hasKatrolDiff ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span title="Sudah termasuk penyesuaian akhir oleh Admin">
                              {katrolBaseLabel}
                            </span>
                          </>
                        ) : (
                          previewMurni !== null &&
                          previewFinal !== previewMurni && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Murni: {previewMurni}</span>
                            </>
                          )
                        )}
                        {isRowStillRemidi && mapel && previewFinal !== null ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-sans font-semibold ${
                                isRowNearKkm ? 'text-blue-700' : 'text-red-700'
                              }`}
                            >
                              {isRowNearKkm
                                ? `Dekat KKM (-${mapel.kkm - previewFinal})`
                                : 'Remidi'}
                            </span>
                          </>
                        ) : isRowTuntasRemidi ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans font-semibold text-emerald-700">
                              Tuntas (Remidi)
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-slate-500">
                        {pengaturan?.tampilkan_katrol_guru ? 'Akhir (Rapor)' : 'Akhir'}
                      </div>
                      <div
                        className={`font-mono text-base font-bold tabular-nums ${
                          isRowNearKkm
                            ? 'text-blue-700'
                            : isRowFarRemidi
                              ? 'text-red-700'
                              : isRowTuntasRemidi
                                ? 'text-emerald-700'
                                : previewFinal !== null
                                  ? 'text-slate-900'
                                  : 'text-slate-300'
                        }`}
                      >
                        {previewFinal !== null ? previewFinal : '—'}
                      </div>
                    </div>
                  </div>

                  {!mapel?.hanya_sas ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-medium text-slate-600 mb-1 leading-tight whitespace-nowrap truncate">
                          RT · Tugas
                        </label>
                        <input
                          ref={(el) => {
                            inputRefs.current[`m:${row.siswa_id}:rt`] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          disabled={!canEditRtRph}
                          value={draft.rt}
                          onChange={(e) => handleFieldChange(row.siswa_id, 'rt', e.target.value)}
                          onBlur={(e) => void commitField(row.siswa_id, 'rt', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void commitField(row.siswa_id, 'rt', draft.rt);
                              focusNextField('m', idx, 'rt');
                            }
                          }}
                          placeholder="0–100"
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-center font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                            cellStatus[`${row.siswa_id}:rt`] === 'error'
                              ? 'border-red-500 bg-red-50 text-red-900'
                              : canEditRtRph
                                ? 'border-slate-300 bg-slate-50 focus:bg-white text-slate-900'
                                : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        />
                        {cellErrors[`${row.siswa_id}:rt`] && (
                          <p className="mt-1 text-[10px] text-red-700">
                            {cellErrors[`${row.siswa_id}:rt`]}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-medium text-slate-600 mb-1 leading-tight whitespace-nowrap truncate">
                          RPH · Harian
                        </label>
                        <input
                          ref={(el) => {
                            inputRefs.current[`m:${row.siswa_id}:rph`] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          disabled={!canEditRtRph}
                          value={draft.rph}
                          onChange={(e) => handleFieldChange(row.siswa_id, 'rph', e.target.value)}
                          onBlur={(e) => void commitField(row.siswa_id, 'rph', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void commitField(row.siswa_id, 'rph', draft.rph);
                              focusNextField('m', idx, 'rph');
                            }
                          }}
                          placeholder="0–100"
                          className={`w-full min-h-[40px] px-2.5 rounded-xl border text-center font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                            cellStatus[`${row.siswa_id}:rph`] === 'error'
                              ? 'border-red-500 bg-red-50 text-red-900'
                              : canEditRtRph
                                ? 'border-slate-300 bg-slate-50 focus:bg-white text-slate-900'
                                : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        />
                        {cellErrors[`${row.siswa_id}:rph`] && (
                          <p className="mt-1 text-[10px] text-red-700">
                            {cellErrors[`${row.siswa_id}:rph`]}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    canEditSas && (
                      <div>
                        <label className="block text-[10px] font-medium text-slate-600 mb-1 leading-tight whitespace-nowrap truncate">
                          {examCode} · Asesmen Sumatif (Admin)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={draft.sas}
                          onChange={(e) => handleFieldChange(row.siswa_id, 'sas', e.target.value)}
                          onBlur={(e) => void commitField(row.siswa_id, 'sas', e.target.value)}
                          placeholder="0–100"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-center font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                        />
                      </div>
                    )
                  )}

                  {showRemidiField && mapel && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[10px] font-medium text-slate-600 leading-tight">
                          Nilai Remidi (Mentok KKM {mapel.kkm})
                        </label>
                        {previewMurni !== null && (
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                            Murni: {previewMurni}
                          </span>
                        )}
                      </div>
                      <input
                        ref={(el) => {
                          inputRefs.current[`m:${row.siswa_id}:nilai_remidi`] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        disabled={!canEditRemidi}
                        value={draft.nilai_remidi}
                        onChange={(e) =>
                          handleFieldChange(row.siswa_id, 'nilai_remidi', e.target.value)
                        }
                        onBlur={(e) =>
                          void commitField(row.siswa_id, 'nilai_remidi', e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitField(row.siswa_id, 'nilai_remidi', draft.nilai_remidi);
                            focusNextField('m', idx, 'nilai_remidi');
                          }
                        }}
                        placeholder="0–100"
                        className={`w-full min-h-[40px] px-3 rounded-xl border text-center font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                          cellStatus[`${row.siswa_id}:nilai_remidi`] === 'error'
                            ? 'border-red-500 bg-red-50 text-red-900'
                            : canEditRemidi
                              ? 'border-teal-300 bg-white text-slate-900'
                              : 'border-slate-200 bg-slate-100 text-slate-500'
                        }`}
                      />
                      {previewRemidi !== null && previewRemidi > mapel.kkm && (
                        <p className="mt-1 text-[10px] text-emerald-700">
                          Nilai di atas KKM otomatis dibatasi menjadi {mapel.kkm}.
                        </p>
                      )}
                      {cellErrors[`${row.siswa_id}:nilai_remidi`] && (
                        <p className="mt-1 text-[10px] text-red-700">
                          {cellErrors[`${row.siswa_id}:nilai_remidi`]}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop High-Density Table (>= md) */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-12">No</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4 text-center w-28">
                    <div>{examCode}</div>
                    {pengaturan?.judul_sumatif && (
                      <div className="text-[10px] font-normal text-slate-400 truncate max-w-[100px] mx-auto">
                        {pengaturan.judul_sumatif}
                      </div>
                    )}
                  </th>
                  {!mapel?.hanya_sas && (
                    <>
                      <th className="py-3 px-3 text-center w-36">
                        <div>RT</div>
                        <div className="text-[10px] font-normal text-slate-400">Rata-rata Tugas</div>
                      </th>
                      <th className="py-3 px-3 text-center w-40">
                        <div>RPH</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          Rata-rata Penilaian Harian
                        </div>
                      </th>
                    </>
                  )}
                  <th className="py-3 px-3 text-center w-32">
                    <div>Remidi</div>
                    <div className="text-[10px] font-normal text-slate-400">
                      Mentok KKM {mapel?.kkm ?? ''}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-center w-28">
                    <div>Nilai Akhir</div>
                    {pengaturan?.tampilkan_katrol_guru && (
                      <div className="text-[10px] font-normal text-slate-400">Sesuai rapor</div>
                    )}
                  </th>
                  <th className="py-3 px-4 w-36">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRows.map((row, idx) => {
                  const draft = drafts[row.siswa_id] || {sas: '', rt: '', rph: '', nilai_remidi: ''};
                  const dSas = parseDraftNum(draft.sas);
                  const dRt = parseDraftNum(draft.rt);
                  const dRph = parseDraftNum(draft.rph);
                  const dRemidi = parseDraftNum(draft.nilai_remidi);
                  const previewMurni =
                    mapel && dSas.valid && dRt.valid && dRph.valid
                      ? computeClientNilaiAkhir(dSas.value, dRt.value, dRph.value, mapel.hanya_sas)
                      : row.nilai_akhir_murni;
                  const previewRemidi = dRemidi.valid ? dRemidi.value : row.nilai_remidi;
                  const showKatrolInInput = Boolean(pengaturan?.tampilkan_katrol_guru);
                  const hasDraftChange =
                    !dSas.valid ||
                    !dRt.valid ||
                    !dRph.valid ||
                    !dRemidi.valid ||
                    dSas.value !== row.sas ||
                    dRt.value !== row.rt ||
                    dRph.value !== row.rph ||
                    dRemidi.value !== row.nilai_remidi;
                  const previewPascaRemidi = mapel
                    ? computeClientEffectiveNilaiAkhir(previewMurni, previewRemidi, mapel.kkm)
                    : row.nilai_akhir_murni;
                  const previewFinal =
                    showKatrolInInput && !hasDraftChange && row.nilai_akhir !== null
                      ? row.nilai_akhir
                      : previewPascaRemidi;
                  const hasKatrolDiff = Boolean(
                    showKatrolInInput &&
                      !hasDraftChange &&
                      previewPascaRemidi !== null &&
                      previewFinal !== null &&
                      previewFinal !== previewPascaRemidi
                  );
                  const katrolBaseLabel =
                    previewMurni !== null && previewPascaRemidi !== previewMurni
                      ? `Pasca remidi ${previewPascaRemidi}`
                      : `Murni ${previewPascaRemidi}`;
                  const previewStatus = mapel
                    ? getNilaiAkhirStatus(previewFinal, mapel.kkm)
                    : 'empty';
                  const isRowNearKkm = previewStatus === 'dekat_kkm';
                  const isRowFarRemidi = previewStatus === 'remidi';
                  const isRowTuntasRemidi = Boolean(
                    mapel &&
                      previewMurni !== null &&
                      previewMurni < mapel.kkm &&
                      previewFinal !== null &&
                      previewFinal >= mapel.kkm
                  );
                  const showRemidiField = Boolean(
                    mapel &&
                      ((previewMurni !== null && previewMurni < mapel.kkm) ||
                        row.nilai_remidi !== null ||
                        draft.nilai_remidi !== '')
                  );

                  return (
                    <tr
                      key={row.siswa_id}
                      className={`hover:bg-slate-50/80 ${
                        isRowNearKkm
                          ? 'bg-blue-50/40'
                          : isRowFarRemidi
                            ? 'bg-red-50/35'
                            : isRowTuntasRemidi
                              ? 'bg-emerald-50/30'
                              : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.nama}</td>
                      <td className="py-2.5 px-4 text-center">
                        {canEditSas ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={draft.sas}
                            onChange={(e) => handleFieldChange(row.siswa_id, 'sas', e.target.value)}
                            onBlur={(e) => void commitField(row.siswa_id, 'sas', e.target.value)}
                            className="w-20 min-h-[38px] px-2 rounded-lg border border-slate-300 text-center font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                        ) : (
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {row.sas !== null ? row.sas : '—'}
                          </span>
                        )}
                      </td>
                      {!mapel?.hanya_sas && (
                        <>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              ref={(el) => {
                                inputRefs.current[`d:${row.siswa_id}:rt`] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              disabled={!canEditRtRph}
                              value={draft.rt}
                              onChange={(e) =>
                                handleFieldChange(row.siswa_id, 'rt', e.target.value)
                              }
                              onBlur={(e) => void commitField(row.siswa_id, 'rt', e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitField(row.siswa_id, 'rt', draft.rt);
                                  focusNextField('d', idx, 'rt');
                                }
                              }}
                              placeholder="—"
                              className={`w-24 min-h-[38px] px-2 rounded-lg border text-center font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                                cellStatus[`${row.siswa_id}:rt`] === 'error'
                                  ? 'border-red-500 bg-red-50'
                                  : canEditRtRph
                                    ? 'border-slate-300 bg-white'
                                    : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            />
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              ref={(el) => {
                                inputRefs.current[`d:${row.siswa_id}:rph`] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              disabled={!canEditRtRph}
                              value={draft.rph}
                              onChange={(e) =>
                                handleFieldChange(row.siswa_id, 'rph', e.target.value)
                              }
                              onBlur={(e) => void commitField(row.siswa_id, 'rph', e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitField(row.siswa_id, 'rph', draft.rph);
                                  focusNextField('d', idx, 'rph');
                                }
                              }}
                              placeholder="—"
                              className={`w-24 min-h-[38px] px-2 rounded-lg border text-center font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                                cellStatus[`${row.siswa_id}:rph`] === 'error'
                                  ? 'border-red-500 bg-red-50'
                                  : canEditRtRph
                                    ? 'border-slate-300 bg-white'
                                    : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            />
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3 text-center">
                        {showRemidiField && mapel ? (
                          <div className="inline-flex flex-col items-center">
                            <input
                              ref={(el) => {
                                inputRefs.current[`d:${row.siswa_id}:nilai_remidi`] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              disabled={!canEditRemidi}
                              value={draft.nilai_remidi}
                              onChange={(e) =>
                                handleFieldChange(row.siswa_id, 'nilai_remidi', e.target.value)
                              }
                              onBlur={(e) =>
                                void commitField(row.siswa_id, 'nilai_remidi', e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitField(row.siswa_id, 'nilai_remidi', draft.nilai_remidi);
                                  focusNextField('d', idx, 'nilai_remidi');
                                }
                              }}
                              placeholder="—"
                              className={`w-24 min-h-[38px] px-2 rounded-lg border text-center font-mono font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                                cellStatus[`${row.siswa_id}:nilai_remidi`] === 'error'
                                  ? 'border-red-500 bg-red-50'
                                  : canEditRemidi
                                    ? 'border-teal-300 bg-white'
                                    : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            />
                            {previewRemidi !== null && previewRemidi > mapel.kkm && (
                              <span className="mt-0.5 text-[10px] font-medium text-emerald-700">
                                Mentok {mapel.kkm}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex flex-col items-center">
                          <span
                            className={`font-mono text-base font-bold tabular-nums ${
                              isRowNearKkm
                                ? 'text-blue-700'
                                : isRowFarRemidi
                                  ? 'text-red-700'
                                  : isRowTuntasRemidi
                                    ? 'text-emerald-700'
                                    : previewFinal !== null
                                      ? 'text-slate-900'
                                      : 'text-slate-300'
                            }`}
                          >
                            {previewFinal !== null ? previewFinal : '—'}
                          </span>
                          {hasKatrolDiff ? (
                            <span
                              title="Sudah termasuk penyesuaian akhir oleh Admin"
                              className="text-[10px] font-mono text-slate-400 tabular-nums"
                            >
                              {katrolBaseLabel}
                            </span>
                          ) : showKatrolInInput && hasDraftChange && previewFinal !== null ? (
                            <span className="text-[10px] text-amber-600">
                              Simpan untuk akhir
                            </span>
                          ) : (
                            previewMurni !== null &&
                            previewFinal !== previewMurni && (
                              <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                                Murni {previewMurni}
                              </span>
                            )
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {isRowNearKkm && mapel && previewFinal !== null ? (
                          <span className="font-semibold text-blue-700">
                            Dekat KKM (-{mapel.kkm - previewFinal})
                          </span>
                        ) : isRowFarRemidi ? (
                          <span className="font-semibold text-red-700">Remidi</span>
                        ) : isRowTuntasRemidi ? (
                          <span className="font-semibold text-emerald-700">Tuntas (Remidi)</span>
                        ) : previewFinal !== null ? (
                          <span className="font-medium text-emerald-700">Tuntas</span>
                        ) : (
                          <span className="text-slate-400">Belum lengkap</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
        </>
      )}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title="Capaian Belum Disimpan"
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Keluar Tanpa Simpan'}
        cancelLabel="Batal (Tetap Edit)"
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
