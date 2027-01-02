import mixpanel from "mixpanel-browser";
import type {
  AppBuildInfoPayload,
  AppUpdateEventPayload,
  AppUpdateEventType,
} from "@unidorm/bridge";
import { getSessionId } from "@/utils/session";
import { APP_VERSION, getOsHeaderValue } from "@/utils/deviceInfo";
import { getMobilePlatform, isOfficialApp } from "@/utils/getMobilePlatform";
import type { PortalTimingSummary } from "@/utils/portalTimings";
import { createBridgeTrackers } from "./mixpanel/bridge";
import { createAuthTrackers } from "./mixpanel/domains/auth";
import { createGroupPurchaseTrackers } from "./mixpanel/domains/groupPurchase";
import { createRoommateTrackers } from "./mixpanel/domains/roommate";
import { createChatTrackers } from "./mixpanel/domains/chat";
export {
  buildBridgeDebugContext,
  getExecutionEnvKorean,
  resetErrorThrottleCache,
  sanitizeDebugText,
  sanitizeRawPreview,
  shouldThrottleError,
} from "./mixpanel/bridge";
export {
  getRegisteredRoutePatterns,
  mapChatTypeLabel,
  resolvePageTrackingInfo,
} from "./mixpanel/pageMap";

const portalTimingProps = (timings?: PortalTimingSummary) =>
  timings
    ? {
        ...(timings.loginSsoMs !== undefined && { login_sso_ms: timings.loginSsoMs }),
        ...(timings.erpTotalMs !== undefined && { erp_total_ms: timings.erpTotalMs }),
        ...(timings.erpRequestCount !== undefined && { erp_request_count: timings.erpRequestCount }),
        ...(timings.slowestRequestKey && { erp_slowest_request: timings.slowestRequestKey }),
        ...(timings.slowestRequestMs !== undefined && { erp_slowest_ms: timings.slowestRequestMs }),
        ...(timings.stoppedEarly && { erp_stopped_early: timings.stoppedEarly }),
      }
    : {};

const MIXPANEL_TOKEN = import.meta.env.VITE_MIXPANEL_TOKEN;
const rawRecordPercent = Number(import.meta.env.VITE_MIXPANEL_RECORD_PERCENT);
const RECORD_SESSIONS_PERCENT =
  Number.isFinite(rawRecordPercent) &&
  rawRecordPercent >= 0 &&
  rawRecordPercent <= 100
    ? rawRecordPercent
    : 10;

let lastAppBuildInfo: AppBuildInfoPayload | null = null;

function registerBaseSuperProperties() {
  const mobilePlatform = getMobilePlatform();
  const isWebView = isOfficialApp();
  mixpanel.register({
    platform: "Web",
    service_name: "unidorm-web",
    execution_env: isWebView ? "app_webview" : "web_browser",
    실행_환경: isWebView ? "앱 웹뷰" : "일반 웹",
    is_app_webview: isWebView,
    os: getOsHeaderValue(),
    mobile_platform: mobilePlatform,
    web_version: APP_VERSION,
  });
}

function registerStoredAppBuildInfo() {
  if (!lastAppBuildInfo) return;
  mixpanel.register({
    native_app_version: lastAppBuildInfo.appVersion,
    native_update_id: lastAppBuildInfo.updateId,
    native_update_channel: lastAppBuildInfo.channel,
    native_runtime_version: lastAppBuildInfo.runtimeVersion,
    native_is_embedded_launch: lastAppBuildInfo.isEmbeddedLaunch,
  });
}

/**
 * Mixpanel 초기화
 */
export const initMixpanel = () => {
  if (MIXPANEL_TOKEN) {
    mixpanel.init(MIXPANEL_TOKEN, {
      debug: import.meta.env.DEV,
      track_pageview: false, // SPA이므로 수동 추적(trackPageView) 권장
      persistence: "localStorage",
      record_sessions_percent: RECORD_SESSIONS_PERCENT,
      record_mask_all_inputs: true,
      record_mask_text_selector: ".mp-mask, [data-mp-mask]",
    });

    // 모든 이벤트에 공통으로 포함될 전역 속성 등록
    registerBaseSuperProperties();
    registerStoredAppBuildInfo();
  } else {
    if (import.meta.env.DEV) {
      console.warn(
        "Mixpanel token이 없습니다. .env에 VITE_MIXPANEL_TOKEN을 등록해주세요.",
      );
    }
  }
};

/**
 * 기본 이벤트 추적 함수
 */
export const trackEvent = (
  eventName: string,
  properties?: Record<string, unknown>,
) => {
  if (MIXPANEL_TOKEN) {
    mixpanel.track(eventName, properties);
  }
};

/**
 * 페이지 뷰 추적 (SPA 수동 호출용)
 */
export const trackPageView = (
  pageName: string,
  properties?: Record<string, unknown>,
) => {
  trackEvent("페이지 조회", {
    page_name: pageName,
    ...(properties ? { 페이지명: pageName, ...properties } : {}),
  });
};

/**
 * 유니돔 프로젝트 맞춤형 이벤트 프리셋
 * 함수명은 코드 가독성을 위해 영문 camelCase를 사용하고,
 * Mixpanel 이벤트명은 직관적인 한글을 사용합니다.
 */
export const mixpanelTrack = {
  // // --- 1. 인증 및 온보딩 (Auth & Onboarding) ---
  // loginCompleted: (method: string) => {
  //   trackEvent("로그인 완료", { method });
  // },

  // --- 0. A/B 실험 및 홈 트래킹 ---
  abTestAssigned: (params: {
    experimentId: string;
    variant: string;
    userId?: string;
    userType?: "existing" | "new";
    timestamp?: string;
    previousVariant?: string | null;
    entrySource?: string;
  }) => {
    trackEvent("AB_TEST_ASSIGNED", {
      experiment_id: params.experimentId,
      variant: params.variant,
      user_id: params.userId,
      user_type: params.userType,
      timestamp: params.timestamp,
      session_id: getSessionId(),
      app_version: APP_VERSION,
      os: getOsHeaderValue(),
      previous_home_variant: params.previousVariant ?? undefined,
      assignment_changed:
        params.previousVariant != null &&
        params.previousVariant !== params.variant,
      entry_source: params.entrySource,
    });
  },
  homeViewed: () => {
    trackEvent("홈 진입");
  },
  homeLoadComplete: (loadTimeMs: number) => {
    trackEvent("홈 로드 완료", { load_time_ms: loadTimeMs });
  },
  homeLoadFail: (errorType: string, apiName: string) => {
    trackEvent("홈 로드 실패", { error_type: errorType, api_name: apiName });
  },

  // --- 0-1. 홈 공지사항 (Home Notice) ---
  noticeItemClicked: (
    noticeId: number | string,
    noticeCategory: string | undefined,
    noticeOrder: number,
    isUrgent: boolean,
    layoutType: "카드형" | "목록형",
  ) => {
    trackEvent("공지 항목 클릭", {
      notice_id: noticeId,
      notice_category: noticeCategory,
      notice_order: noticeOrder,
      is_urgent: isUrgent,
      layout_type: layoutType,
    });
  },

  // --- 0-2. 홈 INU 폼 (Home Pum Widget) ---
  pumEntryClick: (entrySource: string) => {
    trackEvent("품 진입 버튼 클릭", { entry_source: entrySource });
  },
  pumProgramClicked: (
    programId: number | string,
    programStatus: string,
    programOrder: number,
    clickArea: "카드" | "제목",
  ) => {
    trackEvent("품 프로그램 클릭", {
      program_id: programId,
      program_status: programStatus,
      program_order: programOrder,
      click_area: clickArea,
    });
  },

  // --- 0-3. 홈 꿀팁 (Home Tips) ---
  tipItemClicked: (
    tipId: number | string,
    tipOrder: number,
    layoutType: "카드형" | "목록형",
  ) => {
    trackEvent("꿀팁 항목 클릭", {
      tip_id: tipId,
      tip_order: tipOrder,
      layout_type: layoutType,
    });
  },

  // --- 0-4. 생활원 YouTube ---
  youtubeTabClicked: (tabName: "최신순" | "인기순") => {
    trackEvent("유튜브 탭 클릭", { tab_name: tabName });
  },
  youtubeVideoClicked: (
    videoId: string,
    videoOrder: number,
    sortType: "date" | "viewCount",
  ) => {
    trackEvent("유튜브 영상 클릭", {
      video_id: videoId,
      video_order: videoOrder,
      sort_type: sortType,
    });
  },

  // --- 0-5. 생활원 일정 (Home Calendar) ---
  calendarDateClicked: (selectedDate: string, hasEvent: boolean) => {
    trackEvent("일정 날짜 클릭", {
      selected_date: selectedDate,
      has_event: hasEvent,
    });
  },
  calendarEventClicked: (eventId: number | string, eventDate: string) => {
    trackEvent("일정 이벤트 클릭", {
      event_id: eventId,
      event_date: eventDate,
    });
  },

  // --- 2. 진입점 (Navigation) ---
  featureClicked: (featureName: string, location: string) => {
    trackEvent("기능 클릭", { feature_name: featureName, location });
  },
  moreClicked: (sectionName: string, location: string) => {
    trackEvent("더보기 클릭", { section_name: sectionName, location });
  },
  searchPerformed: (params: {
    location: string;
    resultCount: number;
    searchId?: string;
    hasResults?: boolean;
  }) => {
    trackEvent("검색 수행", {
      location: params.location,
      result_count: params.resultCount,
      ...(params.searchId !== undefined && { search_id: params.searchId }),
      ...(params.hasResults !== undefined && { has_results: params.hasResults }),
    });
  },
  noticeSearchResultClicked: (params: {
    searchId?: string;
    noticeId: number | string;
  }) => {
    trackEvent("공지 검색 결과 클릭", {
      ...(params.searchId !== undefined && { search_id: params.searchId }),
      notice_id: params.noticeId,
    });
  },
  categoryFiltered: (
    category: string,
    subCategory: string,
    location: string,
  ) => {
    trackEvent("카테고리 필터 변경", {
      category: category,
      sub_category: subCategory,
      location: location,
    });
  },
  calendarMonthChanged: (year: number, month: number, location: string) => {
    trackEvent("일정 월 변경", { year, month, location });
  },
  itemClicked: (
    itemType: "공지" | "꿀팁" | "룸메이트" | "공동구매" | "민원" | "폼",
    id: number | string,
    title: string,
    location: string,
  ) => {
    trackEvent("아이템 클릭", {
      item_type: itemType,
      item_id: id,
      title: title,
      location: location,
    });
  },

  // --- 3. 콘텐츠 소비 (Contents) ---
  postViewed: (
    boardType:
      | "공지사항"
      | "꿀팁"
      | "민원"
      | "공동구매"
      | "룸메이트"
      | "설문조사",
    id: number | string,
    title: string,
  ) => {
    trackEvent("게시글 조회", {
      board_type: boardType,
      post_id: id,
      title: title,
    });
  },

  // --- 4. 사용자 액션 (Actions) ---
  postStarted: (boardType: string, location: string) => {
    trackEvent("게시글 작성 시작", { board_type: boardType, location });
  },
  postCreated: (boardType: string, location: string) => {
    trackEvent("게시글 작성 완료", { board_type: boardType, location });
  },
  complainStarted: () => {
    trackEvent("민원 작성 시작");
  },
  complainSubmitted: (category: string, hasImage: boolean) => {
    trackEvent("민원 작성 완료", {
      category: category,
      has_image: hasImage,
    });
  },
  commentCreated: (boardType: string, location: string) => {
    trackEvent("댓글 작성 완료", { board_type: boardType, location });
  },
  likeClicked: (
    itemType: string,
    itemId: number | string,
    location: string,
  ) => {
    trackEvent("좋아요 클릭", {
      item_type: itemType,
      item_id: itemId,
      location,
    });
  },

  // --- 5. 룸메이트 매칭 (Roommate Matching) ---
  //룸메이트 매칭 관련 함수 들어갈 자리

  // --- 6. 프로모션 및 알림 (Promotion & Notification) ---
  bannerClicked: (bannerName: string, location: string) => {
    trackEvent("배너 클릭", { banner_name: bannerName, location });
  },
  popupViewed: (popupTitle: string) => {
    trackEvent("팝업 노출", { popup_title: popupTitle });
  },
  notificationClicked: (notiType: string, title: string) => {
    trackEvent("알림 클릭", { notification_type: notiType, title });
  },
  appInstallImpression: (location: string) => {
    trackEvent("앱 설치 유도 노출", { location });
  },
  appInstallClicked: (platform: string, location: string) => {
    trackEvent("스토어 이동 클릭", { platform, location });
  },
  externalLinkClicked: (linkName: string, url: string, location: string) => {
    trackEvent("외부 링크 이동", {
      link_name: linkName,
      url: url,
      location: location,
    });
  },

  // --- 7. 계정 관리 (Account) ---
  profileUpdated: (fields: string[]) => {
    trackEvent("프로필 수정 완료", { updated_fields: fields });
  },
  logout: () => {
    trackEvent("Logout");
  },

  // --- 8. 계정 통합 (Migration) ---
  migrationAlertShown: (variant: "freshman" | "portal") => {
    trackEvent("계정 통합 안내 노출", { variant });
  },
  //마이페이지
  myPageViewed: (isLoggedIn: boolean) => {
    trackPageView("마이페이지", {
      is_logged_in: isLoggedIn,
    });
  },

  myPageLoginClicked: () => {
    trackEvent("마이페이지 로그인 버튼 클릭", {
      location: "마이페이지",
    });
  },

  myPageSettingClicked: () => {
    trackEvent("마이페이지 설정 버튼 클릭", {
      location: "마이페이지",
    });
  },
  myRoommateInfoLoaded: () => {
    trackEvent("내 룸메이트 조회 성공", {
      location: "마이페이지",
    });
  },

  myRoommateInfoNotFound: () => {
    trackEvent("내 룸메이트 없음", {
      location: "마이페이지",
    });
  },

  // --- 9. 모바일 사생증 (Mobile Dormitory Card) ---
  dormitorySeasonPromptClicked: (params: {
    stage: "pass" | "pledge" | "card";
    year: string;
    term: string;
    source: string;
    announcementId?: number;
  }) => {
    trackEvent("홈 시즌 포털 유도 클릭", {
      stage: params.stage,
      year: params.year,
      term: params.term,
      source: params.source,
      ...(params.announcementId !== undefined
        ? { announcement_id: params.announcementId }
        : {}),
    });
  },

  dormitorySeasonPromptDismissed: (params: {
    stage: "pass" | "pledge" | "card";
    year: string;
    term: string;
    source: string;
    announcementId?: number;
  }) => {
    trackEvent("홈 시즌 포털 유도 닫기", {
      stage: params.stage,
      year: params.year,
      term: params.term,
      source: params.source,
      ...(params.announcementId !== undefined
        ? { announcement_id: params.announcementId }
        : {}),
    });
  },

  dormitoryCardEntryClicked: (location: "홈" | "사생정보조회" | "마이페이지" | string) => {
    trackEvent("모바일 사생증 진입 클릭", {
      location,
    });
  },

  dormitoryCardPageViewed: () => {
    trackPageView("모바일 사생증");
  },

  dormitoryCardIssueSuccess: (params: {
    dormitoryType?: string;
    year?: string;
    term?: string;
  }) => {
    trackEvent("모바일 사생증 발급 성공", {
      dormitory_type: params.dormitoryType || "기타",
      year: params.year,
      term: params.term,
    });
  },

  dormitoryCardRenewSuccess: (params: {
    dormitoryType?: string;
    year?: string;
    term?: string;
  }) => {
    trackEvent("모바일 사생증 갱신 성공", {
      dormitory_type: params.dormitoryType || "기타",
      year: params.year,
      term: params.term,
    });
  },

  dormitoryCardNonResidentBlocked: (params?: {
    reason?: "미배정" | "퇴사" | "과거학기" | "기타";
    debug_dormGbn?: string;
    debug_dormBdNm?: string;
    debug_hasDomstuNo?: boolean;
    debug_rawStatus?: string;
    debug_year?: string;
    debug_term?: string;
    debug_mainRowsCount?: number;
    debug_inOutCount?: number;
    debug_cacheStatus?: "DORM_CACHED" | "ACADEMIC_ONLY" | "NO_CACHE";
  }) => {
    trackEvent("모바일 사생증 비사생 노출", {
      reason: params?.reason || "기타",
      ...(params?.debug_dormGbn !== undefined && { debug_dormGbn: params.debug_dormGbn }),
      ...(params?.debug_dormBdNm !== undefined && { debug_dormBdNm: params.debug_dormBdNm }),
      ...(params?.debug_hasDomstuNo !== undefined && { debug_hasDomstuNo: params.debug_hasDomstuNo }),
      ...(params?.debug_rawStatus !== undefined && { debug_rawStatus: params.debug_rawStatus }),
      ...(params?.debug_year !== undefined && { debug_year: params.debug_year }),
      ...(params?.debug_term !== undefined && { debug_term: params.debug_term }),
      ...(params?.debug_mainRowsCount !== undefined && { debug_mainRowsCount: params.debug_mainRowsCount }),
      ...(params?.debug_inOutCount !== undefined && { debug_inOutCount: params.debug_inOutCount }),
      ...(params?.debug_cacheStatus !== undefined && { debug_cacheStatus: params.debug_cacheStatus }),
    });
  },

  dormitoryCardOnboardingViewed: () => {
    trackEvent("모바일 사생증 연동 온보딩 노출");
  },

  dormitoryCardInfoButtonClicked: (location: "사생증화면" | "비사생화면") => {
    trackEvent("모바일 사생증 사생정보조회 클릭", {
      location,
    });
  },

  dormitoryCardNonResidentHomeClicked: () => {
    trackEvent("모바일 사생증 홈으로 클릭");
  },

  dormitoryCardSyncStarted: (syncType: "saved_account" | "manual_input") => {
    trackEvent("모바일 사생증 동기화 시작", {
      sync_type: syncType,
    });
  },

  dormitoryCardSyncSuccess: (params: {
    durationMs: number;
    hasPhoto: boolean;
    hasDormInfo: boolean;
    /** 학적 보강 조회(두 번째 포털 로그인)를 했는지 */
    usedAcademicFetch?: boolean;
    year?: string;
    term?: string;
    dormitoryType?: string;
    hasPledge?: boolean;
    pledgeConsented?: boolean;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("모바일 사생증 동기화 성공", {
      duration_ms: params.durationMs,
      has_photo: params.hasPhoto,
      has_dorm_info: params.hasDormInfo,
      ...(params.usedAcademicFetch !== undefined && {
        used_academic_fetch: params.usedAcademicFetch,
      }),
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.dormitoryType ? { dormitory_type: params.dormitoryType } : {}),
      ...(params.hasPledge !== undefined && { has_pledge: params.hasPledge }),
      ...(params.pledgeConsented !== undefined && { pledge_consented: params.pledgeConsented }),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryCardSyncFailed: (params: {
    stage:
      | "CHECK_ACCOUNT"
      | "SAVE_ACCOUNT"
      | "DORM_FETCH"
      | "ACADEMIC_FETCH"
      | "STORAGE_SAVE"
      | "UNKNOWN";
    errorCode?: string;
    errorMessage?: string;
    durationMs?: number;
    year?: string;
    term?: string;
    responseFormat?: string;
    erpErrorCode?: number | null;
    responsePreview?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("모바일 사생증 동기화 실패", {
      stage: params.stage,
      error_code: params.errorCode || "UNKNOWN",
      error_message: params.errorMessage || "알 수 없는 오류",
      ...(params.durationMs !== undefined && { duration_ms: params.durationMs }),
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        erp_error_code: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { response_preview: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  // 포털이 비밀번호를 거부했거나 기기에 포털 계정이 없어 유니돔 재로그인으로 보낸 경우
  portalReauthStarted: (params: { reason: "rejected" | "missing"; source: string }) => {
    trackEvent("포털 재로그인 시작", {
      reason: params.reason,
      source: params.source,
    });
  },

  portalReauthCompleted: () => {
    trackEvent("포털 재로그인 완료");
  },

  dormitoryPassEntryClicked: (location: string) => {
    trackEvent("기숙사 합격조회 진입 클릭", { location });
  },

  dormitoryPassSyncStarted: (params: {
    isRefetch: boolean;
    hasCachedResult: boolean;
  }) => {
    trackEvent("기숙사 합격조회 시작", {
      is_refetch: params.isRefetch,
      has_cached_result: params.hasCachedResult,
    });
  },

  dormitoryPassSyncCompleted: (params: {
    status: string;
    isTermOpen: boolean;
    year: string;
    term: string;
    baseYear: string;
    baseTerm: string;
    requestedYear: string;
    requestedTerm: string;
    rawPassCode: string;
    hasRoomAssignment: boolean;
    hasPaymentInfo: boolean;
    termNoticeMessage?: string;
    durationMs: number;
    timings?: PortalTimingSummary;
  }) => {
    const termMismatch = Boolean(
      params.baseYear &&
        params.requestedYear &&
        (params.baseYear !== params.requestedYear || params.baseTerm !== params.requestedTerm),
    );
    trackEvent("기숙사 합격조회 완료", {
      status: params.status,
      is_term_open: params.isTermOpen,
      year: params.year,
      term: params.term,
      base_year: params.baseYear,
      base_term: params.baseTerm,
      requested_year: params.requestedYear,
      requested_term: params.requestedTerm,
      term_mismatch: termMismatch,
      raw_pass_code: params.rawPassCode,
      has_room_assignment: params.hasRoomAssignment,
      has_payment_info: params.hasPaymentInfo,
      ...(params.termNoticeMessage
        ? { term_notice_preview: params.termNoticeMessage.slice(0, 80) }
        : {}),
      duration_ms: params.durationMs,
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryPassSyncFailed: (params: {
    stage: "FETCH" | "PARSE" | "STORAGE_SAVE" | "UNKNOWN";
    issueKind: "reauth" | "cooldown" | "busy" | "error";
    errorCode: string;
    errorMessage: string;
    durationMs: number;
    year?: string;
    term?: string;
    responseFormat?: string;
    erpErrorCode?: number | null;
    responsePreview?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("기숙사 합격조회 실패", {
      stage: params.stage,
      issue_kind: params.issueKind,
      error_code: params.errorCode || "UNKNOWN",
      error_message: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      duration_ms: params.durationMs,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        erp_error_code: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { response_preview: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  // --- 9-1. 사생정보 조회 및 입사서약서 (Dormitory Info & Pledge) ---
  dormitoryInfoSyncStarted: (params: {
    hasCachedData: boolean;
    isCacheStale: boolean;
    activeTab: string;
  }) => {
    trackEvent("사생정보 조회 시작", {
      has_cached_data: params.hasCachedData,
      is_cache_stale: params.isCacheStale,
      active_tab: params.activeTab,
    });
  },

  dormitoryInfoSyncCompleted: (params: {
    durationMs: number;
    hasDormInfo: boolean;
    hasPhoto: boolean;
    rewardCount: number;
    inoutCount: number;
    applyCount: number;
    paymentCount: number;
    utilityCount: number;
    addressCount: number;
    hasPledge: boolean;
    pledgeConsented: boolean;
    year?: string;
    term?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("사생정보 조회 완료", {
      duration_ms: params.durationMs,
      has_dorm_info: params.hasDormInfo,
      has_photo: params.hasPhoto,
      reward_count: params.rewardCount,
      inout_count: params.inoutCount,
      apply_count: params.applyCount,
      payment_count: params.paymentCount,
      utility_count: params.utilityCount,
      address_count: params.addressCount,
      has_pledge: params.hasPledge,
      pledge_consented: params.pledgeConsented,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryInfoSyncFailed: (params: {
    stage:
      | "AGENT_UNAVAILABLE"
      | "CHECK_ACCOUNT"
      | "DORM_FETCH"
      | "ID_MISMATCH"
      | "STORAGE_SAVE"
      | "UNKNOWN";
    issueKind: "reauth" | "cooldown" | "busy" | "error";
    errorCode: string;
    errorMessage: string;
    durationMs: number;
    year?: string;
    term?: string;
    responseFormat?: string;
    erpErrorCode?: number | null;
    responsePreview?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("사생정보 조회 실패", {
      stage: params.stage,
      issue_kind: params.issueKind,
      error_code: params.errorCode || "UNKNOWN",
      error_message: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      duration_ms: params.durationMs,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        erp_error_code: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { response_preview: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryInfoTabChanged: (params: {
    tab: string;
    hasData: boolean;
  }) => {
    trackEvent("사생정보 탭 전환", {
      tab: params.tab,
      has_data: params.hasData,
    });
  },

  dormitoryTabFetchStarted: (params: {
    tab: "utility" | "pledge";
    year?: string;
    term?: string;
    hasProfileYear?: boolean;
    hasProfileTerm?: boolean;
  }) => {
    trackEvent("사생정보 탭 조회 시작", {
      tab: params.tab,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.hasProfileYear !== undefined && { has_profile_year: params.hasProfileYear }),
      ...(params.hasProfileTerm !== undefined && { has_profile_term: params.hasProfileTerm }),
    });
  },

  dormitoryTabFetchCompleted: (params: {
    tab: "utility" | "pledge";
    durationMs: number;
    itemCount?: number;
    hasPledge?: boolean;
    pledgeConsented?: boolean;
    year?: string;
    term?: string;
    rawConsentStatus?: string;
    hasDocument?: boolean;
    documentLength?: number;
    hasConsentDate?: boolean;
    hasStudentInfo?: boolean;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("사생정보 탭 조회 완료", {
      tab: params.tab,
      duration_ms: params.durationMs,
      ...(params.itemCount !== undefined && { item_count: params.itemCount }),
      ...(params.hasPledge !== undefined && { has_pledge: params.hasPledge }),
      ...(params.pledgeConsented !== undefined && { pledge_consented: params.pledgeConsented }),
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { raw_consent_status: params.rawConsentStatus }),
      ...(params.hasDocument !== undefined && { has_document: params.hasDocument }),
      ...(params.documentLength !== undefined && { document_length: params.documentLength }),
      ...(params.hasConsentDate !== undefined && { has_consent_date: params.hasConsentDate }),
      ...(params.hasStudentInfo !== undefined && { has_student_info: params.hasStudentInfo }),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryTabFetchFailed: (params: {
    tab: "utility" | "pledge";
    stage: "AGENT_UNAVAILABLE" | "FETCH" | "PARSE" | "STORAGE_SAVE" | "UNKNOWN";
    issueKind: "reauth" | "cooldown" | "busy" | "error";
    errorCode: string;
    errorMessage: string;
    durationMs: number;
    year?: string;
    term?: string;
    responseFormat?: string;
    erpErrorCode?: number | null;
    responsePreview?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("사생정보 탭 조회 실패", {
      tab: params.tab,
      stage: params.stage,
      issue_kind: params.issueKind,
      error_code: params.errorCode || "UNKNOWN",
      error_message: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      duration_ms: params.durationMs,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        erp_error_code: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { response_preview: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryPledgeViewed: (params: {
    hasPledge: boolean;
    isConsented: boolean;
    hasDocument: boolean;
    hasConsentDate: boolean;
    year?: string;
    term?: string;
    rawConsentStatus?: string;
    documentLength?: number;
    hasStudentInfo?: boolean;
    isSubmitButtonVisible?: boolean;
  }) => {
    trackEvent("입사서약서 조회 노출", {
      has_pledge: params.hasPledge,
      is_consented: params.isConsented,
      has_document: params.hasDocument,
      has_consent_date: params.hasConsentDate,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { raw_consent_status: params.rawConsentStatus }),
      ...(params.documentLength !== undefined && { document_length: params.documentLength }),
      ...(params.hasStudentInfo !== undefined && { has_student_info: params.hasStudentInfo }),
      ...(params.isSubmitButtonVisible !== undefined && {
        is_submit_button_visible: params.isSubmitButtonVisible,
      }),
    });
  },

  dormitoryPledgeSubmitClicked: () => {
    trackEvent("입사서약서 제출 클릭");
  },

  dormitoryPledgeConfirmCancelled: () => {
    trackEvent("입사서약서 제출 취소");
  },

  dormitoryPledgeSubmitStarted: (params: {
    hasYear: boolean;
    hasTerm: boolean;
    year?: string;
    term?: string;
    rawConsentStatus?: string;
    hasDocument?: boolean;
    documentLength?: number;
  }) => {
    trackEvent("입사서약서 제출 시작", {
      has_year: params.hasYear,
      has_term: params.hasTerm,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { raw_consent_status: params.rawConsentStatus }),
      ...(params.hasDocument !== undefined && { has_document: params.hasDocument }),
      ...(params.documentLength !== undefined && { document_length: params.documentLength }),
    });
  },

  dormitoryPledgeSubmitCompleted: (params: {
    durationMs: number;
    isConsented: boolean;
    hasConsentDate: boolean;
    year?: string;
    term?: string;
    rawConsentStatus?: string;
    documentLength?: number;
    menuId?: string;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("입사서약서 제출 완료", {
      duration_ms: params.durationMs,
      is_consented: params.isConsented,
      has_consent_date: params.hasConsentDate,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { raw_consent_status: params.rawConsentStatus }),
      ...(params.documentLength !== undefined && { document_length: params.documentLength }),
      ...(params.menuId ? { menu_id: params.menuId } : {}),
      ...portalTimingProps(params.timings),
    });
  },

  dormitoryPledgeSubmitFailed: (params: {
    stage:
      | "AGENT_UNAVAILABLE"
      | "MISSING_STUDENT_ID"
      | "SAVE_REQUEST"
      | "SAVE_TX_ERROR"
      | "VERIFY_FETCH"
      | "VERIFY_NOT_CONSENTED"
      | "STORAGE_SAVE"
      | "UNKNOWN";
    issueKind: "reauth" | "cooldown" | "busy" | "error";
    errorCode: string;
    errorMessage: string;
    durationMs: number;
    year?: string;
    term?: string;
    menuId?: string;
    responseFormat?: string;
    erpErrorCode?: number | null;
    responsePreview?: string;
    payloadType?: string;
    verifyConsentStatus?: string;
    hasVerifyPledge?: boolean;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("입사서약서 제출 실패", {
      stage: params.stage,
      issue_kind: params.issueKind,
      error_code: params.errorCode || "UNKNOWN",
      error_message: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      duration_ms: params.durationMs,
      ...(params.year ? { year: params.year } : {}),
      ...(params.term ? { term: params.term } : {}),
      ...(params.menuId ? { menu_id: params.menuId } : {}),
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        erp_error_code: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { response_preview: params.responsePreview.slice(0, 120) } : {}),
      ...(params.payloadType ? { payload_type: params.payloadType } : {}),
      ...(params.verifyConsentStatus !== undefined && {
        verify_consent_status: params.verifyConsentStatus,
      }),
      ...(params.hasVerifyPledge !== undefined && { has_verify_pledge: params.hasVerifyPledge }),
      ...portalTimingProps(params.timings),
    });
  },

  nativeBridgeError: (params: {
    actionType: string;
    errorCode: string;
    errorMessage: string;
  }) => {
    trackEvent("네이티브 브릿지 에러", {
      action_type: params.actionType,
      error_code: params.errorCode,
      error_message: params.errorMessage,
    });
  },

  // --- 10. 채팅 (Chat) ---
  chatRoomViewed: (params: {
    roomId: number | string;
    roomType: "OPEN" | "DERIVED" | "PERSONAL";
  }) => {
    trackEvent("chat_room_viewed", {
      room_id: params.roomId,
      room_type: params.roomType,
    });
  },

  // --- 11. 챗불이 AI & 폼·설문 퍼널 ---
  chatBuliOpened: (entrySource: string) => {
    trackEvent("챗불이 열기", { entry_source: entrySource });
  },
  chatBuliQuestionSubmitted: (params: {
    requestId: string;
    entrySource: string;
  }) => {
    trackEvent("챗불이 질문 제출", {
      request_id: params.requestId,
      entry_source: params.entrySource,
    });
  },
  chatBuliResponseCompleted: (params: {
    requestId: string;
    entrySource: string;
    status: "success" | "error" | "abort";
    firstResponseMs?: number;
    totalMs?: number;
    errorType?: string;
  }) => {
    trackEvent("챗불이 응답 결과", {
      request_id: params.requestId,
      entry_source: params.entrySource,
      status: params.status,
      ...(params.firstResponseMs !== undefined && {
        first_response_ms: params.firstResponseMs,
      }),
      ...(params.totalMs !== undefined && { total_ms: params.totalMs }),
      ...(params.errorType !== undefined && { error_type: params.errorType }),
    });
  },
  formViewed: (formId: number | string) => {
    trackEvent("폼 상세 열람", { form_id: formId });
  },
  formStarted: (formId: number | string) => {
    trackEvent("폼 작성 시작", { form_id: formId });
  },
  formSubmitted: (formId: number | string) => {
    trackEvent("form_submit", { form_id: formId });
  },

  // --- 12. 비-서버 · App Bridge · 전역 오류 디버깅 (한국어 키/값) ---
  ...createBridgeTrackers(trackEvent),

  // --- 13. 인증 · 온보딩 · 약관 (한국어 키/값) ---
  ...createAuthTrackers(trackEvent),

  // --- 14. 공동구매 (한국어 키/값) ---
  ...createGroupPurchaseTrackers(trackEvent),

  // --- 15. 룸메이트 매칭 (한국어 키/값) ---
  ...createRoommateTrackers(trackEvent),

  // --- 16. 채팅 & 오픈채팅 (한국어 키/값) ---
  ...createChatTrackers(trackEvent),
};

const APP_UPDATE_EVENT_NAMES: Record<AppUpdateEventType, string> = {
  available: "앱 업데이트 발견",
  download_failed: "앱 업데이트 다운로드 실패",
  applied: "앱 업데이트 적용 완료",
  apply_failed: "앱 업데이트 적용 실패",
};

/**
 * 네이티브 앱의 OTA 업데이트 진행 결과를 기록합니다.
 * 앱에는 분석 SDK가 없어 브릿지(`appUpdateEvent`)로 받아 웹 Mixpanel로 보냅니다.
 */
export const trackAppUpdateEvent = ({ type, properties }: AppUpdateEventPayload) => {
  const eventName = APP_UPDATE_EVENT_NAMES[type];
  if (!eventName) return;
  trackEvent(eventName, properties);
};

/**
 * 실행 중인 네이티브 번들 정보를 공통 속성으로 등록합니다.
 * 모든 이벤트를 OTA 번들(`native_update_id`)별로 나눠 볼 수 있습니다.
 */
export const registerAppBuildInfo = (info: AppBuildInfoPayload) => {
  lastAppBuildInfo = info;
  if (!MIXPANEL_TOKEN) return;
  registerStoredAppBuildInfo();
};

/**
 * 사용자 식별 (로그인 시 호출)
 */
export const identifyUser = (userId: string, traits?: Record<string, unknown>) => {
  if (MIXPANEL_TOKEN) {
    mixpanel.identify(userId);
    if (traits) {
      mixpanel.people.set(traits);
    }
  }
};

/**
 * 사용자 정보 초기화 (로그아웃 시 호출)
 */
export const resetMixpanel = () => {
  if (MIXPANEL_TOKEN) {
    mixpanel.reset();
    registerBaseSuperProperties();
    registerStoredAppBuildInfo();
  }
};
