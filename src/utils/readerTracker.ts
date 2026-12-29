import { useEffect } from 'react';

const STORAGE_KEY = 'logs_tracked_reader_ids_v1';
const INTERACTION_EVENTS = ['scroll', 'mousemove', 'touchstart', 'keydown'] as const;
const DWELL_MS = 8000;
const memoryTracked = new Set<string>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function isAlreadyTracked(entryId: number, utcDate: string): boolean {
  const key = `${utcDate}:${entryId}`;
  if (memoryTracked.has(key)) return true;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(key);
  } catch {
    return false;
  }
}

function markTracked(entryIds: number[], utcDate: string): void {
  const keys = entryIds.map((id) => `${utcDate}:${id}`);
  for (const k of keys) memoryTracked.add(k);
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as unknown) : [];
    const merged = new Set<string>(Array.isArray(existing) ? existing.map(String) : []);
    for (const k of keys) merged.add(k);
    // Keep session storage bounded
    const trimmed = Array.from(merged).slice(-250);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function sendReaderBeacon(entryIds: number[], pathname: string): void {
  const payload = JSON.stringify({
    entry_ids: entryIds,
    path: pathname,
    time: Date.now(),
  });

  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([payload], { type: 'application/json' });
    const queued = navigator.sendBeacon('/api/track-reader', blob);
    if (queued) return;
  }

  // Fallback when sendBeacon is unavailable or rejected by the browser queue
  fetch('/api/track-reader', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
    credentials: 'same-origin',
  }).catch(() => {
    // silent analytics beacon
  });
}

/**
 * Tracks real human readers of visible public entries using an interaction-gated
 * JavaScript beacon (never blocks bots/crawlers from indexing HTML).
 *
 * Fires only when:
 *  - navigator.webdriver is falsy
 *  - document.visibilityState === 'visible'
 *  - first user interaction (scroll, mousemove, touchstart, keydown) OR 8s dwell
 */
export function usePublicReaderBeacon(entryIds: Array<number | string>, enabled: boolean): void {
  const idKey = entryIds
    .map((id) => Number(id))
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b)
    .join(',');

  useEffect(() => {
    if (!enabled || !idKey) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (navigator.webdriver) return;

    const utcDate = getUtcDateKey();
    const pendingIds = idKey
      .split(',')
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n > 0 && !isAlreadyTracked(n, utcDate))
      .slice(0, 25);

    if (pendingIds.length === 0) return;

    let counted = false;
    let timerId: number | null = null;

    const cleanup = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      for (const evt of INTERACTION_EVENTS) {
        window.removeEventListener(evt, recordRealReader);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };

    const recordRealReader = () => {
      if (counted) return;
      if (navigator.webdriver || document.visibilityState !== 'visible') return;
      counted = true;
      markTracked(pendingIds, utcDate);
      sendReaderBeacon(pendingIds, window.location.pathname);
      cleanup();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && timerId === null && !counted) {
        timerId = window.setTimeout(recordRealReader, DWELL_MS);
      }
    };

    for (const evt of INTERACTION_EVENTS) {
      window.addEventListener(evt, recordRealReader, { once: true, passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (document.visibilityState === 'visible') {
      timerId = window.setTimeout(recordRealReader, DWELL_MS);
    }

    return cleanup;
  }, [enabled, idKey]);
}
