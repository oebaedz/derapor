import {
  AlertTriangle,
  ArrowRight,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {apiFetch, apiFetchCached, invalidateApiCache} from '../lib/api';
import type {
  KatrolAdminResponse,
  KatrolModeOverride,
  KatrolOverviewRow,
  PengaturanData,
} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {useToast} from './ToastProvider';

interface Props {
  pengaturan: PengaturanData;
  onPengaturanChanged: (next: PengaturanData) => void;
  onDataChanged?: () => void;
}

interface DraftValue {
  poin: string;
  maks: string;
  mode: KatrolModeOverride;
}

function resolveEffectiveNonRemidi(
  mode: KatrolModeOverride,
  globalDefault: boolean
): boolean {
  if (mode === 'non_remidi') return true;
  if (mode === 'pasca_remidi') return false;
  return globalDefault;
}

function formatModeLabel(mode: KatrolModeOverride, globalDefault: boolean): string {
  if (mode === 'non_remidi') return 'Hanya non-remidi';
  if (mode === 'pasca_remidi') return 'Semua pasca-remidi';
  return globalDefault ? 'Ikut global (non-remidi)' : 'Ikut global (pasca-remidi)';
}

function simulateKatrolRow(
  row: KatrolOverviewRow,
  draft: DraftValue | undefined,
  globalHanyaNonRemidi: boolean
) {
  const rawPoin = (draft?.poin ?? '').trim();
  const rawMaks = (draft?.maks ?? '').trim();
  const draftMode: KatrolModeOverride = draft?.mode ?? row.mode_non_remidi ?? 'default';
  const savedMode: KatrolModeOverride = row.mode_non_remidi ?? 'default';

  const poinNum = rawPoin === '' ? 0 : Number(rawPoin);
  const maksNum = rawMaks === '' ? 100 : Number(rawMaks);

  const poinValid = Number.isInteger(poinNum) && poinNum >= 0 && poinNum <= 100;
  const maksValid =
    Number.isInteger(maksNum) && maksNum >= 1 && maksNum <= 100 && (poinNum <= 0 || maksNum >= row.kkm);

  const effectiveNonRemidi = resolveEffectiveNonRemidi(draftMode, globalHanyaNonRemidi);
  const poinChanged = (poinValid ? poinNum : -1) !== row.poin_tambah;
  const maksChanged = (rawMaks === '' ? 100 : maksValid ? maksNum : -1) !== row.batas_atas;
  const modeChanged =
    (row.poin_tambah > 0 || (poinValid && poinNum > 0)) && draftMode !== savedMode;
  const isDirty = poinChanged || maksChanged || modeChanged;

  const scoreItems =
    row.score_items && row.score_items.length > 0
      ? row.score_items
      : (row.pasca_remidi_scores || []).map((v) => ({pasca: v, murni: v}));
  const hasScores = scoreItems.length > 0;
  if (!hasScores) {
    return {
      poinNum,
      maksNum,
      draftMode,
      effectiveNonRemidi,
      poinValid,
      maksValid,
      isDirty,
      isActive: poinValid && poinNum > 0,
      rataAsli: null as number | null,
      rataBaru: null as number | null,
      minBaru: null as number | null,
      maxBaru: null as number | null,
      mentokCount: 0,
      terdampakCount: 0,
      eksRemidiSkippedCount: 0,
      delta: null as number | null,
    };
  }

  const effectivePoin = poinValid && poinNum > 0 ? poinNum : 0;
  const effectiveCap =
    maksValid && maksNum > 0 ? Math.min(100, Math.max(row.kkm, maksNum)) : 100;

  let sumAsli = 0;
  let sumBaru = 0;
  let minBaru = Infinity;
  let maxBaru = -Infinity;
  let mentokCount = 0;
  let terdampakCount = 0;
  let eksRemidiSkippedCount = 0;

  for (const {pasca: v, murni} of scoreItems) {
    sumAsli += v;
    let next = v;
    if (effectivePoin > 0 && v >= row.kkm) {
      const isEksRemidi = murni < row.kkm;
      if (effectiveNonRemidi && isEksRemidi) {
        eksRemidiSkippedCount++;
      } else {
        const boosted = Math.round(v + effectivePoin);
        next = Math.max(v, Math.min(effectiveCap, boosted));
        if (v < effectiveCap && boosted > effectiveCap) {
          mentokCount++;
        }
      }
    }
    if (next !== v) terdampakCount++;
    sumBaru += next;
    if (next < minBaru) minBaru = next;
    if (next > maxBaru) maxBaru = next;
  }

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const rataAsli = round1(sumAsli / scoreItems.length);
  const rataBaru = round1(sumBaru / scoreItems.length);
  const delta = round1(rataBaru - rataAsli);

  return {
    poinNum,
    maksNum,
    draftMode,
    effectiveNonRemidi,
    poinValid,
    maksValid,
    isDirty,
    isActive: effectivePoin > 0,
    rataAsli,
    rataBaru,
    minBaru,
    maxBaru,
    mentokCount,
    terdampakCount,
    eksRemidiSkippedCount,
    delta,
  };
}

function formatScore(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace('.', ',');
}

function buildDraftMap(rows: KatrolOverviewRow[]): Record<string, DraftValue> {
  const map: Record<string, DraftValue> = {};
  for (const r of rows) {
    map[r.mapel_id] = {
      poin: r.poin_tambah > 0 ? String(r.poin_tambah) : '',
      maks: r.batas_atas > 0 && r.batas_atas < 100 ? String(r.batas_atas) : '',
      mode: r.mode_non_remidi ?? 'default',
    };
  }
  return map;
}

export function AdminKatrolPanel({pengaturan, onPengaturanChanged, onDataChanged}: Props) {
  const toast = useToast();
  const [selectedKelas, setSelectedKelas] = useState<string>('');
  const [data, setData] = useState<KatrolAdminResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingGuru, setTogglingGuru] = useState(false);
  const [togglingGlobalMode, setTogglingGlobalMode] = useState(false);
  const [copyingMapelId, setCopyingMapelId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftValue>>({});
  const [pendingKelasSwitch, setPendingKelasSwitch] = useState<string | null>(null);
  const [confirmCopyRow, setConfirmCopyRow] = useState<KatrolOverviewRow | null>(null);

  const tampilkanKatrolGuru = Boolean(pengaturan.tampilkan_katrol_guru);
  const switchMigrationRequired = Boolean(pengaturan.tampilkan_katrol_guru_migration_required);
  const globalHanyaNonRemidi = Boolean(pengaturan.katrol_hanya_non_remidi);
  const globalModeMigrationRequired = Boolean(
    pengaturan.katrol_hanya_non_remidi_migration_required
  );
  const modeMigrationRequired = Boolean(data?.mode_migration_required);

  const handleToggleTampilkanGuru = async () => {
    if (togglingGuru || switchMigrationRequired) return;
    const nextVal = !tampilkanKatrolGuru;
    setTogglingGuru(true);
    try {
      const res = await apiFetch<{pengaturan: PengaturanData}>('/api/admin/pengaturan', {
        method: 'PATCH',
        body: JSON.stringify({tampilkan_katrol_guru: nextVal}),
      });
      onPengaturanChanged(res.pengaturan);
      toast.success(
        nextVal
          ? 'Input Nilai Guru sekarang menampilkan nilai akhir setelah kalibrasi.'
          : 'Input Nilai Guru sekarang menampilkan nilai asli (sebelum kalibrasi).'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui saklar tampilan guru.');
    } finally {
      setTogglingGuru(false);
    }
  };

  const handleToggleGlobalMode = async () => {
    if (togglingGlobalMode || globalModeMigrationRequired) return;
    const nextVal = !globalHanyaNonRemidi;
    setTogglingGlobalMode(true);
    try {
      const res = await apiFetch<{pengaturan: PengaturanData}>('/api/admin/pengaturan', {
        method: 'PATCH',
        body: JSON.stringify({katrol_hanya_non_remidi: nextVal}),
      });
      onPengaturanChanged(res.pengaturan);
      invalidateApiCache(['/api/admin/katrol-nilai']);
      toast.success(
        nextVal
          ? 'Mode default kalibrasi diatur ke Hanya Siswa Non-Remidi.'
          : 'Mode default kalibrasi diatur ke Semua Siswa Pasca-Remidi ≥ KKM.'
      );
      onDataChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui mode default kalibrasi.');
    } finally {
      setTogglingGlobalMode(false);
    }
  };

  const loadKelasData = useCallback(
    async (kelasParam: string, force = false) => {
      setLoading(true);
      try {
        const url = kelasParam
          ? `/api/admin/katrol-nilai?kelas=${encodeURIComponent(kelasParam)}`
          : '/api/admin/katrol-nilai';
        if (force) invalidateApiCache(['/api/admin/katrol-nilai']);
        const res = force
          ? await apiFetch<KatrolAdminResponse>(url)
          : await apiFetchCached<KatrolAdminResponse>(url);
        setData(res);
        setSelectedKelas(res.kelas);
        setDrafts(buildDraftMap(res.rows));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal memuat data kalibrasi nilai.');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadKelasData('');
  }, [loadKelasData]);

  const rows = data?.rows ?? [];

  const simulatedByMapel = useMemo(() => {
    const out: Record<string, ReturnType<typeof simulateKatrolRow>> = {};
    for (const r of rows) {
      out[r.mapel_id] = simulateKatrolRow(r, drafts[r.mapel_id], globalHanyaNonRemidi);
    }
    return out;
  }, [rows, drafts, globalHanyaNonRemidi]);

  const dirtyRows = useMemo(
    () => rows.filter((r) => simulatedByMapel[r.mapel_id]?.isDirty),
    [rows, simulatedByMapel]
  );

  const hasValidationError = useMemo(
    () =>
      rows.some((r) => {
        const s = simulatedByMapel[r.mapel_id];
        return !s.poinValid || !s.maksValid;
      }),
    [rows, simulatedByMapel]
  );

  const activeDraftCount = useMemo(
    () => rows.filter((r) => simulatedByMapel[r.mapel_id]?.isActive).length,
    [rows, simulatedByMapel]
  );

  const handleKelasClick = (targetKelas: string) => {
    if (targetKelas === selectedKelas || saving) return;
    if (dirtyRows.length > 0) {
      setPendingKelasSwitch(targetKelas);
      return;
    }
    void loadKelasData(targetKelas);
  };

  const handleDraftChange = (mapelId: string, field: 'poin' | 'maks', value: string) => {
    const sanitized = value.replace(/[^\d]/g, '').slice(0, 3);
    setDrafts((prev) => ({
      ...prev,
      [mapelId]: {
        poin: field === 'poin' ? sanitized : (prev[mapelId]?.poin ?? ''),
        maks: field === 'maks' ? sanitized : (prev[mapelId]?.maks ?? ''),
        mode: prev[mapelId]?.mode ?? 'default',
      },
    }));
  };

  const handleModeChange = (mapelId: string, mode: KatrolModeOverride) => {
    setDrafts((prev) => ({
      ...prev,
      [mapelId]: {
        poin: prev[mapelId]?.poin ?? '',
        maks: prev[mapelId]?.maks ?? '',
        mode,
      },
    }));
  };

  const handleReset = () => {
    setDrafts(buildDraftMap(rows));
  };

  const handleClearAllInClass = () => {
    const next: Record<string, DraftValue> = {};
    for (const r of rows) {
      next[r.mapel_id] = {poin: '', maks: '', mode: 'default'};
    }
    setDrafts(next);
  };

  const handleSave = async () => {
    if (!data || !selectedKelas || dirtyRows.length === 0) return;
    if (hasValidationError) {
      toast.error('Periksa kembali angka "+ Poin" atau "Maks" yang tidak valid.');
      return;
    }
    setSaving(true);
    try {
      const items = dirtyRows.map((r) => {
        const d = drafts[r.mapel_id];
        const poin = (d?.poin ?? '').trim() === '' ? 0 : Number(d.poin.trim());
        const batas = (d?.maks ?? '').trim() === '' ? 100 : Number(d.maks.trim());
        const mode: KatrolModeOverride = d?.mode ?? 'default';
        return {
          mapel_id: r.mapel_id,
          poin_tambah: poin,
          batas_atas: batas,
          mode_non_remidi: mode,
        };
      });
      await apiFetch('/api/admin/katrol-nilai', {
        method: 'PUT',
        body: JSON.stringify({kelas: selectedKelas, items}),
      });
      toast.success(`Kalibrasi nilai kelas ${selectedKelas} berhasil disimpan.`);
      await loadKelasData(selectedKelas, true);
      onDataChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan kalibrasi nilai.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmApplyAll = async () => {
    const targetRow = confirmCopyRow;
    if (!targetRow) return;
    setConfirmCopyRow(null);
    const sim = simulatedByMapel[targetRow.mapel_id];
    if (!sim || !sim.poinValid || !sim.maksValid) {
      toast.error('Nilai "+ Poin" atau "Maks" belum valid.');
      return;
    }
    const d = drafts[targetRow.mapel_id];
    const poin = (d?.poin ?? '').trim() === '' ? 0 : Number(d.poin.trim());
    const batas = (d?.maks ?? '').trim() === '' ? 100 : Number(d.maks.trim());
    const mode: KatrolModeOverride = d?.mode ?? 'default';

    setCopyingMapelId(targetRow.mapel_id);
    try {
      await apiFetch('/api/admin/katrol-nilai/apply-all-classes', {
        method: 'POST',
        body: JSON.stringify({
          mapel_id: targetRow.mapel_id,
          poin_tambah: poin,
          batas_atas: batas,
          mode_non_remidi: mode,
        }),
      });
      toast.success(
        poin > 0
          ? `Kalibrasi ${targetRow.mapel_nama} (+${poin}, maks ${batas}, ${formatModeLabel(mode, globalHanyaNonRemidi)}) diterapkan ke semua kelas.`
          : `Kalibrasi ${targetRow.mapel_nama} dihapus dari semua kelas.`
      );
      await loadKelasData(selectedKelas, true);
      onDataChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyalin ke semua kelas.');
    } finally {
      setCopyingMapelId(null);
    }
  };

  const totalKelasCount = data?.kelas_list.length ?? 0;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-teal-700 shrink-0" />
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Kalibrasi Nilai Kolektif
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Isi <span className="font-semibold text-slate-800">+ Poin</span> untuk mengaktifkan per
              kelas × mapel (kosong atau <span className="font-semibold">0</span> = nilai asli).
              Hanya berlaku untuk nilai pasca-remidi ≥ KKM dan tidak menurunkan siswa di atas batas
              maksimal. Nilai murni di database tidak berubah.
            </p>
            {data?.excluded_konversi_mapel_nama && (
              <p className="text-xs text-slate-500">
                Mapel konversi Program Unggulan{' '}
                <span className="font-semibold text-slate-700">
                  {data.excluded_konversi_mapel_nama}
                </span>{' '}
                otomatis dikecualikan.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadKelasData(selectedKelas, true)}
            disabled={loading || saving}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {/* Saklar Global */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Saklar Tampilkan di Input Nilai Guru */}
          <div
            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-xl border ${
              tampilkanKatrolGuru
                ? 'bg-teal-50/60 border-teal-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {tampilkanKatrolGuru ? (
                <Eye className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              ) : (
                <EyeOff className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs sm:text-sm font-semibold text-slate-900">
                  Tampilkan hasil kalibrasi di Input Nilai Guru
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  {tampilkanKatrolGuru
                    ? 'Aktif: guru melihat nilai akhir sesuai rapor dengan catatan kecil nilai asli.'
                    : 'Nonaktif: guru hanya melihat nilai sebelum kalibrasi. Leger, Excel, dan Rapor tetap memakai nilai akhir.'}
                </p>
                {switchMigrationRequired && (
                  <p className="text-[11px] text-amber-800 pt-0.5">
                    Jalankan migrasi{' '}
                    <span className="font-mono bg-amber-100 px-1 py-0.5 rounded">
                      supabase/migrations/20261220_saklar_tampilkan_katrol_guru.sql
                    </span>
                    .
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={tampilkanKatrolGuru}
              aria-label="Tampilkan hasil kalibrasi di Input Nilai Guru"
              disabled={togglingGuru || switchMigrationRequired}
              onClick={() => void handleToggleTampilkanGuru()}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                tampilkanKatrolGuru
                  ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors ${
                  tampilkanKatrolGuru ? 'bg-teal-900/50' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                    tampilkanKatrolGuru ? 'left-3.5' : 'left-0.5'
                  }`}
                />
              </span>
              {togglingGuru ? 'Menyimpan…' : tampilkanKatrolGuru ? 'Tampilkan' : 'Sembunyikan'}
            </button>
          </div>

          {/* Saklar Mode Default Global: Hanya Siswa Non-Remidi */}
          <div
            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-xl border ${
              globalHanyaNonRemidi
                ? 'bg-teal-50/60 border-teal-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  globalHanyaNonRemidi ? 'text-teal-700' : 'text-slate-500'
                }`}
              />
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs sm:text-sm font-semibold text-slate-900">
                  Mode default: Hanya siswa non-remidi
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  {globalHanyaNonRemidi
                    ? 'Aktif: siswa eks-remidi (nilai murni < KKM) dilewati secara default, tetap bisa diubah per kelas × mapel.'
                    : 'Nonaktif: semua siswa dengan nilai pasca-remidi ≥ KKM ikut naik secara default.'}
                </p>
                {globalModeMigrationRequired && (
                  <p className="text-[11px] text-amber-800 pt-0.5">
                    Jalankan migrasi{' '}
                    <span className="font-mono bg-amber-100 px-1 py-0.5 rounded">
                      supabase/migrations/20261221_katrol_mode_non_remidi.sql
                    </span>
                    .
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={globalHanyaNonRemidi}
              aria-label="Mode default hanya siswa non-remidi"
              disabled={togglingGlobalMode || globalModeMigrationRequired}
              onClick={() => void handleToggleGlobalMode()}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                globalHanyaNonRemidi
                  ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors ${
                  globalHanyaNonRemidi ? 'bg-teal-900/50' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                    globalHanyaNonRemidi ? 'left-3.5' : 'left-0.5'
                  }`}
                />
              </span>
              {togglingGlobalMode
                ? 'Menyimpan…'
                : globalHanyaNonRemidi
                  ? 'Non-Remidi'
                  : 'Pasca-Remidi'}
            </button>
          </div>
        </div>

        {data?.migration_required && (
          <div className="flex items-start gap-2.5 p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="leading-relaxed">
              Tabel <span className="font-semibold">smf_katrol_nilai</span> belum dibuat di
              Supabase. Jalankan file migrasi{' '}
              <span className="font-mono text-[11px] sm:text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                supabase/migrations/20261220_katrol_nilai.sql
              </span>{' '}
              di Supabase SQL Editor agar pengaturan dapat disimpan.
            </div>
          </div>
        )}

        {!data?.migration_required && modeMigrationRequired && (
          <div className="flex items-start gap-2.5 p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="leading-relaxed">
              Kolom <span className="font-semibold">mode_non_remidi</span> belum tersedia di{' '}
              <span className="font-semibold">smf_katrol_nilai</span>. Jalankan migrasi{' '}
              <span className="font-mono text-[11px] sm:text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                supabase/migrations/20261221_katrol_mode_non_remidi.sql
              </span>{' '}
              di Supabase SQL Editor untuk mengaktifkan pilihan mode per kelas × mapel.
            </div>
          </div>
        )}

        {/* Class selector */}
        {data && data.kelas_list.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {data.summary_by_kelas.map((item) => {
              const active = item.kelas === selectedKelas;
              return (
                <button
                  key={item.kelas}
                  type="button"
                  onClick={() => handleKelasClick(item.kelas)}
                  disabled={loading}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 border transition-colors shrink-0 cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{item.kelas}</span>
                  {item.active_count > 0 && (
                    <span
                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md ${
                        active ? 'bg-teal-800/80 text-teal-50' : 'bg-teal-100 text-teal-800'
                      }`}
                    >
                      {item.active_count} aktif
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Loading skeleton */}
        {loading ? (
          <div className="space-y-2.5 pt-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            Belum ada kelas atau mata pelajaran aktif yang dapat diatur.
          </div>
        ) : (
          <>
            {/* Summary line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <div>
                Kelas <span className="font-semibold text-slate-900">{selectedKelas}</span> ·{' '}
                <span className="font-semibold text-teal-800">{activeDraftCount}</span> dari{' '}
                {rows.length} mapel aktif kalibrasi · Default global:{' '}
                <span className="font-semibold text-slate-800">
                  {globalHanyaNonRemidi ? 'Hanya Non-Remidi' : 'Pasca-Remidi ≥ KKM'}
                </span>
                {dirtyRows.length > 0 && (
                  <span className="ml-2 font-semibold text-amber-700">
                    ({dirtyRows.length} perubahan belum disimpan)
                  </span>
                )}
              </div>
              {activeDraftCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllInClass}
                  className="text-xs font-semibold text-slate-500 hover:text-red-700 underline underline-offset-2 cursor-pointer"
                >
                  Kosongkan kelas ini
                </button>
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 px-3.5">Mata Pelajaran</th>
                    <th className="py-2.5 px-2 text-center w-14">KKM</th>
                    <th className="py-2.5 px-2 text-center w-24">Rata² Asli</th>
                    <th className="py-2.5 px-2 text-center w-24">+ Poin</th>
                    <th className="py-2.5 px-2 text-center w-24">Maks</th>
                    <th className="py-2.5 px-2.5 text-left w-40">Mode Sasaran</th>
                    <th className="py-2.5 px-3 text-left w-56">Pratinjau Rata² Baru</th>
                    <th className="py-2.5 px-3 text-right w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rows.map((row) => {
                    const draft = drafts[row.mapel_id] ?? {
                      poin: '',
                      maks: '',
                      mode: 'default' as KatrolModeOverride,
                    };
                    const sim = simulatedByMapel[row.mapel_id];
                    const rowInvalid = !sim.poinValid || !sim.maksValid;
                    const eksRemidiCount = row.eks_remidi_count ?? 0;
                    return (
                      <tr
                        key={row.mapel_id}
                        className={`transition-colors ${
                          rowInvalid
                            ? 'bg-red-50/50'
                            : sim.isDirty
                              ? 'bg-amber-50/40'
                              : sim.isActive
                                ? 'bg-teal-50/25'
                                : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-slate-900">{row.mapel_nama}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.total_tuntas} tuntas
                            {eksRemidiCount > 0 ? ` (${eksRemidiCount} eks-remidi)` : ''} ·{' '}
                            {row.total_remidi} remidi
                            {row.hanya_sas ? ' · ASAS saja' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-medium text-slate-700 tabular-nums">
                          {row.kkm}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <div className="font-semibold text-slate-800 tabular-nums">
                            {formatScore(sim.rataAsli)}
                          </div>
                          {row.min_asli !== null && row.max_asli !== null && (
                            <div className="text-[10px] text-slate-400 tabular-nums">
                              {row.min_asli}–{row.max_asli}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Tambah poin ${row.mapel_nama}`}
                            placeholder="0"
                            value={draft.poin}
                            onChange={(e) => handleDraftChange(row.mapel_id, 'poin', e.target.value)}
                            className={`w-[72px] min-h-[38px] px-2 rounded-lg border text-center text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 ${
                              !sim.poinValid
                                ? 'border-red-400 bg-red-50 text-red-900'
                                : sim.isActive
                                  ? 'border-teal-400 bg-white text-teal-900'
                                  : 'border-slate-300 bg-white text-slate-800'
                            }`}
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Batas maksimal ${row.mapel_nama}`}
                            placeholder="100"
                            value={draft.maks}
                            onChange={(e) => handleDraftChange(row.mapel_id, 'maks', e.target.value)}
                            className={`w-[72px] min-h-[38px] px-2 rounded-lg border text-center text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 ${
                              !sim.maksValid
                                ? 'border-red-400 bg-red-50 text-red-900'
                                : 'border-slate-300 bg-white text-slate-800'
                            }`}
                          />
                        </td>
                        <td className="py-2.5 px-2.5">
                          <select
                            aria-label={`Mode sasaran ${row.mapel_nama}`}
                            value={draft.mode}
                            disabled={modeMigrationRequired}
                            onChange={(e) =>
                              handleModeChange(row.mapel_id, e.target.value as KatrolModeOverride)
                            }
                            className={`w-full min-h-[38px] px-2 rounded-lg border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/30 disabled:opacity-50 ${
                              draft.mode !== 'default'
                                ? 'border-teal-400 bg-white text-teal-900'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            <option value="default">
                              Ikut Global ({globalHanyaNonRemidi ? 'Non-Remidi' : 'Pasca-Remidi'})
                            </option>
                            <option value="non_remidi">Hanya Non-Remidi</option>
                            <option value="pasca_remidi">Semua Pasca-Remidi</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          {rowInvalid ? (
                            <span className="text-xs font-medium text-red-700">
                              {!sim.poinValid
                                ? '+ Poin harus 0–100'
                                : `Maks minimal ${row.kkm} (KKM)`}
                            </span>
                          ) : sim.isActive && sim.rataBaru !== null ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 tabular-nums">
                                <span className="text-xs text-slate-400">
                                  {formatScore(sim.rataAsli)}
                                </span>
                                <ArrowRight className="w-3 h-3 text-slate-400" />
                                <span className="font-bold text-teal-800">
                                  {formatScore(sim.rataBaru)}
                                </span>
                                {sim.delta !== null && sim.delta > 0 && (
                                  <span className="text-[11px] font-semibold text-teal-700">
                                    (+{formatScore(sim.delta)})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {sim.terdampakCount} naik
                                {sim.mentokCount > 0 ? ` · ${sim.mentokCount} mentok` : ''}
                                {sim.effectiveNonRemidi && sim.eksRemidiSkippedCount > 0
                                  ? ` · ${sim.eksRemidiSkippedCount} eks-remidi dilewati`
                                  : ''}
                              </div>
                              {sim.minBaru !== null && sim.maxBaru !== null && (
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  Rentang {sim.minBaru}–{sim.maxBaru}
                                  {sim.draftMode !== 'default'
                                    ? ` · Override: ${sim.draftMode === 'non_remidi' ? 'Non-Remidi' : 'Pasca-Remidi'}`
                                    : ''}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Nilai asli</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setConfirmCopyRow(row)}
                            disabled={
                              rowInvalid ||
                              saving ||
                              copyingMapelId === row.mapel_id ||
                              totalKelasCount <= 1 ||
                              data?.migration_required ||
                              (draft.mode !== 'default' && modeMigrationRequired)
                            }
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                          >
                            <Copy className="w-3 h-3" />
                            {copyingMapelId === row.mapel_id ? 'Menyalin…' : 'Salin ke Semua'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {rows.map((row) => {
                const draft = drafts[row.mapel_id] ?? {
                  poin: '',
                  maks: '',
                  mode: 'default' as KatrolModeOverride,
                };
                const sim = simulatedByMapel[row.mapel_id];
                const rowInvalid = !sim.poinValid || !sim.maksValid;
                const eksRemidiCount = row.eks_remidi_count ?? 0;
                return (
                  <div
                    key={row.mapel_id}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      rowInvalid
                        ? 'border-red-300 bg-red-50/40'
                        : sim.isDirty
                          ? 'border-amber-300 bg-amber-50/30'
                          : sim.isActive
                            ? 'border-teal-200 bg-teal-50/20'
                            : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">{row.mapel_nama}</div>
                        <div className="text-[11px] text-slate-500">
                          KKM {row.kkm} · {row.total_tuntas} tuntas
                          {eksRemidiCount > 0 ? ` (${eksRemidiCount} eks-remidi)` : ''} ·{' '}
                          {row.total_remidi} remidi
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] uppercase text-slate-400 font-semibold">
                          Rata²
                        </div>
                        <div className="text-sm font-bold text-slate-800 tabular-nums">
                          {sim.isActive && !rowInvalid && sim.rataBaru !== null
                            ? `${formatScore(sim.rataAsli)} → ${formatScore(sim.rataBaru)}`
                            : formatScore(sim.rataAsli)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">+ Poin</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0 (nonaktif)"
                          value={draft.poin}
                          onChange={(e) => handleDraftChange(row.mapel_id, 'poin', e.target.value)}
                          className={`w-full min-h-[42px] px-3 rounded-lg border text-sm font-semibold tabular-nums ${
                            !sim.poinValid
                              ? 'border-red-400 bg-red-50 text-red-900'
                              : sim.isActive
                                ? 'border-teal-400 bg-white text-teal-900'
                                : 'border-slate-300 bg-white text-slate-800'
                          }`}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">Maks</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="100"
                          value={draft.maks}
                          onChange={(e) => handleDraftChange(row.mapel_id, 'maks', e.target.value)}
                          className={`w-full min-h-[42px] px-3 rounded-lg border text-sm font-semibold tabular-nums ${
                            !sim.maksValid
                              ? 'border-red-400 bg-red-50 text-red-900'
                              : 'border-slate-300 bg-white text-slate-800'
                          }`}
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600">Mode Sasaran</span>
                      <select
                        value={draft.mode}
                        disabled={modeMigrationRequired}
                        onChange={(e) =>
                          handleModeChange(row.mapel_id, e.target.value as KatrolModeOverride)
                        }
                        className={`w-full min-h-[42px] px-3 rounded-lg border text-xs font-medium disabled:opacity-50 ${
                          draft.mode !== 'default'
                            ? 'border-teal-400 bg-white text-teal-900'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        <option value="default">
                          Ikut Global ({globalHanyaNonRemidi ? 'Hanya Non-Remidi' : 'Pasca-Remidi'})
                        </option>
                        <option value="non_remidi">Hanya Non-Remidi</option>
                        <option value="pasca_remidi">Semua Pasca-Remidi</option>
                      </select>
                    </label>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <div className="text-[11px] text-slate-500 min-w-0">
                        {rowInvalid ? (
                          <span className="font-medium text-red-700">
                            {!sim.poinValid
                              ? '+ Poin harus 0–100'
                              : `Maks minimal ${row.kkm} (KKM)`}
                          </span>
                        ) : sim.isActive && sim.rataBaru !== null ? (
                          <span>
                            {sim.terdampakCount} naik
                            {sim.mentokCount > 0 ? ` · ${sim.mentokCount} mentok` : ''}
                            {sim.effectiveNonRemidi && sim.eksRemidiSkippedCount > 0
                              ? ` · ${sim.eksRemidiSkippedCount} eks-remidi dilewati`
                              : ''}
                          </span>
                        ) : (
                          <span>Nilai asli</span>
                        )}
                      </div>

                      {totalKelasCount > 1 && (
                        <button
                          type="button"
                          onClick={() => setConfirmCopyRow(row)}
                          disabled={
                            rowInvalid ||
                            saving ||
                            copyingMapelId === row.mapel_id ||
                            data?.migration_required ||
                            (draft.mode !== 'default' && modeMigrationRequired)
                          }
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Copy className="w-3 h-3" />
                          Salin ke Semua
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Save Bar */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                {dirtyRows.length > 0
                  ? `${dirtyRows.length} mapel di kelas ${selectedKelas} berubah.`
                  : 'Semua pengaturan kelas ini sudah tersimpan.'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={dirtyRows.length === 0 || saving}
                  className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-4 h-4" />
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={
                    dirtyRows.length === 0 ||
                    hasValidationError ||
                    saving ||
                    data?.migration_required
                  }
                  className="flex-1 sm:flex-none min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Menyimpan…' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={pendingKelasSwitch !== null}
        title="Perubahan Belum Disimpan"
        message={`Ada ${dirtyRows.length} perubahan kalibrasi nilai di kelas ${selectedKelas} yang belum disimpan. Pindah ke kelas ${pendingKelasSwitch ?? ''} tanpa menyimpan?`}
        confirmLabel="Pindah Tanpa Simpan"
        cancelLabel="Tetap di Kelas Ini"
        onConfirm={() => {
          const target = pendingKelasSwitch;
          setPendingKelasSwitch(null);
          if (target) void loadKelasData(target);
        }}
        onCancel={() => setPendingKelasSwitch(null)}
      />

      <ConfirmDialog
        open={confirmCopyRow !== null}
        title={
          confirmCopyRow &&
          (drafts[confirmCopyRow.mapel_id]?.poin ?? '').trim() !== '' &&
          Number(drafts[confirmCopyRow.mapel_id]?.poin ?? 0) > 0
            ? 'Salin Kalibrasi ke Semua Kelas?'
            : 'Hapus Kalibrasi di Semua Kelas?'
        }
        message={
          confirmCopyRow
            ? (() => {
                const d = drafts[confirmCopyRow.mapel_id];
                const poin = (d?.poin ?? '').trim() === '' ? 0 : Number(d.poin.trim());
                const batas = (d?.maks ?? '').trim() === '' ? 100 : Number(d.maks.trim());
                const mode = d?.mode ?? 'default';
                if (poin > 0) {
                  return `Pengaturan ${confirmCopyRow.mapel_nama} (+${poin} poin, maks ${batas}, mode ${formatModeLabel(mode, globalHanyaNonRemidi)}) akan diterapkan ke seluruh ${totalKelasCount} kelas aktif dan menimpa pengaturan sebelumnya untuk mapel ini.`;
                }
                return `Karena "+ Poin" kosong atau 0, kalibrasi untuk ${confirmCopyRow.mapel_nama} akan dihapus dari seluruh ${totalKelasCount} kelas aktif.`;
              })()
            : ''
        }
        confirmLabel={
          confirmCopyRow && Number(drafts[confirmCopyRow.mapel_id]?.poin ?? 0) > 0
            ? `Terapkan ke ${totalKelasCount} Kelas`
            : `Hapus di ${totalKelasCount} Kelas`
        }
        cancelLabel="Batal"
        tone={
          confirmCopyRow && Number(drafts[confirmCopyRow.mapel_id]?.poin ?? 0) > 0
            ? 'warning'
            : 'danger'
        }
        onConfirm={() => void handleConfirmApplyAll()}
        onCancel={() => setConfirmCopyRow(null)}
      />
    </div>
  );
}
