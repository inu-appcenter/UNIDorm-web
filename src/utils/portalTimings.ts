/**
 * 앱이 ERP 조회 결과에 담아 보내는 시간 기록(timings)을 Mixpanel에 보낼 만큼만 요약한다.
 * 오래된 앱은 timings를 보내지 않으므로 없으면 undefined를 돌려준다.
 */
export interface PortalTimingSummary {
  loginSsoMs?: number;
  erpTotalMs?: number;
  erpRequestCount?: number;
  slowestRequestKey?: string;
  slowestRequestMs?: number;
  stoppedEarly?: string;
}

const toMs = (value: unknown): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};

export function summarizePortalTimings(input: unknown): PortalTimingSummary | undefined {
  // 앱은 결과를 JSON 문자열로 보내기도 하고 객체로 보내기도 한다.
  let raw = input;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("{")) return undefined;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      return undefined;
    }
  }
  if (!raw || typeof raw !== "object") return undefined;
  const timings = (raw as { timings?: unknown }).timings;
  if (!timings || typeof timings !== "object") return undefined;
  const t = timings as {
    loginSsoMs?: unknown;
    erpTotalMs?: unknown;
    requests?: unknown;
    stoppedEarly?: unknown;
  };

  const summary: PortalTimingSummary = {
    loginSsoMs: toMs(t.loginSsoMs),
    erpTotalMs: toMs(t.erpTotalMs),
  };

  if (Array.isArray(t.requests)) {
    summary.erpRequestCount = t.requests.length;
    for (const item of t.requests) {
      const ms = toMs((item as { ms?: unknown })?.ms);
      if (ms === undefined) continue;
      if (summary.slowestRequestMs === undefined || ms > summary.slowestRequestMs) {
        summary.slowestRequestMs = ms;
        summary.slowestRequestKey = String((item as { key?: unknown }).key ?? "");
      }
    }
  }
  if (typeof t.stoppedEarly === "string" && t.stoppedEarly) {
    summary.stoppedEarly = t.stoppedEarly;
  }
  return summary;
}
