import {Award, Printer, RefreshCw} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {apiFetch} from '../lib/api';
import {formatTanggalIndo} from '../lib/dateFormat';
import type {AdminRankingKelasResponse, PengaturanData} from '../types';
import {useToast} from './ToastProvider';

interface Props {
  pengaturan: PengaturanData;
}

function formatScore(val: number, decimals = 2): string {
  if (!Number.isFinite(val)) return '-';
  return val.toFixed(decimals).replace('.', ',');
}

export function AdminRankingPanel({pengaturan}: Props) {
  const toast = useToast();
  const [data, setData] = useState<AdminRankingKelasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedKelas, setSelectedKelas] = useState<string[]>([]);
  const [showNis, setShowNis] = useState(true);
  const [showJumlah, setShowJumlah] = useState(true);
  const [showWali, setShowWali] = useState(true);
  const [useTanggalHariIni, setUseTanggalHariIni] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<AdminRankingKelasResponse>('/api/admin/ranking-kelas');
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar ranking kelas.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const effectivePengaturan = data?.pengaturan || pengaturan;
  const allRombels = useMemo(() => data?.rombel_list || [], [data]);
  const visibleRombels = useMemo(() => {
    if (selectedKelas.length === 0) return allRombels;
    const set = new Set(selectedKelas);
    return allRombels.filter((r) => set.has(r.kelas));
  }, [allRombels, selectedKelas]);

  const toggleKelasFilter = (kelas: string) => {
    setSelectedKelas((prev) =>
      prev.includes(kelas) ? prev.filter((k) => k !== kelas) : [...prev, kelas]
    );
  };

  const kotaTtd = (effectivePengaturan.kota_ttd || 'Kraksaan').trim();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const tanggalCetakLabel = useTanggalHariIni
    ? formatTanggalIndo(todayIso)
    : formatTanggalIndo(effectivePengaturan.tanggal_rapor) ||
      effectivePengaturan.tanggal_rapor ||
      formatTanggalIndo(todayIso);
  const namaKepsek =
    (effectivePengaturan.nama_kepsek || '').trim() || '........................................';
  const nipKepsek = (effectivePengaturan.nip_kepsek || '').trim();
  const semester = effectivePengaturan.semester || 'Ganjil';
  const tahunAjaran = effectivePengaturan.tahun_ajaran || '2026/2027';
  const judulSumatif = (effectivePengaturan.judul_sumatif || 'Penilaian Sumatif').trim();
  const excludedName = data?.excluded_konversi_mapel_nama || null;

  const totalTopRows = useMemo(
    () => visibleRombels.reduce((acc, r) => acc + r.top_students.length, 0),
    [visibleRombels]
  );

  const printCss = `
@page ranking-portrait {
  size: A4 portrait;
  margin: 11mm 12mm 12mm 12mm;
}
.ranking-print-page {
  page: ranking-portrait;
}
.ranking-print-page .ranking-table tr {
  break-inside: avoid;
  page-break-inside: avoid;
}
@media print {
  .ranking-print-page {
    width: 100% !important;
    min-height: 271mm !important;
    padding: 0 !important;
    margin: 0 !important;
    border: none !important;
    box-shadow: none !important;
  }
}`;

  return (
    <div className="space-y-4">
      <style>{printCss}</style>

      {/* Controls Toolbar (hidden on print) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-teal-700 shrink-0" />
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Daftar Ranking Top 3 per Rombel
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Dihitung dari <strong>Rata-rata</strong>
              {excludedName ? ` tanpa ${excludedName}` : ''} dengan sistem peringkat{' '}
              <strong>1, 2, 2, 4</strong> (nilai seri di posisi 3 ikut ditampilkan). Format siap cetak{' '}
              <strong>A4 Portrait</strong> dengan kop sekolah &amp; tanda tangan Kepala Sekolah.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || visibleRombels.length === 0}
              className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak A4</span>
            </button>
          </div>
        </div>

        {/* Filter Rombel */}
        {allRombels.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Rombel:</span>
            <button
              type="button"
              onClick={() => setSelectedKelas([])}
              className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                selectedKelas.length === 0
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Semua ({allRombels.length})
            </button>
            {allRombels.map((r) => {
              const active = selectedKelas.includes(r.kelas);
              return (
                <button
                  key={r.kelas}
                  type="button"
                  onClick={() => toggleKelasFilter(r.kelas)}
                  className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-teal-50 border-teal-600 text-teal-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {r.kelas}
                </button>
              );
            })}
          </div>
        )}

        {/* Opsi Tampilan Cetak */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showNis}
              onChange={(e) => setShowNis(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            <span>Kolom NIS / NISN</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showJumlah}
              onChange={(e) => setShowJumlah(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            <span>Kolom Jumlah Nilai</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showWali}
              onChange={(e) => setShowWali(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            <span>Nama Wali Kelas</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useTanggalHariIni}
              onChange={(e) => setUseTanggalHariIni(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
            />
            <span>Gunakan tanggal hari ini</span>
          </label>
          <span className="sm:ml-auto text-[11px] text-slate-400 tabular-nums">
            {visibleRombels.length} rombel · {totalTopRows} siswa tampil ·{' '}
            {data?.total_mapel_ranking ?? 0} mapel dihitung
          </span>
        </div>
      </div>

      {/* Loading / Error State */}
      {loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 print:hidden">
          Memuat dan menghitung peringkat semua kelas...
        </div>
      )}

      {!loading && error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-sm text-rose-800 print:hidden">
          {error}
        </div>
      )}

      {/* Printable A4 Portrait Preview */}
      {!loading && !error && data && (
        <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
          <section className="rapor-sheet-page ranking-print-page bg-white border border-slate-300 shadow-xs mx-auto w-[210mm] min-h-[297mm] px-[12mm] py-[11mm] text-black flex flex-col">
            {/* Kop Sekolah */}
            <header className="flex items-center gap-4 border-b-[3px] border-double border-black pb-2.5 mb-4">
              {effectivePengaturan.logo_url && (
                <img
                  src={effectivePengaturan.logo_url}
                  alt={effectivePengaturan.nama_sekolah}
                  className="w-16 h-16 object-contain shrink-0"
                />
              )}
              <div className="flex-1 text-center leading-snug">
                <div className="font-display text-[14pt] font-bold uppercase tracking-wide">
                  {effectivePengaturan.nama_sekolah}
                </div>
                {(effectivePengaturan.npsn || effectivePengaturan.alamat_sekolah) && (
                  <div className="text-[9pt] mt-0.5 tabular-nums">
                    {[
                      effectivePengaturan.npsn ? `NPSN: ${effectivePengaturan.npsn}` : '',
                      effectivePengaturan.alamat_sekolah || '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </div>
              {effectivePengaturan.logo_url && (
                <div aria-hidden="true" className="w-16 shrink-0" />
              )}
            </header>

            {/* Judul Dokumen */}
            <div className="text-center mb-4">
              <h1 className="font-display text-[12pt] font-bold uppercase tracking-wide underline underline-offset-4">
                Daftar Peringkat Peserta Didik (Top 3 per Rombel)
              </h1>
              <div className="text-[9.5pt] font-medium mt-1.5">
                {judulSumatif} · Semester {semester} · Tahun Ajaran {tahunAjaran}
              </div>
              <div className="text-[8pt] italic text-neutral-700 mt-0.5">
                * Peringkat berdasarkan rata-rata nilai akhir
                {excludedName ? ` (tanpa ${excludedName})` : ''}. Nilai seri memperoleh peringkat
                sama (sistem 1, 2, 2, 4).
              </div>
            </div>

            {/* Daftar Rombel */}
            {visibleRombels.length === 0 ? (
              <div className="text-center text-[9.5pt] italic text-neutral-600 py-10">
                Tidak ada rombel yang dipilih.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleRombels.map((rombel) => (
                  <div key={rombel.kelas} className="rapor-avoid-break">
                    <div className="flex items-baseline justify-between gap-2 mb-1 px-0.5">
                      <div className="font-display text-[9.5pt] font-bold uppercase tracking-wide">
                        Kelas {rombel.kelas}
                      </div>
                      <div className="text-[8pt] text-neutral-800 tabular-nums">
                        {showWali && rombel.wali_nama ? `Wali Kelas: ${rombel.wali_nama} · ` : ''}
                        {rombel.scored_siswa}/{rombel.total_siswa} siswa dinilai
                      </div>
                    </div>

                    <table className="ranking-table w-full border-collapse border border-black text-[9pt] leading-tight">
                      <thead>
                        <tr className="bg-neutral-100 font-bold text-center">
                          <th className="border border-black py-1 px-1.5 w-[13mm] text-center">
                            Rank
                          </th>
                          <th className="border border-black py-1 px-2 text-left">
                            Nama Peserta Didik
                          </th>
                          {showNis && (
                            <th className="border border-black py-1 px-2 w-[34mm] text-center">
                              NIS / NISN
                            </th>
                          )}
                          {showJumlah && (
                            <th className="border border-black py-1 px-2 w-[21mm] text-center">
                              Jumlah
                            </th>
                          )}
                          <th className="border border-black py-1 px-2 w-[21mm] text-center">
                            Rata-rata
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rombel.top_students.length === 0 ? (
                          <tr>
                            <td
                              colSpan={3 + (showNis ? 1 : 0) + (showJumlah ? 1 : 0)}
                              className="border border-black py-2 px-2 text-center italic text-neutral-600"
                            >
                              Belum ada nilai yang dapat diperingkatkan.
                            </td>
                          </tr>
                        ) : (
                          rombel.top_students.map((st) => {
                            const nisLabel =
                              [st.nis.trim(), st.nisn.trim()].filter(Boolean).join(' / ') || '-';
                            return (
                              <tr key={st.siswa_id}>
                                <td className="border border-black py-1 px-1.5 text-center font-bold tabular-nums">
                                  {st.rank}
                                </td>
                                <td className="border border-black py-1 px-2 font-medium">
                                  {st.nama}
                                </td>
                                {showNis && (
                                  <td className="border border-black py-1 px-2 text-center tabular-nums text-[8.5pt]">
                                    {nisLabel}
                                  </td>
                                )}
                                {showJumlah && (
                                  <td className="border border-black py-1 px-2 text-center tabular-nums">
                                    {formatScore(st.jumlah, st.jumlah % 1 === 0 ? 0 : 2)}
                                  </td>
                                )}
                                <td className="border border-black py-1 px-2 text-center font-bold tabular-nums">
                                  {formatScore(st.rata_rata, 2)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

            {/* Tanda Tangan Kepala Sekolah */}
            <div className="rapor-avoid-break mt-auto pt-7 flex justify-end">
              <div className="w-[70mm] text-[9.5pt] leading-snug">
                <div>
                  {kotaTtd}, {tanggalCetakLabel}
                </div>
                <div className="mt-0.5">Kepala Sekolah,</div>
                <div className="h-[18mm]" aria-hidden="true" />
                <div className="font-bold underline">{namaKepsek}</div>
                {nipKepsek && <div className="text-[8.5pt] tabular-nums">NIP. {nipKepsek}</div>}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
