import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Loader2,
  Search,
  Users,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {apiFetch} from '../lib/api';
import type {KelengkapanTpDetailResponse} from '../types';
import {useToast} from './ToastProvider';

interface Props {
  open: boolean;
  kelas: string;
  mapelId: string;
  mapelNama: string;
  guruNames: string[];
  onClose: () => void;
}

export function TpDetailModal({open, kelas, mapelId, mapelNama, guruNames, onClose}: Props) {
  const toast = useToast();
  const [data, setData] = useState<KelengkapanTpDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [studentTab, setStudentTab] = useState<'kosong' | 'terisi'>('kosong');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !kelas || !mapelId) return;
    let active = true;
    setLoading(true);
    setError('');
    setData(null);
    setStudentTab('kosong');
    setSearch('');

    apiFetch<KelengkapanTpDetailResponse>(
      `/api/kelengkapan/tp-detail?kelas=${encodeURIComponent(kelas)}&mapelId=${encodeURIComponent(mapelId)}`
    )
      .then((res) => {
        if (!active) return;
        setData(res);
        if (res.kosong_students.length === 0 && res.terisi_students.length > 0) {
          setStudentTab('terisi');
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat detail TP dan siswa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, kelas, mapelId]);

  const activeStudents = useMemo(() => {
    if (!data) return [];
    const list = studentTab === 'kosong' ? data.kosong_students : data.terisi_students;
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.nama.toLowerCase().includes(q) || s.nisn.toLowerCase().includes(q)
    );
  }, [data, studentTab, search]);

  if (!open) return null;

  const handleCopyKosongNames = async () => {
    if (!data || data.kosong_students.length === 0) return;
    const text =
      `Siswa belum memiliki deskripsi Capaian TP (${mapelNama} - Kelas ${kelas}):\n` +
      data.kosong_students.map((s, idx) => `${idx + 1}. ${s.nama}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${data.kosong_students.length} nama siswa disalin ke clipboard.`);
    } catch {
      toast.error('Tidak dapat menyalin otomatis. Silakan salin manual.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail TP dan Capaian ${mapelNama} Kelas ${kelas}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-teal-700">
              Intip TP &amp; Capaian · Kelas {kelas}
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
              {mapelNama}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
              {guruNames.length > 0
                ? `Pengampu: ${guruNames.join(', ')}`
                : 'Belum ada guru pengampu'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail TP"
            className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
              <span>Memuat daftar TP dan siswa...</span>
            </div>
          ) : error ? (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
              {error}
            </div>
          ) : data ? (
            <>
              {data.migration_required && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Tabel TP &amp; Capaian Kompetensi belum dimigrasikan di Supabase.
                  </span>
                </div>
              )}

              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                    TP Aktif
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-base sm:text-lg font-bold tabular-nums ${
                      data.tp_list.length > 0 ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    {data.tp_list.length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                    Sudah Terisi
                  </div>
                  <div className="mt-0.5 font-mono text-base sm:text-lg font-bold tabular-nums text-emerald-700">
                    {data.terisi_count}/{data.total_siswa}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                    Masih Kosong
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-base sm:text-lg font-bold tabular-nums ${
                      data.kosong_students.length > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {data.kosong_students.length}
                  </div>
                </div>
              </div>

              {/* Section 1: Active TP List */}
              <section className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                  <span>Daftar Tujuan Pembelajaran ({data.tp_list.length} TP)</span>
                </div>
                {data.tp_list.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-rose-800">
                    Guru pengampu belum membuat Tujuan Pembelajaran untuk mapel ini di Kelas{' '}
                    {kelas}.
                  </div>
                ) : (
                  <ol className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {data.tp_list.map((tp, idx) => (
                      <li
                        key={tp.id}
                        className="px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed flex items-start gap-2"
                      >
                        <span className="font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                          TP {idx + 1}.
                        </span>
                        <span>{tp.deskripsi}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {/* Section 2: Student Status List */}
              <section className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Users className="w-3.5 h-3.5 text-teal-700" />
                    <span>Daftar Siswa</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setStudentTab('kosong')}
                        className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          studentTab === 'kosong'
                            ? 'bg-white text-amber-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Kosong ({data.kosong_students.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentTab('terisi')}
                        className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          studentTab === 'terisi'
                            ? 'bg-white text-emerald-800 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Terisi ({data.terisi_students.length})
                      </button>
                    </div>

                    {studentTab === 'kosong' && data.kosong_students.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyKosongNames()}
                        className="min-h-[34px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-teal-700" />
                        <span>Salin Nama</span>
                      </button>
                    )}
                  </div>
                </div>

                {(studentTab === 'kosong'
                  ? data.kosong_students.length
                  : data.terisi_students.length) > 5 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama atau NISN siswa..."
                      className="w-full min-h-[36px] pl-8 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                )}

                {activeStudents.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 text-center text-xs text-slate-600 flex items-center justify-center gap-1.5">
                    {studentTab === 'kosong' && data.kosong_students.length === 0 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="font-medium text-emerald-800">
                          Semua siswa sudah memiliki deskripsi Capaian TP.
                        </span>
                      </>
                    ) : (
                      <span>Tidak ada siswa yang sesuai.</span>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {activeStudents.map((s, idx) => (
                      <div
                        key={s.siswa_id}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-slate-400 tabular-nums w-6 shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="font-medium text-slate-900 truncate">{s.nama}</span>
                        </div>
                        {s.nisn && (
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                            {s.nisn}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 sm:px-6 border-t border-slate-200 flex items-center justify-end bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
