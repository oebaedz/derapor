import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  GripVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {apiFetch, apiFetchCached} from '../lib/api';
import {readViewState, writeViewState} from '../lib/viewStateCache';
import type {
  EkskulItem,
  KelasItem,
  PembinaEkskulMapping,
  PengaturanData,
  ProfilePublic,
  SiswaIdentitas,
} from '../types';
import {AdminImportPanel} from './AdminImportPanel';
import {useToast} from './ToastProvider';

interface Props {
  pengaturan: PengaturanData;
  readOnly?: boolean;
  activeKelasList: KelasItem[];
  allSiswa: SiswaIdentitas[];
  profiles: ProfilePublic[];
  onDataChanged?: () => void;
}

type EkskulSubMode = 'master' | 'pembina' | 'anggota' | 'impor';

interface EkskulAnggotaRow {
  siswa_id: string;
  nama: string;
  kelas: string;
  nisn: string;
  ekskul_id: string;
  ekskul_nama: string;
  predikat: string;
  keterangan: string;
}

export function AdminEkskulPanel({
  pengaturan,
  readOnly = false,
  activeKelasList,
  allSiswa,
  profiles,
  onDataChanged,
}: Props) {
  const toast = useToast();
  const savedUi = readViewState<{
    mode: EkskulSubMode;
    filterEkskulId: string;
    filterKelas: string;
    searchMember: string;
  }>('admin_ekskul', {
    mode: 'master',
    filterEkskulId: '',
    filterKelas: '',
    searchMember: '',
  });

  const [mode, setMode] = useState<EkskulSubMode>(savedUi.mode);
  const [filterEkskulId, setFilterEkskulId] = useState(savedUi.filterEkskulId);
  const [filterKelas, setFilterKelas] = useState(savedUi.filterKelas);
  const [searchMember, setSearchMember] = useState(savedUi.searchMember);

  useEffect(() => {
    writeViewState('admin_ekskul', {mode, filterEkskulId, filterKelas, searchMember});
  }, [mode, filterEkskulId, filterKelas, searchMember]);

  // Master Ekskul state
  const [ekskulList, setEkskulList] = useState<EkskulItem[]>([]);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [newNama, setNewNama] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNama, setEditNama] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Pembina Ekskul state
  const [pembinaMappings, setPembinaMappings] = useState<PembinaEkskulMapping[]>([]);
  const [pembinaMigrationRequired, setPembinaMigrationRequired] = useState(false);
  const [loadingPembina, setLoadingPembina] = useState(true);
  const [selectedPembinaId, setSelectedPembinaId] = useState('');
  const [selectedEkskulId, setSelectedEkskulId] = useState('');
  const [savingPembina, setSavingPembina] = useState(false);
  const [deletingPembinaId, setDeletingPembinaId] = useState<string | null>(null);

  // Anggota Ekskul state
  const [members, setMembers] = useState<EkskulAnggotaRow[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [removingMemberKey, setRemovingMemberKey] = useState<string | null>(null);

  const loadMasterEkskul = useCallback(
    async (force = true) => {
      try {
        const res = await apiFetchCached<{
          ekskul: EkskulItem[];
          migration_required?: boolean;
        }>('/api/admin/ekskul', {
          force,
          onRevalidated: (fresh) => {
            setEkskulList(fresh.ekskul);
            setMigrationRequired(Boolean(fresh.migration_required));
          },
        });
        setEkskulList(res.ekskul);
        setMigrationRequired(Boolean(res.migration_required));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar ekstrakurikuler.');
      } finally {
        setLoadingMaster(false);
      }
    },
    [toast]
  );

  const loadPembinaEkskul = useCallback(
    async (force = true) => {
      try {
        const res = await apiFetchCached<{
          mappings: PembinaEkskulMapping[];
          migration_required?: boolean;
        }>('/api/admin/pembina-ekskul', {
          force,
          onRevalidated: (fresh) => {
            setPembinaMappings(fresh.mappings);
            setPembinaMigrationRequired(Boolean(fresh.migration_required));
          },
        });
        setPembinaMappings(res.mappings);
        setPembinaMigrationRequired(Boolean(res.migration_required));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal memuat pemetaan Pembina Ekskul.');
      } finally {
        setLoadingPembina(false);
      }
    },
    [toast]
  );

  const loadAnggotaEkskul = useCallback(
    async (ekId: string, kelasVal: string) => {
      setLoadingMembers(true);
      try {
        const q = new URLSearchParams();
        if (ekId) q.set('ekskulId', ekId);
        if (kelasVal) q.set('kelas', kelasVal);
        const qs = q.toString();
        const res = await apiFetch<{
          ekskul: EkskulItem[];
          members: EkskulAnggotaRow[];
          migration_required?: boolean;
        }>(`/api/admin/ekskul-anggota${qs ? `?${qs}` : ''}`);
        setMembers(res.members);
        if (res.migration_required) setMigrationRequired(true);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar anggota ekstrakurikuler.');
      } finally {
        setLoadingMembers(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadMasterEkskul(false);
    void loadPembinaEkskul(false);
  }, [loadMasterEkskul, loadPembinaEkskul]);

  useEffect(() => {
    if (mode === 'anggota') {
      void loadAnggotaEkskul(filterEkskulId, filterKelas);
    }
  }, [mode, filterEkskulId, filterKelas, loadAnggotaEkskul]);

  const activeEkskul = useMemo(
    () =>
      ekskulList
        .filter((e) => e.aktif)
        .sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama)),
    [ekskulList]
  );

  const archivedEkskul = useMemo(
    () => ekskulList.filter((e) => !e.aktif),
    [ekskulList]
  );

  const eligiblePembina = useMemo(
    () => profiles.filter((p) => p.aktif).sort((a, b) => a.nama.localeCompare(b.nama)),
    [profiles]
  );

  const filteredMembers = useMemo(() => {
    const q = searchMember.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.nama.toLowerCase().includes(q) ||
        m.nisn.toLowerCase().includes(q) ||
        m.ekskul_nama.toLowerCase().includes(q) ||
        m.kelas.toLowerCase().includes(q)
    );
  }, [members, searchMember]);

  const handleAddEkskul = async (e: FormEvent) => {
    e.preventDefault();
    if (readOnly || !newNama.trim()) return;
    try {
      await apiFetch('/api/admin/ekskul', {
        method: 'POST',
        body: JSON.stringify({
          nama: newNama.trim(),
          urutan: activeEkskul.length + 1,
        }),
      });
      setNewNama('');
      await loadMasterEkskul(true);
      onDataChanged?.();
      toast.success(`Ekstrakurikuler "${newNama.trim()}" berhasil disimpan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambah ekstrakurikuler.');
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (readOnly || !editNama.trim()) return;
    try {
      await apiFetch(`/api/admin/ekskul/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({nama: editNama.trim()}),
      });
      setEditingId(null);
      await loadMasterEkskul(true);
      await loadPembinaEkskul(true);
      onDataChanged?.();
      toast.success('Nama ekstrakurikuler berhasil diperbarui.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui ekstrakurikuler.');
    }
  };

  const commitReorder = async (nextActive: EkskulItem[]) => {
    if (readOnly || nextActive.length < 2) return;
    const prevList = ekskulList;
    const orderById = new Map(nextActive.map((item, idx) => [item.id, idx + 1]));
    setEkskulList(
      ekskulList
        .map((item) => (orderById.has(item.id) ? {...item, urutan: orderById.get(item.id)!} : item))
        .sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama))
    );
    setReordering(true);
    try {
      await apiFetch('/api/admin/ekskul/reorder', {
        method: 'POST',
        body: JSON.stringify({ordered_ids: nextActive.map((item) => item.id)}),
      });
      onDataChanged?.();
    } catch (err) {
      setEkskulList(prevList);
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah urutan ekstrakurikuler.');
    } finally {
      setReordering(false);
    }
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeEkskul.length || reordering) return;
    const next = [...activeEkskul];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    void commitReorder(next);
  };

  const handleDrop = (targetId: string) => {
    const sourceId = dragId;
    setDragId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId || reordering) return;
    const fromIdx = activeEkskul.findIndex((item) => item.id === sourceId);
    const toIdx = activeEkskul.findIndex((item) => item.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...activeEkskul];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void commitReorder(next);
  };

  const handleDeleteEkskul = async (id: string, nama: string) => {
    if (readOnly) return;
    try {
      await apiFetch(`/api/admin/ekskul/${id}`, {method: 'DELETE'});
      setConfirmDeleteId(null);
      await loadMasterEkskul(true);
      await loadPembinaEkskul(true);
      onDataChanged?.();
      toast.info(`Ekstrakurikuler "${nama}" dihapus/diarsipkan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus ekstrakurikuler.');
    }
  };

  const handleRestoreEkskul = async (id: string, nama: string) => {
    if (readOnly) return;
    try {
      await apiFetch(`/api/admin/ekskul/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({aktif: true}),
      });
      await loadMasterEkskul(true);
      onDataChanged?.();
      toast.success(`Ekstrakurikuler "${nama}" dipulihkan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memulihkan ekstrakurikuler.');
    }
  };

  const handleAssignPembina = async (e: FormEvent) => {
    e.preventDefault();
    if (readOnly || !selectedPembinaId || !selectedEkskulId) return;
    setSavingPembina(true);
    try {
      await apiFetch('/api/admin/pembina-ekskul', {
        method: 'POST',
        body: JSON.stringify({
          pembina_id: selectedPembinaId,
          ekskul_id: selectedEkskulId,
        }),
      });
      await loadPembinaEkskul(true);
      onDataChanged?.();
      toast.success('Pembina Ekstrakurikuler berhasil ditetapkan.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menetapkan Pembina Ekskul.');
    } finally {
      setSavingPembina(false);
    }
  };

  const handleRemovePembina = async (mapping: PembinaEkskulMapping) => {
    if (readOnly) return;
    setDeletingPembinaId(mapping.id);
    try {
      await apiFetch(`/api/admin/pembina-ekskul/${encodeURIComponent(mapping.id)}`, {
        method: 'DELETE',
      });
      await loadPembinaEkskul(true);
      onDataChanged?.();
      toast.info(`${mapping.pembina_nama} dihapus dari Pembina ${mapping.ekskul_nama}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus pemetaan Pembina.');
    } finally {
      setDeletingPembinaId(null);
    }
  };

  const handleRemoveMember = async (row: EkskulAnggotaRow) => {
    if (readOnly) return;
    const key = `${row.siswa_id}|${row.ekskul_id}`;
    setRemovingMemberKey(key);
    try {
      await apiFetch('/api/admin/ekskul-anggota', {
        method: 'DELETE',
        body: JSON.stringify({siswa_id: row.siswa_id, ekskul_id: row.ekskul_id}),
      });
      setMembers((prev) =>
        prev.filter((m) => !(m.siswa_id === row.siswa_id && m.ekskul_id === row.ekskul_id))
      );
      onDataChanged?.();
      toast.info(`${row.nama} dikeluarkan dari ekstrakurikuler ${row.ekskul_nama}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengeluarkan anggota ekskul.');
    } finally {
      setRemovingMemberKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex overflow-x-auto sm:inline-flex sm:flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl max-w-full">
        {(
          [
            {id: 'master', label: `Master Ekskul (${activeEkskul.length})`},
            {id: 'pembina', label: `Pembina Ekskul (${pembinaMappings.length})`},
            {id: 'anggota', label: 'Daftar Anggota'},
            ...(!readOnly
              ? ([{id: 'impor', label: 'Impor Anggota (TSV)'}] as Array<{
                  id: EkskulSubMode;
                  label: string;
                }>)
              : []),
          ] as Array<{id: EkskulSubMode; label: string}>
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`min-h-[34px] px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === m.id
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {(migrationRequired || pembinaMigrationRequired) && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Migrasi tabel Ekstrakurikuler &amp; Pembina diperlukan:</span>{' '}
            Jalankan <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/20261218_ekskul_pembina.sql</code>{' '}
            di Supabase SQL Editor agar master ekstrakurikuler dan pemetaan pembina tersimpan penuh.
          </div>
        </div>
      )}

      {mode === 'pembina' ? (
        <div className="space-y-4 max-w-4xl">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <Users className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-sm sm:text-lg font-bold text-slate-900">
                  Pemetaan Pembina Ekstrakurikuler
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Tetapkan akun Guru, Panitia, atau Admin sebagai Pembina per ekstrakurikuler. Pembina akan melihat kartu <strong>Ekstrakurikuler</strong> di menu <strong>Input Nilai</strong> untuk mengisi predikat dan keterangan siswa peserta. Data ekstrakurikuler pada menu Rapor Wali tampil hanya-baca.
                </p>
              </div>
            </div>

            {!readOnly && (
              activeEkskul.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  Belum ada ekstrakurikuler aktif. Tambahkan dulu di tab <strong>Master Ekskul</strong> atau melalui <strong>Impor Anggota (TSV)</strong>.
                </div>
              ) : (
                <form
                  onSubmit={handleAssignPembina}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Akun Pembina
                    </label>
                    <select
                      required
                      value={selectedPembinaId}
                      onChange={(e) => setSelectedPembinaId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                    >
                      <option value="">-- Pilih Pembina --</option>
                      {eligiblePembina.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nama} (
                          {p.role === 'admin' ? 'Admin' : p.role === 'panitia' ? 'Panitia' : 'Guru'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ekstrakurikuler
                    </label>
                    <select
                      required
                      value={selectedEkskulId}
                      onChange={(e) => setSelectedEkskulId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                    >
                      <option value="">-- Pilih Ekskul --</option>
                      {activeEkskul.map((ek) => (
                        <option key={ek.id} value={ek.id}>
                          {ek.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      disabled={savingPembina}
                      className="w-full min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{savingPembina ? 'Menyimpan...' : 'Tetapkan Pembina'}</span>
                    </button>
                  </div>
                </form>
              )
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                Daftar Pembina Aktif ({pembinaMappings.length})
              </h3>
            </div>

            {loadingPembina ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                Memuat daftar pembina...
              </div>
            ) : pembinaMappings.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                Belum ada Pembina ekstrakurikuler yang dipetakan.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pembinaMappings.map((m) => (
                  <div
                    key={m.id}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{m.pembina_nama}</div>
                      <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                        Ekskul: <span className="font-semibold text-teal-800">{m.ekskul_nama}</span>
                      </div>
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        disabled={deletingPembinaId === m.id}
                        onClick={() => void handleRemovePembina(m)}
                        aria-label={`Hapus pembina ${m.pembina_nama}`}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : mode === 'anggota' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                Daftar Anggota Ekstrakurikuler ({filteredMembers.length})
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Keanggotaan siswa dapat dikelola lewat Impor TSV maupun langsung oleh Pembina di menu Input Nilai. Admin dapat mengeluarkan anggota bila diperlukan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
              <div className="relative w-full sm:w-auto">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchMember}
                  onChange={(e) => setSearchMember(e.target.value)}
                  placeholder="Cari nama / NISN..."
                  className="w-full sm:w-48 min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm"
                />
              </div>

              <select
                value={filterEkskulId}
                onChange={(e) => setFilterEkskulId(e.target.value)}
                aria-label="Filter ekstrakurikuler"
                className="w-full sm:w-auto min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm bg-white font-medium"
              >
                <option value="">Semua Ekskul</option>
                {activeEkskul.map((ek) => (
                  <option key={ek.id} value={ek.id}>
                    {ek.nama}
                  </option>
                ))}
              </select>

              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
                aria-label="Filter kelas anggota"
                className="w-full sm:w-auto min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm bg-white font-medium"
              >
                <option value="">Semua Kelas</option>
                {activeKelasList.map((k) => (
                  <option key={k.id} value={k.nama}>
                    Kelas {k.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingMembers ? (
            <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
              Memuat daftar anggota ekstrakurikuler...
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
              Belum ada anggota ekstrakurikuler yang cocok. Gunakan tab <strong>Impor Anggota (TSV)</strong> untuk menambahkan siswa ke ekstrakurikuler.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-10 text-center">No</th>
                    <th className="py-2.5 px-3 min-w-[180px]">Siswa</th>
                    <th className="py-2.5 px-3 w-24">Kelas</th>
                    <th className="py-2.5 px-3 min-w-[150px]">Ekstrakurikuler</th>
                    <th className="py-2.5 px-3 w-36">Predikat</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Keterangan</th>
                    {!readOnly && <th className="py-2.5 px-3 w-24 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredMembers.map((m, idx) => {
                    const key = `${m.siswa_id}|${m.ekskul_id}`;
                    return (
                      <tr key={key} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{m.nama}</div>
                          {m.nisn && (
                            <div className="text-[11px] text-slate-500 font-mono">NISN {m.nisn}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-700">{m.kelas}</td>
                        <td className="py-2 px-3 font-semibold text-teal-800">{m.ekskul_nama}</td>
                        <td className="py-2 px-3">
                          {m.predikat ? (
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                              {m.predikat}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-xs">Belum dinilai</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-600">{m.keterangan || '—'}</td>
                        {!readOnly && (
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              disabled={removingMemberKey === key}
                              onClick={() => void handleRemoveMember(m)}
                              aria-label={`Keluarkan ${m.nama} dari ${m.ekskul_nama}`}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
          )}
        </div>
      ) : !readOnly && mode === 'impor' ? (
        <AdminImportPanel
          pengaturan={pengaturan}
          readOnly={readOnly}
          fixedKind="ekskul_anggota"
          existingSiswa={allSiswa}
          onImported={() => {
            void loadMasterEkskul(true);
            onDataChanged?.();
          }}
        />
      ) : (
        /* MASTER EKSKUL */
        <div className="space-y-4 max-w-3xl">
          {!readOnly && (
            <form
              onSubmit={handleAddEkskul}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-2.5"
            >
              <input
                type="text"
                required
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Nama ekstrakurikuler baru (mis. Pramuka, Futsal, Kaligrafi)..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Ekskul</span>
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                  Daftar Ekstrakurikuler Aktif
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                {activeEkskul.length} ekskul
              </span>
            </div>

            {loadingMaster ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                Memuat daftar ekstrakurikuler...
              </div>
            ) : activeEkskul.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-500">
                Belum ada ekstrakurikuler terdaftar. Tambahkan di atas atau lewat Impor Anggota (TSV).
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeEkskul.map((ek, idx) => {
                  const isEditing = editingId === ek.id;
                  const canDrag = !readOnly && !isEditing && activeEkskul.length > 1 && !reordering;
                  const isDragTarget = dragOverId === ek.id && dragId !== ek.id;
                  return (
                    <div
                      key={ek.id}
                      draggable={canDrag}
                      onDragStart={() => setDragId(ek.id)}
                      onDragOver={(e) => {
                        if (!canDrag || !dragId) return;
                        e.preventDefault();
                        if (dragOverId !== ek.id) setDragOverId(ek.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === ek.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDrop(ek.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setDragOverId(null);
                      }}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors ${
                        dragId === ek.id
                          ? 'opacity-50 bg-slate-50'
                          : isDragTarget
                            ? 'bg-teal-50/70 ring-1 ring-inset ring-teal-500'
                            : 'bg-white'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editNama}
                            onChange={(e) => setEditNama(e.target.value)}
                            className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-teal-600 text-xs sm:text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(ek.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[36px] min-w-[34px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
                            aria-label="Batal"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            {!readOnly && activeEkskul.length > 1 && (
                              <span
                                title="Seret untuk mengurutkan"
                                className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
                              >
                                <GripVertical className="w-4 h-4" />
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-slate-900 truncate">{ek.nama}</span>
                          </div>

                          {!readOnly && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              {activeEkskul.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={idx === 0 || reordering}
                                    onClick={() => handleMove(idx, -1)}
                                    aria-label={`Naikkan ${ek.nama}`}
                                    className="min-h-[32px] min-w-[28px] rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === activeEkskul.length - 1 || reordering}
                                    onClick={() => handleMove(idx, 1)}
                                    aria-label={`Turunkan ${ek.nama}`}
                                    className="min-h-[32px] min-w-[28px] rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setEditingId(ek.id);
                                  setEditNama(ek.nama);
                                }}
                                aria-label={`Edit ${ek.nama}`}
                                className="min-h-[32px] min-w-[30px] rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === ek.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteEkskul(ek.id, ek.nama)}
                                    className="min-h-[30px] px-2 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[30px] px-2 rounded-lg border border-slate-200 text-[11px] text-slate-600 cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(ek.id)}
                                  aria-label={`Hapus ${ek.nama}`}
                                  className="min-h-[32px] min-w-[30px] rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {archivedEkskul.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-amber-900">
                Arsip Ekstrakurikuler ({archivedEkskul.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {archivedEkskul.map((ek) => (
                  <div
                    key={ek.id}
                    className="flex items-center gap-2 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-amber-100"
                  >
                    <span className="line-through text-slate-500">{ek.nama}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void handleRestoreEkskul(ek.id, ek.nama)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:text-teal-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Pulihkan</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
