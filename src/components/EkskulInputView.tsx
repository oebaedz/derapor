import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Lock,
  Save,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {apiFetch, apiFetchCached, getApiCache} from '../lib/api';
import {readNavViewState, writeViewState} from '../lib/viewStateCache';
import type {EkskulSheetResponse} from '../types';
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

  const rows = data?.rows || [];
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.kelas.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (const r of rows) {
      const d = drafts[r.siswa_id];
      if (d && d.predikat.trim().length > 0) count++;
    }
    return count;
  }, [rows, drafts]);

  const updateRowDraft = (siswaId: string, patch: Partial<DraftRow>) => {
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
    if (changedRows.length === 0) {
      setDirty(false);
      toast.info('Tidak ada perubahan nilai ekstrakurikuler untuk disimpan.');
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
          rows: changedRows,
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
      setDirty(false);
      toast.success(`Nilai ekstrakurikuler untuk ${res.saved} siswa berhasil disimpan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan nilai ekstrakurikuler.');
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
          {error || 'Data ekstrakurikuler tidak tersedia.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              {data.pembina_names.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Pembina: {data.pembina_names.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
            {data.can_edit && data.pengaturan.template_massal_aktif && rows.length > 0 && (
              <button
                type="button"
                onClick={handleFillSampleKeterangan}
                className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-teal-700" />
                <span>Isi Keterangan Kosong</span>
              </button>
            )}

            {data.can_edit && rows.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Menyimpan...'
                    : hasChanges
                      ? `Simpan Perubahan (${changedRows.length} Siswa)*`
                      : 'Simpan Nilai Ekskul'}
                </span>
              </button>
            )}
          </div>
        </div>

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
          <p className="text-[11px] sm:text-xs text-slate-600">
            Pilih <strong>Predikat</strong> dan isi <strong>Keterangan</strong> partisipasi siswa untuk langsung tampil di Rapor.
          </p>
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa / kelas..."
              className="w-full sm:w-52 min-h-[36px] pl-8 pr-3 rounded-xl border border-slate-300 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            Belum ada siswa peserta untuk ekstrakurikuler <strong>{data.ekskul_nama}</strong>. Minta Admin mengimpor daftar anggota di menu Admin &rarr; Ekstrakurikuler.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            Tidak ada siswa yang cocok dengan pencarian.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredRows.map((r, idx) => {
                const d = drafts[r.siswa_id] || {
                  siswa_id: r.siswa_id,
                  predikat: '',
                  keterangan: '',
                };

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
                      <label className="block text-[10px] font-medium text-slate-600 mb-1">
                        Keterangan
                      </label>
                      <input
                        type="text"
                        disabled={!data.can_edit}
                        value={d.keterangan}
                        onChange={(e) =>
                          updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                        }
                        placeholder={`Catatan keaktifan ${data.ekskul_nama}...`}
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-12 text-center">No</th>
                    <th className="py-2.5 px-3 min-w-[210px]">Siswa &amp; Kelas Asal</th>
                    <th className="py-2.5 px-3 w-52">Predikat</th>
                    <th className="py-2.5 px-3 min-w-[320px]">Keterangan Partisipasi</th>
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
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            disabled={!data.can_edit}
                            value={d.keterangan}
                            onChange={(e) =>
                              updateRowDraft(r.siswa_id, {keterangan: e.target.value})
                            }
                            placeholder={`Catatan keaktifan ${data.ekskul_nama}...`}
                            className="w-full min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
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
