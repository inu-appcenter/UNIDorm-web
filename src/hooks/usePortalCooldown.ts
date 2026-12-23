import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY_COOLDOWN_UNTIL = "unidorm_portal_cooldown_until";

let sharedUntil = 0;
const listeners = new Set<(until: number) => void>();

function readStoredUntil(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY_COOLDOWN_UNTIL);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredUntil(until: number): void {
  if (typeof window === "undefined") return;
  try {
    if (until > Date.now()) {
      window.sessionStorage.setItem(STORAGE_KEY_COOLDOWN_UNTIL, String(until));
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY_COOLDOWN_UNTIL);
    }
  } catch {
    // Private browsing or storage quota errors should not block cooldown state in memory.
  }
}

function getEffectiveUntil(): number {
  const stored = readStoredUntil();
  const maxUntil = Math.max(sharedUntil, stored);
  if (maxUntil <= Date.now()) {
    if (sharedUntil !== 0 || stored !== 0) {
      sharedUntil = 0;
      writeStoredUntil(0);
    }
    return 0;
  }
  sharedUntil = maxUntil;
  return maxUntil;
}

function notifyListeners(nextUntil: number): void {
  listeners.forEach((listener) => listener(nextUntil));
}

export function clearPortalCooldown(): void {
  sharedUntil = 0;
  writeStoredUntil(0);
  notifyListeners(0);
}

export function __resetPortalCooldownForTests(): void {
  sharedUntil = 0;
  writeStoredUntil(0);
  listeners.clear();
}

/**
 * 앱이 학교 서버 보호를 위해 조회를 잠시 막았을 때(PORTAL_COOLDOWN) 남은 시간을 센다.
 * 모듈 상태와 sessionStorage로 공유해 화면을 나갔다 다시 들어와도 남은 시간 동안 버튼을 막는다.
 */
export function usePortalCooldown() {
  const [until, setUntil] = useState<number>(() => getEffectiveUntil());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const listener = (nextUntil: number) => {
      setNow(Date.now());
      setUntil(nextUntil);
    };
    listeners.add(listener);
    const synced = getEffectiveUntil();
    if (synced !== until) {
      setNow(Date.now());
      setUntil(synced);
    }
    return () => {
      listeners.delete(listener);
    };
  }, [until]);

  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) {
        window.clearInterval(timer);
        if (sharedUntil === until) {
          sharedUntil = 0;
          writeStoredUntil(0);
          notifyListeners(0);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  const startCooldown = useCallback((retryAfterSec: number) => {
    const current = Date.now();
    const nextUntil = retryAfterSec > 0 ? current + Math.max(0, retryAfterSec) * 1000 : 0;
    sharedUntil = nextUntil;
    writeStoredUntil(nextUntil);
    setNow(current);
    setUntil(nextUntil);
    notifyListeners(nextUntil);
  }, []);

  const remainingSec = Math.max(0, Math.ceil((until - now) / 1000));
  return { remainingSec, isCoolingDown: remainingSec > 0, startCooldown };
}
