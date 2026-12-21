import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache, invalidateApiCache} from '../lib/api';
import {checkEydText} from '../lib/eydChecker';
import {readNavViewState, writeViewState} from '../lib/viewStateCache';
import type {EkskulSheetResponse, EkskulSheetStudentRow} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {EydHint} from './EydHint';
import {useToast} from './ToastProvider';

interface Props {
  ekskulId: string;
  navKey?: string;
  onBack: () => void;
  onUnsavedChange?: (dirty: boolean) => void;
}

interface DraftRow {
  siswa_id: string;
  predikat: string;
  keterangan: string;
}

const PREDIKAT_OPTIONS = ['Sangat Baik', 'Baik', 'Cukup', 'Kurang'];

export function EkskulInputView({ekskulId, navKey, onBack, onUnsavedChange}: Props) {
  const toast = useToast();
  const viewKey = `ekskul_input:${ekskulId}`;
  const url = `/api/ekskul/sheet?ekskulId=${encodeURIComponent(ekskulId)}`;

  const [data, setData] = useState<EkskulSheetResponse | null>(
    () => getApiCache<EkskulSheetResponse>(url) ?? null
  );
  const [loading, setLoading] = useState(() => !getApiCache<EkskulSheetResponse>(url));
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

  // Manage members (add / remove) state
  const [showAddModal, setShowAddModal] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidates, setCandidates] = useState<
    Array<{id: string; nama: string; kelas: string; nisn: string}>
  >([]);
  const [candidateKelasList, setCandidateKelasList] = useState<string[]>([]);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateKelas, setCandidateKelas] = useState('');
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Set<string>>(() => new Set());
  const [addingMembers, setAddingMembers] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<EkskulSheetStudentRow | null>(null);
  const [removingSiswaId, setRemovingSiswaId] = useState<string | null>(null);

  const changedRows = useMemo(() => {
    const result: Array<{
      siswa_id: string;
      predikat: string;
      keterangan: string;
    }> = [];
    for (const r of data?.rows || []) {
      const d = drafts[r.siswa_id];
      if (!d) continue;
      const nextPred = d.predikat.trim();
      const nextKet = d.keterangan.trim();
      const prevPred = (r.predikat || '').trim();
      const prevKet = (r.keterangan || '').trim();
      if (nextPred !== prevPred || nextKet !== prevKet) {
        result.push({
          siswa_id: r.siswa_id,
          predikat: nextPred,
          keterangan: nextKet,
        });
      }
    }
    return result;
  }, [data?.rows, drafts]);

  const saveableRows = useMemo(
    () =>
      changedRows.filter(
        (r) =>
          (r.predikat.length > 0 && r.keterangan.length > 0) ||
          (r.predikat.length === 0 && r.keterangan.length === 0)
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

  const applySheet = useCallback((res: EkskulSheetResponse) => {
    setData(res);
    const nextDrafts: Record<string, DraftRow> = {};
    for (const r of res.rows) {
      nextDrafts[r.siswa_id] = {
        siswa_id: r.siswa_id,
        predikat: r.predikat || '',
        keterangan: r.keterangan || '',
      };
    }
    setDrafts(nextDrafts);
    setDirty(false);
  }, []);

  useEffect(() => {
    let active = true;
    const cached = getApiCache<EkskulSheetResponse>(url);
    if (cached) {
      applySheet(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');

    apiFetchCached<EkskulSheetResponse>(url, {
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
        setError(err instanceof Error ? err.message : 'Gagal memuat lembar nilai ekstrakurikuler.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [url, applySheet]);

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

  const handleFillSampleKeterangan = () => {
    if (!data?.can_edit) return;
    const ekName = data.ekskul_nama || 'ekstrakurikuler';
    let updated = 0;
    setDrafts((prev) => {
      const next = {...prev};
      for (const r of rows) {
        const cur = next[r.siswa_id];
        if (!cur || cur.keterangan.trim()) continue;
        const pred = cur.predikat.trim();
        const sample =
          pred === 'Sangat Baik'
            ? `Sangat aktif, disiplin, dan berprestasi dalam kegiatan ${ekName}.`
            : pred === 'Cukup'
              ? `Sudah mengikuti kegiatan ${ekName} dan perlu meningkatkan keaktifan.`
              : pred === 'Kurang'
                ? `Perlu pendampingan agar lebih rutin mengikuti latihan ${ekName}.`
                : `Aktif mengikuti latihan rutin dan bekerja sama dalam kegiatan ${ekName}.`;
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
        toast.error('Isi minimal satu siswa dengan predikat dan keterangan lengkap sebelum menyimpan.');
      } else {
        setDirty(false);
        toast.info('Tidak ada perubahan nilai ekstrakurikuler untuk disimpan.');
      }
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{
        saved: number;
        rows: Array<{siswa_id: string; predikat: string; keterangan: string}>;
      }>('/api/ekskul/sheet', {
        method: 'PUT',
        body: JSON.stringify({
          ekskul_id: data.ekskul_id,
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
                      predikat: s.predikat,
                      keterangan: s.keterangan,
                    }
                  : item;
              }),
            }
          : prev
      );
      setDirty(skippedIncompleteCount > 0);
      invalidateApiCache(['/api/guru/assignments', '/api/ekskul/sheet']);
      if (skippedIncompleteCount > 0) {
        toast.success(
          `Nilai ekstrakurikuler ${res.saved} siswa disimpan. ${skippedIncompleteCount} siswa belum lengkap (dilewati).`
        );
      } else {
        toast.success(`Nilai ekstrakurikuler untuk ${res.saved} siswa berhasil disimpan.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan nilai ekstrakurikuler.');
    } finally {
      setSaving(false);
    }
  };

  const openAddMemberModal = async () => {
    if (!data?.can_edit) return;
    setShowAddModal(true);
    setCandidateSearch('');
    setCandidateKelas('');
    setSelectedCandidateIds(new Set());
    setLoadingCandidates(true);
    try {
      const res = await apiFetch<{
        kelas_list: string[];
        candidates: Array<{id: string; nama: string; kelas: string; nisn: string}>;
      }>(`/api/ekskul/candidates?ekskulId=${encodeURIComponent(data.ekskul_id)}`);
      setCandidateKelasList(res.kelas_list);
      setCandidates(res.candidates);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar siswa.');
      setShowAddModal(false);
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    if (!showAddModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !addingMembers) {
        setShowAddModal(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showAddModal, addingMembers]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (candidateKelas && c.kelas !== candidateKelas) return false;
      if (!q) return true;
      return (
        c.nama.toLowerCase().includes(q) ||
        c.kelas.toLowerCase().includes(q) ||
        c.nisn.toLowerCase().includes(q)
      );
    });
  }, [candidates, candidateSearch, candidateKelas]);

  const toggleCandidate = (id: string) => {
    setSelectedCandidateIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 100) {
          toast.info('Maksimal 100 siswa per sekali penambahan.');
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const slice = filteredCandidates.slice(0, 100);
    const allSelected = slice.length > 0 && slice.every((c) => selectedCandidateIds.has(c.id));
    setSelectedCandidateIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const c of slice) next.delete(c.id);
      } else {
        for (const c of slice) {
          if (next.size >= 100) break;
          next.add(c.id);
        }
      }
      return next;
    });
  };

  const handleConfirmAddMembers = async () => {
    if (!data?.can_edit || selectedCandidateIds.size === 0) return;
    setAddingMembers(true);
    try {
      const res = await apiFetch<{
        added: number;
        updated: number;
        rows: EkskulSheetStudentRow[];
      }>('/api/ekskul/members', {
        method: 'POST',
        body: JSON.stringify({
          ekskul_id: data.ekskul_id,
          siswa_ids: Array.from(selectedCandidateIds),
        }),
      });

      const kelasOrder = new Map(candidateKelasList.map((k, idx) => [k, idx]));
      setData((prev) => {
        if (!prev) return prev;
        const merged = new Map(prev.rows.map((r) => [r.siswa_id, r]));
        for (const addedRow of res.rows) {
          merged.set(addedRow.siswa_id, addedRow);
        }
        const sorted = Array.from(merged.values()).sort(
          (a, b) =>
            (kelasOrder.get(a.kelas) ?? 999) - (kelasOrder.get(b.kelas) ?? 999) ||
            a.kelas.localeCompare(b.kelas) ||
            a.nama.localeCompare(b.nama)
        );
        return {...prev, rows: sorted};
      });
      setDrafts((prev) => {
        const next = {...prev};
        for (const addedRow of res.rows) {
          if (!next[addedRow.siswa_id]) {
            next[addedRow.siswa_id] = {
              siswa_id: addedRow.siswa_id,
              predikat: addedRow.predikat || '',
              keterangan: addedRow.keterangan || '',
            };
          }
        }
        return next;
      });
      invalidateApiCache(['/api/guru/assignments', '/api/ekskul/sheet']);
      setShowAddModal(false);
      setSelectedCandidateIds(new Set());
      toast.success(`${res.rows.length} siswa ditambahkan ke ekstrakurikuler ${data.ekskul_nama}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambahkan siswa.');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!data?.can_edit || !memberToRemove) return;
    const target = memberToRemove;
    setMemberToRemove(null);
    setRemovingSiswaId(target.siswa_id);
    try {
      await apiFetch('/api/ekskul/members', {
        method: 'DELETE',
        body: JSON.stringify({
          ekskul_id: data.ekskul_id,
          siswa_id: target.siswa_id,
        }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              rows: prev.rows.filter((item) => item.siswa_id !== target.siswa_id),
            }
          : prev
      );
      setDrafts((prev) => {
        if (!(target.siswa_id in prev)) return prev;
        const next = {...prev};
        delete next[target.siswa_id];
        return next;
      });
      invalidateApiCache(['/api/guru/assignments', '/api/ekskul/sheet']);
      toast.info(`${target.nama} dikeluarkan dari ekstrakurikuler ${data.ekskul_nama}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengeluarkan siswa.');
    } finally {
      setRemovingSiswaId(null);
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
          {error || 'Data ekstrakurikuler tidak tersedia.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
                Ekstrakurikuler — {data.ekskul_nama}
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
              {data.pembina_names.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Pembina: {data.pembina_names.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            {data.can_edit && (
              <button
                type="button"
                onClick={() => void openAddMemberModal()}
                className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-teal-700" />
                <span>Tambah Siswa</span>
              </button>
            )}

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
                      : 'Simpan Nilai Ekskul'}
                </span>
              </button>
            )}
          </div>
        </div>

        {skippedIncompleteCount > 0 && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {skippedIncompleteCount} siswa belum lengkap (predikat atau keterangan kosong) akan dilewati saat menyimpan.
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
              Tabel Pembina Ekskul memerlukan migrasi{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">
                supabase/migrations/20261218_ekskul_pembina.sql
              </code>
              .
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
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="text-xs sm:text-sm text-slate-500">
              Belum ada siswa peserta untuk ekstrakurikuler <strong>{data.ekskul_nama}</strong>.
              {data.can_edit
                ? ' Klik tombol di bawah untuk menambahkan siswa, atau minta Admin mengimpor daftar anggota.'
                : ' Minta Admin mengimpor daftar anggota di menu Admin → Ekstrakurikuler.'}
            </div>
            {data.can_edit && (
              <button
                type="button"
                onClick={() => void openAddMemberModal()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambah Siswa</span>
              </button>
            )}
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
                  predikat: '',
                  keterangan: '',
                };

                return (
                  <div key={r.siswa_id} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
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
                      {data.can_edit && (
                        <button
                          type="button"
                          disabled={removingSiswaId === r.siswa_id}
                          onClick={() => setMemberToRemove(r)}
                          aria-label={`Keluarkan ${r.nama} dari ${data.ekskul_nama}`}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-500 hover:text-red-700 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {removingSiswaId === r.siswa_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Keluarkan</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-1">
                        Predikat
                      </label>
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
                        {d.predikat && !PREDIKAT_OPTIONS.includes(d.predikat) && (
                          <option value={d.predikat}>{d.predikat}</option>
                        )}
                        {PREDIKAT_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor={`ekskul-ket-m-${r.siswa_id}`}
                          className="block text-[11px] font-medium text-slate-600"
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
                        id={`ekskul-ket-m-${r.siswa_id}`}
                        rows={3}
                        disabled={!data.can_edit}
                        value={d.keterangan}
                        onChange={(e) =>
                          updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                        }
                        onBlur={() =>
                          setBlurredRows((prev) => ({...prev, [r.siswa_id]: true}))
                        }
                        placeholder={`Catatan keaktifan ${data.ekskul_nama} (wajib diisi)...`}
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
                    <th className="py-2.5 px-3 w-52">Predikat</th>
                    <th className="py-2.5 px-3 min-w-[360px]">Keterangan Partisipasi</th>
                    {data.can_edit && <th className="py-2.5 px-3 w-28 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredRows.map((r, idx) => {
                    const d = drafts[r.siswa_id] || {
                      siswa_id: r.siswa_id,
                      predikat: '',
                      keterangan: '',
                    };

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
                            {d.predikat && !PREDIKAT_OPTIONS.includes(d.predikat) && (
                              <option value={d.predikat}>{d.predikat}</option>
                            )}
                            {PREDIKAT_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label
                              htmlFor={`ekskul-ket-d-${r.siswa_id}`}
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
                            id={`ekskul-ket-d-${r.siswa_id}`}
                            rows={3}
                            disabled={!data.can_edit}
                            value={d.keterangan}
                            onChange={(e) =>
                              updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                            }
                            onBlur={() =>
                              setBlurredRows((prev) => ({...prev, [r.siswa_id]: true}))
                            }
                            placeholder={`Catatan keaktifan ${data.ekskul_nama} (wajib diisi)...`}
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
                        {data.can_edit && (
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              disabled={removingSiswaId === r.siswa_id}
                              onClick={() => setMemberToRemove(r)}
                              aria-label={`Keluarkan ${r.nama} dari ${data.ekskul_nama}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-500 hover:text-red-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {removingSiswaId === r.siswa_id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Keluarkan</span>
                            </button>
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
      </div>

      {/* Add Member Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => {
            if (!addingMembers) setShowAddModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-ekskul-member-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[88vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="add-ekskul-member-title"
                  className="font-display text-base sm:text-lg font-bold text-slate-900 truncate"
                >
                  Tambah Anggota — {data.ekskul_nama}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  Pilih siswa aktif yang belum terdaftar di ekstrakurikuler ini.
                </p>
              </div>
              <button
                type="button"
                disabled={addingMembers}
                onClick={() => setShowAddModal(false)}
                aria-label="Tutup"
                className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  placeholder="Cari nama siswa / NISN..."
                  className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm"
                />
              </div>
              <select
                value={candidateKelas}
                onChange={(e) => setCandidateKelas(e.target.value)}
                aria-label="Filter kelas"
                className="w-full sm:w-36 min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium"
              >
                <option value="">Semua Kelas</option>
                {candidateKelasList.map((k) => (
                  <option key={k} value={k}>
                    Kelas {k}
                  </option>
                ))}
              </select>
            </div>

            <div className="px-4 sm:px-5 py-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="tabular-nums">
                {filteredCandidates.length} siswa tersedia ·{' '}
                <strong className="text-teal-800">{selectedCandidateIds.size} dipilih</strong>
              </span>
              {filteredCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  {filteredCandidates
                    .slice(0, 100)
                    .every((c) => selectedCandidateIds.has(c.id))
                    ? 'Batal Pilih Semua'
                    : filteredCandidates.length > 100
                      ? 'Pilih 100 Teratas'
                      : 'Pilih Semua'}
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-[200px]">
              {loadingCandidates ? (
                <div className="p-8 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                  <span>Memuat daftar siswa...</span>
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                  {candidates.length === 0
                    ? 'Semua siswa aktif sudah terdaftar di ekstrakurikuler ini.'
                    : 'Tidak ada siswa yang cocok dengan filter pencarian.'}
                </div>
              ) : (
                filteredCandidates.map((c) => {
                  const checked = selectedCandidateIds.has(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`px-4 sm:px-5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                        checked ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCandidate(c.id)}
                        className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                          {c.nama}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          Kelas {c.kelas}
                          {c.nisn ? ` · NISN ${c.nisn}` : ''}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={addingMembers}
                onClick={() => setShowAddModal(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={addingMembers || selectedCandidateIds.size === 0}
                onClick={() => void handleConfirmAddMembers()}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {addingMembers ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menambahkan...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>
                      Tambahkan
                      {selectedCandidateIds.size > 0 ? ` (${selectedCandidateIds.size})` : ''}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        tone="danger"
        title="Keluarkan Anggota Ekskul?"
        message={
          memberToRemove
            ? `Keluarkan ${memberToRemove.nama} (Kelas ${memberToRemove.kelas}) dari ekstrakurikuler ${data.ekskul_nama}?${
                (drafts[memberToRemove.siswa_id]?.predikat || memberToRemove.predikat || drafts[memberToRemove.siswa_id]?.keterangan || memberToRemove.keterangan)
                  ? ' Predikat dan keterangan siswa pada ekskul ini juga akan dihapus.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Ya, Keluarkan"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmRemoveMember()}
        onCancel={() => setMemberToRemove(null)}
      />
    </div>
  );
}
