import {RotateCcw, Save, SlidersHorizontal, X} from 'lucide-react';
import {
  DEFAULT_RAPOR_PRINT_CONFIG,
  RAPOR_PRINT_FONT_OPTIONS,
  RAPOR_PRINT_PRESETS,
  type RaporPrintConfig,
  type RaporPrintFontKey,
} from '../lib/raporPrintConfig';

interface Props {
  config: RaporPrintConfig;
  isAdmin: boolean;
  saving: boolean;
  dirty: boolean;
  migrationRequired?: boolean;
  hasLocalOverride: boolean;
  onChange: (next: RaporPrintConfig) => void;
  onSaveGlobal: () => void;
  onResetToSchoolDefault: () => void;
  onClose: () => void;
}

export function RaporPrintSettingsPanel({
  config,
  isAdmin,
  saving,
  dirty,
  migrationRequired,
  hasLocalOverride,
  onChange,
  onSaveGlobal,
  onResetToSchoolDefault,
  onClose,
}: Props) {
  const update = <K extends keyof RaporPrintConfig>(key: K, value: RaporPrintConfig[K]) => {
    onChange({...config, [key]: value});
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3.5 print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-display text-xs sm:text-sm font-bold text-slate-900">
              Pengaturan Tampilan Cetak Rapor
            </div>
            <div className="text-[11px] text-slate-500">
              Perubahan langsung terlihat di pratinjau A4 di bawah.
              {!isAdmin && ' Pengaturan ini tersimpan di browser Anda.'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pengaturan cetak rapor"
          className="min-h-[32px] min-w-[32px] rounded-lg text-slate-500 hover:bg-slate-200/70 inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isAdmin && migrationRequired && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
          Kolom <code className="font-mono bg-amber-100 px-1 rounded">rapor_print_config</code>{' '}
          belum aktif di Supabase. Jalankan{' '}
          <code className="font-mono bg-amber-100 px-1 rounded">
            supabase/migrations/20261224_rapor_print_config.sql
          </code>{' '}
          agar pengaturan dapat disimpan permanen untuk semua akun.
        </div>
      )}

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-500 mr-1">Preset Cepat:</span>
        {RAPOR_PRINT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChange({...config, ...preset.patch})}
            title={preset.desc}
            className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 bg-white hover:border-teal-500 hover:text-teal-800 text-[11px] font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Controls grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
        {/* Column 1: Font */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Jenis Huruf
          </div>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Font Isi Rapor</span>
            <select
              value={config.font_family}
              onChange={(e) => update('font_family', e.target.value as RaporPrintFontKey)}
              className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              {RAPOR_PRINT_FONT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Font Judul &amp; Kop</span>
            <select
              value={config.heading_font_family}
              onChange={(e) =>
                update(
                  'heading_font_family',
                  e.target.value === 'same' ? 'same' : 'plus_jakarta'
                )
              }
              className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="plus_jakarta">Plus Jakarta Sans (Bawaan)</option>
              <option value="same">Sama dengan Font Isi</option>
            </select>
          </label>
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-600">Jarak Antarbaris</span>
              <span className="font-mono font-semibold text-teal-800 tabular-nums">
                {config.line_height.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.15}
              max={1.65}
              step={0.05}
              value={config.line_height}
              onChange={(e) => update('line_height', Number(e.target.value))}
              className="w-full accent-teal-700 cursor-pointer"
            />
          </label>
        </div>

        {/* Column 2: Font Sizes */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Ukuran Teks (pt)
          </div>
          {(
            [
              {key: 'table_font_pt', label: 'Isi & Header Tabel (A–G)', min: 7.5, max: 11.5, step: 0.5},
              {key: 'heading_font_pt', label: 'Judul Bagian (A–H)', min: 8.5, max: 13, step: 0.5},
              {key: 'identity_font_pt', label: 'Identitas & Tanda Tangan', min: 8, max: 12, step: 0.5},
              {key: 'footer_font_pt', label: 'Footer Halaman', min: 6.5, max: 9.5, step: 0.5},
            ] as const
          ).map((item) => (
            <label key={item.key} className="block space-y-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600">{item.label}</span>
                <span className="font-mono font-semibold text-teal-800 tabular-nums">
                  {config[item.key]} pt
                </span>
              </div>
              <input
                type="range"
                min={item.min}
                max={item.max}
                step={item.step}
                value={config[item.key]}
                onChange={(e) => update(item.key, Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Column 3: Margins & Spacing */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Margin &amp; Jarak (mm)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {key: 'margin_top_mm', label: 'Atas', min: 6, max: 22},
                {key: 'margin_x_mm', label: 'Kiri/Kanan', min: 6, max: 22},
                {key: 'margin_bottom_mm', label: 'Bawah', min: 10, max: 26},
              ] as const
            ).map((m) => (
              <label key={m.key} className="block space-y-0.5">
                <span className="text-[10px] font-medium text-slate-600">{m.label}</span>
                <input
                  type="number"
                  min={m.min}
                  max={m.max}
                  step={1}
                  value={config[m.key]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) update(m.key, Math.min(m.max, Math.max(m.min, n)));
                  }}
                  className="w-full min-h-[32px] px-2 rounded-lg border border-slate-300 font-mono text-center text-xs tabular-nums"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {key: 'cell_padding_y_mm', label: 'Pad. Sel', min: 0.8, max: 4, step: 0.2},
                {key: 'ttd_space_mm', label: 'Ruang TTD', min: 12, max: 28, step: 1},
                {key: 'tanggapan_height_mm', label: 'Tanggapan', min: 12, max: 40, step: 2},
              ] as const
            ).map((m) => (
              <label key={m.key} className="block space-y-0.5">
                <span className="text-[10px] font-medium text-slate-600">{m.label}</span>
                <input
                  type="number"
                  min={m.min}
                  max={m.max}
                  step={m.step}
                  value={config[m.key]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) update(m.key, Math.min(m.max, Math.max(m.min, n)));
                  }}
                  className="w-full min-h-[32px] px-2 rounded-lg border border-slate-300 font-mono text-center text-xs tabular-nums"
                />
              </label>
            ))}
          </div>

          <div className="pt-1 space-y-1.5 text-[11px] text-slate-700">
            <label className="inline-flex items-center gap-2 mr-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.nama_ortu_uppercase}
                onChange={(e) => update('nama_ortu_uppercase', e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-700"
              />
              <span>Ortu ALL CAPS</span>
            </label>
            <label className="inline-flex items-center gap-2 mr-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.nama_wali_uppercase}
                onChange={(e) => update('nama_wali_uppercase', e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-700"
              />
              <span>Wali ALL CAPS</span>
            </label>
            <label className="inline-flex items-center gap-2 mr-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.show_footer}
                onChange={(e) => update('show_footer', e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-700"
              />
              <span>Footer Bawah</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.table_header_bg}
                onChange={(e) => update('table_header_bg', e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-700"
              />
              <span>Abu Header Tabel</span>
            </label>
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChange({...DEFAULT_RAPOR_PRINT_CONFIG})}
            className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] sm:text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Standar</span>
          </button>
          {hasLocalOverride && (
            <button
              type="button"
              onClick={onResetToSchoolDefault}
              className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] sm:text-xs font-medium text-slate-700 cursor-pointer"
            >
              Ikuti Default Sekolah
            </button>
          )}
        </div>

        {isAdmin ? (
          <button
            type="button"
            disabled={saving}
            onClick={onSaveGlobal}
            className="min-h-[36px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? 'Menyimpan...'
                : dirty
                  ? 'Simpan Permanen (Semua Akun)*'
                  : 'Simpan Permanen (Semua Akun)'}
            </span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">
            Admin dapat menyimpan pengaturan bawaan untuk semua wali kelas.
          </span>
        )}
      </div>
    </div>
  );
}
