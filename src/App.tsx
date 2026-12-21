/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Award,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Shield,
  Table2,
} from 'lucide-react';
import {lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {ConfirmDialog} from './components/ConfirmDialog';
import {DashboardView} from './components/DashboardView';
import {GradeInputView} from './components/GradeInputView';
import {LoginScreen} from './components/LoginScreen';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SetupGuideScreen} from './components/SetupGuideScreen';
import {TeacherHomeView} from './components/TeacherHomeView';
import {useToast} from './components/ToastProvider';
import {apiFetch, clearApiCache, setAuthToken} from './lib/api';
import {hasPermission} from './lib/permissions';
import {
  cancelPendingScrollRestore,
  clearViewStateCache,
  createNavKey,
  getNavScrollSnapshot,
  getRouteScrollSnapshot,
  restoreScrollSnapshotAsync,
  saveScrollSnapshot,
  setViewCacheScope,
} from './lib/viewStateCache';
import type {PengaturanData, SessionUser, SystemStatus} from './types';

const LegerCekView = lazy(() =>
  import('./components/LegerCekView').then((m) => ({default: m.LegerCekView}))
);
const AdminHubView = lazy(() =>
  import('./components/AdminHubView').then((m) => ({default: m.AdminHubView}))
);
const RaporWaliView = lazy(() =>
  import('./components/RaporWaliView').then((m) => ({default: m.RaporWaliView}))
);
const KanvasInputView = lazy(() =>
  import('./components/KanvasInputView').then((m) => ({default: m.KanvasInputView}))
);
const EkskulInputView = lazy(() =>
  import('./components/EkskulInputView').then((m) => ({default: m.EkskulInputView}))
);

type MainNavTab = 'dasbor' | 'input' | 'leger' | 'rapor_wali' | 'admin';

interface RouteState {
  tab: MainNavTab;
  inputTarget: {kelas: string; mapelId: string} | null;
  kanvasTarget?: {programKelasId: string} | null;
  ekskulTarget?: {ekskulId: string} | null;
  legerSubTab?: 'leger' | 'kelengkapan';
  legerKelas?: string;
  raporSubTab?: 'isian' | 'cetak';
  raporKelas?: string;
  adminSubTab?: string;
}

function parseRouteFromLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/dasbor';
  const params = new URLSearchParams(window.location.search);

  if (path === '/input') {
    const kelas = params.get('kelas');
    const mapelId = params.get('mapelId');
    const kanvas = params.get('kanvas');
    const ekskul = params.get('ekskul');
    return {
      tab: 'input',
      inputTarget: kelas && mapelId ? {kelas, mapelId} : null,
      kanvasTarget: !kelas && !mapelId && kanvas ? {programKelasId: kanvas} : null,
      ekskulTarget: !kelas && !mapelId && !kanvas && ekskul ? {ekskulId: ekskul} : null,
    };
  }
  if (path === '/leger') {
    return {
      tab: 'leger',
      inputTarget: null,
      legerSubTab: params.get('tab') === 'kelengkapan' ? 'kelengkapan' : 'leger',
      legerKelas: params.get('kelas') || undefined,
    };
  }
  if (path === '/kelengkapan') {
    return {tab: 'leger', legerSubTab: 'kelengkapan', inputTarget: null};
  }
  if (path === '/rapor-wali') {
    return {
      tab: 'rapor_wali',
      inputTarget: null,
      raporSubTab: params.get('sub') === 'cetak' ? 'cetak' : 'isian',
      raporKelas: params.get('kelas') || undefined,
    };
  }
  if (path === '/admin') {
    return {
      tab: 'admin',
      inputTarget: null,
      adminSubTab: params.get('tab') || undefined,
    };
  }
  return {tab: 'dasbor', inputTarget: null};
}

function buildUrlFromRoute(route: RouteState): string {
  if (route.tab === 'input') {
    if (route.inputTarget) {
      const q = new URLSearchParams({
        kelas: route.inputTarget.kelas,
        mapelId: route.inputTarget.mapelId,
      });
      return `/input?${q.toString()}`;
    }
    if (route.kanvasTarget) {
      const q = new URLSearchParams({
        kanvas: route.kanvasTarget.programKelasId,
      });
      return `/input?${q.toString()}`;
    }
    if (route.ekskulTarget) {
      const q = new URLSearchParams({
        ekskul: route.ekskulTarget.ekskulId,
      });
      return `/input?${q.toString()}`;
    }
    return '/input';
  }
  if (route.tab === 'leger') {
    const q = new URLSearchParams();
    if (route.legerSubTab === 'kelengkapan') {
      q.set('tab', 'kelengkapan');
    } else if (route.legerKelas) {
      q.set('kelas', route.legerKelas);
    }
    const qs = q.toString();
    return qs ? `/leger?${qs}` : '/leger';
  }
  if (route.tab === 'rapor_wali') {
    const q = new URLSearchParams();
    if (route.raporSubTab === 'cetak') {
      q.set('sub', 'cetak');
    }
    if (route.raporKelas) {
      q.set('kelas', route.raporKelas);
    }
    const qs = q.toString();
    return qs ? `/rapor-wali?${qs}` : '/rapor-wali';
  }
  if (route.tab === 'admin') {
    if (route.adminSubTab) {
      const q = new URLSearchParams({tab: route.adminSubTab});
      return `/admin?${q.toString()}`;
    }
    return '/admin';
  }
  return `/${route.tab}`;
}

function LazyViewFallback() {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5">
      <div className="h-7 w-48 rounded-lg bg-slate-100 animate-pulse" />
      <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
      <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
    </div>
  );
}

const BRANDING_STORAGE_KEY = 'ns_branding_v1';
const SESSION_HINT_STORAGE_KEY = 'ns_session_hint_v1';

function readCachedBranding(): PengaturanData | null {
  try {
    const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PengaturanData) : null;
  } catch {
    return null;
  }
}

function writeCachedBranding(branding: PengaturanData): void {
  try {
    window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(branding));
  } catch {
    // ignore storage quota errors
  }
}

function readSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionHint(loggedIn: boolean): void {
  try {
    if (loggedIn) {
      window.localStorage.setItem(SESSION_HINT_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function applyDocumentBranding(branding: PengaturanData): void {
  const appTitle = branding.nama_app || 'Nilai Sumatif';
  const schoolTitle = branding.nama_sekolah || 'SMP Darul Lughah Wal Karomah';
  document.title = `${appTitle} — ${schoolTitle}`;

  const appleTitle = document.querySelector<HTMLMetaElement>(
    "meta[name='apple-mobile-web-app-title']"
  );
  if (appleTitle) {
    appleTitle.content = appTitle;
  }

  const iconHref = branding.logo_url?.trim() || '';
  const removeIconLink = (rel: string) => {
    const link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`);
    if (link) link.remove();
  };

  if (!iconHref) {
    removeIconLink('icon');
    removeIconLink('shortcut icon');
    removeIconLink('apple-touch-icon');
    return;
  }

  const isSvg =
    /\.svg(\?.*)?$/i.test(iconHref) ||
    /^data:image\/svg\+xml/i.test(iconHref);

  const upsertIconLink = (rel: string, href: string, includeSvgType: boolean) => {
    let link = document.querySelector<HTMLLinkElement>(`link[rel='${rel}']`);
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    if (includeSvgType) {
      link.type = 'image/svg+xml';
    } else {
      link.removeAttribute('type');
    }
    link.href = href;
  };

  upsertIconLink('icon', iconHref, isSvg);
  upsertIconLink('shortcut icon', iconHref, isSvg);
  upsertIconLink('apple-touch-icon', iconHref, false);
}

function BootShellSkeleton({
  branding,
  expectLoggedIn,
}: {
  branding: PengaturanData | null;
  expectLoggedIn: boolean;
}) {
  const appName = branding?.nama_app || 'Nilai Sumatif';
  const schoolName = branding?.nama_sekolah || 'SMP Darul Lughah Wal Karomah';

  if (expectLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 min-h-screen">
          <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
            {branding?.logo_url ? (
              <img
                src={branding.logo_url}
                alt={appName}
                className="w-8 h-8 rounded-lg object-contain shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-slate-200 animate-pulse shrink-0"
              />
            )}
            <div className="min-w-0 flex-1 leading-tight">
              {branding ? (
                <>
                  <div className="font-display font-bold text-base text-slate-900 truncate">
                    {appName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{schoolName}</div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <div className="h-3.5 w-24 rounded bg-slate-200 animate-pulse" />
                  <div className="h-2.5 w-32 rounded bg-slate-100 animate-pulse" />
                </div>
              )}
            </div>
          </div>
          <div className="p-4 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-11 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="bg-white border-b border-slate-200 h-14 lg:h-16 px-3 sm:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 lg:hidden">
              {branding?.logo_url ? (
                <img
                  src={branding.logo_url}
                  alt={appName}
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-6 h-6 rounded-md bg-slate-200 animate-pulse shrink-0"
                />
              )}
              <div className="min-w-0 leading-tight">
                {branding ? (
                  <>
                    <div className="font-display font-bold text-xs sm:text-sm text-slate-900 truncate">
                      {appName}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">{schoolName}</div>
                  </>
                ) : (
                  <div className="space-y-1">
                    <div className="h-3 w-20 rounded bg-slate-200 animate-pulse" />
                    <div className="h-2 w-28 rounded bg-slate-100 animate-pulse" />
                  </div>
                )}
              </div>
            </div>
            <div className="hidden lg:block h-4 w-48 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-7 w-24 rounded-lg bg-slate-100 animate-pulse" />
          </header>

          <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 p-4">
                  <div className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
                  <div className="mt-3 h-7 w-14 rounded bg-slate-100 animate-pulse" />
                </div>
              ))}
            </div>
            <div className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {branding?.logo_url ? (
              <img
                src={branding.logo_url}
                alt={appName}
                className="w-7 h-7 rounded-md object-contain shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-md bg-slate-200 animate-pulse shrink-0"
              />
            )}
            <div className="min-w-0 leading-tight">
              {branding ? (
                <>
                  <div className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                    {appName}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    {schoolName}
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <div className="h-3.5 w-24 rounded bg-slate-200 animate-pulse" />
                  <div className="h-2.5 w-36 rounded bg-slate-100 animate-pulse" />
                </div>
              )}
            </div>
          </div>
          <div className="h-8 w-20 rounded-lg bg-slate-100 animate-pulse" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-3 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
            <div className="h-3.5 w-32 rounded bg-slate-100 animate-pulse" />
            <div className="h-7 w-52 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-44 rounded-xl bg-slate-100 animate-pulse" />
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="h-6 w-36 rounded bg-slate-100 animate-pulse" />
            <div className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="w-11 h-12 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({length: 12}).map((_, i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const toast = useToast();
  const [cachedBranding, setCachedBranding] = useState<PengaturanData | null>(() =>
    readCachedBranding()
  );
  const [expectLoggedIn] = useState<boolean>(() => readSessionHint());
  const [systemStatus, setSystemStatus] = useState<(SystemStatus & {schema_sql?: string}) | null>(
    null
  );
  const [checkingSystem, setCheckingSystem] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [pengaturan, setPengaturan] = useState<PengaturanData | null>(null);

  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [activeNavKey, setActiveNavKey] = useState<string>(() => {
    const existing =
      window.history.state && typeof window.history.state.__navKey === 'string'
        ? window.history.state.__navKey
        : null;
    return existing || createNavKey();
  });
  const [isPopRestore, setIsPopRestore] = useState(false);
  const activeNavKeyRef = useRef(activeNavKey);
  activeNavKeyRef.current = activeNavKey;
  const activeRouteRef = useRef(route);
  activeRouteRef.current = route;
  const activeUserIdRef = useRef<string | null>(null);
  activeUserIdRef.current = user?.id ?? null;

  const hasUnsavedChangesRef = useRef(false);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    setViewCacheScope(user?.id ?? null);
  }, [user?.id]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const initialRoute = activeRouteRef.current;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (!window.history.state || typeof window.history.state.__navKey !== 'string') {
      window.history.replaceState(
        {...initialRoute, __navKey: activeNavKeyRef.current},
        '',
        currentUrl
      );
    }
  }, []);

  useEffect(() => {
    let timer = 0;
    const persistCurrentScroll = () => {
      if (!activeUserIdRef.current) return;
      saveScrollSnapshot(
        activeNavKeyRef.current,
        buildUrlFromRoute(activeRouteRef.current)
      );
    };
    const onScroll = () => {
      if (!activeUserIdRef.current) return;
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        persistCurrentScroll();
      }, 90);
    };
    document.addEventListener('scroll', onScroll, {passive: true, capture: true});
    window.addEventListener('pagehide', persistCurrentScroll);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('pagehide', persistCurrentScroll);
    };
  }, []);

  const handleUnsavedChange = useCallback((dirty: boolean) => {
    hasUnsavedChangesRef.current = dirty;
  }, []);

  const commitNavigate = useCallback(
    (next: RouteState, replace = false, options?: {restoreRouteScroll?: boolean}) => {
      const nextUrl = buildUrlFromRoute(next);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (replace) {
        setIsPopRestore(false);
        setRoute(next);
        if (nextUrl !== currentUrl) {
          window.history.replaceState(
            {...next, __navKey: activeNavKeyRef.current},
            '',
            nextUrl
          );
        }
        return;
      }

      cancelPendingScrollRestore();
      if (activeUserIdRef.current) {
        saveScrollSnapshot(
          activeNavKeyRef.current,
          buildUrlFromRoute(activeRouteRef.current)
        );
      }

      if (nextUrl !== currentUrl) {
        const nextNavKey = createNavKey();
        activeNavKeyRef.current = nextNavKey;
        setActiveNavKey(nextNavKey);
        setIsPopRestore(false);
        setRoute(next);
        window.history.pushState({...next, __navKey: nextNavKey}, '', nextUrl);
        if (options?.restoreRouteScroll) {
          restoreScrollSnapshotAsync(getRouteScrollSnapshot(nextUrl));
        } else {
          restoreScrollSnapshotAsync(null);
        }
      } else {
        setIsPopRestore(false);
        setRoute(next);
      }
    },
    []
  );

  const navigate = useCallback(
    (next: RouteState, replace = false, options?: {restoreRouteScroll?: boolean}) => {
      const nextUrl = buildUrlFromRoute(next);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (!replace && hasUnsavedChangesRef.current && nextUrl !== currentUrl) {
        setConfirmState({
          message:
            'Ada perubahan yang belum disimpan di halaman ini. Keluar dan pindah ke menu lain tanpa menyimpan?',
          confirmLabel: 'Buang & Pindah',
          onConfirm: () => {
            hasUnsavedChangesRef.current = false;
            setConfirmState(null);
            commitNavigate(next, false, options);
          },
        });
        return;
      }
      commitNavigate(next, replace, options);
    },
    [commitNavigate]
  );

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChangesRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      cancelPendingScrollRestore();
      const nextRoute = parseRouteFromLocation();
      const stateObj = event.state as ({__navKey?: unknown} | null);
      const targetNavKey =
        stateObj && typeof stateObj.__navKey === 'string'
          ? stateObj.__navKey
          : createNavKey();
      activeNavKeyRef.current = targetNavKey;
      setActiveNavKey(targetNavKey);
      setIsPopRestore(true);
      setRoute(nextRoute);
      const nextUrl = buildUrlFromRoute(nextRoute);
      const snap = getNavScrollSnapshot(targetNavKey) ?? getRouteScrollSnapshot(nextUrl);
      restoreScrollSnapshotAsync(snap);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Guard restricted routes when user role, permission, or feature switch doesn't allow them
  useEffect(() => {
    if (!user) return;
    const canSeeAdmin =
      user.role === 'admin' ||
      user.role === 'panitia' ||
      hasPermission(user, pengaturan, 'wa.admin_broadcast') ||
      hasPermission(user, pengaturan, 'admin.kelola_deadline');
    const canSeeKelengkapan =
      hasPermission(user, pengaturan, 'monitoring.kelengkapan_all') || Boolean(user.kelas_wali);
    const hasAnyRaporPerm =
      hasPermission(user, pengaturan, 'rapor.isi_non_mapel') ||
      hasPermission(user, pengaturan, 'rapor.cetak') ||
      hasPermission(user, pengaturan, 'rapor.edit_identitas') ||
      hasPermission(user, pengaturan, 'rapor.edit_program_wali') ||
      hasPermission(user, pengaturan, 'rapor.edit_ekskul_wali');
    const canSeeRapor =
      user.role === 'admin' ||
      (Boolean(pengaturan?.menu_rapor_aktif) &&
        hasAnyRaporPerm &&
        (Boolean(user.kelas_wali) ||
          hasPermission(user, pengaturan, 'monitoring.kelengkapan_all')));
    if (route.tab === 'admin' && !canSeeAdmin) {
      navigate({tab: 'dasbor', inputTarget: null}, true);
    } else if (route.tab === 'leger' && route.legerSubTab === 'kelengkapan' && !canSeeKelengkapan) {
      navigate({tab: 'leger', legerSubTab: 'leger', inputTarget: null}, true);
    } else if (route.tab === 'rapor_wali' && !canSeeRapor) {
      navigate({tab: 'dasbor', inputTarget: null}, true);
    }
  }, [user, pengaturan, route.tab, route.legerSubTab, navigate]);

  const activeBranding = pengaturan || systemStatus?.pengaturan || cachedBranding;

  // Sync browser tab title & favicon with Sekolah/App branding and persist for instant reloads
  useEffect(() => {
    if (!activeBranding) return;
    applyDocumentBranding(activeBranding);
    writeCachedBranding(activeBranding);
  }, [activeBranding]);

  const checkSystem = useCallback(async () => {
    setCheckingSystem(true);
    try {
      const [statusResult, meResult] = await Promise.allSettled([
        apiFetch<SystemStatus & {schema_sql?: string}>('/api/system/status'),
        apiFetch<{user: SessionUser; pengaturan: PengaturanData}>('/api/me'),
      ]);

      if (statusResult.status === 'fulfilled') {
        const res = statusResult.value;
        setSystemStatus(res);
        if (res.pengaturan) {
          setCachedBranding(res.pengaturan);
        }

        if (
          res.supabase_configured &&
          res.schema_ready &&
          res.has_admin &&
          meResult.status === 'fulfilled' &&
          meResult.value?.user
        ) {
          setUser(meResult.value.user);
          setPengaturan(meResult.value.pengaturan);
          setCachedBranding(meResult.value.pengaturan);
          writeSessionHint(true);
        } else {
          writeSessionHint(false);
        }
      } else {
        setSystemStatus({
          supabase_configured: false,
          schema_ready: false,
          has_admin: false,
          waha_function_name: 'waha',
          error_message: 'Gagal memeriksa status server.',
        });
      }
    } finally {
      setCheckingSystem(false);
    }
  }, []);

  useEffect(() => {
    void checkSystem();
  }, [checkSystem]);

  const handleAuthenticated = (
    token: string,
    loggedUser: SessionUser,
    nextPengaturan: PengaturanData
  ) => {
    clearApiCache();
    clearViewStateCache();
    setViewCacheScope(loggedUser.id);
    setAuthToken(token);
    setUser(loggedUser);
    setPengaturan(nextPengaturan);
    setCachedBranding(nextPengaturan);
    writeCachedBranding(nextPengaturan);
    writeSessionHint(true);
    navigate({tab: 'dasbor', inputTarget: null}, true);
    setSystemStatus((prev) => (prev ? {...prev, has_admin: true} : prev));
  };

  const executeLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', {method: 'POST'});
    } catch {
      // ignore logout network errors
    }
    clearApiCache();
    clearViewStateCache();
    setViewCacheScope(null);
    setAuthToken(null);
    setUser(null);
    writeSessionHint(false);
    commitNavigate({tab: 'dasbor', inputTarget: null}, true);
    toast.info('Anda telah keluar dari aplikasi.');
  };

  const handleLogout = () => {
    if (hasUnsavedChangesRef.current) {
      setConfirmState({
        message: 'Ada perubahan yang belum disimpan. Keluar dari aplikasi tanpa menyimpan?',
        confirmLabel: 'Keluar Tanpa Simpan',
        onConfirm: () => {
          hasUnsavedChangesRef.current = false;
          setConfirmState(null);
          void executeLogout();
        },
      });
      return;
    }
    void executeLogout();
  };

  if (checkingSystem || !systemStatus) {
    return (
      <BootShellSkeleton branding={cachedBranding} expectLoggedIn={expectLoggedIn} />
    );
  }

  if (!systemStatus.supabase_configured || !systemStatus.schema_ready || !systemStatus.has_admin) {
    return (
      <>
        <SetupGuideScreen
          status={systemStatus}
          onRetry={() => void checkSystem()}
          onBootstrapped={handleAuthenticated}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!user || !pengaturan) {
    return (
      <>
        <LoginScreen
          pengaturan={systemStatus.pengaturan}
          onSuccess={handleAuthenticated}
        />
        <OfflineIndicator />
      </>
    );
  }

  const canSeeAdmin =
    user.role === 'admin' ||
    user.role === 'panitia' ||
    hasPermission(user, pengaturan, 'wa.admin_broadcast') ||
    hasPermission(user, pengaturan, 'admin.kelola_deadline');
  const canSeeKelengkapan =
    hasPermission(user, pengaturan, 'monitoring.kelengkapan_all') || Boolean(user.kelas_wali);
  const hasAnyRaporPerm =
    hasPermission(user, pengaturan, 'rapor.isi_non_mapel') ||
    hasPermission(user, pengaturan, 'rapor.cetak') ||
    hasPermission(user, pengaturan, 'rapor.edit_identitas') ||
    hasPermission(user, pengaturan, 'rapor.edit_program_wali') ||
    hasPermission(user, pengaturan, 'rapor.edit_ekskul_wali');
  const canSeeRaporMenu =
    user.role === 'admin' ||
    (Boolean(pengaturan.menu_rapor_aktif) &&
      hasAnyRaporPerm &&
      (Boolean(user.kelas_wali) ||
        hasPermission(user, pengaturan, 'monitoring.kelengkapan_all')));
  const navItems: Array<{id: MainNavTab; label: string; mobileLabel: string; icon: typeof LayoutDashboard}> = [
    {id: 'dasbor', label: 'Dasbor', mobileLabel: 'Dasbor', icon: LayoutDashboard},
    {id: 'input', label: 'Input Nilai', mobileLabel: 'Input', icon: ClipboardList},
    {
      id: 'leger',
      label: canSeeKelengkapan ? 'Leger & Cek' : 'Leger',
      mobileLabel: 'Leger',
      icon: Table2,
    },
    ...(canSeeRaporMenu
      ? [
          {
            id: 'rapor_wali' as const,
            label: 'Rapor',
            mobileLabel: 'Rapor',
            icon: Award,
          },
        ]
      : []),
    ...(canSeeAdmin
      ? [{id: 'admin' as const, label: 'Admin', mobileLabel: 'Admin', icon: Shield}]
      : []),
  ];

  const appName = pengaturan.nama_app || 'Nilai Sumatif';
  const schoolName = pengaturan.nama_sekolah || 'SMP Darul Lughah Wal Karomah';
  const activeTab = route.tab;
  const selectedInputTarget = route.inputTarget;
  const legerSubTab = route.legerSubTab || 'leger';
  const legerInitialKelas = route.legerKelas;
  const raporSubTab = route.raporSubTab || 'isian';
  const raporInitialKelas = route.raporKelas;

  const formatUserRole = (role: SessionUser['role'], kelasWali: string | null) => {
    const base = role === 'admin' ? 'Admin' : role === 'panitia' ? 'Panitia' : 'Guru';
    return kelasWali ? `${base} · Wali ${kelasWali}` : base;
  };

  const navGridColsClass =
    navItems.length >= 5
      ? 'grid-cols-5'
      : navItems.length === 4
        ? 'grid-cols-4'
        : 'grid-cols-3';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row print:block print:bg-white">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 min-h-screen sticky top-0 h-screen print:hidden">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          {pengaturan.logo_url && (
            <img
              src={pengaturan.logo_url}
              alt={appName}
              className="w-8 h-8 rounded-lg object-contain shrink-0"
            />
          )}
          <div className="min-w-0 leading-tight">
            <div className="font-display font-bold text-base text-slate-900 truncate">
              {appName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{schoolName}</div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  navigate(
                    {tab: item.id, inputTarget: null},
                    false,
                    item.id === 'input' &&
                      Boolean(selectedInputTarget || route.kanvasTarget || route.ekskulTarget)
                      ? {restoreRouteScroll: true}
                      : undefined
                  )
                }
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div>
            <div className="text-sm font-semibold text-slate-900 truncate">{user.nama}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              {formatUserRole(user.role, user.kelas_wali)}
            </div>
          </div>

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract (Mobile compact <= 56px, Desktop 3-zone) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 h-14 lg:h-16 px-3 sm:px-6 flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1 lg:hidden">
            {pengaturan.logo_url && (
              <img
                src={pengaturan.logo_url}
                alt={appName}
                className="w-6 h-6 rounded-md object-contain shrink-0"
              />
            )}
            <div className="min-w-0 leading-tight">
              <div className="font-display font-bold text-xs sm:text-sm text-slate-900 truncate">
                {appName}
              </div>
              <div className="text-[10px] text-slate-500 truncate">{schoolName}</div>
            </div>
          </div>

          <div className="hidden lg:block text-sm font-medium text-slate-700 truncate">
            {pengaturan.judul_sumatif}
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <span
              className={`inline-flex items-center rounded-lg border px-1.5 py-1 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold whitespace-nowrap ${
                pengaturan.input_dibuka
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <span className="sm:hidden">{pengaturan.input_dibuka ? 'Dibuka' : 'Ditutup'}</span>
              <span className="hidden sm:inline">
                {pengaturan.input_dibuka ? 'Input Dibuka' : 'Input Ditutup'}
              </span>
            </span>

            <div className="lg:hidden">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden min-h-[36px] min-w-[36px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              aria-label="Keluar"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 pb-20 lg:pb-10 print:p-0 print:m-0 print:max-w-none">
          {activeTab === 'dasbor' && (
            <DashboardView
              key={user.id}
              user={user}
              pengaturan={pengaturan}
              onGoToInput={() => navigate({tab: 'input', inputTarget: null})}
              onOpenLegerKelas={(kelas) =>
                navigate({tab: 'leger', legerSubTab: 'leger', inputTarget: null, legerKelas: kelas})
              }
              onOpenKelengkapan={() =>
                navigate({tab: 'leger', legerSubTab: 'kelengkapan', inputTarget: null})
              }
              onOpenAdmin={
                canSeeAdmin ? () => navigate({tab: 'admin', inputTarget: null}) : undefined
              }
            />
          )}

          {activeTab === 'input' &&
            (selectedInputTarget ? (
              <GradeInputView
                key={`${user.id}-${selectedInputTarget.kelas}-${selectedInputTarget.mapelId}`}
                kelas={selectedInputTarget.kelas}
                mapelId={selectedInputTarget.mapelId}
                isAdmin={user.role === 'admin'}
                navKey={activeNavKey}
                onBack={() =>
                  navigate(
                    {tab: 'input', inputTarget: null, kanvasTarget: null, ekskulTarget: null},
                    false,
                    {restoreRouteScroll: true}
                  )
                }
                onUnsavedChange={handleUnsavedChange}
              />
            ) : route.kanvasTarget ? (
              <Suspense fallback={<LazyViewFallback />}>
                <KanvasInputView
                  key={`${user.id}-kanvas-${route.kanvasTarget.programKelasId}`}
                  programKelasId={route.kanvasTarget.programKelasId}
                  navKey={activeNavKey}
                  onBack={() =>
                    navigate(
                      {tab: 'input', inputTarget: null, kanvasTarget: null, ekskulTarget: null},
                      false,
                      {restoreRouteScroll: true}
                    )
                  }
                  onUnsavedChange={handleUnsavedChange}
                />
              </Suspense>
            ) : route.ekskulTarget ? (
              <Suspense fallback={<LazyViewFallback />}>
                <EkskulInputView
                  key={`${user.id}-ekskul-${route.ekskulTarget.ekskulId}`}
                  ekskulId={route.ekskulTarget.ekskulId}
                  navKey={activeNavKey}
                  onBack={() =>
                    navigate(
                      {tab: 'input', inputTarget: null, kanvasTarget: null, ekskulTarget: null},
                      false,
                      {restoreRouteScroll: true}
                    )
                  }
                  onUnsavedChange={handleUnsavedChange}
                />
              </Suspense>
            ) : (
              <TeacherHomeView
                key={user.id}
                user={user}
                pengaturan={pengaturan}
                navKey={activeNavKey}
                onSelectAssignment={(kelas, mapelId) =>
                  navigate({
                    tab: 'input',
                    inputTarget: {kelas, mapelId},
                    kanvasTarget: null,
                    ekskulTarget: null,
                  })
                }
                onSelectKanvas={(programKelasId) =>
                  navigate({
                    tab: 'input',
                    inputTarget: null,
                    kanvasTarget: {programKelasId},
                    ekskulTarget: null,
                  })
                }
                onSelectEkskul={(ekskulId) =>
                  navigate({
                    tab: 'input',
                    inputTarget: null,
                    kanvasTarget: null,
                    ekskulTarget: {ekskulId},
                  })
                }
                onOpenLegerKelas={(kelas) =>
                  navigate({tab: 'leger', legerSubTab: 'leger', inputTarget: null, legerKelas: kelas})
                }
                onOpenDashboard={() => navigate({tab: 'dasbor', inputTarget: null})}
                onOpenAdmin={
                  canSeeAdmin ? () => navigate({tab: 'admin', inputTarget: null}) : undefined
                }
              />
            ))}

          {activeTab === 'leger' && (
            <Suspense fallback={<LazyViewFallback />}>
              <LegerCekView
                key={user.id}
                user={user}
                pengaturan={pengaturan}
                activeSubTab={legerSubTab}
                canSeeKelengkapan={canSeeKelengkapan}
                initialKelas={legerInitialKelas}
                navKey={activeNavKey}
                isPopRestore={isPopRestore}
                onChangeSubTab={(sub) =>
                  navigate({
                    tab: 'leger',
                    legerSubTab: sub,
                    legerKelas: sub === 'leger' ? legerInitialKelas : undefined,
                    inputTarget: null,
                  })
                }
                onSelectedKelasChange={(kelas) =>
                  commitNavigate(
                    {
                      tab: 'leger',
                      legerSubTab: 'leger',
                      legerKelas: kelas && kelas !== 'ALL' ? kelas : undefined,
                      inputTarget: null,
                    },
                    true
                  )
                }
                onOpenLegerKelas={(kelas) =>
                  navigate({tab: 'leger', legerSubTab: 'leger', legerKelas: kelas, inputTarget: null})
                }
              />
            </Suspense>
          )}

          {activeTab === 'rapor_wali' && canSeeRaporMenu && (
            <Suspense fallback={<LazyViewFallback />}>
              <RaporWaliView
                key={user.id}
                user={user}
                pengaturan={pengaturan}
                initialKelas={raporInitialKelas}
                initialPageMode={raporSubTab}
                navKey={activeNavKey}
                isPopRestore={isPopRestore}
                onPageModeChange={(mode, currentKelas) =>
                  commitNavigate({
                    tab: 'rapor_wali',
                    raporSubTab: mode,
                    raporKelas: currentKelas || raporInitialKelas,
                    inputTarget: null,
                  })
                }
                onSelectedKelasChange={(kelas) =>
                  commitNavigate(
                    {
                      tab: 'rapor_wali',
                      raporSubTab: raporSubTab,
                      raporKelas: kelas || undefined,
                      inputTarget: null,
                    },
                    true
                  )
                }
                onUnsavedChange={handleUnsavedChange}
              />
            </Suspense>
          )}

          {activeTab === 'admin' && canSeeAdmin && (
            <Suspense fallback={<LazyViewFallback />}>
              <AdminHubView
                user={user}
                pengaturan={pengaturan}
                currentUserId={user.id}
                readOnly={user.role !== 'admin'}
                navKey={activeNavKey}
                isPopRestore={isPopRestore}
                initialTab={route.adminSubTab}
                onTabChange={(nextSubTab) =>
                  navigate({
                    tab: 'admin',
                    adminSubTab: nextSubTab,
                    inputTarget: null,
                  })
                }
                onPengaturanChanged={(next) => setPengaturan(next)}
              />
            </Suspense>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (Thumb Zone) */}
      <nav
        aria-label="Navigasi utama"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe print:hidden"
      >
        <div className={`grid ${navGridColsClass} items-center h-14`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  navigate(
                    {tab: item.id, inputTarget: null},
                    false,
                    item.id === 'input' &&
                      Boolean(selectedInputTarget || route.kanvasTarget || route.ekskulTarget)
                      ? {restoreRouteScroll: true}
                      : undefined
                  )
                }
                className={`h-full px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-tight font-medium transition-colors cursor-pointer ${
                  active ? 'text-teal-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span className="whitespace-nowrap truncate max-w-full">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title="Perubahan Belum Disimpan"
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Keluar Tanpa Simpan'}
        cancelLabel="Batal (Tetap Edit)"
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
