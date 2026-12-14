/**
 * Client-side Navigation & View State Cache.
 * Preserves scroll positions (window + scrollable tables/containers) and
 * per-view filters, search queries, active sub-tabs, and selections across
 * browser Back/Forward navigation and in-app tab/back transitions.
 */

export interface ScrollSnapshot {
  scrollY: number;
  scrollX: number;
  containers?: Record<string, {top: number; left: number}>;
}

const MAX_NAV_ENTRIES = 80;
const NAV_STORAGE_PREFIX = 'ns_nav_cache_v1:';
const VIEW_STORAGE_PREFIX = 'ns_view_cache_v1:';

let currentScopeId = 'anon';
const viewStateMem = new Map<string, unknown>();
const navScrollMem = new Map<string, ScrollSnapshot>();
const routeScrollMem = new Map<string, ScrollSnapshot>();
const navViewSnapMem = new Map<string, Record<string, unknown>>();
const navOrder: string[] = [];

let activeRestoreCleanup: (() => void) | null = null;
let navSeqCounter = 0;

export function createNavKey(): string {
  navSeqCounter += 1;
  return `nav_${Date.now().toString(36)}_${navSeqCounter}`;
}

function safeReadSession<T>(storageKey: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteSession(storageKey: string, value: unknown): void {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Ignore quota / private browsing errors
  }
}

function safeRemoveSessionByPrefix(prefix: string): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(prefix)) toRemove.push(k);
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

function hydrateScopeIfNeeded(): void {
  if (viewStateMem.size === 0) {
    const storedViews = safeReadSession<Record<string, unknown>>(
      `${VIEW_STORAGE_PREFIX}${currentScopeId}`
    );
    if (storedViews && typeof storedViews === 'object') {
      for (const [k, v] of Object.entries(storedViews)) {
        viewStateMem.set(k, v);
      }
    }
  }

  if (navScrollMem.size === 0 && routeScrollMem.size === 0) {
    const storedNav = safeReadSession<{
      navScroll?: Record<string, ScrollSnapshot>;
      routeScroll?: Record<string, ScrollSnapshot>;
      navViews?: Record<string, Record<string, unknown>>;
      navOrder?: string[];
    }>(`${NAV_STORAGE_PREFIX}${currentScopeId}`);
    if (storedNav && typeof storedNav === 'object') {
      if (storedNav.navScroll) {
        for (const [k, v] of Object.entries(storedNav.navScroll)) {
          navScrollMem.set(k, v);
        }
      }
      if (storedNav.routeScroll) {
        for (const [k, v] of Object.entries(storedNav.routeScroll)) {
          routeScrollMem.set(k, v);
        }
      }
      if (storedNav.navViews) {
        for (const [k, v] of Object.entries(storedNav.navViews)) {
          navViewSnapMem.set(k, v);
        }
      }
      if (Array.isArray(storedNav.navOrder)) {
        navOrder.length = 0;
        navOrder.push(...storedNav.navOrder);
      }
    }
  }
}

function persistViews(): void {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of viewStateMem.entries()) {
    obj[k] = v;
  }
  safeWriteSession(`${VIEW_STORAGE_PREFIX}${currentScopeId}`, obj);
}

function persistNav(): void {
  const navScroll: Record<string, ScrollSnapshot> = {};
  for (const [k, v] of navScrollMem.entries()) navScroll[k] = v;
  const routeScroll: Record<string, ScrollSnapshot> = {};
  for (const [k, v] of routeScrollMem.entries()) routeScroll[k] = v;
  const navViews: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of navViewSnapMem.entries()) navViews[k] = v;

  safeWriteSession(`${NAV_STORAGE_PREFIX}${currentScopeId}`, {
    navScroll,
    routeScroll,
    navViews,
    navOrder: navOrder.slice(-MAX_NAV_ENTRIES),
  });
}

function trackNavKey(navKey: string): void {
  const existingIdx = navOrder.indexOf(navKey);
  if (existingIdx !== -1) {
    navOrder.splice(existingIdx, 1);
  }
  navOrder.push(navKey);
  while (navOrder.length > MAX_NAV_ENTRIES) {
    const evicted = navOrder.shift();
    if (evicted) {
      navScrollMem.delete(evicted);
      navViewSnapMem.delete(evicted);
    }
  }
}

export function setViewCacheScope(userId: string | null): void {
  const nextScope = userId || 'anon';
  if (nextScope === currentScopeId) {
    hydrateScopeIfNeeded();
    return;
  }
  currentScopeId = nextScope;
  viewStateMem.clear();
  navScrollMem.clear();
  routeScrollMem.clear();
  navViewSnapMem.clear();
  navOrder.length = 0;
  hydrateScopeIfNeeded();
}

export function clearViewStateCache(): void {
  viewStateMem.clear();
  navScrollMem.clear();
  routeScrollMem.clear();
  navViewSnapMem.clear();
  navOrder.length = 0;
  safeRemoveSessionByPrefix(VIEW_STORAGE_PREFIX);
  safeRemoveSessionByPrefix(NAV_STORAGE_PREFIX);
}

export function readViewState<T>(viewKey: string, fallback: T): T {
  hydrateScopeIfNeeded();
  if (!viewStateMem.has(viewKey)) return fallback;
  const val = viewStateMem.get(viewKey);
  if (val === undefined) return fallback;
  if (
    fallback &&
    typeof fallback === 'object' &&
    !Array.isArray(fallback) &&
    val &&
    typeof val === 'object' &&
    !Array.isArray(val)
  ) {
    return {...fallback, ...(val as Record<string, unknown>)} as T;
  }
  return val as T;
}

export function writeViewState<T>(viewKey: string, value: T, navKey?: string | null): void {
  hydrateScopeIfNeeded();
  viewStateMem.set(viewKey, value);
  if (navKey) {
    trackNavKey(navKey);
    const existing = navViewSnapMem.get(navKey) || {};
    navViewSnapMem.set(navKey, {...existing, [viewKey]: value});
  }
  persistViews();
  if (navKey) persistNav();
}

export function readNavViewState<T>(
  navKey: string | null | undefined,
  viewKey: string,
  fallback: T
): T {
  hydrateScopeIfNeeded();
  if (navKey) {
    const navBundle = navViewSnapMem.get(navKey);
    if (navBundle && Object.prototype.hasOwnProperty.call(navBundle, viewKey)) {
      const val = navBundle[viewKey];
      if (
        fallback &&
        typeof fallback === 'object' &&
        !Array.isArray(fallback) &&
        val &&
        typeof val === 'object' &&
        !Array.isArray(val)
      ) {
        return {...fallback, ...(val as Record<string, unknown>)} as T;
      }
      if (val !== undefined) return val as T;
    }
  }
  return readViewState(viewKey, fallback);
}

export function captureScrollSnapshot(): ScrollSnapshot {
  const containers: Record<string, {top: number; left: number}> = {};
  const els = document.querySelectorAll<HTMLElement>('[data-scroll-cache-id]');
  for (const el of els) {
    const id = el.dataset.scrollCacheId;
    if (!id) continue;
    if (el.scrollTop > 0 || el.scrollLeft > 0) {
      containers[id] = {top: Math.round(el.scrollTop), left: Math.round(el.scrollLeft)};
    }
  }
  return {
    scrollY: Math.round(window.scrollY || document.documentElement.scrollTop || 0),
    scrollX: Math.round(window.scrollX || document.documentElement.scrollLeft || 0),
    ...(Object.keys(containers).length > 0 ? {containers} : {}),
  };
}

export function saveScrollSnapshot(
  navKey: string | null | undefined,
  routeKey: string | null | undefined,
  snap?: ScrollSnapshot
): void {
  hydrateScopeIfNeeded();
  const nextSnap = snap ?? captureScrollSnapshot();
  if (navKey) {
    trackNavKey(navKey);
    navScrollMem.set(navKey, nextSnap);
  }
  if (routeKey) {
    routeScrollMem.set(routeKey, nextSnap);
  }
  persistNav();
}

export function getNavScrollSnapshot(navKey: string | null | undefined): ScrollSnapshot | null {
  hydrateScopeIfNeeded();
  if (!navKey) return null;
  return navScrollMem.get(navKey) || null;
}

export function getRouteScrollSnapshot(routeKey: string | null | undefined): ScrollSnapshot | null {
  hydrateScopeIfNeeded();
  if (!routeKey) return null;
  return routeScrollMem.get(routeKey) || null;
}

export function cancelPendingScrollRestore(): void {
  if (activeRestoreCleanup) {
    activeRestoreCleanup();
    activeRestoreCleanup = null;
  }
}

function applyContainersScroll(containers?: Record<string, {top: number; left: number}>): boolean {
  if (!containers) return true;
  let allMatched = true;
  for (const [id, pos] of Object.entries(containers)) {
    const el = document.querySelector<HTMLElement>(`[data-scroll-cache-id="${CSS.escape(id)}"]`);
    if (!el) {
      allMatched = false;
      continue;
    }
    if (pos.left > 0 && el.scrollWidth - el.clientWidth >= pos.left - 2) {
      el.scrollLeft = pos.left;
    } else if (pos.left > 0) {
      allMatched = false;
    }
    if (pos.top > 0 && el.scrollHeight - el.clientHeight >= pos.top - 2) {
      el.scrollTop = pos.top;
    } else if (pos.top > 0) {
      allMatched = false;
    }
  }
  return allMatched;
}

/**
 * Restores window and inner container scroll positions, waiting briefly for
 * lazy chunks and async cached data to render, and immediately yielding if
 * the user starts interacting manually.
 */
export function restoreScrollSnapshotAsync(snapshot: ScrollSnapshot | null): void {
  cancelPendingScrollRestore();

  if (!snapshot) {
    window.scrollTo({top: 0, left: 0, behavior: 'auto'});
    return;
  }

  const targetY = Math.max(0, snapshot.scrollY || 0);
  const targetX = Math.max(0, snapshot.scrollX || 0);

  let cancelled = false;
  let rafId = 0;
  let maxTimer = 0;
  let settleTimer = 0;
  let resizeObserver: ResizeObserver | null = null;
  let mutationObserver: MutationObserver | null = null;

  const cleanup = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    if (maxTimer) window.clearTimeout(maxTimer);
    if (settleTimer) window.clearTimeout(settleTimer);
    if (resizeObserver) resizeObserver.disconnect();
    if (mutationObserver) mutationObserver.disconnect();
    window.removeEventListener('wheel', onUserInteract);
    window.removeEventListener('touchstart', onUserInteract);
    window.removeEventListener('pointerdown', onUserInteract);
    window.removeEventListener('keydown', onUserKey);
    if (activeRestoreCleanup === cleanup) {
      activeRestoreCleanup = null;
    }
  };

  const onUserInteract = () => cleanup();
  const onUserKey = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
      cleanup();
    }
  };

  window.addEventListener('wheel', onUserInteract, {passive: true});
  window.addEventListener('touchstart', onUserInteract, {passive: true});
  window.addEventListener('pointerdown', onUserInteract, {passive: true});
  window.addEventListener('keydown', onUserKey, {passive: true});
  activeRestoreCleanup = cleanup;

  const tryApply = () => {
    if (cancelled) return;
    const maxScrollableY = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const desiredY = Math.min(targetY, maxScrollableY);
    window.scrollTo({top: desiredY, left: targetX, behavior: 'auto'});
    const containersDone = applyContainersScroll(snapshot.containers);

    const reachedTargetY = targetY === 0 || maxScrollableY >= targetY - 4;
    if (reachedTargetY && containersDone) {
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!cancelled) {
          const finalMaxY = Math.max(
            0,
            document.documentElement.scrollHeight - window.innerHeight
          );
          window.scrollTo({
            top: Math.min(targetY, finalMaxY),
            left: targetX,
            behavior: 'auto',
          });
          applyContainersScroll(snapshot.containers);
          cleanup();
        }
      }, 90);
    }
  };

  rafId = window.requestAnimationFrame(tryApply);

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      tryApply();
    });
    resizeObserver.observe(document.documentElement);
    if (document.body) resizeObserver.observe(document.body);
  }

  if (typeof MutationObserver !== 'undefined' && document.body) {
    mutationObserver = new MutationObserver(() => {
      tryApply();
    });
    mutationObserver.observe(document.body, {childList: true, subtree: true});
  }

  maxTimer = window.setTimeout(() => {
    tryApply();
    cleanup();
  }, 1400);
}
