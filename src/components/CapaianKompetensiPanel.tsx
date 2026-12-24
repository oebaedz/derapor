import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Edit3,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache, invalidateApiCache} from '../lib/api';
import {checkEydText} from '../lib/eydChecker';
import {validateTpDeskripsi} from '../lib/tpValidation';
import type {
  CapaianMapelResponse,
  RaporCapaianMapelItem,
  TujuanPembelajaranItem,
} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {EydHint} from './EydHint';
import {useToast} from './ToastProvider';

interface Props {
  kelas: string;
  mapelId: string;
  onDirtyChange?: (dirty: boolean) => void;
  onSummaryChange?: (summary: {tpCount: number; filledCount: number; totalStudents: number}) => void;
}

interface StudentCapaianDraft {
  siswa_id: string;
  tp_tercapai_ids: string[];
  tp_bimbingan_ids: string[];
  deskripsi_capaian: string;
}

function normalizeClause(text: string): string {
  const trimmed = text.trim().replace(/[.。]+$/g, '').trim();
  if (!trimmed) return '';
  if (trimmed.length >= 2 && trimmed[0] === trimmed[0].toUpperCase() && trimmed[1] === trimmed[1].toUpperCase()) {
    return trimmed;
  }
  return trimmed[0].toLowerCase() + trimmed.slice(1);
}

function joinIndonesianList(items: string[]): string {
  const clean = items.map(normalizeClause).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} serta ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')}, serta ${clean[clean.length - 1]}`;
}

export function composeCapaianDeskripsi(
  tpList: TujuanPembelajaranItem[],
  tercapaiIds: string[],
  bimbinganIds: string[]
): string {
  const byId = new Map(tpList.map((tp) => [tp.id, tp.deskripsi]));
  const tercapaiTexts = tercapaiIds.map((id) => byId.get(id) || '').filter(Boolean);
  const bimbinganTexts = bimbinganIds.map((id) => byId.get(id) || '').filter(Boolean);

  const parts: string[] = [];
  if (tercapaiTexts.length > 0) {
    parts.push(`Menunjukkan penguasaan yang baik dalam ${joinIndonesianList(tercapaiTexts)}.`);
  }
  if (bimbinganTexts.length > 0) {
    parts.push(`Perlu bimbingan dalam ${joinIndonesianList(bimbinganTexts)}.`);
  }
  return parts.join(' ');
}

function sameIdSet(a: string[], b: string[]): boolean {
  const sa = Array.from(new Set(a)).sort();
  const sb = Array.from(new Set(b)).sort();
  if (sa.length !== sb.length) return false;
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] !== sb[i]) return false;
  }
  return true;
}

function buildDraftMap(
  students: CapaianMapelResponse['students'],
  rows: RaporCapaianMapelItem[]
): Record<string, StudentCapaianDraft> {
  const bySiswa = new Map(rows.map((r) => [r.siswa_id, r]));
  const map: Record<string, StudentCapaianDraft> = {};
  for (const s of students) {
    const existing = bySiswa.get(s.siswa_id);
    map[s.siswa_id] = {
      siswa_id: s.siswa_id,
      tp_tercapai_ids: existing?.tp_tercapai_ids || [],
      tp_bimbingan_ids: existing?.tp_bimbingan_ids || [],
      deskripsi_capaian: existing?.deskripsi_capaian || '',
    };
  }
  return map;
}

export function CapaianKompetensiPanel({kelas, mapelId, onDirtyChange, onSummaryChange}: Props) {
  const toast = useToast();
  const url = `/api/capaian-kompetensi?kelas=${encodeURIComponent(kelas)}&mapelId=${encodeURIComponent(mapelId)}`;

  const [data, setData] = useState<CapaianMapelResponse | null>(
    () => getApiCache<CapaianMapelResponse>(url) ?? null
  );
  const [loading, setLoading] = useState(() => !getApiCache<CapaianMapelResponse>(url));
  const [error, setError] = useState('');

  // TP master management
  const [newTpText, setNewTpText] = useState('');
  const [addingTp, setAddingTp] = useState(false);
  const [editingTpId, setEditingTpId] = useState<string | null>(null);
  const [editingTpText, setEditingTpText] = useState('');
  const [savingTpEdit, setSavingTpEdit] = useState(false);
  const [deletingTpId, setDeletingTpId] = useState<string | null>(null);
  const [reorderingTp, setReorderingTp] = useState(false);
  const [dragTpId, setDragTpId] = useState<string | null>(null);
  const [dragOverTpId, setDragOverTpId] = useState<string | null>(null);
  const [copySourceKelas, setCopySourceKelas] = useState('');
  const [copyingTp, setCopyingTp] = useState(false);
  const [selectedTpIds, setSelectedTpIds] = useState<string[]>([]);
  const [batchDeletingTp, setBatchDeletingTp] = useState(false);
  const [confirmDeleteSelectedTpOpen, setConfirmDeleteSelectedTpOpen] = useState(false);

  // Per-student capaian state
  const [drafts, setDrafts] = useState<Record<string, StudentCapaianDraft>>({});
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [savingCapaian, setSavingCapaian] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'semua' | 'kosong' | 'eyd'>('semua');
  const [undoSnapshots, setUndoSnapshots] = useState<
    Record<string, {draft: StudentCapaianDraft; label: string}>
  >({});
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [blurredRows, setBlurredRows] = useState<Record<string, boolean>>({});
  const [confirmResetAllOpen, setConfirmResetAllOpen] = useState(false);

  const savedCapaianBySiswa = useMemo(() => {
    const map = new Map<string, RaporCapaianMapelItem>();
    for (const r of data?.capaian_rows || []) {
      map.set(r.siswa_id, r);
    }
    return map;
  }, [data?.capaian_rows]);

  const changedCapaianRows = useMemo(() => {
    const list: Array<{
      siswa_id: string;
      tp_tercapai_ids: string[];
      tp_bimbingan_ids: string[];
      deskripsi_capaian: string;
    }> = [];
    for (const s of data?.students || []) {
      const d = drafts[s.siswa_id];
      if (!d) continue;
      const saved = savedCapaianBySiswa.get(s.siswa_id);
      const savedTercapai = saved?.tp_tercapai_ids || [];
      const savedBimbingan = saved?.tp_bimbingan_ids || [];
      const savedDesc = (saved?.deskripsi_capaian || '').trim();
      const draftDesc = d.deskripsi_capaian.trim();
      if (
        draftDesc !== savedDesc ||
        !sameIdSet(d.tp_tercapai_ids, savedTercapai) ||
        !sameIdSet(d.tp_bimbingan_ids, savedBimbingan)
      ) {
        list.push({
          siswa_id: s.siswa_id,
          tp_tercapai_ids: d.tp_tercapai_ids,
          tp_bimbingan_ids: d.tp_bimbingan_ids,
          deskripsi_capaian: d.deskripsi_capaian,
        });
      }
    }
    return list;
  }, [data?.students, drafts, savedCapaianBySiswa]);

  const hasChanges = changedCapaianRows.length > 0;
  const clearedChangeCount = useMemo(
    () =>
      changedCapaianRows.filter(
        (r) =>
          r.deskripsi_capaian.trim().length === 0 &&
          Boolean(savedCapaianBySiswa.get(r.siswa_id)?.deskripsi_capaian?.trim())
      ).length,
    [changedCapaianRows, savedCapaianBySiswa]
  );

  useEffect(() => {
    setDirty(hasChanges);
    dirtyRef.current = hasChanges;
    onDirtyChange?.(hasChanges);
  }, [hasChanges, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const applyResponse = useCallback(
    (res: CapaianMapelResponse, preserveDirty: boolean) => {
      setData(res);
      if (res.other_kelas_with_tp.length > 0) {
        setCopySourceKelas((prev) =>
          res.other_kelas_with_tp.some((o) => o.kelas === prev)
            ? prev
            : res.other_kelas_with_tp[0].kelas
        );
      } else {
        setCopySourceKelas('');
      }
      if (!preserveDirty) {
        setDrafts(buildDraftMap(res.students, res.capaian_rows));
        setDirty(false);
      }
    },
    []
  );

  const reloadFresh = useCallback(
    async (preserveDirty = false) => {
      invalidateApiCache([url]);
      const fresh = await apiFetch<CapaianMapelResponse>(url);
      applyResponse(fresh, preserveDirty);
    },
    [url, applyResponse]
  );

  useEffect(() => {
    let active = true;
    const cached = getApiCache<CapaianMapelResponse>(url);
    if (cached) {
      applyResponse(cached, false);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');

    apiFetchCached<CapaianMapelResponse>(url, {
      onRevalidated: (fresh) => {
        if (active) applyResponse(fresh, dirtyRef.current);
      },
    })
      .then((res) => {
        if (!active) return;
        applyResponse(res, Boolean(cached) && dirtyRef.current);
      })
      .catch((err) => {
        if (!active || cached) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data TP & Capaian Kompetensi.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const canEdit = Boolean(data?.can_edit);
  const templateMassalAktif = Boolean(data?.pengaturan?.template_massal_aktif);
  const tpList = useMemo(() => data?.tp_list || [], [data?.tp_list]);
  const students = useMemo(() => data?.students || [], [data?.students]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (const s of students) {
      const d = drafts[s.siswa_id];
      if (d && d.deskripsi_capaian.trim().length > 0) count++;
    }
    return count;
  }, [students, drafts]);

  const filledOrSelectedCount = useMemo(() => {
    let count = 0;
    for (const s of students) {
      const d = drafts[s.siswa_id];
      if (
        d &&
        (d.deskripsi_capaian.length > 0 ||
          d.tp_tercapai_ids.length > 0 ||
          d.tp_bimbingan_ids.length > 0)
      ) {
        count++;
      }
    }
    return count;
  }, [students, drafts]);

  useEffect(() => {
    if (!data) return;
    onSummaryChange?.({
      tpCount: tpList.length,
      filledCount,
      totalStudents: students.length,
    });
  }, [data, tpList.length, filledCount, students.length, onSummaryChange]);

  const eydStats = useMemo(() => {
    const eydConfig = data?.pengaturan?.eyd_config;
    const issueSet = new Set<string>();
    const fixableList: Array<{siswa_id: string; fixedText: string}> = [];
    if (eydConfig?.aktif === false) {
      return {issueSet, fixableList};
    }
    for (const s of students) {
      const desc = drafts[s.siswa_id]?.deskripsi_capaian || '';
      if (!desc.trim()) continue;
      const res = checkEydText(desc, eydConfig);
      if (res.issues.length > 0) {
        issueSet.add(s.siswa_id);
        if (res.canAutoFix) {
          fixableList.push({siswa_id: s.siswa_id, fixedText: res.fixedText});
        }
      }
    }
    return {issueSet, fixableList};
  }, [students, drafts, data?.pengaturan?.eyd_config]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (q && !s.nama.toLowerCase().includes(q) && !s.nisn.toLowerCase().includes(q)) {
        return false;
      }
      if (filterMode === 'kosong') {
        const d = drafts[s.siswa_id];
        if (d && d.deskripsi_capaian.trim().length > 0) return false;
      } else if (filterMode === 'eyd') {
        if (!eydStats.issueSet.has(s.siswa_id)) return false;
      }
      return true;
    });
  }, [students, search, filterMode, drafts, eydStats.issueSet]);

  const newTpValidation = useMemo(
    () => (newTpText.trim() ? validateTpDeskripsi(newTpText) : null),
    [newTpText]
  );

  const editTpValidation = useMemo(
    () => (editingTpId && editingTpText.trim() ? validateTpDeskripsi(editingTpText) : null),
    [editingTpId, editingTpText]
  );

  const validSelectedTpIds = useMemo(() => {
    const activeSet = new Set(tpList.map((t) => t.id));
    return selectedTpIds.filter((id) => activeSet.has(id));
  }, [selectedTpIds, tpList]);

  const allTpSelected = tpList.length > 0 && validSelectedTpIds.length === tpList.length;

  useEffect(() => {
    setSelectedTpIds([]);
  }, [kelas, mapelId]);

  const handleToggleSelectTp = (tpId: string) => {
    setSelectedTpIds((prev) =>
      prev.includes(tpId) ? prev.filter((id) => id !== tpId) : [...prev, tpId]
    );
  };

  const handleToggleSelectAllTp = () => {
    if (allTpSelected) {
      setSelectedTpIds([]);
    } else {
      setSelectedTpIds(tpList.map((t) => t.id));
    }
  };

  const handleAddTp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTpText.trim();
    if (!cleaned || !canEdit) return;
    const check = validateTpDeskripsi(cleaned);
    if (!check.valid) {
      toast.error(check.reason || 'Deskripsi TP harus diawali kata kerja aktif.');
      return;
    }
    setAddingTp(true);
    try {
      await apiFetch<{tp: TujuanPembelajaranItem}>('/api/tp', {
        method: 'POST',
        body: JSON.stringify({kelas, mapel_id: mapelId, deskripsi: cleaned}),
      });
      setNewTpText('');
      await reloadFresh(dirtyRef.current);
      toast.success('Tujuan Pembelajaran ditambahkan.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah Tujuan Pembelajaran.');
    } finally {
      setAddingTp(false);
    }
  };

  const handleSaveTpEdit = async (id: string) => {
    const cleaned = editingTpText.trim();
    if (!cleaned || !canEdit) return;
    const check = validateTpDeskripsi(cleaned);
    if (!check.valid) {
      toast.error(check.reason || 'Deskripsi TP harus diawali kata kerja aktif.');
      return;
    }
    setSavingTpEdit(true);
    try {
      await apiFetch<{tp: TujuanPembelajaranItem}>(`/api/tp/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({deskripsi: cleaned}),
      });
      setEditingTpId(null);
      setEditingTpText('');
      await reloadFresh(dirtyRef.current);
      toast.success('Tujuan Pembelajaran diperbarui.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui TP.');
    } finally {
      setSavingTpEdit(false);
    }
  };

  const handleBatchDeleteSelectedTp = async () => {
    setConfirmDeleteSelectedTpOpen(false);
    if (!canEdit || validSelectedTpIds.length === 0) return;
    setBatchDeletingTp(true);
    try {
      const res = await apiFetch<{
        deleted: number;
        archived: number;
        processed_ids: string[];
      }>('/api/tp/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ids: validSelectedTpIds}),
      });
      const removedSet = new Set(res.processed_ids || validSelectedTpIds);
      setDrafts((prev) => {
        const next: Record<string, StudentCapaianDraft> = {};
        for (const [siswaId, d] of Object.entries(prev)) {
          next[siswaId] = {
            ...d,
            tp_tercapai_ids: d.tp_tercapai_ids.filter((tpId) => !removedSet.has(tpId)),
            tp_bimbingan_ids: d.tp_bimbingan_ids.filter((tpId) => !removedSet.has(tpId)),
          };
        }
        return next;
      });
      setSelectedTpIds([]);
      await reloadFresh(dirtyRef.current);
      if (res.archived > 0 && res.deleted > 0) {
        toast.success(
          `${res.deleted} TP dihapus dan ${res.archived} TP diarsipkan karena sudah dipakai pada capaian siswa.`
        );
      } else if (res.archived > 0) {
        toast.success(
          `${res.archived} TP diarsipkan karena sudah dipakai pada capaian siswa.`
        );
      } else {
        toast.success(`${res.deleted} Tujuan Pembelajaran dihapus.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus TP terpilih.');
    } finally {
      setBatchDeletingTp(false);
    }
  };

  const handleDeleteTp = async (id: string) => {
    if (!canEdit) return;
    setDeletingTpId(id);
    try {
      const res = await apiFetch<{archived?: boolean; deleted?: boolean}>(
        `/api/tp/${encodeURIComponent(id)}`,
        {method: 'DELETE'}
      );
      setDrafts((prev) => {
        const next: Record<string, StudentCapaianDraft> = {};
        for (const [siswaId, d] of Object.entries(prev)) {
          next[siswaId] = {
            ...d,
            tp_tercapai_ids: d.tp_tercapai_ids.filter((tpId) => tpId !== id),
            tp_bimbingan_ids: d.tp_bimbingan_ids.filter((tpId) => tpId !== id),
          };
        }
        return next;
      });
      await reloadFresh(dirtyRef.current);
      toast.success(
        res.archived
          ? 'TP diarsipkan karena sudah dipakai pada capaian siswa.'
          : 'Tujuan Pembelajaran dihapus.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus TP.');
    } finally {
      setDeletingTpId(null);
    }
  };

  const commitReorderTp = async (nextList: TujuanPembelajaranItem[]) => {
    if (!canEdit || nextList.length < 2) return;
    const prevList = tpList;
    const normalized = nextList.map((item, index) => ({...item, urutan: index + 1}));
    setData((prev) => (prev ? {...prev, tp_list: normalized} : prev));
    setReorderingTp(true);
    try {
      await apiFetch('/api/tp/reorder', {
        method: 'POST',
        body: JSON.stringify({
          kelas,
          mapel_id: mapelId,
          ordered_ids: normalized.map((item) => item.id),
        }),
      });
    } catch (err) {
      setData((prev) => (prev ? {...prev, tp_list: prevList} : prev));
      toast.error(err instanceof Error ? err.message : 'Gagal mengurutkan Tujuan Pembelajaran.');
    } finally {
      setReorderingTp(false);
    }
  };

  const handleMoveTp = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= tpList.length || reorderingTp) return;
    const next = [...tpList];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void commitReorderTp(next);
  };

  const handleDropTp = (targetId: string) => {
    const sourceId = dragTpId;
    setDragTpId(null);
    setDragOverTpId(null);
    if (!sourceId || sourceId === targetId || reorderingTp) return;
    const fromIdx = tpList.findIndex((t) => t.id === sourceId);
    const toIdx = tpList.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...tpList];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void commitReorderTp(next);
  };

  const handleCopyTpFromKelas = async () => {
    if (!copySourceKelas || !canEdit) return;
    setCopyingTp(true);
    try {
      const res = await apiFetch<{copied: number; skipped: number}>('/api/tp/copy', {
        method: 'POST',
        body: JSON.stringify({
          source_kelas: copySourceKelas,
          target_kelas: kelas,
          mapel_id: mapelId,
        }),
      });
      await reloadFresh(dirtyRef.current);
      if (res.copied > 0) {
        toast.success(
          res.skipped > 0
            ? `${res.copied} TP berhasil disalin dari Kelas ${copySourceKelas} (${res.skipped} dilewati karena sudah ada/duplikat).`
            : `${res.copied} TP berhasil disalin dari Kelas ${copySourceKelas}.`
        );
      } else {
        toast.info('Semua TP dari kelas tersebut sudah ada di daftar.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyalin TP.');
    } finally {
      setCopyingTp(false);
    }
  };

  const handleToggleTpForStudent = (
    siswaId: string,
    tpId: string,
    targetState: 'tercapai' | 'bimbingan'
  ) => {
    if (!canEdit) return;
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        tp_tercapai_ids: [],
        tp_bimbingan_ids: [],
        deskripsi_capaian: '',
      };

      const prevAutoText = composeCapaianDeskripsi(
        tpList,
        current.tp_tercapai_ids,
        current.tp_bimbingan_ids
      );
      const shouldAutoUpdate =
        current.deskripsi_capaian.trim() === '' ||
        current.deskripsi_capaian.trim() === prevAutoText.trim();

      const wasInTarget =
        targetState === 'tercapai'
          ? current.tp_tercapai_ids.includes(tpId)
          : current.tp_bimbingan_ids.includes(tpId);

      let nextTercapai = current.tp_tercapai_ids.filter((id) => id !== tpId);
      let nextBimbingan = current.tp_bimbingan_ids.filter((id) => id !== tpId);

      if (!wasInTarget) {
        if (targetState === 'tercapai') nextTercapai = [...nextTercapai, tpId];
        else nextBimbingan = [...nextBimbingan, tpId];
      }

      const nextDeskripsi = shouldAutoUpdate
        ? composeCapaianDeskripsi(tpList, nextTercapai, nextBimbingan)
        : current.deskripsi_capaian;

      return {
        ...prev,
        [siswaId]: {
          ...current,
          tp_tercapai_ids: nextTercapai,
          tp_bimbingan_ids: nextBimbingan,
          deskripsi_capaian: nextDeskripsi,
        },
      };
    });
    setDirty(true);
  };

  const clearUndoForRow = (siswaId: string) => {
    setUndoSnapshots((prev) => {
      if (!(siswaId in prev)) return prev;
      const next = {...prev};
      delete next[siswaId];
      return next;
    });
  };

  const handleManualDeskripsiChange = (siswaId: string, value: string) => {
    if (!canEdit) return;
    clearUndoForRow(siswaId);
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        tp_tercapai_ids: [],
        tp_bimbingan_ids: [],
        deskripsi_capaian: '',
      };
      const isCleared = value.trim().length === 0;
      return {
        ...prev,
        [siswaId]: {
          ...current,
          tp_tercapai_ids: isCleared ? [] : current.tp_tercapai_ids,
          tp_bimbingan_ids: isCleared ? [] : current.tp_bimbingan_ids,
          deskripsi_capaian: value,
        },
      };
    });
    setDirty(true);
  };

  const handleApplyEydFixRow = (siswaId: string, fixedText: string) => {
    if (!canEdit) return;
    const prevDraft = drafts[siswaId];
    if (prevDraft) {
      setUndoSnapshots((prev) => ({
        ...prev,
        [siswaId]: {draft: prevDraft, label: 'Urungkan perapian'},
      }));
    }
    setDrafts((prev) => {
      const current = prev[siswaId] || {
        siswa_id: siswaId,
        tp_tercapai_ids: [],
        tp_bimbingan_ids: [],
        deskripsi_capaian: '',
      };
      return {
        ...prev,
        [siswaId]: {...current, deskripsi_capaian: fixedText},
      };
    });
    setDirty(true);
  };

  const handleResetDeskripsiRow = (siswaId: string) => {
    if (!canEdit) return;
    const prevDraft = drafts[siswaId];
    if (
      prevDraft &&
      (prevDraft.deskripsi_capaian.length > 0 ||
        prevDraft.tp_tercapai_ids.length > 0 ||
        prevDraft.tp_bimbingan_ids.length > 0)
    ) {
      setUndoSnapshots((prev) => ({
        ...prev,
        [siswaId]: {draft: prevDraft, label: 'Urungkan reset'},
      }));
    }
    setDrafts((prev) => ({
      ...prev,
      [siswaId]: {
        siswa_id: siswaId,
        tp_tercapai_ids: [],
        tp_bimbingan_ids: [],
        deskripsi_capaian: '',
      },
    }));
    setDirty(true);
  };

  const handleUndoRow = (siswaId: string) => {
    if (!canEdit) return;
    const snap = undoSnapshots[siswaId];
    if (!snap) return;
    setDrafts((prev) => ({
      ...prev,
      [siswaId]: snap.draft,
    }));
    clearUndoForRow(siswaId);
    setDirty(true);
  };

  const handleBatchFixEyd = () => {
    if (!canEdit || eydStats.fixableList.length === 0) return;
    const fixMap = new Map(eydStats.fixableList.map((f) => [f.siswa_id, f.fixedText]));
    setUndoSnapshots((prev) => {
      const next = {...prev};
      for (const f of eydStats.fixableList) {
        const cur = drafts[f.siswa_id];
        if (cur) {
          next[f.siswa_id] = {draft: cur, label: 'Urungkan perapian'};
        }
      }
      return next;
    });
    setDrafts((prev) => {
      const next = {...prev};
      for (const [sid, fixed] of fixMap.entries()) {
        const cur = next[sid];
        if (cur) {
          next[sid] = {...cur, deskripsi_capaian: fixed};
        }
      }
      return next;
    });
    setDirty(true);
    toast.success(`EYD dirapikan untuk ${eydStats.fixableList.length} siswa. Anda masih bisa mengurungkan per baris.`);
  };

  const handleResetAllClass = () => {
    setConfirmResetAllOpen(false);
    if (!canEdit) return;
    const affected: Array<{siswa_id: string; prev: StudentCapaianDraft}> = [];
    for (const s of students) {
      const cur = drafts[s.siswa_id];
      if (
        cur &&
        (cur.deskripsi_capaian.length > 0 ||
          cur.tp_tercapai_ids.length > 0 ||
          cur.tp_bimbingan_ids.length > 0)
      ) {
        affected.push({siswa_id: s.siswa_id, prev: cur});
      }
    }
    if (affected.length === 0) return;
    setUndoSnapshots((prev) => {
      const next = {...prev};
      for (const item of affected) {
        next[item.siswa_id] = {draft: item.prev, label: 'Urungkan reset'};
      }
      return next;
    });
    setDrafts((prev) => {
      const next = {...prev};
      for (const s of students) {
        next[s.siswa_id] = {
          siswa_id: s.siswa_id,
          tp_tercapai_ids: [],
          tp_bimbingan_ids: [],
          deskripsi_capaian: '',
        };
      }
      return next;
    });
    setDirty(true);
    toast.info(
      `Deskripsi & pilihan TP dikosongkan untuk ${affected.length} siswa. Klik Simpan untuk menghapus di server, atau Urungkan per baris.`
    );
  };

  const handleRegenerateSingleRow = (siswaId: string) => {
    if (!canEdit) return;
    setDrafts((prev) => {
      const current = prev[siswaId];
      if (!current) return prev;
      const generated = composeCapaianDeskripsi(
        tpList,
        current.tp_tercapai_ids,
        current.tp_bimbingan_ids
      );
      if (!generated) {
        toast.info('Pilih minimal satu TP (Baik / Bimbingan) untuk menyusun kalimat.');
        return prev;
      }
      return {
        ...prev,
        [siswaId]: {...current, deskripsi_capaian: generated},
      };
    });
    setDirty(true);
  };

  const handleBulkApplyTemplateToEmpty = () => {
    if (!templateMassalAktif || !canEdit || tpList.length === 0) return;
    const emptyStudents = students.filter((s) => {
      const cur = drafts[s.siswa_id];
      return !cur || cur.deskripsi_capaian.trim().length === 0;
    });
    if (emptyStudents.length === 0) {
      toast.info('Semua siswa sudah memiliki deskripsi capaian kompetensi.');
      return;
    }

    const tpIds = tpList.map((t) => t.id);
    const buildVariedPairs = (count: number): Array<[string, string]> => {
      if (tpIds.length < 2 || count <= 0) return [];
      const allPairs: Array<[string, string]> = [];
      for (let i = 0; i < tpIds.length; i++) {
        for (let j = 0; j < tpIds.length; j++) {
          if (i !== j) allPairs.push([tpIds[i], tpIds[j]]);
        }
      }
      const shuffle = <T,>(arr: T[]): T[] => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const r = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[r]] = [copy[r], copy[i]];
        }
        return copy;
      };
      const result: Array<[string, string]> = [];
      let pool: Array<[string, string]> = [];
      let prevKey = '';
      while (result.length < count) {
        if (pool.length === 0) {
          pool = shuffle(allPairs);
          if (prevKey && pool.length > 1 && `${pool[0][0]}|${pool[0][1]}` === prevKey) {
            const swapIdx = 1 + Math.floor(Math.random() * (pool.length - 1));
            [pool[0], pool[swapIdx]] = [pool[swapIdx], pool[0]];
          }
        }
        const pair = pool.shift()!;
        result.push(pair);
        prevKey = `${pair[0]}|${pair[1]}`;
      }
      return result;
    };

    const assignedPairs = buildVariedPairs(emptyStudents.length);
    const emptyIndexBySiswa = new Map(emptyStudents.map((s, idx) => [s.siswa_id, idx]));

    setDrafts((prev) => {
      const next = {...prev};
      for (const s of emptyStudents) {
        const idx = emptyIndexBySiswa.get(s.siswa_id) ?? 0;
        let tercapaiIds: string[];
        let bimbinganIds: string[];
        if (tpIds.length >= 2) {
          const [baikId, bimbinganId] = assignedPairs[idx];
          tercapaiIds = [baikId];
          bimbinganIds = [bimbinganId];
        } else if (s.remidi) {
          tercapaiIds = [];
          bimbinganIds = [tpIds[0]];
        } else {
          tercapaiIds = [tpIds[0]];
          bimbinganIds = [];
        }

        next[s.siswa_id] = {
          siswa_id: s.siswa_id,
          tp_tercapai_ids: tercapaiIds,
          tp_bimbingan_ids: bimbinganIds,
          deskripsi_capaian: composeCapaianDeskripsi(tpList, tercapaiIds, bimbinganIds),
        };
      }
      return next;
    });

    setDirty(true);
    if (tpIds.length >= 2) {
      toast.info(
        `Capaian otomatis disusun acak (1 TP Baik & 1 TP Bimbingan) untuk ${emptyStudents.length} siswa yang masih kosong.`
      );
    } else {
      toast.info(
        `Capaian otomatis disusun untuk ${emptyStudents.length} siswa yang masih kosong (tambahkan minimal 2 TP agar Baik & Bimbingan bervariasi).`
      );
    }
  };

  const handleSaveCapaian = async () => {
    if (!canEdit) return;
    setSaveAttempted(true);
    if (changedCapaianRows.length === 0) {
      setDirty(false);
      toast.info('Tidak ada perubahan capaian kompetensi untuk disimpan.');
      return;
    }
    setSavingCapaian(true);
    try {
      const res = await apiFetch<{saved: number; rows: RaporCapaianMapelItem[]}>(
        '/api/capaian-kompetensi',
        {
          method: 'PUT',
          body: JSON.stringify({
            kelas,
            mapel_id: mapelId,
            rows: changedCapaianRows,
          }),
        }
      );

      invalidateApiCache([url]);
      setData((prev) => {
        if (!prev) return prev;
        const merged = new Map(prev.capaian_rows.map((r) => [r.siswa_id, r]));
        for (const r of res.rows) {
          merged.set(r.siswa_id, r);
        }
        return {...prev, capaian_rows: Array.from(merged.values())};
      });
      setDirty(false);
      if (clearedChangeCount > 0 && clearedChangeCount === res.saved) {
        toast.success(`Deskripsi capaian ${res.saved} siswa berhasil dikosongkan dan disimpan.`);
      } else if (clearedChangeCount > 0) {
        toast.success(
          `Perubahan ${res.saved} siswa disimpan (${clearedChangeCount} dikosongkan).`
        );
      } else {
        toast.success(`Capaian kompetensi untuk ${res.saved} siswa yang diubah berhasil disimpan.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan capaian kompetensi.');
    } finally {
      setSavingCapaian(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
        <div className="h-8 w-64 rounded-lg bg-slate-100 animate-pulse" />
        <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-48 rounded-xl bg-slate-100 animate-pulse" />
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

  if (!data) return null;

  return (
    <div className="space-y-4">
      {data.migration_required && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Migrasi tabel Fase 2 diperlukan di Supabase:</span>{' '}
            Jalankan file{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">
              supabase/migrations/20261209_rapor_fase2_tp.sql
            </code>{' '}
            di SQL Editor Supabase agar daftar Tujuan Pembelajaran dan Capaian Kompetensi dapat disimpan.
          </div>
        </div>
      )}

      {!(data.pengaturan?.input_cp_tp_dibuka ?? true) && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Menu CP/TP Disembunyikan:</span>{' '}
            Tab TP &amp; Capaian Kompetensi saat ini disembunyikan dari Guru dan Wali Kelas. Anda tetap dapat mengelola data ini sebagai Admin.
          </div>
        </div>
      )}

      {!canEdit && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Mode Baca Saja:</span>{' '}
            {data.edit_reason || 'Anda hanya dapat melihat daftar TP dan capaian kompetensi ini.'}
          </div>
        </div>
      )}

      {/* BAGIAN 1: BANK TUJUAN PEMBELAJARAN (TP) */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Tujuan Pembelajaran (TP) · {tpList.length} TP aktif
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tulis frasa setelah kata <em>&ldquo;...baik dalam&rdquo;</em> atau{' '}
                <em>&ldquo;...bimbingan dalam&rdquo;</em> (contoh:{' '}
                <span className="text-slate-700">
                  memahami makna iman kepada malaikat dan menerapkan perilaku jujur
                </span>
                ).
              </p>
            </div>
          </div>

          {canEdit && data.other_kelas_with_tp.length > 0 && (
            <div className="grid grid-cols-[1fr_auto] sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
              <select
                value={copySourceKelas}
                onChange={(e) => setCopySourceKelas(e.target.value)}
                aria-label="Pilih kelas sumber TP"
                className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {data.other_kelas_with_tp.map((o) => (
                  <option key={o.kelas} value={o.kelas}>
                    Kelas {o.kelas} ({o.count} TP)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={copyingTp || !copySourceKelas}
                onClick={() => void handleCopyTpFromKelas()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Copy className="w-3.5 h-3.5 text-teal-700" />
                <span>{copyingTp ? 'Menyalin...' : 'Salin TP'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="p-4 sm:px-5 space-y-3">
          {canEdit && (
            <div className="space-y-1.5">
              <form onSubmit={handleAddTp} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={400}
                  value={newTpText}
                  onChange={(e) => setNewTpText(e.target.value)}
                  placeholder="Awali kata kerja aktif, mis. mengidentifikasi sejarah perumusan Pancasila..."
                  className={`flex-1 min-h-[40px] px-3.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 ${
                    newTpValidation && !newTpValidation.valid
                      ? 'border-amber-400 bg-amber-50/30 focus:ring-amber-500'
                      : 'border-slate-200 focus:ring-teal-600'
                  }`}
                />
                <button
                  type="submit"
                  disabled={
                    addingTp ||
                    !newTpText.trim() ||
                    Boolean(newTpValidation && !newTpValidation.valid)
                  }
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  {addingTp ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Tambah TP</span>
                </button>
              </form>
              {newTpValidation && !newTpValidation.valid && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] sm:text-xs text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="flex-1 min-w-[200px]">{newTpValidation.reason}</span>
                  {newTpValidation.suggested && (
                    <button
                      type="button"
                      onClick={() => setNewTpText(newTpValidation.suggested!)}
                      className="px-2.5 py-1 rounded-lg bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Pakai saran
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tpList.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-500">
              Belum ada Tujuan Pembelajaran untuk {data.mapel.nama} di Kelas {kelas}. Tambahkan TP di atas atau ketik deskripsi capaian secara langsung pada tabel siswa.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              {canEdit && (
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allTpSelected}
                      onChange={handleToggleSelectAllTp}
                      aria-label="Pilih semua TP"
                      className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                    />
                    <span>
                      {validSelectedTpIds.length > 0
                        ? `${validSelectedTpIds.length} TP dipilih`
                        : `Pilih semua (${tpList.length} TP)`}
                    </span>
                  </label>
                  {validSelectedTpIds.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTpIds([])}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium cursor-pointer"
                      >
                        Batal Pilih
                      </button>
                      <button
                        type="button"
                        disabled={batchDeletingTp}
                        onClick={() => setConfirmDeleteSelectedTpOpen(true)}
                        className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {batchDeletingTp ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Hapus Terpilih ({validSelectedTpIds.length})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="divide-y divide-slate-100">
              {tpList.map((tp, idx) => {
                const isEditing = editingTpId === tp.id;
                const isSelected = validSelectedTpIds.includes(tp.id);
                const canDrag = canEdit && !isEditing && tpList.length > 1 && !reorderingTp;
                const isDragTarget = dragOverTpId === tp.id && dragTpId !== tp.id;
                return (
                  <div
                    key={tp.id}
                    draggable={canDrag}
                    onDragStart={() => setDragTpId(tp.id)}
                    onDragOver={(e) => {
                      if (!canDrag || !dragTpId) return;
                      e.preventDefault();
                      if (dragOverTpId !== tp.id) setDragOverTpId(tp.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTpId === tp.id) setDragOverTpId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropTp(tp.id);
                    }}
                    onDragEnd={() => {
                      setDragTpId(null);
                      setDragOverTpId(null);
                    }}
                    className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                      dragTpId === tp.id
                        ? 'opacity-50 bg-slate-50'
                        : isDragTarget
                          ? 'bg-teal-50/70 ring-1 ring-inset ring-teal-500'
                          : isSelected
                            ? 'bg-red-50/40'
                            : 'bg-white'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={400}
                            value={editingTpText}
                            onChange={(e) => setEditingTpText(e.target.value)}
                            className={`flex-1 min-h-[36px] px-3 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 ${
                              editTpValidation && !editTpValidation.valid
                                ? 'border-amber-400 bg-amber-50/30 focus:ring-amber-500'
                                : 'border-teal-500 focus:ring-teal-500'
                            }`}
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={
                                savingTpEdit ||
                                !editingTpText.trim() ||
                                Boolean(editTpValidation && !editTpValidation.valid)
                              }
                              onClick={() => void handleSaveTpEdit(tp.id)}
                              className="min-h-[34px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTpId(null);
                                setEditingTpText('');
                              }}
                              className="min-h-[34px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                        {editTpValidation && !editTpValidation.valid && (
                          <div className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span className="flex-1 min-w-[180px]">{editTpValidation.reason}</span>
                            {editTpValidation.suggested && (
                              <button
                                type="button"
                                onClick={() => setEditingTpText(editTpValidation.suggested!)}
                                className="px-2 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Pakai saran
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed min-w-0">
                          {canEdit && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectTp(tp.id)}
                              aria-label={`Pilih TP ${idx + 1}`}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 shrink-0 cursor-pointer"
                            />
                          )}
                          {canEdit && tpList.length > 1 && (
                            <span
                              title="Seret untuk mengurutkan"
                              className="mt-0.5 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-teal-800 mr-2 tabular-nums">
                              TP {idx + 1}.
                            </span>
                            <span>{tp.deskripsi}</span>
                          </div>
                        </div>
                        {canEdit && (
                          <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                            {tpList.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0 || reorderingTp}
                                  onClick={() => handleMoveTp(idx, -1)}
                                  aria-label={`Naikkan TP ${idx + 1}`}
                                  title="Geser ke atas"
                                  className="min-h-[34px] min-w-[32px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-teal-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === tpList.length - 1 || reorderingTp}
                                  onClick={() => handleMoveTp(idx, 1)}
                                  aria-label={`Turunkan TP ${idx + 1}`}
                                  title="Geser ke bawah"
                                  className="min-h-[34px] min-w-[32px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-teal-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTpId(tp.id);
                                setEditingTpText(tp.deskripsi);
                              }}
                              aria-label={`Edit TP ${idx + 1}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingTpId === tp.id}
                              onClick={() => void handleDeleteTp(tp.id)}
                              aria-label={`Hapus TP ${idx + 1}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                            >
                              {deletingTpId === tp.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* BAGIAN 2: CAPAIAN KOMPETENSI PER SISWA */}
      <section className="bg-white border border-slate-200 rounded-2xl">
        <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md rounded-t-2xl px-4 sm:px-5 py-3.5 border-b border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Capaian Kompetensi per Siswa
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Terisi {filledCount}/{students.length} siswa
                {eydStats.issueSet.size > 0 && (
                  <>
                    {' · '}
                    <span className="font-medium text-amber-700">
                      {eydStats.issueSet.size} perlu cek EYD
                    </span>
                  </>
                )}
                {clearedChangeCount > 0 && (
                  <>
                    {' · '}
                    <span className="font-medium text-amber-700">
                      {clearedChangeCount} dikosongkan (simpan untuk menghapus)
                    </span>
                  </>
                )}
              </p>
            </div>

            {canEdit && (
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
                {templateMassalAktif && tpList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkApplyTemplateToEmpty}
                    className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-teal-700" />
                    <span>Susun Otomatis</span>
                  </button>
                )}

                {eydStats.fixableList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBatchFixEyd}
                    className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>Rapikan EYD ({eydStats.fixableList.length})</span>
                  </button>
                )}

                {filledOrSelectedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAllOpen(true)}
                    className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-red-300 hover:bg-red-50 text-slate-700 hover:text-red-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Sekelas</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={savingCapaian || changedCapaianRows.length === 0}
                  onClick={() => void handleSaveCapaian()}
                  className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {savingCapaian ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {savingCapaian
                      ? 'Menyimpan...'
                      : changedCapaianRows.length > 0
                        ? `Simpan (${changedCapaianRows.length} Siswa)*`
                        : 'Simpan Capaian'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau NISN siswa..."
                className="w-full min-h-[40px] sm:min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  {id: 'semua', label: `Semua (${students.length})`},
                  {id: 'kosong', label: `Kosong (${Math.max(0, students.length - filledCount)})`},
                  {id: 'eyd', label: `Cek EYD (${eydStats.issueSet.size})`},
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`min-h-[34px] sm:min-h-[32px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold text-center whitespace-nowrap cursor-pointer transition-colors ${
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

        {filteredStudents.length === 0 ? (
          <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
            Tidak ada siswa yang sesuai dengan filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredStudents.map((s, idx) => {
              const row = drafts[s.siswa_id] || {
                siswa_id: s.siswa_id,
                tp_tercapai_ids: [],
                tp_bimbingan_ids: [],
                deskripsi_capaian: '',
              };

              return (
                <div
                  key={s.siswa_id}
                  className={`p-4 sm:px-5 space-y-3 ${s.remidi ? 'bg-red-50/25' : 'bg-white'}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-sm text-slate-900">{s.nama}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        {s.nisn && <span className="font-mono">NISN {s.nisn}</span>}
                        {s.nisn && <span aria-hidden="true">·</span>}
                        <span>
                          Nilai Akhir:{' '}
                          <strong
                            className={`font-mono ${
                              s.remidi
                                ? 'text-red-700'
                                : s.nilai_akhir !== null
                                  ? 'text-slate-900'
                                  : 'text-slate-400'
                            }`}
                          >
                            {s.nilai_akhir !== null ? s.nilai_akhir : '—'}
                          </strong>
                        </span>
                        {s.nilai_akhir !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                s.remidi
                                  ? 'font-semibold text-red-700'
                                  : 'font-medium text-emerald-700'
                              }
                            >
                              {s.remidi ? 'Remidi' : 'Tuntas'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {canEdit &&
                      (tpList.length > 0 ||
                        row.deskripsi_capaian.length > 0 ||
                        row.tp_tercapai_ids.length > 0 ||
                        row.tp_bimbingan_ids.length > 0) && (
                        <div className="self-start sm:self-center flex items-center gap-1.5 shrink-0">
                          {tpList.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRegenerateSingleRow(s.siswa_id)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-teal-700" />
                              <span>Susun Kalimat</span>
                            </button>
                          )}
                          {(row.deskripsi_capaian.length > 0 ||
                            row.tp_tercapai_ids.length > 0 ||
                            row.tp_bimbingan_ids.length > 0) && (
                            <button
                              type="button"
                              onClick={() => handleResetDeskripsiRow(s.siswa_id)}
                              title="Kosongkan deskripsi & pilihan TP siswa ini"
                              aria-label={`Reset deskripsi ${s.nama}`}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-xs font-medium text-slate-600 hover:text-red-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      )}
                  </div>

                  {/* TP Per-Student Selection Grid */}
                  {tpList.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {tpList.map((tp, tpIdx) => {
                        const isBaik = row.tp_tercapai_ids.includes(tp.id);
                        const isBimbingan = row.tp_bimbingan_ids.includes(tp.id);
                        return (
                          <div
                            key={tp.id}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="text-xs text-slate-700 min-w-0 leading-relaxed sm:leading-snug">
                              <span className="font-mono font-semibold text-slate-500 mr-1.5 tabular-nums">
                                TP {tpIdx + 1}:
                              </span>
                              <span className="sm:line-clamp-2" title={tp.deskripsi}>
                                {tp.deskripsi}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  handleToggleTpForStudent(s.siswa_id, tp.id, 'tercapai')
                                }
                                className={`min-h-[36px] sm:min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                                  isBaik
                                    ? 'bg-emerald-700 border-emerald-700 text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-800'
                                }`}
                              >
                                Baik
                              </button>
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  handleToggleTpForStudent(s.siswa_id, tp.id, 'bimbingan')
                                }
                                className={`min-h-[36px] sm:min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                                  isBimbingan
                                    ? 'bg-amber-600 border-amber-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:border-amber-400 hover:text-amber-800'
                                }`}
                              >
                                Bimbingan
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Final Narrative Textarea */}
                  <div>
                    <label
                      htmlFor={`capaian-desc-${s.siswa_id}`}
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Deskripsi Capaian
                    </label>
                    <textarea
                      id={`capaian-desc-${s.siswa_id}`}
                      rows={3}
                      disabled={!canEdit}
                      value={row.deskripsi_capaian}
                      onChange={(e) => handleManualDeskripsiChange(s.siswa_id, e.target.value)}
                      onBlur={() =>
                        setBlurredRows((prev) => ({...prev, [s.siswa_id]: true}))
                      }
                      placeholder="Isi deskripsi capaian (mis. Murid menunjukkan penguasaan yang baik dalam ...)"
                      className={`w-full min-h-[82px] px-3 py-2 rounded-xl border text-xs sm:text-sm text-slate-800 leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-100 ${
                        canEdit && row.deskripsi_capaian.trim().length === 0
                          ? 'border-amber-300 bg-amber-50/20'
                          : 'border-slate-200'
                      }`}
                    />
                    {canEdit &&
                      row.deskripsi_capaian.trim().length === 0 &&
                      Boolean(savedCapaianBySiswa.get(s.siswa_id)?.deskripsi_capaian?.trim()) && (
                        <p className="mt-1 text-[11px] text-amber-800">
                          Deskripsi dikosongkan. Klik Simpan untuk menghapus di server, atau Urungkan untuk mengembalikan.
                        </p>
                      )}
                    <EydHint
                      value={row.deskripsi_capaian}
                      config={data?.pengaturan?.eyd_config}
                      disabled={!canEdit}
                      forceCheck={saveAttempted || Boolean(blurredRows[s.siswa_id])}
                      onApplyFix={(fixed) => handleApplyEydFixRow(s.siswa_id, fixed)}
                      undoValue={undoSnapshots[s.siswa_id]?.draft.deskripsi_capaian ?? null}
                      undoLabel={undoSnapshots[s.siswa_id]?.label}
                      onUndo={() => handleUndoRow(s.siswa_id)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {canEdit && filteredStudents.length > 0 && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-end gap-2">
            {clearedChangeCount > 0 && (
              <span className="text-[11px] text-amber-700 sm:mr-auto">
                {clearedChangeCount} deskripsi dikosongkan dan akan dihapus di server saat disimpan.
              </span>
            )}
            <button
              type="button"
              disabled={savingCapaian || changedCapaianRows.length === 0}
              onClick={() => void handleSaveCapaian()}
              className="w-full sm:w-auto min-h-[42px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savingCapaian ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {savingCapaian
                  ? 'Menyimpan...'
                  : changedCapaianRows.length > 0
                    ? `Simpan Perubahan (${changedCapaianRows.length} Siswa)*`
                    : 'Simpan Capaian Kompetensi'}
              </span>
            </button>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmResetAllOpen}
        title="Reset Deskripsi Sekelas?"
        message={`Deskripsi capaian dan pilihan TP untuk ${filledOrSelectedCount} siswa di Kelas ${kelas} (${data.mapel.nama}) akan dikosongkan. Perubahan baru tersimpan di server setelah Anda menekan tombol Simpan, dan Anda tetap bisa mengurungkan per baris.`}
        confirmLabel="Kosongkan Sekelas"
        cancelLabel="Batal"
        tone="danger"
        onConfirm={handleResetAllClass}
        onCancel={() => setConfirmResetAllOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteSelectedTpOpen}
        title={`Hapus ${validSelectedTpIds.length} TP Terpilih?`}
        message="TP yang belum dipakai pada capaian siswa akan dihapus permanen. TP yang sudah dipakai akan diarsipkan secara aman agar riwayat siswa tetap utuh."
        confirmLabel={`Hapus ${validSelectedTpIds.length} TP`}
        cancelLabel="Batal"
        tone="danger"
        onConfirm={() => void handleBatchDeleteSelectedTp()}
        onCancel={() => setConfirmDeleteSelectedTpOpen(false)}
      />
    </div>
  );
}
