import {
  AlertTriangle,
  BookCheck,
  CheckCircle2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {apiFetch} from '../lib/api';
import {
  checkEydText,
  DEFAULT_EYD_CATATAN_WALI_CONFIG,
  DEFAULT_EYD_CONFIG,
  DEFAULT_EYD_IMPERATIF_LIST,
  normalizeCatatanWaliConfig,
  normalizeEydConfig,
} from '../lib/eydChecker';
import type {EydCatatanWaliConfig, EydCheckMode, EydConfig, PengaturanData} from '../types';
import {useToast} from './ToastProvider';

interface Props {
  pengaturan: PengaturanData;
  readOnly: boolean;
  onUpdated: (next: PengaturanData) => void;
}

export function AdminEydPanel({pengaturan, readOnly, onUpdated}: Props) {
  const toast = useToast();
  const [config, setConfig] = useState<EydConfig>(() =>
    normalizeEydConfig(pengaturan.eyd_config)
  );
  const [activeMode, setActiveMode] = useState<EydCheckMode>('capaian');
  const [saving, setSaving] = useState(false);

  // Tag input states (capaian)
  const [newAwalan, setNewAwalan] = useState('');
  const [newPredikat, setNewPredikat] = useState('');
  const [newExclude, setNewExclude] = useState('');
  const [newSalah, setNewSalah] = useState('');
  const [newBenar, setNewBenar] = useState('');

  // Tag input states (catatan wali)
  const [newCwAwalan, setNewCwAwalan] = useState('');
  const [newCwImperatif, setNewCwImperatif] = useState('');

  // Live tester state per mode
  const [sampleCapaian, setSampleCapaian] = useState(
    'Siswa mulai Mampu mepraktikkan kegiatan tahfidz bersama teman2 dikelas dgn baik'
  );
  const [sampleCatatan, setSampleCatatan] = useState(
    'pertahankan Semangat belajar dgn baik dan tingkatkan tugas2 dikelas'
  );

  useEffect(() => {
    setConfig(normalizeEydConfig(pengaturan.eyd_config));
  }, [pengaturan.eyd_config]);

  const cwConfig: EydCatatanWaliConfig = useMemo(
    () => normalizeCatatanWaliConfig(config.catatan_wali),
    [config.catatan_wali]
  );

  const updateCw = (updater: (prev: EydCatatanWaliConfig) => EydCatatanWaliConfig) => {
    setConfig((prev) => ({
      ...prev,
      catatan_wali: updater(normalizeCatatanWaliConfig(prev.catatan_wali)),
    }));
  };

  const sampleText = activeMode === 'capaian' ? sampleCapaian : sampleCatatan;
  const setSampleText = (val: string) => {
    if (activeMode === 'capaian') setSampleCapaian(val);
    else setSampleCatatan(val);
  };

  const sampleResult = useMemo(
    () => checkEydText(sampleText, config, activeMode),
    [sampleText, config, activeMode]
  );

  const addTags = (
    field: 'awalan_subjek' | 'kata_kerja_predikat' | 'exclude_kata',
    raw: string,
    clear: () => void
  ) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setConfig((prev) => {
      const existing = prev[field];
      const seen = new Set(existing.map((i) => i.toLowerCase()));
      const merged = [...existing];
      for (const p of parts) {
        if (seen.has(p.toLowerCase())) continue;
        seen.add(p.toLowerCase());
        merged.push(p);
      }
      return {...prev, [field]: merged};
    });
    clear();
  };

  const removeTag = (
    field: 'awalan_subjek' | 'kata_kerja_predikat' | 'exclude_kata',
    value: string
  ) => {
    setConfig((prev) => ({
      ...prev,
      [field]: prev[field].filter((i) => i !== value),
    }));
  };

  const addCwTags = (
    field: 'awalan_subjek' | 'kata_imperatif',
    raw: string,
    clear: () => void
  ) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    updateCw((prev) => {
      const existing = prev[field];
      const seen = new Set(existing.map((i) => i.toLowerCase()));
      const merged = [...existing];
      for (const p of parts) {
        if (seen.has(p.toLowerCase())) continue;
        seen.add(p.toLowerCase());
        merged.push(p);
      }
      return {...prev, [field]: merged};
    });
    clear();
  };

  const removeCwTag = (field: 'awalan_subjek' | 'kata_imperatif', value: string) => {
    updateCw((prev) => ({
      ...prev,
      [field]: prev[field].filter((i) => i !== value),
    }));
  };

  const handleAddKoreksi = () => {
    const s = newSalah.trim();
    const b = newBenar.trim();
    if (!s || !b) {
      toast.error('Isi kata salah dan kata benar terlebih dahulu.');
      return;
    }
    if (s.toLowerCase() === b.toLowerCase()) {
      toast.error('Kata salah dan kata benar tidak boleh sama.');
      return;
    }
    setConfig((prev) => {
      const filtered = prev.koreksi_kustom.filter(
        (r) => r.salah.toLowerCase() !== s.toLowerCase()
      );
      return {
        ...prev,
        koreksi_kustom: [...filtered, {salah: s, benar: b}],
      };
    });
    setNewSalah('');
    setNewBenar('');
  };

  const handleResetDefault = () => {
    if (activeMode === 'catatan_wali') {
      setConfig((prev) => ({
        ...prev,
        catatan_wali: {
          ...DEFAULT_EYD_CATATAN_WALI_CONFIG,
          awalan_subjek: [],
          kata_imperatif: [...DEFAULT_EYD_IMPERATIF_LIST],
        },
      }));
      toast.info('Aturan Catatan Wali dikembalikan ke bawaan. Klik Simpan untuk menerapkan.');
      return;
    }
    setConfig(normalizeEydConfig(DEFAULT_EYD_CONFIG));
    toast.info('Aturan dikembalikan ke bawaan. Klik Simpan untuk menerapkan.');
  };

  const handleSave = async () => {
    if (readOnly) return;
    setSaving(true);
    try {
      const res = await apiFetch<{pengaturan: PengaturanData}>(
        '/api/admin/pengaturan',
        {
          method: 'PATCH',
          body: JSON.stringify({eyd_config: config}),
        }
      );
      onUpdated(res.pengaturan);
      setConfig(normalizeEydConfig(res.pengaturan.eyd_config));
      toast.success('Aturan cek EYD berhasil disimpan.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menyimpan aturan EYD.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BookCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm sm:text-lg font-bold text-slate-900">
              Aturan Cek EYD &amp; Struktur Kalimat
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              Berjalan lokal (tanpa biaya API) dengan aturan terpisah antara Deskripsi Capaian (pola SPO diawali subjek) dan Catatan Wali Kelas (kalimat perintah/motivasi tanpa wajib subjek).
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer select-none">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={config.aktif}
            onChange={(e) => setConfig((prev) => ({...prev, aktif: e.target.checked}))}
            className="w-4 h-4 accent-teal-700 rounded cursor-pointer disabled:cursor-not-allowed"
          />
          <span className="text-xs font-semibold text-slate-800">
            {config.aktif ? 'Aktif' : 'Nonaktif'}
          </span>
        </label>
      </div>

      {pengaturan.eyd_config_migration_required && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            Kolom <code className="font-mono font-semibold">eyd_config</code> belum ada di tabel{' '}
            <code className="font-mono">smf_pengaturan</code>. Jalankan{' '}
            <code className="font-mono font-semibold">
              supabase/migrations/20261221_eyd_config.sql
            </code>{' '}
            di Supabase SQL Editor agar pengaturan kustom dapat disimpan (sementara aturan bawaan tetap aktif).
          </div>
        </div>
      )}

      {/* Profile switcher: Deskripsi Capaian vs Catatan Wali Kelas */}
      <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
        {(
          [
            {id: 'capaian', label: 'Deskripsi Capaian'},
            {id: 'catatan_wali', label: 'Catatan Wali Kelas'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveMode(tab.id)}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold text-center whitespace-nowrap transition-colors cursor-pointer ${
              activeMode === tab.id
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={`space-y-4 ${config.aktif ? '' : 'opacity-60'}`}>
        {activeMode === 'capaian' ? (
          <>
            {/* Checkboxes row: Deskripsi Capaian */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.wajib_awalan_aktif}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, wajib_awalan_aktif: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Wajib awalan subjek</div>
                  <div className="text-[11px] text-slate-500">
                    Mis. diawali &ldquo;{config.awalan_subjek[0] || 'Murid'} ...&rdquo;
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.cek_predikat_aktif}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, cek_predikat_aktif: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Cek predikat (SPO)</div>
                  <div className="text-[11px] text-slate-500">
                    Memastikan ada kata kerja capaian.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.min_kata_aktif}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, min_kata_aktif: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs flex-1">
                  <div className="font-semibold text-slate-900">Minimal jumlah kata</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={50}
                      disabled={readOnly || !config.aktif || !config.min_kata_aktif}
                      value={config.min_kata}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          min_kata: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                        }))
                      }
                      className="w-16 px-2 py-0.5 rounded-md border border-slate-300 bg-white text-xs font-mono tabular-nums disabled:bg-slate-100"
                    />
                    <span className="text-[11px] text-slate-500">kata</span>
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.wajib_kapital_awal}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, wajib_kapital_awal: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Kapital awal kalimat</div>
                  <div className="text-[11px] text-slate-500">
                    Huruf pertama dan setelah titik kapital.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.wajib_titik_akhir}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, wajib_titik_akhir: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Wajib titik akhir (.)</div>
                  <div className="text-[11px] text-slate-500">
                    Kalimat berakhir titik, tanpa tanda seru.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={config.cek_ejaan_dasar}
                  onChange={(e) =>
                    setConfig((prev) => ({...prev, cek_ejaan_dasar: e.target.checked}))
                  }
                  className="mt-0.5 w-4 h-4 accent-teal-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Ejaan &amp; spasi bawaan</div>
                  <div className="text-[11px] text-slate-500">
                    Spasi, di-/ke-, kata ulang &ldquo;2&rdquo; (masing2), kapital di tengah, singkatan, kata baku &amp; ALL CAPS.
                  </div>
                </div>
              </label>
            </div>

            {/* Awalan Subjek */}
            <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Awalan / Subjek yang Diperbolehkan
                </h3>
                <p className="text-[11px] text-slate-500">
                  Item pertama dipakai otomatis saat klik &ldquo;Rapikan&rdquo; (otomatis mengganti awalan lama seperti &ldquo;Siswa&rdquo;, &ldquo;Peserta didik&rdquo;, atau &ldquo;Ananda&rdquo;).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.awalan_subjek.length === 0 ? (
                  <span className="text-[11px] text-slate-400 italic">Belum ada awalan wajib.</span>
                ) : (
                  config.awalan_subjek.map((item, idx) => (
                    <span
                      key={item}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                        idx === 0
                          ? 'bg-teal-50 border-teal-200 text-teal-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>{item}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => removeTag('awalan_subjek', item)}
                          aria-label={`Hapus awalan ${item}`}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>
              {!readOnly && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newAwalan}
                    onChange={(e) => setNewAwalan(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTags('awalan_subjek', newAwalan, () => setNewAwalan(''));
                      }
                    }}
                    placeholder="Tambah awalan (mis. Ananda, Peserta didik)"
                    className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addTags('awalan_subjek', newAwalan, () => setNewAwalan(''))
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              )}
            </div>

            {/* Kata kerja / predikat */}
            <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Daftar Kata Kerja / Predikat Capaian ({config.kata_kerja_predikat.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Dipakai untuk pemeriksaan SPO sederhana (minimal memuat salah satu kata ini setelah subjek).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {config.kata_kerja_predikat.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border bg-slate-50 border-slate-200 text-slate-700"
                  >
                    <span>{item}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeTag('kata_kerja_predikat', item)}
                        aria-label={`Hapus predikat ${item}`}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {!readOnly && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newPredikat}
                    onChange={(e) => setNewPredikat(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTags('kata_kerja_predikat', newPredikat, () => setNewPredikat(''));
                      }
                    }}
                    placeholder="Tambah kata kerja (pisah koma, mis. terlatih, tekun)"
                    className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addTags('kata_kerja_predikat', newPredikat, () => setNewPredikat(''))
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Catatan Wali Kelas header toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-teal-50/40 border border-teal-200/80">
              <p className="text-[11px] sm:text-xs text-teal-950">
                Mode khusus <strong>Catatan Wali Kelas</strong>: bawaan tidak mewajibkan awalan &ldquo;Murid&rdquo;, memperbolehkan tanda seru (!), dan memeriksa kata perintah/saran/motivasi.
              </p>
              <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={readOnly || !config.aktif}
                  checked={cwConfig.aktif}
                  onChange={(e) =>
                    updateCw((prev) => ({...prev, aktif: e.target.checked}))
                  }
                  className="w-4 h-4 accent-teal-700"
                />
                <span className="text-xs font-semibold text-teal-900">
                  {cwConfig.aktif ? 'Aktif' : 'Nonaktif'}
                </span>
              </label>
            </div>

            <div className={`space-y-4 ${cwConfig.aktif ? '' : 'opacity-60'}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.wajib_awalan_aktif}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, wajib_awalan_aktif: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Wajib awalan tertentu</div>
                    <div className="text-[11px] text-slate-500">
                      Bawaan nonaktif agar bebas memakai kalimat perintah.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.cek_predikat_aktif}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, cek_predikat_aktif: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Cek kata perintah / saran</div>
                    <div className="text-[11px] text-slate-500">
                      Mis. pertahankan, tingkatkan, biasakan, tetap, semoga.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.min_kata_aktif}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, min_kata_aktif: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs flex-1">
                    <div className="font-semibold text-slate-900">Minimal jumlah kata</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        disabled={
                          readOnly || !config.aktif || !cwConfig.aktif || !cwConfig.min_kata_aktif
                        }
                        value={cwConfig.min_kata}
                        onChange={(e) =>
                          updateCw((prev) => ({
                            ...prev,
                            min_kata: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                          }))
                        }
                        className="w-16 px-2 py-0.5 rounded-md border border-slate-300 bg-white text-xs font-mono tabular-nums disabled:bg-slate-100"
                      />
                      <span className="text-[11px] text-slate-500">kata</span>
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.wajib_kapital_awal}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, wajib_kapital_awal: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Kapital awal kalimat</div>
                    <div className="text-[11px] text-slate-500">
                      Huruf pertama dan setelah titik kapital.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.wajib_titik_akhir}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, wajib_titik_akhir: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Wajib tanda baca akhir</div>
                    <div className="text-[11px] text-slate-500">
                      Berakhir titik (.) atau tanda seru (!).
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly || !config.aktif || !cwConfig.aktif}
                    checked={cwConfig.cek_ejaan_dasar}
                    onChange={(e) =>
                      updateCw((prev) => ({...prev, cek_ejaan_dasar: e.target.checked}))
                    }
                    className="mt-0.5 w-4 h-4 accent-teal-700"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">Ejaan &amp; spasi bawaan</div>
                    <div className="text-[11px] text-slate-500">
                      Spasi, di-/ke-, kata ulang &ldquo;2&rdquo;, kapital di tengah, singkatan &amp; ALL CAPS.
                    </div>
                  </div>
                </label>
              </div>

              {/* Optional Awalan Catatan Wali */}
              {cwConfig.wajib_awalan_aktif && (
                <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Awalan Catatan Wali yang Diperbolehkan
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Opsional bila sekolah mewajibkan awalan tertentu (mis. &ldquo;Ananda&rdquo; atau &ldquo;Pertahankan&rdquo;).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cwConfig.awalan_subjek.length === 0 ? (
                      <span className="text-[11px] text-slate-400 italic">Belum ada awalan wajib.</span>
                    ) : (
                      cwConfig.awalan_subjek.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border bg-slate-50 border-slate-200 text-slate-700"
                        >
                          <span>{item}</span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => removeCwTag('awalan_subjek', item)}
                              aria-label={`Hapus awalan catatan ${item}`}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))
                    )}
                  </div>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCwAwalan}
                        onChange={(e) => setNewCwAwalan(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCwTags('awalan_subjek', newCwAwalan, () => setNewCwAwalan(''));
                          }
                        }}
                        placeholder="Tambah awalan (pisah koma)"
                        className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          addCwTags('awalan_subjek', newCwAwalan, () => setNewCwAwalan(''))
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Daftar Kata Perintah / Saran / Motivasi */}
              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Daftar Kata Perintah / Saran / Motivasi ({cwConfig.kata_imperatif.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Minimal salah satu kata ini muncul pada Catatan Wali Kelas agar selaras dengan nada bimbingan/motivasi.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {cwConfig.kata_imperatif.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border bg-slate-50 border-slate-200 text-slate-700"
                    >
                      <span>{item}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => removeCwTag('kata_imperatif', item)}
                          aria-label={`Hapus kata perintah ${item}`}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                {!readOnly && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCwImperatif}
                      onChange={(e) => setNewCwImperatif(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCwTags('kata_imperatif', newCwImperatif, () => setNewCwImperatif(''));
                        }
                      }}
                      placeholder="Tambah kata perintah/saran (pisah koma, mis. perkuat, jaga, biasakan)"
                      className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addCwTags('kata_imperatif', newCwImperatif, () => setNewCwImperatif(''))
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Shared lists across both modes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
          {/* Exclude Kata */}
          <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                Daftar Pengecualian / Exclude (Berlaku Semua Mode)
              </h3>
              <p className="text-[11px] text-slate-500">
                Istilah di sini tidak akan ditandai atau diubah otomatis.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {config.exclude_kata.length === 0 ? (
                <span className="text-[11px] text-slate-400 italic">Belum ada pengecualian.</span>
              ) : (
                config.exclude_kata.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border bg-slate-50 border-slate-200 text-slate-700"
                  >
                    <span>{item}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeTag('exclude_kata', item)}
                        aria-label={`Hapus pengecualian ${item}`}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))
              )}
            </div>
            {!readOnly && (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newExclude}
                  onChange={(e) => setNewExclude(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTags('exclude_kata', newExclude, () => setNewExclude(''));
                    }
                  }}
                  placeholder="Tambah istilah (pisah koma)"
                  className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addTags('exclude_kata', newExclude, () => setNewExclude(''))
                  }
                  className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            )}
          </div>

          {/* Kamus koreksi kustom */}
          <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                Kamus Koreksi Kustom (Berlaku Semua Mode)
              </h3>
              <p className="text-[11px] text-slate-500">
                Menambah atau menimpa koreksi bawaan (mis. singkatan/istilah lokal sekolah).
              </p>
            </div>
            {config.koreksi_kustom.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {config.koreksi_kustom.map((r) => (
                  <span
                    key={r.salah}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border bg-teal-50/60 border-teal-200 text-slate-800"
                  >
                    <span className="line-through text-red-700">{r.salah}</span>
                    <span className="text-slate-400">&rarr;</span>
                    <span className="font-semibold text-teal-900">{r.benar}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            koreksi_kustom: prev.koreksi_kustom.filter(
                              (item) => item.salah !== r.salah
                            ),
                          }))
                        }
                        aria-label={`Hapus koreksi ${r.salah}`}
                        className="ml-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            {!readOnly && (
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-1.5">
                <input
                  type="text"
                  value={newSalah}
                  onChange={(e) => setNewSalah(e.target.value)}
                  placeholder="Kata salah"
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="text"
                  value={newBenar}
                  onChange={(e) => setNewBenar(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddKoreksi();
                    }
                  }}
                  placeholder="Kata benar"
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddKoreksi}
                  className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Tester */}
        <div className="p-3.5 rounded-xl border border-teal-200 bg-teal-50/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-teal-950">
              Uji Coba Langsung ({activeMode === 'capaian' ? 'Deskripsi Capaian' : 'Catatan Wali Kelas'})
            </span>
            {sampleResult.canAutoFix && (
              <button
                type="button"
                onClick={() => setSampleText(sampleResult.fixedText)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-teal-300 bg-white hover:bg-teal-50 text-[11px] font-semibold text-teal-900 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-teal-700" />
                <span>Terapkan Rapikan</span>
              </button>
            )}
          </div>
          <input
            type="text"
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Ketik contoh kalimat untuk menguji aturan..."
            className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs"
          />
          {sampleText.trim().length > 0 &&
            (sampleResult.issues.length === 0 ? (
              <div className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Kalimat sudah sesuai aturan EYD.</span>
              </div>
            ) : (
              <div className="space-y-1 text-[11px] text-amber-900">
                <div>
                  <strong>{sampleResult.issues.length} saran:</strong>{' '}
                  {sampleResult.issues.map((i) => i.message).join(' ')}
                </div>
                {sampleResult.canAutoFix && (
                  <div className="text-slate-700">
                    Hasil rapikan:{' '}
                    <span className="font-semibold text-teal-900">
                      &ldquo;{sampleResult.fixedText}&rdquo;
                    </span>
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Aturan EYD'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {activeMode === 'catatan_wali' ? 'Reset Catatan Wali' : 'Reset Bawaan'}
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
