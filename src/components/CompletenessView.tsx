import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {apiFetchCached, getApiCache} from '../lib/api';
import {getExamShortCode} from '../lib/examLabel';
import {hasPermission} from '../lib/permissions';
import {readNavViewState, writeViewState} from '../lib/viewStateCache';
import type {CompletenessCell, CompletenessResponse, PengaturanData, SessionUser} from '../types';
import {TpDetailModal} from './TpDetailModal';
import {
  WaliWahaModal,
  type RekapImageTemplate,
  type WaliReminderScope,
  type WaliWahaModalMode,
} from './WaliWahaModal';

interface Props {
  user: SessionUser;
  pengaturan?: PengaturanData;
  navKey?: string;
  isPopRestore?: boolean;
  onOpenLegerKelas: (kelas: string) => void;
}

type CompletenessTab = 'nilai' | 'tp';
type TpFilterMode = 'semua' | 'belum';

function resolveInitialKelas(res: CompletenessResponse | undefined, kelasWali: string | null): string {
  if (!res || res.kelas_list.length === 0) return '';
  return kelasWali && res.kelas_list.some((k) => k.nama === kelasWali)
    ? kelasWali
    : res.kelas_list[0].nama;
}

function isTpRelevant(cell: CompletenessCell): boolean {
  return !cell.hanya_sas || (cell.tp_count ?? 0) > 0 || (cell.capaian_terisi ?? 0) > 0;
}

function isTpLengkap(cell: CompletenessCell): boolean {
  if (cell.total_siswa === 0) return true;
  return (cell.capaian_terisi ?? 0) >= cell.total_siswa;
}

function getTpSisa(cell: CompletenessCell): number {
  return Math.max(0, cell.total_siswa - (cell.capaian_terisi ?? 0));
}

export function CompletenessView({user, pengaturan, navKey, isPopRestore, onOpenLegerKelas}: Props) {
  const [data, setData] = useState<CompletenessResponse | null>(
    () => getApiCache<CompletenessResponse>('/api/kelengkapan') ?? null
  );
  const [selectedKelas, setSelectedKelas] = useState<string>(() => {
    const saved = readNavViewState(navKey, 'completeness', {selectedKelas: ''}).selectedKelas;
    return saved || resolveInitialKelas(getApiCache<CompletenessResponse>('/api/kelengkapan'), user.kelas_wali);
  });
  const [activeTab, setActiveTab] = useState<CompletenessTab>(() => {
    const saved = readNavViewState(navKey, 'completeness', {
      selectedKelas: '',
      activeTab: 'nilai' as CompletenessTab,
    }).activeTab;
    return saved === 'tp' ? 'tp' : 'nilai';
  });
  const [tpFilter, setTpFilter] = useState<TpFilterMode>('semua');
  const [loading, setLoading] = useState(() => !getApiCache('/api/kelengkapan'));
  const [error, setError] = useState('');
  const [wahaModalState, setWahaModalState] = useState<{
    mode: WaliWahaModalMode;
    imageTemplate: RekapImageTemplate;
    reminderScope: WaliReminderScope;
  } | null>(null);
  const [peekTarget, setPeekTarget] = useState<{
    kelas: string;
    mapelId: string;
    mapelNama: string;
    guruNames: string[];
  } | null>(null);

  useEffect(() => {
    if (isPopRestore && navKey) {
      const saved = readNavViewState(navKey, 'completeness', {
        selectedKelas: '',
        activeTab: 'nilai' as CompletenessTab,
      });
      if (saved.selectedKelas) setSelectedKelas(saved.selectedKelas);
      if (saved.activeTab === 'tp' || saved.activeTab === 'nilai') {
        setActiveTab(saved.activeTab);
      }
    }
  }, [isPopRestore, navKey]);

  useEffect(() => {
    if (selectedKelas) {
      writeViewState('completeness', {selectedKelas, activeTab}, navKey);
    }
  }, [selectedKelas, activeTab, navKey]);

  useEffect(() => {
    let active = true;
    const cached = getApiCache<CompletenessResponse>('/api/kelengkapan');
    if (cached) {
      setData(cached);
      setSelectedKelas((prev) => prev || resolveInitialKelas(cached, user.kelas_wali));
      setLoading(false);
    } else {
      setLoading(true);
    }
    apiFetchCached<CompletenessResponse>('/api/kelengkapan', {
      onRevalidated: (fresh) => {
        if (!active) return;
        setData(fresh);
        setSelectedKelas((prev) => prev || resolveInitialKelas(fresh, user.kelas_wali));
      },
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setSelectedKelas((prev) => prev || resolveInitialKelas(res, user.kelas_wali));
      })
      .catch((err) => {
        if (!active || cached) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat rekap kelengkapan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.kelas_wali]);

  const cellMap = useMemo(() => {
    const map = new Map<string, CompletenessCell>();
    for (const c of data?.cells || []) {
      map.set(`${c.kelas}|${c.mapel_id}`, c);
    }
    return map;
  }, [data]);

  const classDetails = useMemo(() => {
    if (!data || !selectedKelas) return [];
    return data.cells.filter((c) => c.kelas === selectedKelas);
  }, [data, selectedKelas]);

  const summaryStats = useMemo(() => {
    const total = data?.cells.length || 0;
    const lengkap = data?.cells.filter((c) => c.lengkap).length || 0;
    return {total, lengkap, belum: total - lengkap};
  }, [data]);

  const tpSummaryStats = useMemo(() => {
    const relevant = (data?.cells || []).filter((c) => isTpRelevant(c) && c.total_siswa > 0);
    let lengkap = 0;
    let belumAdaTp = 0;
    let kurangCapaian = 0;
    let totalKosong = 0;
    for (const c of relevant) {
      const sisa = getTpSisa(c);
      totalKosong += sisa;
      if (sisa === 0) {
        lengkap++;
      } else if ((c.tp_count ?? 0) === 0) {
        belumAdaTp++;
      } else {
        kurangCapaian++;
      }
    }
    return {total: relevant.length, lengkap, belumAdaTp, kurangCapaian, totalKosong};
  }, [data]);

  const tpMatrixMapels = useMemo(() => {
    if (!data) return [];
    return data.mapel_list.filter((m) =>
      data.kelas_list.some((k) => {
        const cell = cellMap.get(`${k.nama}|${m.id}`);
        return cell && isTpRelevant(cell);
      })
    );
  }, [data, cellMap]);

  const visibleTpMapels = useMemo(() => {
    if (!data) return [];
    if (tpFilter === 'semua') return tpMatrixMapels;
    return tpMatrixMapels.filter((m) =>
      data.kelas_list.some((k) => {
        const cell = cellMap.get(`${k.nama}|${m.id}`);
        return cell && isTpRelevant(cell) && cell.total_siswa > 0 && !isTpLengkap(cell);
      })
    );
  }, [data, tpMatrixMapels, tpFilter, cellMap]);

  const visibleTpKelas = useMemo(() => {
    if (!data) return [];
    if (tpFilter === 'semua') return data.kelas_list;
    return data.kelas_list.filter((k) =>
      tpMatrixMapels.some((m) => {
        const cell = cellMap.get(`${k.nama}|${m.id}`);
        return cell && isTpRelevant(cell) && cell.total_siswa > 0 && !isTpLengkap(cell);
      })
    );
  }, [data, tpMatrixMapels, tpFilter, cellMap]);

  const tpClassDetails = useMemo(() => {
    const base = classDetails.filter(isTpRelevant);
    if (tpFilter === 'semua') return base;
    return base.filter((c) => c.total_siswa > 0 && !isTpLengkap(c));
  }, [classDetails, tpFilter]);

  const tpClassIncompleteCount = useMemo(
    () =>
      classDetails.filter((c) => isTpRelevant(c) && c.total_siswa > 0 && !isTpLengkap(c)).length,
    [classDetails]
  );

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!data || data.kelas_list.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500">
        Belum ada kelas yang tersedia untuk dipantau.
      </div>
    );
  }

  const effectivePengaturan = data.pengaturan || pengaturan;
  const canSeeAllMonitoring = hasPermission(user, effectivePengaturan, 'monitoring.kelengkapan_all');
  const isWaliOnly = !canSeeAllMonitoring && Boolean(user.kelas_wali);
  const showCpTp = user.role === 'admin' || (effectivePengaturan?.input_cp_tp_dibuka ?? true);
  const effectiveTab: CompletenessTab = showCpTp ? activeTab : 'nilai';
  const examCode = getExamShortCode(effectivePengaturan?.judul_sumatif);
  const inScopeForWa =
    Boolean(selectedKelas) &&
    (canSeeAllMonitoring || user.kelas_wali === selectedKelas);
  const canSendReminderWa =
    inScopeForWa && hasPermission(user, effectivePengaturan, 'wa.reminder_kelas');
  const canShareImageWa =
    inScopeForWa && hasPermission(user, effectivePengaturan, 'wa.share_rekap_image');

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base sm:text-2xl font-bold text-slate-900">
              {effectiveTab === 'tp'
                ? isWaliOnly
                  ? `Monitoring TP & Capaian Kelas ${user.kelas_wali}`
                  : 'Monitoring TP & Capaian Kompetensi'
                : isWaliOnly
                  ? `Kelengkapan Nilai Kelas ${user.kelas_wali}`
                  : 'Rekap Kelengkapan Nilai'}
            </h1>
            <div className="mt-1 text-[11px] sm:text-xs text-slate-600 font-mono tabular-nums">
              {effectiveTab === 'tp' ? (
                <>
                  {tpSummaryStats.lengkap} dari {tpSummaryStats.total}{' '}
                  {isWaliOnly ? 'mapel lengkap' : 'kombinasi kelas × mapel lengkap'}
                  {tpSummaryStats.belumAdaTp > 0 && ` · ${tpSummaryStats.belumAdaTp} belum ada TP`}
                  {tpSummaryStats.kurangCapaian > 0 &&
                    ` · ${tpSummaryStats.kurangCapaian} kurang capaian`}
                </>
              ) : (
                <>
                  {summaryStats.lengkap} dari {summaryStats.total}{' '}
                  {isWaliOnly ? 'mapel siap' : 'kombinasi kelas × mapel lengkap'}
                  {summaryStats.belum > 0 && ` · ${summaryStats.belum} belum lengkap`}
                </>
              )}
            </div>
          </div>

          {!isWaliOnly && data.kelas_list.length > 1 && (
            <select
              value={selectedKelas}
              onChange={(e) => setSelectedKelas(e.target.value)}
              aria-label="Pilih kelas untuk detail kelengkapan"
              className="w-full sm:w-auto min-h-[40px] sm:min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              {data.kelas_list.map((k) => (
                <option key={k.id} value={k.nama}>
                  Detail Kelas {k.nama}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Mode Tab Switcher + TP Filter */}
        {showCpTp && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('nilai')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  effectiveTab === 'nilai'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nilai (RT/RPH/{examCode})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tp')}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  effectiveTab === 'tp'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                TP &amp; Capaian
                {tpSummaryStats.belumAdaTp + tpSummaryStats.kurangCapaian > 0 && (
                  <span className="ml-1.5 font-mono text-[11px] text-amber-700">
                    ({tpSummaryStats.belumAdaTp + tpSummaryStats.kurangCapaian})
                  </span>
                )}
              </button>
            </div>

            {effectiveTab === 'tp' && (
              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setTpFilter('semua')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    tpFilter === 'semua'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setTpFilter('belum')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    tpFilter === 'belum'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belum Lengkap ({tpSummaryStats.belumAdaTp + tpSummaryStats.kurangCapaian})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {effectiveTab === 'nilai' ? (
        <>
          {/* School-wide Matrix for Admin/Panitia — Nilai */}
          {!isWaliOnly && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900 whitespace-nowrap truncate">
                  Matriks Kelengkapan<span className="hidden sm:inline"> (Kelas × Mapel)</span>
                </h2>
                <span className="text-[10px] sm:text-xs text-slate-500 whitespace-nowrap shrink-0">
                  <span className="sm:hidden">Ketuk kelas → leger</span>
                  <span className="hidden sm:inline">Ketuk kelas untuk membuka leger</span>
                </span>
              </div>
              <div className="overflow-x-auto" data-scroll-cache-id="completeness-matrix">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] sm:text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3 sm:px-4 sticky left-0 z-10 bg-slate-50 border-r border-slate-200">
                        Kelas
                      </th>
                      {data.mapel_list.map((m) => (
                        <th key={m.id} className="py-2.5 px-2 text-center whitespace-nowrap">
                          {m.nama}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px] sm:text-xs">
                    {data.kelas_list.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 sm:px-4 sticky left-0 z-10 bg-white border-r border-slate-200 font-semibold">
                          <button
                            type="button"
                            onClick={() => onOpenLegerKelas(k.nama)}
                            className="text-teal-800 hover:underline cursor-pointer"
                          >
                            {k.nama}
                          </button>
                        </td>
                        {data.mapel_list.map((m) => {
                          const cell = cellMap.get(`${k.nama}|${m.id}`);
                          if (!cell || cell.total_siswa === 0) {
                            return (
                              <td key={m.id} className="py-2 px-2 text-center text-slate-300">
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={m.id} className="py-2 px-2 text-center">
                              {cell.lengkap ? (
                                <span
                                  className="inline-flex items-center justify-center text-emerald-700"
                                  title={`${k.nama} - ${m.nama}: Lengkap (${cell.terisi}/${cell.total_siswa})`}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-700 font-semibold"
                                  title={`${k.nama} - ${m.nama}: Kurang ${cell.belum} siswa`}
                                >
                                  <XCircle className="w-3.5 h-3.5 text-red-600" />
                                  <span>-{cell.belum}</span>
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Per-Class Subject Breakdown with RT/RPH & SAS */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900">
                  Status Per Mapel — Kelas {selectedKelas}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenLegerKelas(selectedKelas)}
                  className="sm:hidden text-[11px] font-semibold text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Buka Leger {selectedKelas}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(canSendReminderWa || canShareImageWa) && (
                  <>
                    {canSendReminderWa && (
                      <button
                        type="button"
                        onClick={() =>
                          setWahaModalState({
                            mode: 'reminder',
                            imageTemplate: 'kelengkapan',
                            reminderScope: 'all',
                          })
                        }
                        className="flex-1 sm:flex-none min-h-[36px] px-3 rounded-xl border border-teal-700 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                        <span>Ingatkan Guru (WA)</span>
                      </button>
                    )}
                    {canShareImageWa && (
                      <button
                        type="button"
                        onClick={() =>
                          setWahaModalState({
                            mode: 'image',
                            imageTemplate: 'kelengkapan',
                            reminderScope: 'all',
                          })
                        }
                        className="flex-1 sm:flex-none min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Share Gambar WA</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onOpenLegerKelas(selectedKelas)}
                  className="hidden sm:inline-block text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Buka Leger {selectedKelas}
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {classDetails.map((item) => (
                <div
                  key={item.mapel_id}
                  className="px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs sm:text-sm text-slate-900">
                      {item.mapel_nama}
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                      {item.hanya_sas
                        ? `Hanya ${examCode} (diimpor Admin)`
                        : item.guru_names.length > 0
                          ? `Pengampu: ${item.guru_names.join(', ')}`
                          : 'Belum ada guru pengampu'}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                      {!item.hanya_sas && (
                        <span>
                          RT/RPH {item.rt_rph_terisi}/{item.total_siswa} ·{' '}
                        </span>
                      )}
                      <span>
                        {examCode} {item.sas_terisi}/{item.total_siswa} · Akhir{' '}
                        {item.nilai_akhir_terisi}/{item.total_siswa}
                      </span>
                      {showCpTp && isTpRelevant(item) && (
                        <span>
                          {' '}
                          · TP {item.tp_count ?? 0} · Capaian {item.capaian_terisi ?? 0}/
                          {item.total_siswa}
                        </span>
                      )}
                    </div>
                    {(item.perlu_remidi ?? 0) > 0 && (
                      <div className="mt-0.5 text-[10px] sm:text-[11px] font-mono tabular-nums">
                        <span
                          className={`font-semibold ${
                            (item.remidi_belum ?? 0) === 0
                              ? 'text-emerald-700'
                              : (item.remidi_terisi ?? 0) > 0
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          Remidi: {item.remidi_terisi ?? 0}/{item.perlu_remidi} input
                        </span>
                        <span className="text-slate-400"> · </span>
                        <span className="text-emerald-700">Tuntas {item.tuntas_remidi ?? 0}</span>
                        {(item.masih_remidi ?? 0) > 0 && (
                          <>
                            <span className="text-slate-400"> · </span>
                            <span className="text-red-700">
                              Masih &lt;KKM {item.masih_remidi}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    {item.lengkap ? (
                      <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Lengkap
                      </span>
                    ) : (
                      <div>
                        <div className="text-[11px] sm:text-xs font-semibold text-amber-700">
                          Kurang {item.belum}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 tabular-nums">
                          {item.terisi}/{item.total_siswa}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* KPI Summary Strip — TP & Capaian */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] font-semibold text-slate-500">Lengkap</div>
              <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums text-emerald-700">
                {tpSummaryStats.lengkap}/{tpSummaryStats.total}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] font-semibold text-slate-500">Belum Ada TP</div>
              <div
                className={`mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums ${
                  tpSummaryStats.belumAdaTp > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {tpSummaryStats.belumAdaTp}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] font-semibold text-slate-500">Kurang Capaian</div>
              <div
                className={`mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums ${
                  tpSummaryStats.kurangCapaian > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {tpSummaryStats.kurangCapaian}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4">
              <div className="text-[11px] font-semibold text-slate-500">Total Siswa Kosong</div>
              <div
                className={`mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums ${
                  tpSummaryStats.totalKosong > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {tpSummaryStats.totalKosong}
              </div>
            </div>
          </div>

          {/* School-wide Matrix for Admin/Panitia — TP & Capaian */}
          {!isWaliOnly && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900">
                  Matriks TP &amp; Capaian (Kelas × Mapel)
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    Lengkap
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    0 TP
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5 text-amber-600" />
                    Kurang (-N)
                  </span>
                  <span className="hidden sm:inline text-slate-400">· Ketuk sel untuk intip</span>
                </div>
              </div>

              {visibleTpKelas.length === 0 || visibleTpMapels.length === 0 ? (
                <div className="p-6 text-center text-xs sm:text-sm text-emerald-800 bg-emerald-50/40 flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Semua kombinasi kelas dan mapel sudah lengkap TP &amp; capaiannya.</span>
                </div>
              ) : (
                <div className="overflow-x-auto" data-scroll-cache-id="completeness-tp-matrix">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] sm:text-xs font-semibold text-slate-700">
                        <th className="py-2.5 px-3 sm:px-4 sticky left-0 z-10 bg-slate-50 border-r border-slate-200">
                          Kelas
                        </th>
                        {visibleTpMapels.map((m) => (
                          <th key={m.id} className="py-2.5 px-2 text-center whitespace-nowrap">
                            {m.nama}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px] sm:text-xs">
                      {visibleTpKelas.map((k) => (
                        <tr key={k.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 sm:px-4 sticky left-0 z-10 bg-white border-r border-slate-200 font-semibold">
                            <button
                              type="button"
                              onClick={() => setSelectedKelas(k.nama)}
                              className={`hover:underline cursor-pointer ${
                                selectedKelas === k.nama ? 'text-teal-700 font-bold' : 'text-slate-800'
                              }`}
                            >
                              {k.nama}
                            </button>
                          </td>
                          {visibleTpMapels.map((m) => {
                            const cell = cellMap.get(`${k.nama}|${m.id}`);
                            if (!cell || cell.total_siswa === 0 || !isTpRelevant(cell)) {
                              return (
                                <td key={m.id} className="py-2 px-2 text-center text-slate-300">
                                  —
                                </td>
                              );
                            }
                            const tpCount = cell.tp_count ?? 0;
                            const sisa = getTpSisa(cell);
                            const lengkap = sisa === 0;
                            const noTp = tpCount === 0 && sisa > 0;
                            return (
                              <td key={m.id} className="py-1.5 px-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPeekTarget({
                                      kelas: k.nama,
                                      mapelId: m.id,
                                      mapelNama: m.nama,
                                      guruNames: cell.guru_names,
                                    })
                                  }
                                  title={`${k.nama} - ${m.nama}: ${tpCount} TP, Capaian ${cell.capaian_terisi ?? 0}/${cell.total_siswa}. Klik untuk intip.`}
                                  className={`min-h-[30px] px-2 rounded-lg inline-flex items-center justify-center gap-1 font-mono tabular-nums cursor-pointer transition-colors ${
                                    lengkap
                                      ? 'text-emerald-700 hover:bg-emerald-50'
                                      : noTp
                                        ? 'text-rose-700 font-semibold hover:bg-rose-50'
                                        : 'text-amber-700 font-semibold hover:bg-amber-50'
                                  }`}
                                >
                                  {lengkap ? (
                                    <CheckCircle2 className="w-4 h-4" />
                                  ) : noTp ? (
                                    <>
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>0 TP</span>
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                                      <span>-{sisa}</span>
                                    </>
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Per-Class TP Breakdown */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xs sm:text-sm font-bold text-slate-900">
                    Status TP &amp; Capaian — Kelas {selectedKelas}
                  </h2>
                  {tpClassIncompleteCount > 0 && (
                    <p className="text-[11px] text-amber-700 mt-0.5 tabular-nums">
                      {tpClassIncompleteCount} mapel belum lengkap deskripsi capaiannya
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenLegerKelas(selectedKelas)}
                  className="sm:hidden text-[11px] font-semibold text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Buka Leger {selectedKelas}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(canSendReminderWa || canShareImageWa) && (
                  <>
                    {canSendReminderWa && (
                      <button
                        type="button"
                        onClick={() =>
                          setWahaModalState({
                            mode: 'reminder',
                            imageTemplate: 'tp_capaian',
                            reminderScope: 'tp_only',
                          })
                        }
                        className="flex-1 sm:flex-none min-h-[36px] px-3 rounded-xl border border-teal-700 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                        <span>Ingatkan TP (WA)</span>
                      </button>
                    )}
                    {canShareImageWa && (
                      <button
                        type="button"
                        onClick={() =>
                          setWahaModalState({
                            mode: 'image',
                            imageTemplate: 'tp_capaian',
                            reminderScope: 'tp_only',
                          })
                        }
                        className="flex-1 sm:flex-none min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Share Gambar Rekap TP</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onOpenLegerKelas(selectedKelas)}
                  className="hidden sm:inline-block text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Buka Leger {selectedKelas}
                </button>
              </div>
            </div>

            {tpClassDetails.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-emerald-800 bg-emerald-50/40 flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {tpFilter === 'belum'
                    ? `Seluruh TP & capaian kompetensi Kelas ${selectedKelas} sudah lengkap!`
                    : `Belum ada mapel aktif yang memerlukan TP di Kelas ${selectedKelas}.`}
                </span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {tpClassDetails.map((item) => {
                  const tpCount = item.tp_count ?? 0;
                  const capDone = item.capaian_terisi ?? 0;
                  const sisa = getTpSisa(item);
                  const lengkap = item.total_siswa > 0 && sisa === 0;
                  const noTp = tpCount === 0 && sisa > 0;
                  return (
                    <div
                      key={item.mapel_id}
                      className="px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm text-slate-900">
                          {item.mapel_nama}
                        </div>
                        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                          {item.guru_names.length > 0
                            ? `Pengampu: ${item.guru_names.join(', ')}`
                            : 'Belum ada guru pengampu'}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-mono tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span className={tpCount > 0 ? 'text-slate-600' : 'text-rose-700 font-semibold'}>
                            {tpCount > 0 ? `${tpCount} TP aktif` : 'Belum ada TP'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className={lengkap ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            Capaian {capDone}/{item.total_siswa}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        {lengkap ? (
                          <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            Lengkap
                          </span>
                        ) : noTp ? (
                          <div className="text-left sm:text-right">
                            <div className="text-[11px] sm:text-xs font-semibold text-rose-700">
                              Belum Ada TP
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 tabular-nums">
                              Kurang {sisa} siswa
                            </div>
                          </div>
                        ) : (
                          <div className="text-left sm:text-right">
                            <div className="text-[11px] sm:text-xs font-semibold text-amber-700">
                              Kurang {sisa}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 tabular-nums">
                              {capDone}/{item.total_siswa}
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setPeekTarget({
                              kelas: item.kelas,
                              mapelId: item.mapel_id,
                              mapelNama: item.mapel_nama,
                              guruNames: item.guru_names,
                            })
                          }
                          className="min-h-[34px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[11px] sm:text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span>Intip</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {(canSendReminderWa || canShareImageWa) && (
        <WaliWahaModal
          open={wahaModalState !== null}
          initialMode={wahaModalState?.mode || (canSendReminderWa ? 'reminder' : 'image')}
          initialImageTemplate={wahaModalState?.imageTemplate || 'kelengkapan'}
          initialReminderScope={wahaModalState?.reminderScope || 'all'}
          kelas={selectedKelas}
          user={user}
          pengaturan={effectivePengaturan}
          completenessCells={classDetails}
          onClose={() => setWahaModalState(null)}
        />
      )}

      <TpDetailModal
        open={peekTarget !== null}
        kelas={peekTarget?.kelas || ''}
        mapelId={peekTarget?.mapelId || ''}
        mapelNama={peekTarget?.mapelNama || ''}
        guruNames={peekTarget?.guruNames || []}
        onClose={() => setPeekTarget(null)}
      />
    </div>
  );
}
