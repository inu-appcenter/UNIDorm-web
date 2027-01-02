import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("mixpanel-browser", () => ({
  default: {
    init: vi.fn(),
    register: vi.fn(),
    track: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    people: { set: vi.fn() },
  },
}));

import mixpanel from "mixpanel-browser";
import {
  mixpanelTrack,
  resetErrorThrottleCache,
  resolvePageTrackingInfo,
  sanitizeDebugText,
  sanitizeRawPreview,
} from "../mixpanel";

describe("Mixpanel 한국어 페이지맵 & 비-서버 브릿지 디버깅 트래킹", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetErrorThrottleCache();
  });

  it("동적 ID가 포함된 경로를 한국어 페이지명과 경로 패턴으로 정규화한다", () => {
    expect(resolvePageTrackingInfo("/groupPurchase/1234")).toEqual({
      pageName: "공동구매 상세",
      routePattern: "/groupPurchase/:boardId",
      domain: "공동구매",
      itemId: "1234",
    });

    expect(resolvePageTrackingInfo("/chat/open/55")).toEqual({
      pageName: "채팅방",
      routePattern: "/chat/:chatType/:id",
      domain: "채팅",
      chatType: "오픈채팅",
      itemId: "55",
    });

    expect(resolvePageTrackingInfo("/dormitory/card")).toEqual({
      pageName: "모바일 사생증",
      routePattern: "/dormitory/card",
      domain: "생활원",
    });
  });

  it("오류 메시지 및 원시 JSON 미리보기에서 토큰·학번·비밀번호를 마스킹한다", () => {
    const masked = sanitizeDebugText("Authorization Bearer abc.def.ghi 학번 202312345 password=secret");
    expect(masked).toContain("Bearer [마스킹]");
    expect(masked).toContain("[학번 마스킹]");
    expect(masked).toContain("password=[마스킹]");
    expect(masked).not.toContain("202312345");
    expect(masked).not.toContain("secret");

    const preview = sanitizeRawPreview(
      JSON.stringify({ event: "syncTokenInfo", accessToken: "eyJaaa", ok: false }),
    );
    expect(preview).toContain('"[마스킹]"');
    expect(preview).not.toContain("eyJaaa");
  });

  it("브릿지 토큰 재발급 결과 이벤트가 한국어 키·값으로 기록되고 토큰 원문이 없다", () => {
    mixpanelTrack.appBridgeTokenRefreshResult({
      status: "타임아웃",
      durationMs: 10012,
      timeoutMs: 10000,
      errorMessage: "request timeout",
    });

    expect(mixpanel.track).toHaveBeenCalledWith(
      "앱 브릿지 토큰 재발급 결과",
      expect.objectContaining({
        결과_상태: "타임아웃",
        소요시간_ms: 10012,
        타임아웃_ms: 10000,
        오류_메시지: "request timeout",
        실행_환경: expect.stringMatching(/^(앱 웹뷰|일반 웹)$/),
      }),
    );
  });

  it("동일 오류는 5초 쓰로틀링으로 중복 폭주를 막는다", () => {
    mixpanelTrack.screenRenderError({
      errorName: "TypeError",
      errorMessage: "Cannot read properties of undefined",
      componentStack: "at BrokenPage\nat App",
    });
    mixpanelTrack.screenRenderError({
      errorName: "TypeError",
      errorMessage: "Cannot read properties of undefined",
      componentStack: "at BrokenPage\nat App",
    });

    expect(mixpanel.track).toHaveBeenCalledTimes(1);
    expect(mixpanel.track).toHaveBeenCalledWith(
      "화면 렌더링 오류",
      expect.objectContaining({
        오류_이름: "TypeError",
        컴포넌트_스택: "at BrokenPage | at App",
      }),
    );
  });

  it("에이전트 브릿지 실패 시 백그라운드 전환 여부와 재시도 대기 초가 기록된다", () => {
    mixpanelTrack.agentBridgeActionFailed({
      actionType: "fetchDormitoryInfo",
      errorCode: "TIMEOUT",
      errorMessage: "시간 초과",
      durationMs: 45010,
      timeoutMs: 45000,
      wasHidden: true,
      retryAfterSec: 30,
    });

    expect(mixpanel.track).toHaveBeenCalledWith(
      "에이전트 브릿지 액션 실패",
      expect.objectContaining({
        액션_유형: "fetchDormitoryInfo",
        오류_코드: "TIMEOUT",
        백그라운드_전환_여부: true,
        재시도_대기_초: 30,
        소요시간_ms: 45010,
        타임아웃_ms: 45000,
      }),
    );
  });
});
