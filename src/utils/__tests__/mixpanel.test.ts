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
  registerAppBuildInfo,
  resetMixpanel,
  trackAppUpdateEvent,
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
    const trackedProps = vi.mocked(mixpanel.track).mock.calls[0][1];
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

    const trackedProps = vi.mocked(mixpanel.track).mock.calls[0][1];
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
    expect(mixpanel.register).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: "Web",
        service_name: "unidorm-web",
        execution_env: expect.stringMatching(/^(app_webview|web_browser)$/),
        is_app_webview: expect.any(Boolean),
        os: expect.any(String),
        mobile_platform: expect.any(String),
        web_version: expect.any(String),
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
    const trackOrder = vi.mocked(mixpanel.track).mock.invocationCallOrder[0];
    const resetOrder = vi.mocked(mixpanel.reset).mock.invocationCallOrder[0];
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
    const trackedProps = vi.mocked(mixpanel.track).mock.calls[0][1];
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

  it("꿀팁 작성 시작과 완료 이벤트가 board_type '꿀팁'으로 분리되어야 한다", () => {
    mixpanelTrack.postStarted("꿀팁", "꿀팁리스트");
    mixpanelTrack.postCreated("꿀팁", "꿀팁작성페이지");

    expect(mixpanel.track).toHaveBeenNthCalledWith(1, "게시글 작성 시작", {
      board_type: "꿀팁",
      location: "꿀팁리스트",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(2, "게시글 작성 완료", {
      board_type: "꿀팁",
      location: "꿀팁작성페이지",
    });
  });

  it("스토어 이동 클릭 이벤트명이 '스토어 이동 클릭'으로 전송되어야 한다", () => {
    mixpanelTrack.appInstallClicked("ios", "홈");
    expect(mixpanel.track).toHaveBeenCalledWith("스토어 이동 클릭", {
      platform: "ios",
      location: "홈",
    });
  });

  it("공지 검색 전환·챗불이 AI·폼 설문 퍼널이 원문 없이 ID 기준으로 전송되어야 한다", () => {
    mixpanelTrack.searchPerformed({
      location: "공지사항_리스트",
      resultCount: 3,
      searchId: "search_1",
      hasResults: true,
    });
    mixpanelTrack.noticeSearchResultClicked({
      searchId: "search_1",
      noticeId: 99,
    });
    mixpanelTrack.chatBuliOpened("공지사항_AI개요");
    mixpanelTrack.chatBuliQuestionSubmitted({
      requestId: "req_1",
      entrySource: "공지_AI개요",
    });
    mixpanelTrack.chatBuliResponseCompleted({
      requestId: "req_1",
      entrySource: "공지_AI개요",
      status: "success",
      firstResponseMs: 320,
      totalMs: 1200,
    });
    mixpanelTrack.formViewed(10);
    mixpanelTrack.formStarted(10);
    mixpanelTrack.formSubmitted(10);

    expect(mixpanel.track).toHaveBeenCalledWith("검색 수행", {
      location: "공지사항_리스트",
      result_count: 3,
      search_id: "search_1",
      has_results: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("공지 검색 결과 클릭", {
      search_id: "search_1",
      notice_id: 99,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 열기", {
      entry_source: "공지사항_AI개요",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 질문 제출", {
      request_id: "req_1",
      entry_source: "공지_AI개요",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 응답 결과", {
      request_id: "req_1",
      entry_source: "공지_AI개요",
      status: "success",
      first_response_ms: 320,
      total_ms: 1200,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("폼 상세 열람", { form_id: 10 });
    expect(mixpanel.track).toHaveBeenCalledWith("폼 작성 시작", { form_id: 10 });
    expect(mixpanel.track).toHaveBeenCalledWith("form_submit", { form_id: 10 });
  });

  it("앱 OTA 업데이트 결과가 type별 한글 이벤트명과 속성 그대로 전송되어야 한다", () => {
    trackAppUpdateEvent({
      type: "applied",
      properties: { from_update_id: "a", to_update_id: "b", apply_trigger: "launch", download_ms: 1200 },
    });
    expect(mixpanel.track).toHaveBeenCalledWith("앱 업데이트 적용 완료", {
      from_update_id: "a",
      to_update_id: "b",
      apply_trigger: "launch",
      download_ms: 1200,
    });

    trackAppUpdateEvent({ type: "available", properties: { update_id: "b" } });
    trackAppUpdateEvent({ type: "download_failed", properties: { error_message: "x" } });
    trackAppUpdateEvent({ type: "apply_failed", properties: { error_message: "y" } });
    expect(mixpanel.track).toHaveBeenCalledWith("앱 업데이트 발견", { update_id: "b" });
    expect(mixpanel.track).toHaveBeenCalledWith("앱 업데이트 다운로드 실패", { error_message: "x" });
    expect(mixpanel.track).toHaveBeenCalledWith("앱 업데이트 적용 실패", { error_message: "y" });
  });

  it("실행 중인 앱 번들 정보가 native_ 접두사 공통 속성으로 등록되어야 한다", () => {
    registerAppBuildInfo({
      appVersion: "4.0.1",
      updateId: "78236064",
      channel: "production",
      runtimeVersion: "4.0.1",
      isEmbeddedLaunch: false,
    });
    expect(mixpanel.register).toHaveBeenCalledWith({
      native_app_version: "4.0.1",
      native_update_id: "78236064",
      native_update_channel: "production",
      native_runtime_version: "4.0.1",
      native_is_embedded_launch: false,
    });
  });

  it("사생정보 조회 시작/완료/실패, 탭 전환 및 단건 조회 이벤트가 PII 없이 전송되어야 한다", () => {
    mixpanelTrack.dormitoryInfoSyncStarted({
      hasCachedData: true,
      isCacheStale: false,
      activeTab: "reward",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 시작", {
      has_cached_data: true,
      is_cache_stale: false,
      active_tab: "reward",
    });

    mixpanelTrack.dormitoryInfoSyncCompleted({
      durationMs: 1840,
      hasDormInfo: true,
      hasPhoto: true,
      rewardCount: 3,
      inoutCount: 2,
      applyCount: 1,
      paymentCount: 1,
      utilityCount: 0,
      addressCount: 1,
      hasPledge: true,
      pledgeConsented: false,
      year: "2026",
      term: "20",
      timings: {
        loginSsoMs: 600,
        erpTotalMs: 1200,
        erpRequestCount: 5,
        slowestRequestKey: "tab01Addr",
        slowestRequestMs: 450,
        stoppedEarly: false,
      },
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 완료", {
      duration_ms: 1840,
      has_dorm_info: true,
      has_photo: true,
      reward_count: 3,
      inout_count: 2,
      apply_count: 1,
      payment_count: 1,
      utility_count: 0,
      address_count: 1,
      has_pledge: true,
      pledge_consented: false,
      year: "2026",
      term: "20",
      login_sso_ms: 600,
      erp_total_ms: 1200,
      erp_request_count: 5,
      erp_slowest_request: "tab01Addr",
      erp_slowest_ms: 450,
    });

    const longMessage = "오류".repeat(150);
    mixpanelTrack.dormitoryInfoSyncFailed({
      stage: "DORM_FETCH",
      issueKind: "error",
      errorCode: "EMPTY_ERP_RESPONSE",
      errorMessage: longMessage,
      durationMs: 910,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 실패", {
      stage: "DORM_FETCH",
      issue_kind: "error",
      error_code: "EMPTY_ERP_RESPONSE",
      error_message: longMessage.slice(0, 200),
      duration_ms: 910,
    });

    mixpanelTrack.dormitoryInfoTabChanged({ tab: "pledge", hasData: true });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 전환", {
      tab: "pledge",
      has_data: true,
    });

    mixpanelTrack.dormitoryTabFetchStarted({ tab: "utility" });
    mixpanelTrack.dormitoryTabFetchCompleted({
      tab: "utility",
      durationMs: 510,
      itemCount: 4,
    });
    mixpanelTrack.dormitoryTabFetchFailed({
      tab: "pledge",
      stage: "FETCH",
      issueKind: "cooldown",
      errorCode: "PORTAL_COOLDOWN",
      errorMessage: "잠시 후 다시 시도해 주세요",
      durationMs: 120,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 시작", { tab: "utility" });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 완료", {
      tab: "utility",
      duration_ms: 510,
      item_count: 4,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 실패", {
      tab: "pledge",
      stage: "FETCH",
      issue_kind: "cooldown",
      error_code: "PORTAL_COOLDOWN",
      error_message: "잠시 후 다시 시도해 주세요",
      duration_ms: 120,
    });
  });

  it("입사서약서 노출 및 제출 퍼널 이벤트가 단계별 원인과 함께 전송되어야 한다", () => {
    mixpanelTrack.dormitoryPledgeViewed({
      hasPledge: true,
      isConsented: false,
      hasDocument: true,
      hasConsentDate: false,
    });
    mixpanelTrack.dormitoryPledgeSubmitClicked();
    mixpanelTrack.dormitoryPledgeConfirmCancelled();
    mixpanelTrack.dormitoryPledgeSubmitStarted({ hasYear: true, hasTerm: true });
    mixpanelTrack.dormitoryPledgeSubmitCompleted({
      durationMs: 1400,
      isConsented: true,
      hasConsentDate: true,
    });
    mixpanelTrack.dormitoryPledgeSubmitFailed({
      stage: "VERIFY_NOT_CONSENTED",
      issueKind: "error",
      errorCode: "PLEDGE_VERIFY_NOT_CONSENTED",
      errorMessage: "반영 여부를 확인하지 못했어요.",
      durationMs: 1900,
    });

    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 조회 노출", {
      has_pledge: true,
      is_consented: false,
      has_document: true,
      has_consent_date: false,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 클릭", undefined);
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 취소", undefined);
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 시작", {
      has_year: true,
      has_term: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 완료", {
      duration_ms: 1400,
      is_consented: true,
      has_consent_date: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 실패", {
      stage: "VERIFY_NOT_CONSENTED",
      issue_kind: "error",
      error_code: "PLEDGE_VERIFY_NOT_CONSENTED",
      error_message: "반영 여부를 확인하지 못했어요.",
      duration_ms: 1900,
    });
  });

  it("resetMixpanel 이후에도 기본 공통 속성과 native_update_id가 다시 등록되어야 한다", async () => {
    const { resetMixpanel } = await import("../mixpanel");
    registerAppBuildInfo({
      appVersion: "4.0.1",
      updateId: "ota-bundle-999",
      channel: "production",
      runtimeVersion: "4.0.1",
      isEmbeddedLaunch: false,
    });
    vi.mocked(mixpanel.register).mockClear();
    vi.mocked(mixpanel.reset).mockClear();

    resetMixpanel();

    expect(mixpanel.reset).toHaveBeenCalledTimes(1);
    expect(mixpanel.register).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: "Web",
        service_name: "unidorm-web",
        web_version: expect.any(String),
      }),
    );
    expect(mixpanel.register).toHaveBeenCalledWith({
      native_app_version: "4.0.1",
      native_update_id: "ota-bundle-999",
      native_update_channel: "production",
      native_runtime_version: "4.0.1",
      native_is_embedded_launch: false,
    });
  });

  it("입사서약서 진단 속성(학기·응답포맷·오류코드·문서길이)이 개인정보 없이 전송되어야 한다", () => {
    mixpanelTrack.dormitoryTabFetchCompleted({
      tab: "pledge",
      durationMs: 420,
      hasPledge: true,
      pledgeConsented: false,
      year: "2026",
      term: "20",
      rawConsentStatus: "0",
      hasDocument: true,
      documentLength: 1234,
      hasConsentDate: false,
      hasStudentInfo: true,
    });
    mixpanelTrack.dormitoryPledgeViewed({
      hasPledge: true,
      isConsented: false,
      hasDocument: true,
      hasConsentDate: false,
      year: "2026",
      term: "20",
      rawConsentStatus: "0",
      documentLength: 1234,
      hasStudentInfo: true,
      isSubmitButtonVisible: true,
    });
    mixpanelTrack.dormitoryPledgeSubmitFailed({
      stage: "SAVE_TX_ERROR",
      issueKind: "error",
      errorCode: "PLEDGE_SAVE_FAILED",
      errorMessage: "포털 메뉴 권한이 없어 처리하지 못했어요.",
      durationMs: 520,
      year: "2026",
      term: "20",
      menuId: "M001069",
      responseFormat: "xml",
      erpErrorCode: -3,
      responsePreview: '<Parameter id="ErrorCode" type="int">-3</Parameter>',
      payloadType: "object",
      verifyConsentStatus: "0",
      hasVerifyPledge: true,
    });

    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 완료", {
      tab: "pledge",
      duration_ms: 420,
      has_pledge: true,
      pledge_consented: false,
      year: "2026",
      term: "20",
      raw_consent_status: "0",
      has_document: true,
      document_length: 1234,
      has_consent_date: false,
      has_student_info: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 조회 노출", {
      has_pledge: true,
      is_consented: false,
      has_document: true,
      has_consent_date: false,
      year: "2026",
      term: "20",
      raw_consent_status: "0",
      document_length: 1234,
      has_student_info: true,
      is_submit_button_visible: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 실패", {
      stage: "SAVE_TX_ERROR",
      issue_kind: "error",
      error_code: "PLEDGE_SAVE_FAILED",
      error_message: "포털 메뉴 권한이 없어 처리하지 못했어요.",
      duration_ms: 520,
      year: "2026",
      term: "20",
      menu_id: "M001069",
      response_format: "xml",
      erp_error_code: -3,
      response_preview: '<Parameter id="ErrorCode" type="int">-3</Parameter>',
      payload_type: "object",
      verify_consent_status: "0",
      has_verify_pledge: true,
    });
  });

  it("사생증·사생정보·합격조회 동기화 이벤트에 진단 속성(학기·응답포맷·오류코드)이 PII 없이 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardSyncSuccess({
      durationMs: 1100,
      hasPhoto: true,
      hasDormInfo: true,
      year: "2026",
      term: "40",
      dormitoryType: "03",
      hasPledge: true,
      pledgeConsented: false,
    });
    mixpanelTrack.dormitoryCardSyncFailed({
      stage: "DORM_FETCH",
      errorCode: "EMPTY_ERP_RESPONSE",
      errorMessage: "응답 없음",
      durationMs: 900,
      year: "9999",
      term: "",
      responseFormat: "xml",
      erpErrorCode: -3,
      responsePreview: '<Parameter id="ErrorCode">-3</Parameter>',
    });
    mixpanelTrack.dormitoryInfoSyncFailed({
      stage: "DORM_FETCH",
      issueKind: "error",
      errorCode: "EMPTY_ERP_RESPONSE",
      errorMessage: "응답 없음",
      durationMs: 850,
      year: "9999",
      responseFormat: "ssv",
      erpErrorCode: -1,
      responsePreview: "SSV:utf-8 ErrorCode:int=-1",
    });
    mixpanelTrack.dormitoryPassSyncFailed({
      stage: "PARSE",
      issueKind: "error",
      errorCode: "PARSE_ERROR",
      errorMessage: "파싱 오류",
      durationMs: 700,
      year: "2026",
      term: "40",
      responseFormat: "xml",
      erpErrorCode: -3,
      responsePreview: '<Parameter id="ErrorCode">-3</Parameter>',
    });

    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 성공", {
      duration_ms: 1100,
      has_photo: true,
      has_dorm_info: true,
      year: "2026",
      term: "40",
      dormitory_type: "03",
      has_pledge: true,
      pledge_consented: false,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 실패", {
      stage: "DORM_FETCH",
      error_code: "EMPTY_ERP_RESPONSE",
      error_message: "응답 없음",
      duration_ms: 900,
      year: "9999",
      response_format: "xml",
      erp_error_code: -3,
      response_preview: '<Parameter id="ErrorCode">-3</Parameter>',
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 실패", {
      stage: "DORM_FETCH",
      issue_kind: "error",
      error_code: "EMPTY_ERP_RESPONSE",
      error_message: "응답 없음",
      duration_ms: 850,
      year: "9999",
      response_format: "ssv",
      erp_error_code: -1,
      response_preview: "SSV:utf-8 ErrorCode:int=-1",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("기숙사 합격조회 실패", {
      stage: "PARSE",
      issue_kind: "error",
      error_code: "PARSE_ERROR",
      error_message: "파싱 오류",
      duration_ms: 700,
      year: "2026",
      term: "40",
      response_format: "xml",
      erp_error_code: -3,
      response_preview: '<Parameter id="ErrorCode">-3</Parameter>',
    });
  });

  it("홈 시즌 포털 유도 클릭/닫기 이벤트가 비식별 속성으로 전송되어야 한다", () => {
    mixpanelTrack.dormitorySeasonPromptClicked({
      stage: "pledge",
      year: "2026",
      term: "40",
      source: "move_in_notice",
      announcementId: 368,
    });
    mixpanelTrack.dormitorySeasonPromptDismissed({
      stage: "pass",
      year: "2027",
      term: "10",
      source: "pass_notice",
    });

    expect(mixpanel.track).toHaveBeenCalledWith("홈 시즌 포털 유도 클릭", {
      stage: "pledge",
      year: "2026",
      term: "40",
      source: "move_in_notice",
      announcement_id: 368,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("홈 시즌 포털 유도 닫기", {
      stage: "pass",
      year: "2027",
      term: "10",
      source: "pass_notice",
    });
  });
});
