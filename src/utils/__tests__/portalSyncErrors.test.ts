import { describe, expect, it } from "vitest";
import {
  buildPortalReauthPath,
  classifyPortalSyncError,
  extractCooldownSeconds,
  getPortalReauthCopy,
  isFreshmanStudentNumber,
  sanitizeReturnTo,
} from "../portalSyncErrors";

describe("classifyPortalSyncError", () => {
  it("비밀번호 거부와 계정 없음을 다시 로그인으로 분류한다", () => {
    expect(classifyPortalSyncError({ errorCode: "PORTAL_CREDENTIALS_REJECTED" })).toEqual({
      kind: "reauth",
      reason: "rejected",
    });
    expect(classifyPortalSyncError({ errorCode: "AUTH_REQUIRED" })).toEqual({
      kind: "reauth",
      reason: "missing",
    });
    expect(classifyPortalSyncError({ errorCode: "NO_CREDENTIALS" })).toEqual({
      kind: "reauth",
      reason: "missing",
    });
  });

  it("대기 시간을 올림하고, 없으면 30초로 둔다", () => {
    expect(classifyPortalSyncError({ errorCode: "PORTAL_COOLDOWN", retryAfterSec: 41.2 })).toEqual({
      kind: "cooldown",
      retryAfterSec: 42,
    });
    expect(classifyPortalSyncError({ errorCode: "PORTAL_COOLDOWN" })).toEqual({
      kind: "cooldown",
      retryAfterSec: 30,
    });
  });

  it("진행 중 거절과 그 밖의 오류를 구분한다", () => {
    expect(classifyPortalSyncError({ errorCode: "PORTAL_BUSY" })).toEqual({ kind: "busy" });
    expect(classifyPortalSyncError({ errorCode: "ERP_SCRAPE_ERROR" })).toBeNull();
    expect(classifyPortalSyncError({})).toBeNull();
  });

  it("구버전 앱이 자격증명 거부 문구를 ERP_SCRAPE_ERROR로 내려도 다시 로그인으로 분류한다", () => {
    expect(
      classifyPortalSyncError({
        errorCode: "ERP_SCRAPE_ERROR",
        errorMessage: "유효하지 않은 사용자 또는 비밀번호입니다.",
      }),
    ).toEqual({
      kind: "reauth",
      reason: "rejected",
    });
    expect(
      classifyPortalSyncError({
        errorCode: "ERP_SCRAPE_ERROR",
        errorMessage: "유효하지 않은 요청입니다.",
      }),
    ).toBeNull();
  });
});

describe("extractCooldownSeconds", () => {
  it("양수 대기 시간은 올림해 돌려주고, 유효하지 않으면 null을 돌려준다", () => {
    expect(extractCooldownSeconds({ retryAfterSec: 41.2 })).toBe(42);
    expect(extractCooldownSeconds({ retryAfterSec: 60 })).toBe(60);
    expect(extractCooldownSeconds({ retryAfterSec: 0 })).toBeNull();
    expect(extractCooldownSeconds({ retryAfterSec: -5 })).toBeNull();
    expect(extractCooldownSeconds({ retryAfterSec: Number.NaN })).toBeNull();
    expect(extractCooldownSeconds({})).toBeNull();
  });
});

describe("sanitizeReturnTo", () => {
  it("같은 사이트의 경로만 받는다", () => {
    expect(sanitizeReturnTo("/dormitory/card?mode=renew")).toBe("/dormitory/card?mode=renew");
    expect(sanitizeReturnTo("https://evil.example")).toBeNull();
    expect(sanitizeReturnTo("//evil.example")).toBeNull();
    expect(sanitizeReturnTo("/\\evil.example")).toBeNull();
    expect(sanitizeReturnTo("/a\nb")).toBeNull();
    expect(sanitizeReturnTo(null)).toBeNull();
  });
});

describe("buildPortalReauthPath", () => {
  it("돌아올 경로를 인코딩해 붙인다", () => {
    const path = buildPortalReauthPath("/login", "/dormitory/card?mode=renew");
    const params = new URLSearchParams(path.split("?")[1]);
    expect(path.startsWith("/login?")).toBe(true);
    expect(params.get("reauth")).toBe("portal");
    expect(params.get("returnTo")).toBe("/dormitory/card?mode=renew");
  });
});

describe("isFreshmanStudentNumber", () => {
  it("학번 형식이 아닌 아이디를 신입생 임시 계정으로 본다", () => {
    expect(isFreshmanStudentNumber("202301234")).toBe(false);
    expect(isFreshmanStudentNumber("freshman01")).toBe(true);
    expect(isFreshmanStudentNumber("")).toBe(false);
  });
});

describe("getPortalReauthCopy", () => {
  it("신입생 안내가 거부 안내보다 먼저다", () => {
    expect(getPortalReauthCopy("rejected", true).titleKey).toBe("portalReauth.titleFreshman");
    expect(getPortalReauthCopy("rejected", false).titleKey).toBe("portalReauth.titleRejected");
    expect(getPortalReauthCopy("missing", false).titleKey).toBe("portalReauth.titleMissing");
  });
});
