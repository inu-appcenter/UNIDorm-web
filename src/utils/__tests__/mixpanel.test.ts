import { describe, it, expect, vi, beforeEach } from "vitest";

// mixpanel-browser 모킹
vi.mock("mixpanel-browser", () => ({
  default: {
    init: vi.fn(),
    register: vi.fn(),
    track: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    people: {
      set: vi.fn(),
    },
  },
}));

import mixpanel from "mixpanel-browser";
import {
  initMixpanel,
  identifyUser,
  mixpanelTrack,
  resetMixpanel,
} from "../mixpanel";

describe("Mixpanel - 모바일 사생증 트래킹 및 개인정보(PII) 배제 검증", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("사생증 진입 클릭 이벤트가 올바른 위치 속성과 함께 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardEntryClicked("홈");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 진입 클릭", {
      location: "홈",
    });

    mixpanelTrack.dormitoryCardEntryClicked("사생정보조회");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 진입 클릭", {
      location: "사생정보조회",
    });
  });

  it("사생증 페이지 뷰 이벤트가 정상 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardPageViewed();
    expect(mixpanel.track).toHaveBeenCalledWith("페이지 조회", {
      page_name: "모바일 사생증",
    });
  });

  it("사생증 발급 성공 시 기숙사 구분/학기만 포함되고 학생 개인식별정보(PII)는 절대 포함되지 않아야 한다", () => {
    mixpanelTrack.dormitoryCardIssueSuccess({
      dormitoryType: "제2기숙사(BTL)",
      year: "2026",
      term: "20",
    });

    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 발급 성공", {
      dormitory_type: "제2기숙사(BTL)",
      year: "2026",
      term: "20",
    });

    // PII 배제 단언 (개인식별정보 키가 절대 포함되지 않아야 함)
    const trackedProps = (mixpanel.track as any).mock.calls[0][1];
    expect(trackedProps).not.toHaveProperty("studentId");
    expect(trackedProps).not.toHaveProperty("student_id");
    expect(trackedProps).not.toHaveProperty("studentName");
    expect(trackedProps).not.toHaveProperty("student_name");
    expect(trackedProps).not.toHaveProperty("name");
    expect(trackedProps).not.toHaveProperty("roomNumber");
    expect(trackedProps).not.toHaveProperty("room_number");
    expect(trackedProps).not.toHaveProperty("bedNumber");
    expect(trackedProps).not.toHaveProperty("bed_number");
    expect(trackedProps).not.toHaveProperty("studentDormNo");
    expect(trackedProps).not.toHaveProperty("student_dorm_no");
    expect(trackedProps).not.toHaveProperty("phone");
    expect(trackedProps).not.toHaveProperty("address");
  });

  it("비사생 차단 노출 이벤트가 사유와 함께 전송되고 PII가 없어야 한다", () => {
    mixpanelTrack.dormitoryCardNonResidentBlocked({ reason: "미배정" });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 비사생 노출", {
      reason: "미배정",
    });

    const trackedProps = (mixpanel.track as any).mock.calls[0][1];
    expect(trackedProps).not.toHaveProperty("studentId");
    expect(trackedProps).not.toHaveProperty("name");
  });

  it("포털 연동 온보딩 노출 이벤트가 정상 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardOnboardingViewed();
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 연동 온보딩 노출", undefined);
  });

  it("화면 내 부가 액션 버튼 클릭 이벤트가 정상 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardInfoButtonClicked("사생증화면");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 사생정보조회 클릭", {
      location: "사생증화면",
    });

    mixpanelTrack.dormitoryCardNonResidentHomeClicked();
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 홈으로 클릭", undefined);
  });

  it("동기화 시작, 성공, 실패 이벤트가 PII 없이 안전하게 전송되어야 한다", () => {
    // 1) 동기화 시작
    mixpanelTrack.dormitoryCardSyncStarted("saved_account");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 시작", {
      sync_type: "saved_account",
    });

    // 2) 동기화 성공
    mixpanelTrack.dormitoryCardSyncSuccess({
      durationMs: 1250,
      hasPhoto: true,
      hasDormInfo: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 성공", {
      duration_ms: 1250,
      has_photo: true,
      has_dorm_info: true,
    });

    // 3) 동기화 실패
    mixpanelTrack.dormitoryCardSyncFailed({
      stage: "DORM_FETCH",
      errorCode: "TIMEOUT",
      errorMessage: "요청 시간이 초과되었습니다.",
      durationMs: 15000,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 실패", {
      stage: "DORM_FETCH",
      error_code: "TIMEOUT",
      error_message: "요청 시간이 초과되었습니다.",
      duration_ms: 15000,
    });
  });

  it("네이티브 브릿지 에러 이벤트가 액션 타입과 에러 정보를 포함해 정상 전송되어야 한다", () => {
    mixpanelTrack.nativeBridgeError({
      actionType: "executeAgentAction",
      errorCode: "EXECUTION_ERROR",
      errorMessage: "포털 서버 응답 없음",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("네이티브 브릿지 에러", {
      action_type: "executeAgentAction",
      error_code: "EXECUTION_ERROR",
      error_message: "포털 서버 응답 없음",
    });
  });

  it("initMixpanel은 리플레이 수집률을 100% 미만으로 제한하고 마스킹 옵션을 설정해야 한다", () => {
    initMixpanel();
    expect(mixpanel.init).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        record_sessions_percent: 10,
        record_mask_all_inputs: true,
        record_mask_text_selector: ".mp-mask, [data-mp-mask]",
      }),
    );
  });

  it("로그인/로그아웃 사용자 연결(identify → Logout → reset) 순서가 올바르게 동작해야 한다", () => {
    identifyUser("1001");
    expect(mixpanel.identify).toHaveBeenCalledWith("1001");

    mixpanelTrack.logout();
    resetMixpanel();

    expect(mixpanel.track).toHaveBeenCalledWith("Logout", undefined);
    expect(mixpanel.reset).toHaveBeenCalledTimes(1);
    const trackOrder = (mixpanel.track as any).mock.invocationCallOrder[0];
    const resetOrder = (mixpanel.reset as any).mock.invocationCallOrder[0];
    expect(trackOrder).toBeLessThan(resetOrder);
  });

  it("사생증 갱신 성공 이벤트가 발급 성공과 구분되어 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardRenewSuccess({
      dormitoryType: "제2기숙사(BTL)",
      year: "2026",
      term: "20",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 갱신 성공", {
      dormitory_type: "제2기숙사(BTL)",
      year: "2026",
      term: "20",
    });
  });

  it("검색 수행 이벤트는 검색어 원문 없이 위치와 결과 수만 기록해야 한다", () => {
    mixpanelTrack.searchPerformed({
      location: "공지사항_리스트",
      resultCount: 5,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("검색 수행", {
      location: "공지사항_리스트",
      result_count: 5,
    });
    const trackedProps = (mixpanel.track as any).mock.calls[0][1];
    expect(trackedProps).not.toHaveProperty("search_term");
  });

  it("채팅방 상세 진입 이벤트(chat_room_viewed)는 room_id와 room_type을 포함해야 한다", () => {
    mixpanelTrack.chatRoomViewed({ roomId: 42, roomType: "OPEN" });
    mixpanelTrack.chatRoomViewed({ roomId: 43, roomType: "DERIVED" });
    mixpanelTrack.chatRoomViewed({ roomId: 44, roomType: "PERSONAL" });

    expect(mixpanel.track).toHaveBeenNthCalledWith(1, "chat_room_viewed", {
      room_id: 42,
      room_type: "OPEN",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(2, "chat_room_viewed", {
      room_id: 43,
      room_type: "DERIVED",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(3, "chat_room_viewed", {
      room_id: 44,
      room_type: "PERSONAL",
    });
  });

  it("미사용 A안 이벤트(complaintEntryClick)는 제거되어야 한다", () => {
    expect((mixpanelTrack as Record<string, unknown>).complaintEntryClick).toBeUndefined();
  });
});
