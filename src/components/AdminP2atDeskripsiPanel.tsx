import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {apiFetch, invalidateApiCache} from '../lib/api';
import {
  composeP2atDeskripsi,
  DEFAULT_P2AT_TEMPLATES,
  normalizeP2atTemplates,
} from '../lib/p2atDeskripsi';
import type {
  P2atAdminOverviewResponse,
  P2atPreviewStatus,
  PengaturanData,
  ProgramLevelDeskripsiItem,
  SiswaIdentitas,
} from '../types';
import {ConfirmDialog} from './ConfirmDialog';
import {useToast} from './ToastProvider';

interface Props {
  pengaturan: PengaturanData;
  allSiswa: SiswaIdentitas[];
  onPengaturanChanged?: (next: PengaturanData) => void;
  onDataChanged?: () => void;
}

type SubView = 'preview' | 'bank' | 'level';

const SAMPLE_RAW_KALAM =
  "Mampu memahami pengertian dan syarat kalam serta membedakan isim, fi'il, dan huruf.";

function parseTsvLines(raw: string): string[][] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.trim().length > 0)
    .map((line) => line.split('\t').map((cell) => cell.trim()));
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNameClient(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

function normalizeNisnClient(raw?: string): string {
  return String(raw ?? '')
    .replace(/\s+/g, '')
    .trim();
}

const STATUS_META: Record<P2atPreviewStatus, {label: string; cls: string}> = {
  siap: {
    label: 'Siap',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  terisi: {
    label: 'Sudah Terisi',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  no_nilai: {
    label: 'Menunggu Nilai P2AT',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  no_kelas_program: {
    label: 'Belum Dipetakan Kelas Program',
    cls: 'bg-red-50 text-red-800 border-red-200',
  },
  no_level: {
    label: 'Belum Ada Level',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  no_bank: {
    label: 'Level Belum di Bank',
    cls: 'bg-red-50 text-red-800 border-red-200',
  },
};

export function AdminP2atDeskripsiPanel({
  pengaturan,
  allSiswa,
  onPengaturanChanged,
  onDataChanged,
}: Props) {
  const toast = useToast();
  const [subView, setSubView] = useState<SubView>('preview');
  const [data, setData] = useState<P2atAdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Preview filters & generate state
  const [filterKelas, setFilterKelas] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | P2atPreviewStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);

  // Bank import state
  const [bankRawTsv, setBankRawTsv] = useState('');
  const [savingBank, setSavingBank] = useState(false);
  const [bankErrors, setBankErrors] = useState<string[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [confirmDeleteBank, setConfirmDeleteBank] = useState<ProgramLevelDeskripsiItem | null>(
    null
  );

  // Student level import state
  const [levelRawTsv, setLevelRawTsv] = useState('');
  const [savingLevel, setSavingLevel] = useState(false);
  const [levelErrors, setLevelErrors] = useState<string[]>([]);

  // Template editor state
  const [templateDraft, setTemplateDraft] = useState<Record<string, string>>(() =>
    normalizeP2atTemplates(pengaturan.template_deskripsi_p2at)
  );
  const [templateDirty, setTemplateDirty] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const loadData = useCallback(
    async (kelasParam: string) => {
      setLoading(true);
      try {
        const qs = kelasParam && kelasParam !== 'ALL' ? `?kelas=${encodeURIComponent(kelasParam)}` : '';
        const res = await apiFetch<P2atAdminOverviewResponse>(`/api/admin/p2at-deskripsi${qs}`);
        setData(res);
        if (!templateDirty) {
          setTemplateDraft(normalizeP2atTemplates(res.templates));
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Gagal memuat data deskripsi P2AT.');
      } finally {
        setLoading(false);
      }
    },
    [toast, templateDirty]
  );

  useEffect(() => {
    void loadData(filterKelas);
  }, [loadData, filterKelas]);

  const migrationNeeded = Boolean(
    data?.bank_migration_required ||
      data?.level_migration_required ||
      data?.template_migration_required
  );

  const predicateKeys = useMemo(() => {
    const keys = new Set<string>(['Sangat Baik', 'Baik', 'Cukup']);
    for (const rule of data?.konversi_config?.aturan || []) {
      const p = (rule.predikat || '').trim();
      if (p) keys.add(p);
    }
    for (const k of Object.keys(templateDraft)) {
      if (k.trim()) keys.add(k.trim());
    }
    return Array.from(keys);
  }, [data?.konversi_config?.aturan, templateDraft]);

  const rows = data?.rows ?? [];

  const counts = useMemo(() => {
    const c: Record<P2atPreviewStatus, number> = {
      siap: 0,
      terisi: 0,
      no_nilai: 0,
      no_kelas_program: 0,
      no_level: 0,
      no_bank: 0,
    };
    for (const r of rows) {
      c[r.status]++;
    }
    return c;
  }, [rows]);

  const targetGenerateCount = useMemo(
    () =>
      rows.filter((r) => {
        if (!r.generated_deskripsi) return false;
        if (r.status === 'siap') return true;
        return overwrite && r.status === 'terisi';
      }).length,
    [rows, overwrite]
  );

  const filteredPreviewRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (!q) return true;
      return (
        r.nama.toLowerCase().includes(q) ||
        r.kelas.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q) ||
        r.kelas_program.toLowerCase().includes(q) ||
        r.level_program.toLowerCase().includes(q)
      );
    });
  }, [rows, filterStatus, searchQuery]);

  // Bank TSV parsing
  const parsedBank = useMemo(() => {
    const grid = parseTsvLines(bankRawTsv);
    if (grid.length < 2) return {headers: [] as string[], rows: [] as Array<{kelas_program: string; level: string; deskripsi: string}>};
    const headers = grid[0];
    const norm = headers.map(normalizeHeader);
    const kpIdx = norm.findIndex((h) => ['kelas program', 'program kelas', 'kelas', 'program'].includes(h));
    const lvIdx = norm.findIndex((h) => ['level', 'level progres', 'materi', 'bab', 'jilid', 'juz'].includes(h));
    const dIdx = norm.findIndex((h) => ['deskripsi', 'deskripsi mentah', 'capaian', 'keterangan'].includes(h));
    const cKp = kpIdx >= 0 ? kpIdx : 0;
    const cLv = lvIdx >= 0 ? lvIdx : 1;
    const cD = dIdx >= 0 ? dIdx : 2;
    const parsedRows = grid.slice(1).map((cells) => ({
      kelas_program: cells[cKp] || '',
      level: cells[cLv] || '',
      deskripsi: cells[cD] || '',
    }));
    return {headers, rows: parsedRows};
  }, [bankRawTsv]);

  const filteredBankList = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return (data?.bank ?? []).filter((item) => {
      if (!q) return true;
      return (
        item.kelas_program.toLowerCase().includes(q) ||
        item.level.toLowerCase().includes(q) ||
        item.deskripsi_mentah.toLowerCase().includes(q)
      );
    });
  }, [data?.bank, bankSearch]);

  // Student Level TSV parsing + lookup
  const studentLookup = useMemo(() => {
    const byNisn = new Map<string, SiswaIdentitas>();
    const byKelasNama = new Map<string, SiswaIdentitas>();
    for (const s of allSiswa) {
      const nisn = normalizeNisnClient(s.nisn);
      if (nisn && !byNisn.has(nisn)) byNisn.set(nisn, s);
      byKelasNama.set(`${s.kelas}|${normalizeNameClient(s.nama)}`, s);
    }
    return {byNisn, byKelasNama};
  }, [allSiswa]);

  const parsedLevel = useMemo(() => {
    const grid = parseTsvLines(levelRawTsv);
    if (grid.length < 2) {
      return {
        headers: [] as string[],
        rows: [] as Array<{
          nisn: string;
          kelas: string;
          nama: string;
          level: string;
          matchStatus: 'nisn' | 'nama' | 'not_found';
          matchedLabel?: string;
        }>,
      };
    }
    const headers = grid[0];
    const norm = headers.map(normalizeHeader);
    const nisnIdx = norm.findIndex((h) => h === 'nisn');
    const kelasIdx = norm.findIndex((h) => ['kelas', 'rombel', 'kelas reguler'].includes(h));
    const namaIdx = norm.findIndex((h) => ['nama', 'nama siswa', 'nama peserta didik'].includes(h));
    const lvIdx = norm.findIndex((h) => ['level', 'level progres', 'materi', 'bab', 'jilid', 'juz'].includes(h));

    const hasNamed = nisnIdx >= 0 || kelasIdx >= 0 || namaIdx >= 0 || lvIdx >= 0;
    const cNisn = hasNamed ? nisnIdx : 0;
    const cKelas = hasNamed ? kelasIdx : 1;
    const cNama = hasNamed ? namaIdx : 2;
    const cLv = lvIdx >= 0 ? lvIdx : 3;

    const parsedRows = grid.slice(1).map((cells) => {
      const nisn = cNisn >= 0 ? cells[cNisn] || '' : '';
      const kelas = cKelas >= 0 ? cells[cKelas] || '' : '';
      const nama = cNama >= 0 ? cells[cNama] || '' : '';
      const level = cLv >= 0 ? cells[cLv] || '' : '';
      const cleanNisn = normalizeNisnClient(nisn);
      const byNisn = cleanNisn ? studentLookup.byNisn.get(cleanNisn) : undefined;
      if (byNisn) {
        return {nisn, kelas, nama, level, matchStatus: 'nisn' as const, matchedLabel: `${byNisn.nama} (${byNisn.kelas})`};
      }
      const byName =
        kelas && nama
          ? studentLookup.byKelasNama.get(`${kelas}|${normalizeNameClient(nama)}`)
          : undefined;
      if (byName) {
        return {nisn, kelas, nama, level, matchStatus: 'nama' as const, matchedLabel: `${byName.nama} (${byName.kelas})`};
      }
      return {nisn, kelas, nama, level, matchStatus: 'not_found' as const};
    });
    return {headers, rows: parsedRows};
  }, [levelRawTsv, studentLookup]);

  const handleLoadBankSample = () => {
    setBankErrors([]);
    setBankRawTsv(
      [
        'Kelas Program\tLevel\tDeskripsi',
        "At-Tashil\tKalam\tMampu memahami pengertian dan syarat kalam serta membedakan isim, fi'il, dan huruf.",
        "At-Tashil\tI'rab\tMampu mengenali macam-macam i'rab beserta tandanya serta membedakan kata mu'rab dan mabni.",
      ].join('\n')
    );
  };

  const handleLoadLevelSample = () => {
    setLevelErrors([]);
    setLevelRawTsv(
      [
        'NISN\tKelas\tNama Siswa\tLevel',
        '0123456789\t7A\tAhmad Fauzi\tKalam',
        '0123456790\t7A\tSiti Aminah\tI\'rab',
      ].join('\n')
    );
  };

  const handleImportBank = async () => {
    if (parsedBank.rows.length === 0) return;
    setSavingBank(true);
    setBankErrors([]);
    try {
      const res = await apiFetch<{upserted: number; errors: string[]}>(
        '/api/admin/p2at-deskripsi/import-bank',
        {
          method: 'POST',
          body: JSON.stringify({rows: parsedBank.rows}),
        }
      );
      setBankErrors(res.errors);
      toast.success(`${res.upserted} baris bank deskripsi P2AT berhasil disimpan.`);
      setBankRawTsv('');
      await loadData(filterKelas);
      onDataChanged?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengimpor bank deskripsi P2AT.';
      setBankErrors([msg]);
      toast.error(msg);
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBankItem = async () => {
    const target = confirmDeleteBank;
    if (!target) return;
    setConfirmDeleteBank(null);
    try {
      await apiFetch(`/api/admin/p2at-deskripsi/bank/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
      });
      toast.success(`Level "${target.level}" (${target.kelas_program}) dihapus dari bank.`);
      await loadData(filterKelas);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus item bank deskripsi.');
    }
  };

  const handleImportLevel = async () => {
    if (parsedLevel.rows.length === 0) return;
    setSavingLevel(true);
    setLevelErrors([]);
    try {
      const res = await apiFetch<{
        updated: number;
        matched_by_nisn: number;
        matched_by_name: number;
        errors: string[];
      }>('/api/admin/p2at-deskripsi/import-level', {
        method: 'POST',
        body: JSON.stringify({
          rows: parsedLevel.rows.map((r) => ({
            nisn: r.nisn,
            kelas: r.kelas,
            nama: r.nama,
            level: r.level,
          })),
        }),
      });
      setLevelErrors(res.errors);
      toast.success(
        `Level progres diperbarui untuk ${res.updated} siswa (${res.matched_by_nisn} via NISN, ${res.matched_by_name} via Nama).`
      );
      if (res.errors.length === 0) {
        setLevelRawTsv('');
      }
      await loadData(filterKelas);
      onDataChanged?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengimpor level siswa.';
      setLevelErrors([msg]);
      toast.error(msg);
    } finally {
      setSavingLevel(false);
    }
  };

  const handleSaveTemplates = async () => {
    setSavingTemplate(true);
    try {
      const res = await apiFetch<{pengaturan: PengaturanData}>('/api/admin/pengaturan', {
        method: 'PATCH',
        body: JSON.stringify({template_deskripsi_p2at: templateDraft}),
      });
      setTemplateDirty(false);
      onPengaturanChanged?.(res.pengaturan);
      toast.success('Pola kalimat deskripsi P2AT berhasil disimpan.');
      await loadData(filterKelas);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pola kalimat P2AT.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleGenerate = async () => {
    setConfirmGenerateOpen(false);
    if (targetGenerateCount === 0) return;
    setGenerating(true);
    try {
      const res = await apiFetch<{updated: number; skipped: number; overwrite: boolean}>(
        '/api/admin/p2at-deskripsi/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            kelas: filterKelas,
            overwrite,
          }),
        }
      );
      invalidateApiCache(['/api/rapor-kelas']);
      toast.success(
        `Berhasil mengisi deskripsi P2AT untuk ${res.updated} siswa${
          filterKelas !== 'ALL' ? ` kelas ${filterKelas}` : ''
        }.`
      );
      await loadData(filterKelas);
      onDataChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal generate deskripsi P2AT.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <BookOpenText className="w-4 h-4 sm:w-5 sm:h-5 text-teal-700 shrink-0" />
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Deskripsi P2AT Berbasis Level
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Impor bank deskripsi per <span className="font-semibold">Kelas Program × Level</span>{' '}
              dan level progres tiap siswa, lalu rangkai otomatis dengan predikat dari nilai{' '}
              <span className="font-semibold text-slate-800">
                {data?.konversi_mapel_nama || 'P2AT'}
              </span>
              . Di cetak rapor tetap tampil nama Kelas Program saja (Level disimpan terpisah).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData(filterKelas)}
            disabled={loading}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {migrationNeeded && (
          <div className="flex items-start gap-2.5 p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="leading-relaxed">
              Fitur ini memerlukan migrasi database. Jalankan{' '}
              <span className="font-mono text-[11px] sm:text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                supabase/migrations/20261223_p2at_level_deskripsi.sql
              </span>{' '}
              di Supabase SQL Editor agar Bank Deskripsi, Level Siswa, dan Pola Kalimat dapat disimpan.
            </div>
          </div>
        )}

        {/* Sub-view tabs */}
        <div className="flex overflow-x-auto sm:inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl max-w-full">
          {(
            [
              {id: 'preview', label: `Generate & Pratinjau (${rows.length})`},
              {id: 'bank', label: `Bank Deskripsi (${data?.bank.length ?? 0})`},
              {id: 'level', label: 'Impor Level & Pola Kalimat'},
            ] as Array<{id: SubView; label: string}>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`min-h-[34px] px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === t.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* SUB-VIEW 1: GENERATE & PREVIEW */}
        {subView === 'preview' && (
          <div className="space-y-3.5">
            {/* Summary line */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span>
                <strong className="text-emerald-700">{counts.siap}</strong> siap
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <strong className="text-slate-800">{counts.terisi}</strong> sudah terisi
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <strong className="text-amber-700">{counts.no_nilai}</strong> menunggu nilai
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <strong className="text-amber-700">{counts.no_level}</strong> belum ada level
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <strong className="text-red-700">{counts.no_bank}</strong> belum di bank
              </span>
              {counts.no_kelas_program > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>
                    <strong className="text-red-700">{counts.no_kelas_program}</strong> belum dipetakan
                  </span>
                </>
              )}
            </div>

            {/* Filters + Action bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter kelas"
                  value={filterKelas}
                  onChange={(e) => setFilterKelas(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Kelas</option>
                  {(data?.kelas_list ?? []).map((k) => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter status"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'ALL' | P2atPreviewStatus)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="siap">Siap ({counts.siap})</option>
                  <option value="terisi">Sudah Terisi ({counts.terisi})</option>
                  <option value="no_nilai">Menunggu Nilai ({counts.no_nilai})</option>
                  <option value="no_level">Belum Ada Level ({counts.no_level})</option>
                  <option value="no_bank">Level Belum di Bank ({counts.no_bank})</option>
                  <option value="no_kelas_program">Belum Dipetakan ({counts.no_kelas_program})</option>
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama / level..."
                    className="min-h-[38px] pl-8 pr-3 w-44 sm:w-52 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwrite}
                    onChange={(e) => setOverwrite(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span>Timpa deskripsi yang sudah terisi</span>
                </label>
                <button
                  type="button"
                  disabled={
                    generating ||
                    targetGenerateCount === 0 ||
                    Boolean(data?.bank_migration_required || data?.level_migration_required)
                  }
                  onClick={() => {
                    if (overwrite && counts.terisi > 0) {
                      setConfirmGenerateOpen(true);
                    } else {
                      void handleGenerate();
                    }
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generating ? 'Menyimpan…' : `Terapkan Deskripsi (${targetGenerateCount})`}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : filteredPreviewRows.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Tidak ada siswa yang sesuai filter.
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-auto max-h-[500px] border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase text-[11px] tracking-wide">
                        <th className="py-2.5 px-3 bg-slate-50">Siswa</th>
                        <th className="py-2.5 px-2.5 bg-slate-50 whitespace-nowrap">Kelas Program</th>
                        <th className="py-2.5 px-2.5 bg-slate-50 whitespace-nowrap">Level</th>
                        <th className="py-2.5 px-2.5 bg-slate-50 text-center whitespace-nowrap">
                          Nilai / Predikat
                        </th>
                        <th className="py-2.5 px-3 bg-slate-50">Pratinjau Deskripsi</th>
                        <th className="py-2.5 px-3 bg-slate-50 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPreviewRows.map((row) => {
                        const meta = STATUS_META[row.status];
                        return (
                          <tr key={row.siswa_id} className="hover:bg-slate-50/70 align-top">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{row.nama}</div>
                              <div className="text-[11px] text-slate-500">
                                {row.kelas}
                                {row.nisn ? ` · ${row.nisn}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <div className="font-medium text-slate-800">
                                {row.kelas_program || '—'}
                              </div>
                              {row.program && (
                                <div className="text-[10px] text-slate-400">{row.program}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap font-medium text-teal-800">
                              {row.level_program || '—'}
                            </td>
                            <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                              <div className="font-semibold text-slate-800 tabular-nums">
                                {row.nilai_p2at ?? '—'}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {row.predikat || 'Belum ada'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 max-w-md">
                              {row.status === 'terisi' && !overwrite ? (
                                <div className="text-slate-700 leading-relaxed">
                                  {row.existing_keterangan}
                                </div>
                              ) : row.generated_deskripsi ? (
                                <div className="text-slate-800 leading-relaxed">
                                  {row.generated_deskripsi}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.cls}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="md:hidden space-y-2.5">
                  {filteredPreviewRows.map((row) => {
                    const meta = STATUS_META[row.status];
                    return (
                      <div
                        key={row.siswa_id}
                        className="rounded-xl border border-slate-200 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-xs text-slate-900">{row.nama}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.kelas} · {row.kelas_program || 'Belum dipetakan'}
                              {row.level_program ? ` · Level: ${row.level_program}` : ''}
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Nilai {data?.konversi_mapel_nama || 'P2AT'}:{' '}
                          <strong className="tabular-nums">{row.nilai_p2at ?? '—'}</strong> (
                          {row.predikat || 'Belum ada predikat'})
                        </div>
                        {(row.status === 'terisi' && !overwrite
                          ? row.existing_keterangan
                          : row.generated_deskripsi) && (
                          <div className="text-[11px] text-slate-800 bg-slate-50 border border-slate-100 rounded-lg p-2 leading-relaxed">
                            {row.status === 'terisi' && !overwrite
                              ? row.existing_keterangan
                              : row.generated_deskripsi}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* SUB-VIEW 2: BANK DESKRIPSI (TSV) */}
        {subView === 'bank' && (
          <div className="space-y-4">
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Impor TSV Bank Deskripsi per Level
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Format 3 kolom: <code className="font-mono">Kelas Program [Tab] Level [Tab] Deskripsi</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadBankSample}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer self-start shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Isi Contoh Format
                </button>
              </div>
              <textarea
                rows={4}
                value={bankRawTsv}
                onChange={(e) => setBankRawTsv(e.target.value)}
                placeholder="Tempel salinan 3 kolom dari Excel (beserta header) di sini..."
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-[11px] sm:text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              {parsedBank.rows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Pratinjau: {parsedBank.rows.length} baris
                    </span>
                    <button
                      type="button"
                      disabled={savingBank || Boolean(data?.bank_migration_required)}
                      onClick={() => void handleImportBank()}
                      className="min-h-[36px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {savingBank ? 'Menyimpan…' : 'Simpan Bank Deskripsi'}
                    </button>
                  </div>
                  <div className="overflow-auto max-h-60 border border-slate-200 rounded-xl bg-white">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                        <tr className="font-semibold text-slate-700">
                          <th className="py-2 px-3 w-10">#</th>
                          <th className="py-2 px-3 whitespace-nowrap">Kelas Program</th>
                          <th className="py-2 px-3 whitespace-nowrap">Level</th>
                          <th className="py-2 px-3">Deskripsi Mentah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedBank.rows.map((r, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                            <td className="py-2 px-3 whitespace-nowrap font-medium">
                              {r.kelas_program}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap text-teal-800 font-medium">
                              {r.level}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{r.deskripsi}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {bankErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  {bankErrors.map((e, i) => (
                    <div key={i}>• {e}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Existing bank table */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Bank Deskripsi Tersimpan ({data?.bank.length ?? 0})
                </h3>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Cari kelas / level..."
                    className="min-h-[36px] pl-8 pr-3 w-full sm:w-56 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>
              {filteredBankList.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Belum ada data bank deskripsi.
                </div>
              ) : (
                <div className="overflow-auto max-h-96 border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                      <tr className="font-semibold text-slate-600">
                        <th className="py-2.5 px-3 whitespace-nowrap">Kelas Program</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">Level</th>
                        <th className="py-2.5 px-3">Deskripsi Mentah</th>
                        <th className="py-2.5 px-3 text-right w-16">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBankList.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                            {item.kelas_program}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-medium text-teal-800">
                            {item.level}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 leading-relaxed">
                            {item.deskripsi_mentah}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              aria-label={`Hapus ${item.level}`}
                              onClick={() => setConfirmDeleteBank(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUB-VIEW 3: IMPOR LEVEL SISWA & POLA KALIMAT */}
        {subView === 'level' && (
          <div className="space-y-4">
            {/* Import Level Siswa */}
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Impor TSV Level Progres Siswa (1 Siswa = 1 Level)
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Format: <code className="font-mono">NISN [Tab] Kelas [Tab] Nama Siswa [Tab] Level</code>. Pencocokan memprioritaskan NISN (fallback Kelas + Nama).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadLevelSample}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer self-start shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Isi Contoh Format
                </button>
              </div>
              <textarea
                rows={4}
                value={levelRawTsv}
                onChange={(e) => setLevelRawTsv(e.target.value)}
                placeholder="Tempel data level siswa dari Excel (beserta baris judul) di sini..."
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-[11px] sm:text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              {parsedLevel.rows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      Pratinjau: semua {parsedLevel.rows.length} baris · Cocok:{' '}
                      <span className="text-emerald-700">
                        {parsedLevel.rows.filter((r) => r.matchStatus !== 'not_found').length}
                      </span>{' '}
                      · Tidak ditemukan:{' '}
                      <span className="text-red-700">
                        {parsedLevel.rows.filter((r) => r.matchStatus === 'not_found').length}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={savingLevel || Boolean(data?.level_migration_required)}
                      onClick={() => void handleImportLevel()}
                      className="min-h-[36px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {savingLevel ? 'Menyimpan…' : 'Simpan Level Siswa'}
                    </button>
                  </div>
                  <div className="overflow-auto max-h-72 border border-slate-200 rounded-xl bg-white">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                        <tr className="font-semibold text-slate-700">
                          <th className="py-2 px-3 w-10">#</th>
                          <th className="py-2 px-3 whitespace-nowrap">Kecocokan</th>
                          <th className="py-2 px-3 whitespace-nowrap">NISN</th>
                          <th className="py-2 px-3 whitespace-nowrap">Kelas</th>
                          <th className="py-2 px-3 whitespace-nowrap">Nama Siswa</th>
                          <th className="py-2 px-3 whitespace-nowrap">Level</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedLevel.rows.map((r, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {r.matchStatus === 'nisn' ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                                  Cocok NISN
                                </span>
                              ) : r.matchStatus === 'nama' ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-semibold">
                                  Cocok Nama
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 text-red-800 border border-red-200 text-[10px] font-semibold">
                                  Tidak Ditemukan
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap tabular-nums">{r.nisn}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{r.kelas}</td>
                            <td className="py-2 px-3 whitespace-nowrap font-medium">{r.nama}</td>
                            <td className="py-2 px-3 whitespace-nowrap text-teal-800 font-semibold">
                              {r.level}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {levelErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  <div className="font-semibold">Catatan / Baris Bermasalah:</div>
                  {levelErrors.map((e, i) => (
                    <div key={i}>• {e}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Pola Kalimat per Predikat */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Pola Kalimat per Predikat
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Gunakan <code className="font-mono">{'{deskripsi}'}</code> sebagai tempat inti
                    kalimat (awalan &ldquo;Mampu &rdquo; dan titik akhir dibersihkan otomatis). Opsional:{' '}
                    <code className="font-mono">{'{level}'}</code>,{' '}
                    <code className="font-mono">{'{kelas_program}'}</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTemplateDraft({...DEFAULT_P2AT_TEMPLATES});
                    setTemplateDirty(true);
                  }}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer self-start shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Default
                </button>
              </div>

              <div className="space-y-3">
                {predicateKeys.map((pred) => {
                  const val = templateDraft[pred] ?? '';
                  const sample = composeP2atDeskripsi({
                    rawDeskripsi: SAMPLE_RAW_KALAM,
                    predikat: pred,
                    level: 'Kalam',
                    kelasProgram: 'At-Tashil',
                    templates: {...templateDraft, [pred]: val},
                  });
                  return (
                    <div key={pred} className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-800">{pred}</label>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          setTemplateDraft((prev) => ({...prev, [pred]: e.target.value}));
                          setTemplateDirty(true);
                        }}
                        className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                      <div className="text-[11px] text-slate-500 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{sample}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={
                    !templateDirty ||
                    savingTemplate ||
                    Boolean(data?.template_migration_required)
                  }
                  onClick={() => void handleSaveTemplates()}
                  className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingTemplate ? 'Menyimpan…' : 'Simpan Pola Kalimat'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmGenerateOpen}
        title="Timpa Deskripsi P2AT yang Sudah Terisi?"
        message={`Aksi ini akan memperbarui ${targetGenerateCount} deskripsi P2AT${
          filterKelas !== 'ALL' ? ` di kelas ${filterKelas}` : ''
        }, termasuk mengganti deskripsi lama yang sudah terisi.`}
        confirmLabel={`Terapkan (${targetGenerateCount})`}
        cancelLabel="Batal"
        tone="warning"
        onConfirm={() => void handleGenerate()}
        onCancel={() => setConfirmGenerateOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteBank !== null}
        title="Hapus Item Bank Deskripsi?"
        message={
          confirmDeleteBank
            ? `Hapus deskripsi untuk ${confirmDeleteBank.kelas_program} — Level "${confirmDeleteBank.level}"?`
            : ''
        }
        confirmLabel="Hapus"
        cancelLabel="Batal"
        tone="danger"
        onConfirm={() => void handleDeleteBankItem()}
        onCancel={() => setConfirmDeleteBank(null)}
      />
    </div>
  );
}
