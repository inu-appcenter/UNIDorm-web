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
  trackEvent,
} from "../mixpanel";

describe("Mixpanel - 한국어 이벤트·프로퍼티 및 개인정보(PII) 배제 검증", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("사생증 진입 클릭 이벤트가 올바른 위치 속성과 함께 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardEntryClicked("홈");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 진입 클릭", {
      위치: "홈",
    });

    mixpanelTrack.dormitoryCardEntryClicked("사생정보조회");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 진입 클릭", {
      위치: "사생정보조회",
    });
  });

  it("사생증 페이지 뷰 이벤트가 정상 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardPageViewed();
    expect(mixpanel.track).toHaveBeenCalledWith("페이지 조회", {
      페이지명: "모바일 사생증",
    });
  });

  it("사생증 발급 성공 시 기숙사 구분/학기만 포함되고 학생 개인식별정보(PII)는 절대 포함되지 않아야 한다", () => {
    mixpanelTrack.dormitoryCardIssueSuccess({
      dormitoryType: "제2기숙사(BTL)",
      year: "2026",
      term: "20",
    });

    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 발급 성공", {
      기숙사_구분: "제2기숙사(BTL)",
      연도: "2026",
      학기: "20",
    });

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
      사유: "미배정",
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
      위치: "사생증화면",
    });

    mixpanelTrack.dormitoryCardNonResidentHomeClicked();
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 홈으로 클릭", undefined);
  });

  it("동기화 시작, 성공, 실패 이벤트가 PII 없이 한국어 키로 안전하게 전송되어야 한다", () => {
    mixpanelTrack.dormitoryCardSyncStarted("saved_account");
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 시작", {
      동기화_방식: "저장된 계정",
    });

    mixpanelTrack.dormitoryCardSyncSuccess({
      durationMs: 1250,
      hasPhoto: true,
      hasDormInfo: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 성공", {
      소요시간_ms: 1250,
      사진_유무: true,
      사생정보_유무: true,
    });

    mixpanelTrack.dormitoryCardSyncFailed({
      stage: "DORM_FETCH",
      errorCode: "TIMEOUT",
      errorMessage: "요청 시간이 초과되었습니다.",
      durationMs: 15000,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 실패", {
      단계: "DORM_FETCH",
      오류_코드: "TIMEOUT",
      오류_메시지: "요청 시간이 초과되었습니다.",
      소요시간_ms: 15000,
    });
  });

  it("네이티브 브릿지 에러 이벤트가 액션 타입과 에러 정보를 포함해 정상 전송되어야 한다", () => {
    mixpanelTrack.nativeBridgeError({
      actionType: "executeAgentAction",
      errorCode: "EXECUTION_ERROR",
      errorMessage: "포털 서버 응답 없음",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("네이티브 브릿지 에러", {
      액션_유형: "executeAgentAction",
      오류_코드: "EXECUTION_ERROR",
      오류_메시지: "포털 서버 응답 없음",
    });
  });

  it("initMixpanel은 리플레이 수집률을 100% 미만으로 제한하고 한국어 공통 속성을 등록해야 한다", () => {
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
        플랫폼: "웹",
        서비스명: "unidorm-web",
        실행_환경: expect.stringMatching(/^(앱 웹뷰|일반 웹)$/),
        앱_웹뷰_여부: expect.any(Boolean),
        OS: expect.any(String),
        모바일_플랫폼: expect.any(String),
        웹_버전: expect.any(String),
      }),
    );
  });

  it("로그인/로그아웃 사용자 연결(identify → 로그아웃 → reset) 순서가 올바르게 동작해야 한다", () => {
    identifyUser("1001");
    expect(mixpanel.identify).toHaveBeenCalledWith("1001");

    mixpanelTrack.logout();
    resetMixpanel();

    expect(mixpanel.track).toHaveBeenCalledWith("로그아웃", undefined);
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
      기숙사_구분: "제2기숙사(BTL)",
      연도: "2026",
      학기: "20",
    });
  });

  it("검색 수행 이벤트는 검색어 원문 없이 위치와 결과 수만 기록해야 한다", () => {
    mixpanelTrack.searchPerformed({
      location: "공지사항_리스트",
      resultCount: 5,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("검색 수행", {
      위치: "공지사항_리스트",
      결과_수: 5,
    });
    const trackedProps = vi.mocked(mixpanel.track).mock.calls[0][1];
    expect(trackedProps).not.toHaveProperty("search_term");
  });

  it("채팅방 상세 진입 이벤트(채팅방 조회)는 한국어 키와 유형으로 전송되어야 한다", () => {
    mixpanelTrack.chatRoomViewed({ roomId: 42, roomType: "OPEN" });
    mixpanelTrack.chatRoomViewed({ roomId: 43, roomType: "DERIVED" });
    mixpanelTrack.chatRoomViewed({ roomId: 44, roomType: "PERSONAL" });

    expect(mixpanel.track).toHaveBeenNthCalledWith(1, "채팅방 조회", {
      채팅방_ID: 42,
      채팅방_유형: "오픈채팅",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(2, "채팅방 조회", {
      채팅방_ID: 43,
      채팅방_유형: "파생채팅",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(3, "채팅방 조회", {
      채팅방_ID: 44,
      채팅방_유형: "개인채팅",
    });
  });

  it("미사용 A안 이벤트(complaintEntryClick, abTestAssigned)는 제거되어야 한다", () => {
    expect((mixpanelTrack as Record<string, unknown>).complaintEntryClick).toBeUndefined();
    expect((mixpanelTrack as Record<string, unknown>).abTestAssigned).toBeUndefined();
  });

  it("꿀팁 작성 시작과 완료 이벤트가 게시판_유형 '꿀팁'으로 분리되어야 한다", () => {
    mixpanelTrack.postStarted("꿀팁", "꿀팁리스트");
    mixpanelTrack.postCreated("꿀팁", "꿀팁작성페이지");

    expect(mixpanel.track).toHaveBeenNthCalledWith(1, "게시글 작성 시작", {
      게시판_유형: "꿀팁",
      위치: "꿀팁리스트",
    });
    expect(mixpanel.track).toHaveBeenNthCalledWith(2, "게시글 작성 완료", {
      게시판_유형: "꿀팁",
      위치: "꿀팁작성페이지",
    });
  });

  it("스토어 이동 클릭 이벤트명이 '스토어 이동 클릭'으로 전송되어야 한다", () => {
    mixpanelTrack.appInstallClicked("ios", "홈");
    expect(mixpanel.track).toHaveBeenCalledWith("스토어 이동 클릭", {
      플랫폼: "ios",
      위치: "홈",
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
      위치: "공지사항_리스트",
      결과_수: 3,
      검색_ID: "search_1",
      결과_유무: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("공지 검색 결과 클릭", {
      검색_ID: "search_1",
      공지_ID: 99,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 열기", {
      진입_출처: "공지사항_AI개요",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 질문 제출", {
      요청_ID: "req_1",
      진입_출처: "공지_AI개요",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("챗불이 응답 결과", {
      요청_ID: "req_1",
      진입_출처: "공지_AI개요",
      상태: "성공",
      첫_응답_소요시간_ms: 320,
      총_소요시간_ms: 1200,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("폼 상세 열람", { 폼_ID: 10 });
    expect(mixpanel.track).toHaveBeenCalledWith("폼 작성 시작", { 폼_ID: 10 });
    expect(mixpanel.track).toHaveBeenCalledWith("폼 제출 완료", { 폼_ID: 10 });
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

  it("실행 중인 앱 번들 정보가 한국어 공통 속성으로 등록되어야 한다", () => {
    registerAppBuildInfo({
      appVersion: "4.0.1",
      updateId: "78236064",
      channel: "production",
      runtimeVersion: "4.0.1",
      isEmbeddedLaunch: false,
    });
    expect(mixpanel.register).toHaveBeenCalledWith({
      네이티브_앱_버전: "4.0.1",
      OTA_업데이트_ID: "78236064",
      OTA_채널: "production",
      네이티브_런타임_버전: "4.0.1",
      내장_번들_실행_여부: false,
    });
  });

  it("사생정보 조회 시작/완료/실패, 탭 전환 및 단건 조회 이벤트가 PII 없이 한국어 키로 전송되어야 한다", () => {
    mixpanelTrack.dormitoryInfoSyncStarted({
      hasCachedData: true,
      isCacheStale: false,
      activeTab: "reward",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 시작", {
      캐시_데이터_유무: true,
      캐시_만료_여부: false,
      활성_탭: "reward",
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
      소요시간_ms: 1840,
      사생정보_유무: true,
      사진_유무: true,
      상벌점_수: 3,
      입퇴사_수: 2,
      신청_수: 1,
      납부_수: 1,
      공과금_수: 0,
      주소_수: 1,
      서약서_유무: true,
      서약서_동의_여부: false,
      연도: "2026",
      학기: "20",
      포털_로그인_소요시간_ms: 600,
      ERP_총_소요시간_ms: 1200,
      ERP_요청_수: 5,
      ERP_최장_요청: "tab01Addr",
      ERP_최장_소요시간_ms: 450,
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
      단계: "DORM_FETCH",
      문제_유형: "error",
      오류_코드: "EMPTY_ERP_RESPONSE",
      오류_메시지: longMessage.slice(0, 200),
      소요시간_ms: 910,
    });

    mixpanelTrack.dormitoryInfoTabChanged({ tab: "pledge", hasData: true });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 전환", {
      탭: "pledge",
      데이터_유무: true,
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
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 시작", { 탭: "utility" });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 완료", {
      탭: "utility",
      소요시간_ms: 510,
      항목_수: 4,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 탭 조회 실패", {
      탭: "pledge",
      단계: "FETCH",
      문제_유형: "cooldown",
      오류_코드: "PORTAL_COOLDOWN",
      오류_메시지: "잠시 후 다시 시도해 주세요",
      소요시간_ms: 120,
    });
  });

  it("입사서약서 노출 및 제출 퍼널 이벤트가 단계별 원인과 함께 한국어 키로 전송되어야 한다", () => {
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
      서약서_유무: true,
      동의_여부: false,
      문서_유무: true,
      동의일_유무: false,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 클릭", undefined);
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 취소", undefined);
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 시작", {
      연도_유무: true,
      학기_유무: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 완료", {
      소요시간_ms: 1400,
      동의_여부: true,
      동의일_유무: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 실패", {
      단계: "VERIFY_NOT_CONSENTED",
      문제_유형: "error",
      오류_코드: "PLEDGE_VERIFY_NOT_CONSENTED",
      오류_메시지: "반영 여부를 확인하지 못했어요.",
      소요시간_ms: 1900,
    });
  });

  it("resetMixpanel 이후에도 기본 공통 속성과 OTA_업데이트_ID가 다시 등록되어야 한다", () => {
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
        플랫폼: "웹",
        서비스명: "unidorm-web",
        웹_버전: expect.any(String),
      }),
    );
    expect(mixpanel.register).toHaveBeenCalledWith({
      네이티브_앱_버전: "4.0.1",
      OTA_업데이트_ID: "ota-bundle-999",
      OTA_채널: "production",
      네이티브_런타임_버전: "4.0.1",
      내장_번들_실행_여부: false,
    });
  });

  it("입사서약서 진단 속성이 개인정보 없이 한국어 키로 전송되어야 한다", () => {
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
      탭: "pledge",
      소요시간_ms: 420,
      서약서_유무: true,
      서약서_동의_여부: false,
      연도: "2026",
      학기: "20",
      원본_동의_상태: "0",
      문서_유무: true,
      문서_길이: 1234,
      동의일_유무: false,
      학생정보_유무: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 조회 노출", {
      서약서_유무: true,
      동의_여부: false,
      문서_유무: true,
      동의일_유무: false,
      연도: "2026",
      학기: "20",
      원본_동의_상태: "0",
      문서_길이: 1234,
      학생정보_유무: true,
      제출버튼_노출_여부: true,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("입사서약서 제출 실패", {
      단계: "SAVE_TX_ERROR",
      문제_유형: "error",
      오류_코드: "PLEDGE_SAVE_FAILED",
      오류_메시지: "포털 메뉴 권한이 없어 처리하지 못했어요.",
      소요시간_ms: 520,
      연도: "2026",
      학기: "20",
      메뉴_ID: "M001069",
      응답_형식: "xml",
      ERP_오류_코드: -3,
      응답_미리보기: '<Parameter id="ErrorCode" type="int">-3</Parameter>',
      페이로드_유형: "object",
      재검증_동의_상태: "0",
      재검증_서약서_유무: true,
    });
  });

  it("사생증·사생정보·합격조회 동기화 이벤트에 진단 속성이 한국어 키로 전송되어야 한다", () => {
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
      소요시간_ms: 1100,
      사진_유무: true,
      사생정보_유무: true,
      연도: "2026",
      학기: "40",
      기숙사_구분: "03",
      서약서_유무: true,
      서약서_동의_여부: false,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("모바일 사생증 동기화 실패", {
      단계: "DORM_FETCH",
      오류_코드: "EMPTY_ERP_RESPONSE",
      오류_메시지: "응답 없음",
      소요시간_ms: 900,
      연도: "9999",
      응답_형식: "xml",
      ERP_오류_코드: -3,
      응답_미리보기: '<Parameter id="ErrorCode">-3</Parameter>',
    });
    expect(mixpanel.track).toHaveBeenCalledWith("사생정보 조회 실패", {
      단계: "DORM_FETCH",
      문제_유형: "error",
      오류_코드: "EMPTY_ERP_RESPONSE",
      오류_메시지: "응답 없음",
      소요시간_ms: 850,
      연도: "9999",
      응답_형식: "ssv",
      ERP_오류_코드: -1,
      응답_미리보기: "SSV:utf-8 ErrorCode:int=-1",
    });
    expect(mixpanel.track).toHaveBeenCalledWith("기숙사 합격조회 실패", {
      단계: "PARSE",
      문제_유형: "error",
      오류_코드: "PARSE_ERROR",
      오류_메시지: "파싱 오류",
      소요시간_ms: 700,
      연도: "2026",
      학기: "40",
      응답_형식: "xml",
      ERP_오류_코드: -3,
      응답_미리보기: '<Parameter id="ErrorCode">-3</Parameter>',
    });
  });

  it("홈 시즌 포털 유도 클릭/닫기 이벤트가 비식별 한국어 속성으로 전송되어야 한다", () => {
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
      단계: "pledge",
      연도: "2026",
      학기: "40",
      출처: "move_in_notice",
      공지_ID: 368,
    });
    expect(mixpanel.track).toHaveBeenCalledWith("홈 시즌 포털 유도 닫기", {
      단계: "pass",
      연도: "2027",
      학기: "10",
      출처: "pass_notice",
    });
  });

  it("Mixpanel SDK 호출 중 예외가 발생해도 호출부로 전파되지 않아야 한다", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const quotaError = new Error("QuotaExceededError");

    vi.mocked(mixpanel.init).mockImplementationOnce(() => {
      throw quotaError;
    });
    vi.mocked(mixpanel.register).mockImplementationOnce(() => {
      throw quotaError;
    });
    vi.mocked(mixpanel.track).mockImplementationOnce(() => {
      throw quotaError;
    });
    vi.mocked(mixpanel.identify).mockImplementationOnce(() => {
      throw quotaError;
    });
    vi.mocked(mixpanel.reset).mockImplementationOnce(() => {
      throw quotaError;
    });

    expect(() => initMixpanel()).not.toThrow();
    expect(() =>
      registerAppBuildInfo({
        appVersion: "4.0.1",
        updateId: "78236064",
        channel: "production",
        runtimeVersion: "4.0.1",
        isEmbeddedLaunch: false,
      }),
    ).not.toThrow();
    expect(() => trackEvent("테스트 이벤트")).not.toThrow();
    expect(() => identifyUser("user-1", { 학번: "202600001" })).not.toThrow();
    expect(() => resetMixpanel()).not.toThrow();

    warnSpy.mockRestore();
  });
});
