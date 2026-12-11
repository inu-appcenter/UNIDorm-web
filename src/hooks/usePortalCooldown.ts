import { useCallback, useEffect, useState } from "react";

/**
 * 앱이 학교 서버 보호를 위해 조회를 잠시 막았을 때(PORTAL_COOLDOWN) 남은 시간을 센다.
 * 남은 시간 동안 조회 버튼을 막는 데 쓴다.
 */
export function usePortalCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  const startCooldown = useCallback((retryAfterSec: number) => {
    const current = Date.now();
    setNow(current);
    setUntil(current + Math.max(0, retryAfterSec) * 1000);
  }, []);

  const remainingSec = Math.max(0, Math.ceil((until - now) / 1000));
  return { remainingSec, isCoolingDown: remainingSec > 0, startCooldown };
}
