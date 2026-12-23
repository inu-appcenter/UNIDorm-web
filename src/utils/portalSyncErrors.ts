/**
 * 앱이 학교 포털 조회를 거절하거나 실패했을 때 웹이 어떻게 안내할지 정한다.
 *
 * - 포털이 저장된 비밀번호를 거부했거나(앱은 이때 저장된 계정을 지운다) 기기에 계정이 없으면,
 *   유니돔에 다시 로그인해야 한다. 포털 계정은 유니돔 로그인이 성공할 때만 기기에 저장된다.
 * - 실패 직후에는 앱이 잠시 조회를 막는다(학교 서버 보호). 남은 시간 동안 버튼을 막는다.
 * - 다른 조회가 진행 중이면 앱이 새 조회를 거절한다.
 */

export type PortalReauthReason = "rejected" | "missing";

export type PortalSyncIssue =
  | { kind: "reauth"; reason: PortalReauthReason }
  | { kind: "cooldown"; retryAfterSec: number }
  | { kind: "busy" };

const REAUTH_REASON_BY_CODE: Record<string, PortalReauthReason> = {
  PORTAL_CREDENTIALS_REJECTED: "rejected",
  AUTH_REQUIRED: "missing",
  NO_CREDENTIALS: "missing",
};

const REJECTED_MESSAGE_KEYWORDS = [
  "유효하지 않은 사용자",
  "유효하지 않은 비밀번호",
  "유효하지 않은 계정",
  "유효하지 않은 아이디",
];

/** 오래된 앱이 retryAfterSec 없이 PORTAL_COOLDOWN을 보낼 때 쓰는 대기 시간. */
const FALLBACK_COOLDOWN_SEC = 30;

/**
 * 실패 응답에 담긴 쿨다운 대기 시간(초)을 꺼낸다.
 * 일반 오류(ERP_SCRAPE_ERROR 등) 응답에도 앱이 retryAfterSec를 함께 내려줄 수 있다.
 */
export function extractCooldownSeconds(res: { retryAfterSec?: number }): number | null {
  const sec = Number(res.retryAfterSec);
  if (!Number.isFinite(sec) || sec <= 0) return null;
  return Math.ceil(sec);
}

export function classifyPortalSyncError(res: {
  errorCode?: string;
  errorMessage?: string;
  retryAfterSec?: number;
}): PortalSyncIssue | null {
  const code = res.errorCode || "";
  const reason = REAUTH_REASON_BY_CODE[code];
  if (reason) return { kind: "reauth", reason };
  const message = res.errorMessage;
  if (
    code === "ERP_SCRAPE_ERROR" &&
    message &&
    REJECTED_MESSAGE_KEYWORDS.some((kw) => message.includes(kw))
  ) {
    return { kind: "reauth", reason: "rejected" };
  }
  if (code === "PORTAL_COOLDOWN") {
    return {
      kind: "cooldown",
      retryAfterSec: extractCooldownSeconds(res) ?? FALLBACK_COOLDOWN_SEC,
    };
  }
  if (code === "PORTAL_BUSY") return { kind: "busy" };
  return null;
}

/** 다시 로그인 화면 경로. 성공하면 returnTo로 돌아온다. */
export function buildPortalReauthPath(loginPath: string, returnTo: string): string {
  const params = new URLSearchParams({ reauth: "portal", returnTo });
  return `${loginPath}?${params.toString()}`;
}

/**
 * returnTo는 같은 사이트 안의 경로만 받는다("/"로 시작하고 "//"나 "/\\"가 아닌 것).
 * 그 밖의 값은 외부 주소로 보내는 데 악용될 수 있어서 버린다.
 */
export function sanitizeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) < 0x20) return null;
  }
  return value;
}

const STUDENT_NUMBER_PATTERN = /^[0-9]{8,10}$/;

/** 신입생 임시 계정은 학번 대신 다른 아이디를 쓰고, 포털 계정이 없다. */
export function isFreshmanStudentNumber(studentNumber: string | null | undefined): boolean {
  const value = (studentNumber || "").trim();
  return value !== "" && !STUDENT_NUMBER_PATTERN.test(value);
}

/** 다시 로그인 안내 문구의 번역 키(dormitory 네임스페이스). */
export function getPortalReauthCopy(reason: PortalReauthReason, isFreshmanAccount: boolean) {
  if (isFreshmanAccount) {
    return {
      titleKey: "portalReauth.titleFreshman",
      descKey: "portalReauth.descFreshman",
      buttonKey: "portalReauth.freshmanLoginBtn",
    } as const;
  }
  if (reason === "rejected") {
    return {
      titleKey: "portalReauth.titleRejected",
      descKey: "portalReauth.descRejected",
      buttonKey: "portalReauth.loginBtn",
    } as const;
  }
  return {
    titleKey: "portalReauth.titleMissing",
    descKey: "portalReauth.descMissing",
    buttonKey: "portalReauth.loginBtn",
  } as const;
}
