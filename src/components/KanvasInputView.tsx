import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Lock,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache} from '../lib/api';
import {checkEydText} from '../lib/eydChecker';
import {convertNilaiToPredikat, normalizeKonversiConfig} from '../lib/programKonversi';
import {readNavViewState, writeViewState} from '../lib/viewStateCache';
import type {KanvasSheetResponse} from '../types';
import {EydHint} from './EydHint';
import {useToast} from './ToastProvider';

interface Props {
  programKelasId: string;
  navKey?: string;
  onBack: () => void;
  onUnsavedChange?: (dirty: boolean) => void;
}

interface DraftRow {
  siswa_id: string;
  nilai_angka: string;
  predikat: string;
  keterangan: string;
}

const DEFAULT_PREDIKAT_LIST = ['Sangat Baik', 'Baik', 'Cukup'];

export function KanvasInputView({programKelasId, navKey, onBack, onUnsavedChange}: Props) {
  const toast = useToast();
  const viewKey = `kanvas_input:${programKelasId}`;
  const url = `/api/kanvas/sheet?programKelasId=${encodeURIComponent(programKelasId)}`;

  const [data, setData] = useState<KanvasSheetResponse | null>(
    () => getApiCache<KanvasSheetResponse>(url) ?? null
  );
  const [loading, setLoading] = useState(() => !getApiCache<KanvasSheetResponse>(url));
  const [error, setError] = useState('');
  const [search, setSearch] = useState(
    () => readNavViewState(navKey, viewKey, {search: ''}).search
  );

  useEffect(() => {
    writeViewState(viewKey, {search}, navKey);
  }, [viewKey, search, navKey]);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterMode, setFilterMode] = useState<'semua' | 'kosong' | 'eyd'>('semua');
  const [undoMap, setUndoMap] = useState<Record<string, {prev: string; label: string}>>({});
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [blurredRows, setBlurredRows] = useState<Record<string, boolean>>({});

  const changedRows = useMemo(() => {
    const result: Array<{
      siswa_id: string;
      nilai_angka: number | null;
      predikat: string;
      keterangan: string;
    }> = [];
    for (const r of data?.rows || []) {
      const d = drafts[r.siswa_id];
      if (!d) continue;
      const rawScore = d.nilai_angka.trim();
      const scoreNum =
        rawScore !== '' ? Math.min(100, Math.max(0, Math.round(Number(rawScore)))) : null;
      const effConfig = {...normalizeKonversiConfig(data?.pengaturan?.konversi_program), aktif: true};
      const nextPred =
        scoreNum !== null
          ? convertNilaiToPredikat(scoreNum, effConfig)
          : d.predikat.trim();
      const nextKet = d.keterangan.trim();

      const prevScore = r.nilai_angka ?? null;
      const prevPred = (r.predikat || '').trim();
      const prevKet = (r.keterangan || '').trim();
      if (scoreNum !== prevScore || nextPred !== prevPred || nextKet !== prevKet) {
        result.push({
          siswa_id: r.siswa_id,
          nilai_angka: scoreNum,
          predikat: nextPred,
          keterangan: nextKet,
        });
      }
    }
    return result;
  }, [data?.rows, data?.pengaturan?.konversi_program, drafts]);

  const saveableRows = useMemo(
    () =>
      changedRows.filter(
        (r) =>
          (r.predikat.length > 0 && r.keterangan.length > 0) ||
          (r.predikat.length === 0 && r.keterangan.length === 0 && r.nilai_angka === null)
      ),
    [changedRows]
  );
  const skippedIncompleteCount = changedRows.length - saveableRows.length;
  const hasChanges = changedRows.length > 0;
  const hasUnsavedRef = useRef(false);
  useEffect(() => {
    const isDirty = (dirty || hasChanges) && Boolean(data?.can_edit);
    hasUnsavedRef.current = isDirty;
    onUnsavedChange?.(isDirty);
  }, [dirty, hasChanges, data?.can_edit, onUnsavedChange]);

  useEffect(() => {
    return () => {
      onUnsavedChange?.(false);
    };
  }, [onUnsavedChange]);

  const applySheet = useCallback((res: KanvasSheetResponse) => {
    setData(res);
    const nextDrafts: Record<string, DraftRow> = {};
    for (const r of res.rows) {
      nextDrafts[r.siswa_id] = {
        siswa_id: r.siswa_id,
        nilai_angka: r.nilai_angka !== null && r.nilai_angka !== undefined ? String(r.nilai_angka) : '',
        predikat: r.predikat || '',
        keterangan: r.keterangan || '',
      };
    }
    setDrafts(nextDrafts);
    setDirty(false);
  }, []);

  useEffect(() => {
    let active = true;
    const cached = getApiCache<KanvasSheetResponse>(url);
    if (cached) {
      applySheet(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');

    apiFetchCached<KanvasSheetResponse>(url, {
      onRevalidated: (fresh) => {
        if (!active || hasUnsavedRef.current) return;
        applySheet(fresh);
      },
    })
      .then((res) => {
        if (!active) return;
        applySheet(res);
      })
      .catch((err) => {
        if (!active || cached) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat lembar nilai KANVAS.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [url, applySheet]);

  const konversiConfig = useMemo(
    () => normalizeKonversiConfig(data?.pengaturan?.konversi_program),
    [data?.pengaturan?.konversi_program]
  );

  const effectiveKonversiConfig = useMemo(
    () => ({...konversiConfig, aktif: true}),
    [konversiConfig]
  );

  const predikatOptions = useMemo(() => {
    const merged = [...DEFAULT_PREDIKAT_LIST];
    for (const row of konversiConfig.aturan) {
      if (row.predikat.trim() && !merged.includes(row.predikat.trim())) {
        merged.push(row.predikat.trim());
      }
    }
    return merged;
  }, [konversiConfig.aturan]);

  const rows = useMemo(() => data?.rows || [], [data?.rows]);

  const eydStats = useMemo(() => {
    const eydConfig = data?.pengaturan?.eyd_config;
    const issueSet = new Set<string>();
    const fixableList: Array<{siswa_id: string; fixedText: string}> = [];
    if (eydConfig?.aktif === false) {
      return {issueSet, fixableList};
    }
    for (const r of rows) {
      const ket = drafts[r.siswa_id]?.keterangan || '';
      if (!ket.trim()) continue;
      const res = checkEydText(ket, eydConfig);
      if (res.issues.length > 0) {
        issueSet.add(r.siswa_id);
        if (res.canAutoFix) {
          fixableList.push({siswa_id: r.siswa_id, fixedText: res.fixedText});
        }
      }
    }
    return {issueSet, fixableList};
  }, [rows, drafts, data?.pengaturan?.eyd_config]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (
        q &&
        !r.nama.toLowerCase().includes(q) &&
        !r.kelas.toLowerCase().includes(q) &&
        !r.nisn.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filterMode === 'kosong') {
        const d = drafts[r.siswa_id];
        if (d && d.predikat.trim().length > 0 && d.keterangan.trim().length > 0) return false;
      } else if (filterMode === 'eyd') {
        if (!eydStats.issueSet.has(r.siswa_id)) return false;
      }
      return true;
    });
  }, [rows, search, filterMode, drafts, eydStats.issueSet]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (const r of rows) {
      const d = drafts[r.siswa_id];
      if (d && d.predikat.trim().length > 0 && d.keterangan.trim().length > 0) count++;
    }
    return count;
  }, [rows, drafts]);

  const clearUndo = (siswaId: string) => {
    setUndoMap((prev) => {
      if (!(siswaId in prev)) return prev;
      const next = {...prev};
      delete next[siswaId];
      return next;
    });
  };

  const updateRowDraft = (siswaId: string, patch: Partial<DraftRow>) => {
    if ('keterangan' in patch) {
      clearUndo(siswaId);
    }
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        nilai_angka: '',
        predikat: '',
        keterangan: '',
      };
      return {
        ...prev,
        [siswaId]: {...current, ...patch},
      };
    });
    setDirty(true);
  };

  const handleApplyEydFix = (siswaId: string, fixedText: string) => {
    const prevKet = drafts[siswaId]?.keterangan ?? '';
    setUndoMap((prev) => ({
      ...prev,
      [siswaId]: {prev: prevKet, label: 'Urungkan perapian'},
    }));
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        nilai_angka: '',
        predikat: '',
        keterangan: '',
      };
      return {...prev, [siswaId]: {...current, keterangan: fixedText}};
    });
    setDirty(true);
  };

  const handleResetKeterangan = (siswaId: string) => {
    const prevKet = drafts[siswaId]?.keterangan ?? '';
    if (prevKet.length > 0) {
      setUndoMap((prev) => ({
        ...prev,
        [siswaId]: {prev: prevKet, label: 'Urungkan reset'},
      }));
    }
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        nilai_angka: '',
        predikat: '',
        keterangan: '',
      };
      return {...prev, [siswaId]: {...current, keterangan: ''}};
    });
    setDirty(true);
  };

  const handleUndoKeterangan = (siswaId: string) => {
    const snap = undoMap[siswaId];
    if (!snap) return;
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        nilai_angka: '',
        predikat: '',
        keterangan: '',
      };
      return {...prev, [siswaId]: {...current, keterangan: snap.prev}};
    });
    clearUndo(siswaId);
    setDirty(true);
  };

  const handleBatchFixEyd = () => {
    if (!data?.can_edit || eydStats.fixableList.length === 0) return;
    const fixMap = new Map(eydStats.fixableList.map((f) => [f.siswa_id, f.fixedText]));
    setUndoMap((prev) => {
      const next = {...prev};
      for (const f of eydStats.fixableList) {
        next[f.siswa_id] = {prev: drafts[f.siswa_id]?.keterangan ?? '', label: 'Urungkan perapian'};
      }
      return next;
    });
    setDrafts((prev) => {
      const next = {...prev};
      for (const [sid, fixed] of fixMap.entries()) {
        const cur = next[sid];
        if (cur) next[sid] = {...cur, keterangan: fixed};
      }
      return next;
    });
    setDirty(true);
    toast.success(`EYD dirapikan untuk ${eydStats.fixableList.length} siswa. Anda masih bisa mengurungkan per baris.`);
  };

  const handleScoreChange = (siswaId: string, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '').slice(0, 3);
    if (cleaned === '') {
      updateRowDraft(siswaId, {nilai_angka: ''});
      return;
    }
    const num = Math.min(100, Math.max(0, Number(cleaned)));
    const converted = convertNilaiToPredikat(num, effectiveKonversiConfig);
    updateRowDraft(siswaId, {
      nilai_angka: String(num),
      predikat: converted,
    });
  };

  const handleFillSampleKeterangan = () => {
    if (!data?.can_edit) return;
    let updated = 0;
    setDrafts((prev) => {
      const next = {...prev};
      for (const r of rows) {
        const cur = next[r.siswa_id];
        if (!cur || cur.keterangan.trim()) continue;
        const pred = cur.predikat.trim();
        const sample =
          pred === 'Sangat Baik'
            ? 'Menunjukkan kreativitas, keaktifan, dan hasil karya KANVAS yang sangat baik.'
            : pred === 'Cukup'
              ? 'Sudah mengikuti kegiatan KANVAS dan terus didorong meningkatkan kualitas karya.'
              : 'Aktif mengikuti kegiatan KANVAS dan mampu menyelesaikan proyek sesuai arahan.';
        next[r.siswa_id] = {...cur, keterangan: sample};
        updated++;
      }
      return next;
    });
    if (updated > 0) {
      setDirty(true);
      toast.info(`Keterangan contoh diterapkan ke ${updated} siswa yang masih kosong.`);
    } else {
      toast.info('Semua siswa sudah memiliki keterangan capaian.');
    }
  };

  const handleSave = async () => {
    if (!data || !data.can_edit) return;
    setSaveAttempted(true);
    if (saveableRows.length === 0) {
      if (changedRows.length > 0) {
        toast.error('Isi minimal satu siswa dengan predikat/nilai dan keterangan lengkap sebelum menyimpan.');
      } else {
        setDirty(false);
        toast.info('Tidak ada perubahan nilai KANVAS untuk disimpan.');
      }
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{
        saved: number;
        rows: Array<{siswa_id: string; nilai_angka: number | null; predikat: string; keterangan: string}>;
      }>('/api/kanvas/sheet', {
        method: 'PUT',
        body: JSON.stringify({
          program_kelas_id: data.program_kelas_id,
          rows: saveableRows,
        }),
      });

      const savedMap = new Map(res.rows.map((item) => [item.siswa_id, item]));
      setData((prev) =>
        prev
          ? {
              ...prev,
              rows: prev.rows.map((item) => {
                const s = savedMap.get(item.siswa_id);
                return s
                  ? {
                      ...item,
                      nilai_angka: s.nilai_angka,
                      predikat: s.predikat,
                      keterangan: s.keterangan,
                    }
                  : item;
              }),
            }
          : prev
      );
      setDirty(skippedIncompleteCount > 0);
      if (skippedIncompleteCount > 0) {
        toast.success(
          `Nilai KANVAS ${res.saved} siswa disimpan. ${skippedIncompleteCount} siswa belum lengkap (dilewati).`
        );
      } else {
        toast.success(`Nilai KANVAS untuk ${res.saved} siswa yang diubah berhasil disimpan.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan nilai KANVAS.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="h-8 w-64 rounded-lg bg-slate-100 animate-pulse" />
        <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Tugas</span>
        </button>
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
          {error || 'Data kelas KANVAS tidak tersedia.'}
        </div>
      </div>
    );
  }

  const ruleSummary = [...konversiConfig.aturan]
    .sort((a, b) => b.min - a.min)
    .map((r) => `≥${r.min} ${r.predikat}`)
    .join(' · ');

  return (
    <div className="space-y-4">
      {/* Sticky Header Toolbar */}
      <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Input Nilai</span>
            </button>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-teal-700 shrink-0" />
              <h1 className="font-display text-lg sm:text-2xl font-bold text-slate-900 truncate">
                Program KANVAS — {data.kelas_program}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {rows.length} siswa peserta
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-teal-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Terisi {filledCount}/{rows.length}
              </span>
              {eydStats.issueSet.size > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">
                    {eydStats.issueSet.size} perlu cek EYD
                  </span>
                </>
              )}
              {data.mentor_names.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Mentor: {data.mentor_names.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            {data.can_edit && data.pengaturan.template_massal_aktif && rows.length > 0 && (
              <button
                type="button"
                onClick={handleFillSampleKeterangan}
                className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-teal-700" />
                <span>Isi Kosong</span>
              </button>
            )}

            {data.can_edit && eydStats.fixableList.length > 0 && (
              <button
                type="button"
                onClick={handleBatchFixEyd}
                className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Rapikan EYD ({eydStats.fixableList.length})</span>
              </button>
            )}

            {data.can_edit && rows.length > 0 && (
              <button
                type="button"
                disabled={saving || saveableRows.length === 0}
                onClick={() => void handleSave()}
                className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Menyimpan...'
                    : saveableRows.length > 0
                      ? `Simpan (${saveableRows.length} Siswa)*`
                      : 'Simpan Nilai KANVAS'}
                </span>
              </button>
            )}
          </div>
        </div>

        {skippedIncompleteCount > 0 && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {skippedIncompleteCount} siswa belum lengkap (predikat/nilai atau keterangan kosong) akan dilewati saat menyimpan.
            </span>
          </div>
        )}

        {!data.can_edit && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{data.edit_reason || 'Mode hanya baca.'}</span>
          </div>
        )}

        {data.migration_required && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Kolom <code className="font-mono">nilai_angka</code> / tabel Mentor KANVAS memerlukan migrasi{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/20261209_mentor_kanvas.sql</code>.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-slate-100">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa / kelas..."
              className="w-full min-h-[36px] pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs"
            />
          </div>

          <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                {id: 'semua', label: `Semua (${rows.length})`},
                {id: 'kosong', label: `Kosong (${Math.max(0, rows.length - filledCount)})`},
                {id: 'eyd', label: `Cek EYD (${eydStats.issueSet.size})`},
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`min-h-[32px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold text-center whitespace-nowrap cursor-pointer transition-colors ${
                  filterMode === f.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Konversi otomatis dari Nilai Angka (0–100): <span className="font-medium text-slate-700">{ruleSummary}</span>, atau kosongkan angka untuk memilih predikat langsung.
        </p>
      </div>

      {/* Sheet Table / Cards */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            Belum ada siswa yang dipetakan ke kelas KANVAS <strong>{data.kelas_program}</strong>. Minta Admin memetakan siswa di menu Admin &rarr; Program Unggulan.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            Tidak ada siswa yang cocok dengan pencarian.
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filteredRows.map((r, idx) => {
                const d = drafts[r.siswa_id] || {
                  siswa_id: r.siswa_id,
                  nilai_angka: '',
                  predikat: '',
                  keterangan: '',
                };
                const hasNumeric = d.nilai_angka.trim() !== '';

                return (
                  <div key={r.siswa_id} className="p-3.5 space-y-2.5 bg-white">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">
                        <span className="text-slate-400 font-mono text-xs mr-1.5 tabular-nums">
                          {idx + 1}.
                        </span>
                        {r.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        Kelas {r.kelas}
                        {r.nisn ? ` · NISN ${r.nisn}` : ''}
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-4">
                        <label className="block text-[10px] font-medium text-slate-600 mb-1">
                          Angka (0–100)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={!data.can_edit}
                          value={d.nilai_angka}
                          onChange={(e) => handleScoreChange(r.siswa_id, e.target.value)}
                          placeholder="—"
                          aria-label={`Nilai angka ${r.nama}`}
                          className="w-full min-h-[38px] px-2 rounded-lg border border-slate-200 text-center font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="col-span-8">
                        <label className="block text-[10px] font-medium text-slate-600 mb-1">
                          Predikat {hasNumeric ? '(Otomatis)' : ''}
                        </label>
                        {hasNumeric ? (
                          <div className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-teal-900 flex items-center justify-between">
                            <span>{d.predikat || '—'}</span>
                            <Lock className="w-3 h-3 text-slate-400" />
                          </div>
                        ) : (
                          <select
                            disabled={!data.can_edit}
                            value={d.predikat}
                            onChange={(e) =>
                              updateRowDraft(r.siswa_id, {predikat: e.target.value})
                            }
                            aria-label={`Predikat ${r.nama}`}
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                          >
                            <option value="">-- Pilih Predikat --</option>
                            {d.predikat && !predikatOptions.includes(d.predikat) && (
                              <option value={d.predikat}>{d.predikat}</option>
                            )}
                            {predikatOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor={`kanvas-ket-m-${r.siswa_id}`}
                          className="block text-[11px] font-medium text-slate-600"
                        >
                          Keterangan Capaian <span className="text-red-600">*</span>
                        </label>
                        {data.can_edit && d.keterangan.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResetKeterangan(r.siswa_id)}
                            title="Kosongkan keterangan"
                            aria-label={`Reset keterangan ${r.nama}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                      <textarea
                        id={`kanvas-ket-m-${r.siswa_id}`}
                        rows={3}
                        disabled={!data.can_edit}
                        value={d.keterangan}
                        onChange={(e) =>
                          updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                        }
                        onBlur={() =>
                          setBlurredRows((prev) => ({...prev, [r.siswa_id]: true}))
                        }
                        placeholder="Deskripsi capaian KANVAS (wajib diisi)..."
                        className={`w-full min-h-[82px] px-3 py-2 rounded-lg border text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100 ${
                          d.predikat.trim() && !d.keterangan.trim()
                            ? saveAttempted || blurredRows[r.siswa_id]
                              ? 'border-red-400 bg-red-50/40'
                              : 'border-amber-300 bg-amber-50/25'
                            : 'border-slate-200'
                        }`}
                      />
                      <EydHint
                        compact
                        value={d.keterangan}
                        config={data.pengaturan.eyd_config}
                        disabled={!data.can_edit}
                        forceCheck={saveAttempted || Boolean(blurredRows[r.siswa_id])}
                        onApplyFix={(fixed) => handleApplyEydFix(r.siswa_id, fixed)}
                        undoValue={undoMap[r.siswa_id]?.prev ?? null}
                        undoLabel={undoMap[r.siswa_id]?.label}
                        onUndo={() => handleUndoKeterangan(r.siswa_id)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-12 text-center">No</th>
                    <th className="py-2.5 px-3 min-w-[210px]">Siswa &amp; Kelas Asal</th>
                    <th className="py-2.5 px-3 w-32 text-center">Nilai Angka</th>
                    <th className="py-2.5 px-3 w-48">Predikat</th>
                    <th className="py-2.5 px-3 min-w-[360px]">Keterangan Capaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredRows.map((r, idx) => {
                    const d = drafts[r.siswa_id] || {
                      siswa_id: r.siswa_id,
                      nilai_angka: '',
                      predikat: '',
                      keterangan: '',
                    };
                    const hasNumeric = d.nilai_angka.trim() !== '';

                    return (
                      <tr key={r.siswa_id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 text-center text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{r.nama}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Kelas {r.kelas}
                            {r.nisn ? ` · NISN ${r.nisn}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={!data.can_edit}
                            value={d.nilai_angka}
                            onChange={(e) => handleScoreChange(r.siswa_id, e.target.value)}
                            placeholder="Opsional"
                            aria-label={`Nilai angka ${r.nama}`}
                            className="w-24 mx-auto block min-h-[36px] px-2 rounded-lg border border-slate-200 text-center font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                          />
                        </td>
                        <td className="py-2 px-3">
                          {hasNumeric ? (
                            <div className="w-full min-h-[36px] px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-teal-900 flex items-center justify-between gap-2">
                              <span className="truncate">{d.predikat || '—'}</span>
                              <Lock
                                className="w-3.5 h-3.5 text-slate-400 shrink-0"
                                aria-label="Dikonversi otomatis"
                              />
                            </div>
                          ) : (
                            <select
                              disabled={!data.can_edit}
                              value={d.predikat}
                              onChange={(e) =>
                                updateRowDraft(r.siswa_id, {predikat: e.target.value})
                              }
                              aria-label={`Predikat ${r.nama}`}
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                            >
                              <option value="">-- Pilih Predikat --</option>
                              {d.predikat && !predikatOptions.includes(d.predikat) && (
                                <option value={d.predikat}>{d.predikat}</option>
                              )}
                              {predikatOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label
                              htmlFor={`kanvas-ket-d-${r.siswa_id}`}
                              className="text-[11px] font-medium text-slate-500"
                            >
                              Keterangan <span className="text-red-600">*</span>
                            </label>
                            {data.can_edit && d.keterangan.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleResetKeterangan(r.siswa_id)}
                                title="Kosongkan keterangan"
                                aria-label={`Reset keterangan ${r.nama}`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>
                          <textarea
                            id={`kanvas-ket-d-${r.siswa_id}`}
                            rows={3}
                            disabled={!data.can_edit}
                            value={d.keterangan}
                            onChange={(e) =>
                              updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                            }
                            onBlur={() =>
                              setBlurredRows((prev) => ({...prev, [r.siswa_id]: true}))
                            }
                            placeholder="Deskripsi capaian KANVAS (wajib diisi)..."
                            className={`w-full min-h-[82px] px-3 py-2 rounded-lg border text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100 ${
                              d.predikat.trim() && !d.keterangan.trim()
                                ? saveAttempted || blurredRows[r.siswa_id]
                                  ? 'border-red-400 bg-red-50/40'
                                  : 'border-amber-300 bg-amber-50/25'
                                : 'border-slate-200'
                            }`}
                          />
                          <EydHint
                            compact
                            value={d.keterangan}
                            config={data.pengaturan.eyd_config}
                            disabled={!data.can_edit}
                            forceCheck={saveAttempted || Boolean(blurredRows[r.siswa_id])}
                            onApplyFix={(fixed) => handleApplyEydFix(r.siswa_id, fixed)}
                            undoValue={undoMap[r.siswa_id]?.prev ?? null}
                            undoLabel={undoMap[r.siswa_id]?.label}
                            onUndo={() => handleUndoKeterangan(r.siswa_id)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
