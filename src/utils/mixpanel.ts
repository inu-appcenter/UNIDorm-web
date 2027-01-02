import mixpanel from "mixpanel-browser";
import type {
  AppBuildInfoPayload,
  AppUpdateEventPayload,
  AppUpdateEventType,
} from "@unidorm/bridge";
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
        ...(timings.loginSsoMs !== undefined && { 포털_로그인_소요시간_ms: timings.loginSsoMs }),
        ...(timings.erpTotalMs !== undefined && { ERP_총_소요시간_ms: timings.erpTotalMs }),
        ...(timings.erpRequestCount !== undefined && { ERP_요청_수: timings.erpRequestCount }),
        ...(timings.slowestRequestKey && { ERP_최장_요청: timings.slowestRequestKey }),
        ...(timings.slowestRequestMs !== undefined && { ERP_최장_소요시간_ms: timings.slowestRequestMs }),
        ...(timings.stoppedEarly && { ERP_조기_종료_여부: timings.stoppedEarly }),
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

function safeMixpanelCall(context: string, fn: () => void) {
  try {
    fn();
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn(`[Mixpanel] ${context} 호출 중 오류:`, error);
    }
  }
}

function registerBaseSuperProperties() {
  const mobilePlatform = getMobilePlatform();
  const isWebView = isOfficialApp();
  safeMixpanelCall("registerBaseSuperProperties", () => {
    mixpanel.register({
      플랫폼: "웹",
      서비스명: "unidorm-web",
      실행_환경: isWebView ? "앱 웹뷰" : "일반 웹",
      앱_웹뷰_여부: isWebView,
      OS: getOsHeaderValue(),
      모바일_플랫폼: mobilePlatform,
      웹_버전: APP_VERSION,
    });
  });
}

function registerStoredAppBuildInfo() {
  if (!lastAppBuildInfo) return;
  const info = lastAppBuildInfo;
  safeMixpanelCall("registerStoredAppBuildInfo", () => {
    mixpanel.register({
      네이티브_앱_버전: info.appVersion,
      OTA_업데이트_ID: info.updateId,
      OTA_채널: info.channel,
      네이티브_런타임_버전: info.runtimeVersion,
      내장_번들_실행_여부: info.isEmbeddedLaunch,
    });
  });
}

/**
 * Mixpanel 초기화
 */
export const initMixpanel = () => {
  if (MIXPANEL_TOKEN) {
    safeMixpanelCall("initMixpanel", () => {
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
    });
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
    safeMixpanelCall(`trackEvent:${eventName}`, () => {
      mixpanel.track(eventName, properties);
    });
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
    페이지명: pageName,
    ...properties,
  });
};

const SYNC_TYPE_LABEL: Record<"saved_account" | "manual_input", string> = {
  saved_account: "저장된 계정",
  manual_input: "직접 입력",
};

const CHAT_ROOM_TYPE_LABEL: Record<"OPEN" | "DERIVED" | "PERSONAL", string> = {
  OPEN: "오픈채팅",
  DERIVED: "파생채팅",
  PERSONAL: "개인채팅",
};

const SORT_TYPE_LABEL: Record<"date" | "viewCount", string> = {
  date: "최신순",
  viewCount: "인기순",
};

const CHATBULI_STATUS_LABEL: Record<"success" | "error" | "abort", string> = {
  success: "성공",
  error: "오류",
  abort: "중단",
};

/**
 * 유니돔 프로젝트 맞춤형 이벤트 프리셋
 * 함수명은 코드 가독성을 위해 영문 camelCase를 사용하고,
 * Mixpanel 이벤트명·프로퍼티 키·값은 모두 직관적인 한글로 통일합니다.
 */
export const mixpanelTrack = {
  // --- 0. 홈 트래킹 ---
  homeViewed: () => {
    trackEvent("홈 진입");
  },
  homeLoadComplete: (loadTimeMs: number) => {
    trackEvent("홈 로드 완료", { 로드_소요시간_ms: loadTimeMs });
  },
  homeLoadFail: (errorType: string, apiName: string) => {
    trackEvent("홈 로드 실패", { 오류_유형: errorType, API명: apiName });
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
      공지_ID: noticeId,
      공지_카테고리: noticeCategory,
      공지_순서: noticeOrder,
      긴급_여부: isUrgent,
      레이아웃_유형: layoutType,
    });
  },

  // --- 0-2. 홈 INU 폼 (Home Pum Widget) ---
  pumEntryClick: (entrySource: string) => {
    trackEvent("품 진입 버튼 클릭", { 진입_출처: entrySource });
  },
  pumProgramClicked: (
    programId: number | string,
    programStatus: string,
    programOrder: number,
    clickArea: "카드" | "제목",
  ) => {
    trackEvent("품 프로그램 클릭", {
      프로그램_ID: programId,
      프로그램_상태: programStatus,
      프로그램_순서: programOrder,
      클릭_영역: clickArea,
    });
  },

  // --- 0-3. 홈 꿀팁 (Home Tips) ---
  tipItemClicked: (
    tipId: number | string,
    tipOrder: number,
    layoutType: "카드형" | "목록형",
  ) => {
    trackEvent("꿀팁 항목 클릭", {
      꿀팁_ID: tipId,
      꿀팁_순서: tipOrder,
      레이아웃_유형: layoutType,
    });
  },

  // --- 0-4. 생활원 YouTube ---
  youtubeTabClicked: (tabName: "최신순" | "인기순") => {
    trackEvent("유튜브 탭 클릭", { 탭명: tabName });
  },
  youtubeVideoClicked: (
    videoId: string,
    videoOrder: number,
    sortType: "date" | "viewCount",
  ) => {
    trackEvent("유튜브 영상 클릭", {
      영상_ID: videoId,
      영상_순서: videoOrder,
      정렬_기준: SORT_TYPE_LABEL[sortType] ?? sortType,
    });
  },

  // --- 0-5. 생활원 일정 (Home Calendar) ---
  calendarDateClicked: (selectedDate: string, hasEvent: boolean) => {
    trackEvent("일정 날짜 클릭", {
      선택_날짜: selectedDate,
      일정_유무: hasEvent,
    });
  },
  calendarEventClicked: (eventId: number | string, eventDate: string) => {
    trackEvent("일정 이벤트 클릭", {
      일정_ID: eventId,
      일정_날짜: eventDate,
    });
  },

  // --- 2. 진입점 (Navigation) ---
  featureClicked: (featureName: string, location: string) => {
    trackEvent("기능 클릭", { 기능명: featureName, 위치: location });
  },
  moreClicked: (sectionName: string, location: string) => {
    trackEvent("더보기 클릭", { 섹션명: sectionName, 위치: location });
  },
  searchPerformed: (params: {
    location: string;
    resultCount: number;
    searchId?: string;
    hasResults?: boolean;
  }) => {
    trackEvent("검색 수행", {
      위치: params.location,
      결과_수: params.resultCount,
      ...(params.searchId !== undefined && { 검색_ID: params.searchId }),
      ...(params.hasResults !== undefined && { 결과_유무: params.hasResults }),
    });
  },
  noticeSearchResultClicked: (params: {
    searchId?: string;
    noticeId: number | string;
  }) => {
    trackEvent("공지 검색 결과 클릭", {
      ...(params.searchId !== undefined && { 검색_ID: params.searchId }),
      공지_ID: params.noticeId,
    });
  },
  categoryFiltered: (
    category: string,
    subCategory: string,
    location: string,
  ) => {
    trackEvent("카테고리 필터 변경", {
      카테고리: category,
      하위_카테고리: subCategory,
      위치: location,
    });
  },
  calendarMonthChanged: (year: number, month: number, location: string) => {
    trackEvent("일정 월 변경", { 연도: year, 월: month, 위치: location });
  },
  itemClicked: (
    itemType: "공지" | "꿀팁" | "룸메이트" | "공동구매" | "민원" | "폼",
    id: number | string,
    title: string,
    location: string,
  ) => {
    trackEvent("아이템 클릭", {
      항목_유형: itemType,
      항목_ID: id,
      제목: title,
      위치: location,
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
      게시판_유형: boardType,
      게시글_ID: id,
      제목: title,
    });
  },

  // --- 4. 사용자 액션 (Actions) ---
  postStarted: (boardType: string, location: string) => {
    trackEvent("게시글 작성 시작", { 게시판_유형: boardType, 위치: location });
  },
  postCreated: (boardType: string, location: string) => {
    trackEvent("게시글 작성 완료", { 게시판_유형: boardType, 위치: location });
  },
  complainStarted: () => {
    trackEvent("민원 작성 시작");
  },
  complainSubmitted: (category: string, hasImage: boolean) => {
    trackEvent("민원 작성 완료", {
      카테고리: category,
      이미지_유무: hasImage,
    });
  },
  commentCreated: (boardType: string, location: string) => {
    trackEvent("댓글 작성 완료", { 게시판_유형: boardType, 위치: location });
  },
  likeClicked: (
    itemType: string,
    itemId: number | string,
    location: string,
  ) => {
    trackEvent("좋아요 클릭", {
      항목_유형: itemType,
      항목_ID: itemId,
      위치: location,
    });
  },

  // --- 6. 프로모션 및 알림 (Promotion & Notification) ---
  bannerClicked: (bannerName: string, location: string) => {
    trackEvent("배너 클릭", { 배너명: bannerName, 위치: location });
  },
  popupViewed: (popupTitle: string) => {
    trackEvent("팝업 노출", { 팝업_제목: popupTitle });
  },
  notificationClicked: (notiType: string, title: string) => {
    trackEvent("알림 클릭", { 알림_유형: notiType, 제목: title });
  },
  appInstallImpression: (location: string) => {
    trackEvent("앱 설치 유도 노출", { 위치: location });
  },
  appInstallClicked: (platform: string, location: string) => {
    trackEvent("스토어 이동 클릭", { 플랫폼: platform, 위치: location });
  },
  externalLinkClicked: (linkName: string, url: string, location: string) => {
    trackEvent("외부 링크 이동", {
      링크명: linkName,
      링크_URL: url,
      위치: location,
    });
  },

  // --- 7. 계정 관리 (Account) ---
  profileUpdated: (fields: string[]) => {
    trackEvent("프로필 수정 완료", { 수정_항목: fields });
  },
  logout: () => {
    trackEvent("로그아웃");
  },

  // --- 8. 계정 통합 (Migration) ---
  migrationAlertShown: (variant: "freshman" | "portal") => {
    trackEvent("계정 통합 안내 노출", {
      유형: variant === "freshman" ? "신입생" : "포털",
    });
  },

  // 마이페이지
  myPageViewed: (isLoggedIn: boolean) => {
    trackPageView("마이페이지", {
      로그인_여부: isLoggedIn,
    });
  },
  myPageLoginClicked: () => {
    trackEvent("마이페이지 로그인 버튼 클릭", {
      위치: "마이페이지",
    });
  },
  myPageSettingClicked: () => {
    trackEvent("마이페이지 설정 버튼 클릭", {
      위치: "마이페이지",
    });
  },
  myRoommateInfoLoaded: () => {
    trackEvent("내 룸메이트 조회 성공", {
      위치: "마이페이지",
    });
  },
  myRoommateInfoNotFound: () => {
    trackEvent("내 룸메이트 없음", {
      위치: "마이페이지",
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
      단계: params.stage,
      연도: params.year,
      학기: params.term,
      출처: params.source,
      ...(params.announcementId !== undefined
        ? { 공지_ID: params.announcementId }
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
      단계: params.stage,
      연도: params.year,
      학기: params.term,
      출처: params.source,
      ...(params.announcementId !== undefined
        ? { 공지_ID: params.announcementId }
        : {}),
    });
  },
  dormitoryCardEntryClicked: (location: "홈" | "사생정보조회" | "마이페이지" | string) => {
    trackEvent("모바일 사생증 진입 클릭", {
      위치: location,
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
      기숙사_구분: params.dormitoryType || "기타",
      연도: params.year,
      학기: params.term,
    });
  },
  dormitoryCardRenewSuccess: (params: {
    dormitoryType?: string;
    year?: string;
    term?: string;
  }) => {
    trackEvent("모바일 사생증 갱신 성공", {
      기숙사_구분: params.dormitoryType || "기타",
      연도: params.year,
      학기: params.term,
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
      사유: params?.reason || "기타",
      ...(params?.debug_dormGbn !== undefined && { 디버그_기숙사구분: params.debug_dormGbn }),
      ...(params?.debug_dormBdNm !== undefined && { 디버그_기숙사동명: params.debug_dormBdNm }),
      ...(params?.debug_hasDomstuNo !== undefined && { 디버그_사생번호_유무: params.debug_hasDomstuNo }),
      ...(params?.debug_rawStatus !== undefined && { 디버그_원본상태: params.debug_rawStatus }),
      ...(params?.debug_year !== undefined && { 디버그_연도: params.debug_year }),
      ...(params?.debug_term !== undefined && { 디버그_학기: params.debug_term }),
      ...(params?.debug_mainRowsCount !== undefined && { 디버그_기본행수: params.debug_mainRowsCount }),
      ...(params?.debug_inOutCount !== undefined && { 디버그_입퇴사행수: params.debug_inOutCount }),
      ...(params?.debug_cacheStatus !== undefined && { 디버그_캐시상태: params.debug_cacheStatus }),
    });
  },
  dormitoryCardOnboardingViewed: () => {
    trackEvent("모바일 사생증 연동 온보딩 노출");
  },
  dormitoryCardInfoButtonClicked: (location: "사생증화면" | "비사생화면") => {
    trackEvent("모바일 사생증 사생정보조회 클릭", {
      위치: location,
    });
  },
  dormitoryCardNonResidentHomeClicked: () => {
    trackEvent("모바일 사생증 홈으로 클릭");
  },
  dormitoryCardSyncStarted: (syncType: "saved_account" | "manual_input") => {
    trackEvent("모바일 사생증 동기화 시작", {
      동기화_방식: SYNC_TYPE_LABEL[syncType] ?? syncType,
    });
  },
  dormitoryCardSyncSuccess: (params: {
    durationMs: number;
    hasPhoto: boolean;
    hasDormInfo: boolean;
    usedAcademicFetch?: boolean;
    year?: string;
    term?: string;
    dormitoryType?: string;
    hasPledge?: boolean;
    pledgeConsented?: boolean;
    timings?: PortalTimingSummary;
  }) => {
    trackEvent("모바일 사생증 동기화 성공", {
      소요시간_ms: params.durationMs,
      사진_유무: params.hasPhoto,
      사생정보_유무: params.hasDormInfo,
      ...(params.usedAcademicFetch !== undefined && {
        학적_보강_여부: params.usedAcademicFetch,
      }),
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.dormitoryType ? { 기숙사_구분: params.dormitoryType } : {}),
      ...(params.hasPledge !== undefined && { 서약서_유무: params.hasPledge }),
      ...(params.pledgeConsented !== undefined && { 서약서_동의_여부: params.pledgeConsented }),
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
      단계: params.stage,
      오류_코드: params.errorCode || "UNKNOWN",
      오류_메시지: params.errorMessage || "알 수 없는 오류",
      ...(params.durationMs !== undefined && { 소요시간_ms: params.durationMs }),
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.responseFormat ? { 응답_형식: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        ERP_오류_코드: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { 응답_미리보기: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },
  portalReauthStarted: (params: { reason: "rejected" | "missing"; source: string }) => {
    trackEvent("포털 재로그인 시작", {
      사유: params.reason === "rejected" ? "비밀번호 거부" : "계정 미등록",
      출처: params.source,
    });
  },
  portalReauthCompleted: () => {
    trackEvent("포털 재로그인 완료");
  },
  dormitoryPassEntryClicked: (location: string) => {
    trackEvent("기숙사 합격조회 진입 클릭", { 위치: location });
  },
  dormitoryPassSyncStarted: (params: {
    isRefetch: boolean;
    hasCachedResult: boolean;
  }) => {
    trackEvent("기숙사 합격조회 시작", {
      재조회_여부: params.isRefetch,
      캐시_유무: params.hasCachedResult,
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
      상태: params.status,
      조회기간_오픈_여부: params.isTermOpen,
      연도: params.year,
      학기: params.term,
      기준_연도: params.baseYear,
      기준_학기: params.baseTerm,
      요청_연도: params.requestedYear,
      요청_학기: params.requestedTerm,
      학기_불일치_여부: termMismatch,
      원본_합격_코드: params.rawPassCode,
      호실_배정_여부: params.hasRoomAssignment,
      납부_정보_여부: params.hasPaymentInfo,
      ...(params.termNoticeMessage
        ? { 기간_안내_미리보기: params.termNoticeMessage.slice(0, 80) }
        : {}),
      소요시간_ms: params.durationMs,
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
      단계: params.stage,
      문제_유형: params.issueKind,
      오류_코드: params.errorCode || "UNKNOWN",
      오류_메시지: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      소요시간_ms: params.durationMs,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.responseFormat ? { 응답_형식: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        ERP_오류_코드: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { 응답_미리보기: params.responsePreview.slice(0, 120) } : {}),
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
      캐시_데이터_유무: params.hasCachedData,
      캐시_만료_여부: params.isCacheStale,
      활성_탭: params.activeTab,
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
      소요시간_ms: params.durationMs,
      사생정보_유무: params.hasDormInfo,
      사진_유무: params.hasPhoto,
      상벌점_수: params.rewardCount,
      입퇴사_수: params.inoutCount,
      신청_수: params.applyCount,
      납부_수: params.paymentCount,
      공과금_수: params.utilityCount,
      주소_수: params.addressCount,
      서약서_유무: params.hasPledge,
      서약서_동의_여부: params.pledgeConsented,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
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
      단계: params.stage,
      문제_유형: params.issueKind,
      오류_코드: params.errorCode || "UNKNOWN",
      오류_메시지: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      소요시간_ms: params.durationMs,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.responseFormat ? { 응답_형식: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        ERP_오류_코드: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { 응답_미리보기: params.responsePreview.slice(0, 120) } : {}),
      ...portalTimingProps(params.timings),
    });
  },
  dormitoryInfoTabChanged: (params: {
    tab: string;
    hasData: boolean;
  }) => {
    trackEvent("사생정보 탭 전환", {
      탭: params.tab,
      데이터_유무: params.hasData,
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
      탭: params.tab,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.hasProfileYear !== undefined && { 프로필_연도_유무: params.hasProfileYear }),
      ...(params.hasProfileTerm !== undefined && { 프로필_학기_유무: params.hasProfileTerm }),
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
      탭: params.tab,
      소요시간_ms: params.durationMs,
      ...(params.itemCount !== undefined && { 항목_수: params.itemCount }),
      ...(params.hasPledge !== undefined && { 서약서_유무: params.hasPledge }),
      ...(params.pledgeConsented !== undefined && { 서약서_동의_여부: params.pledgeConsented }),
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { 원본_동의_상태: params.rawConsentStatus }),
      ...(params.hasDocument !== undefined && { 문서_유무: params.hasDocument }),
      ...(params.documentLength !== undefined && { 문서_길이: params.documentLength }),
      ...(params.hasConsentDate !== undefined && { 동의일_유무: params.hasConsentDate }),
      ...(params.hasStudentInfo !== undefined && { 학생정보_유무: params.hasStudentInfo }),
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
      탭: params.tab,
      단계: params.stage,
      문제_유형: params.issueKind,
      오류_코드: params.errorCode || "UNKNOWN",
      오류_메시지: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      소요시간_ms: params.durationMs,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.responseFormat ? { 응답_형식: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        ERP_오류_코드: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { 응답_미리보기: params.responsePreview.slice(0, 120) } : {}),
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
      서약서_유무: params.hasPledge,
      동의_여부: params.isConsented,
      문서_유무: params.hasDocument,
      동의일_유무: params.hasConsentDate,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { 원본_동의_상태: params.rawConsentStatus }),
      ...(params.documentLength !== undefined && { 문서_길이: params.documentLength }),
      ...(params.hasStudentInfo !== undefined && { 학생정보_유무: params.hasStudentInfo }),
      ...(params.isSubmitButtonVisible !== undefined && {
        제출버튼_노출_여부: params.isSubmitButtonVisible,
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
      연도_유무: params.hasYear,
      학기_유무: params.hasTerm,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { 원본_동의_상태: params.rawConsentStatus }),
      ...(params.hasDocument !== undefined && { 문서_유무: params.hasDocument }),
      ...(params.documentLength !== undefined && { 문서_길이: params.documentLength }),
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
      소요시간_ms: params.durationMs,
      동의_여부: params.isConsented,
      동의일_유무: params.hasConsentDate,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.rawConsentStatus !== undefined && { 원본_동의_상태: params.rawConsentStatus }),
      ...(params.documentLength !== undefined && { 문서_길이: params.documentLength }),
      ...(params.menuId ? { 메뉴_ID: params.menuId } : {}),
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
      단계: params.stage,
      문제_유형: params.issueKind,
      오류_코드: params.errorCode || "UNKNOWN",
      오류_메시지: (params.errorMessage || "알 수 없는 오류").slice(0, 200),
      소요시간_ms: params.durationMs,
      ...(params.year ? { 연도: params.year } : {}),
      ...(params.term ? { 학기: params.term } : {}),
      ...(params.menuId ? { 메뉴_ID: params.menuId } : {}),
      ...(params.responseFormat ? { 응답_형식: params.responseFormat } : {}),
      ...(params.erpErrorCode !== undefined && params.erpErrorCode !== null && {
        ERP_오류_코드: params.erpErrorCode,
      }),
      ...(params.responsePreview ? { 응답_미리보기: params.responsePreview.slice(0, 120) } : {}),
      ...(params.payloadType ? { 페이로드_유형: params.payloadType } : {}),
      ...(params.verifyConsentStatus !== undefined && {
        재검증_동의_상태: params.verifyConsentStatus,
      }),
      ...(params.hasVerifyPledge !== undefined && { 재검증_서약서_유무: params.hasVerifyPledge }),
      ...portalTimingProps(params.timings),
    });
  },
  nativeBridgeError: (params: {
    actionType: string;
    errorCode: string;
    errorMessage: string;
  }) => {
    trackEvent("네이티브 브릿지 에러", {
      액션_유형: params.actionType,
      오류_코드: params.errorCode,
      오류_메시지: params.errorMessage,
    });
  },

  // --- 10. 채팅 (Chat) ---
  chatRoomViewed: (params: {
    roomId: number | string;
    roomType: "OPEN" | "DERIVED" | "PERSONAL";
  }) => {
    trackEvent("채팅방 조회", {
      채팅방_ID: params.roomId,
      채팅방_유형: CHAT_ROOM_TYPE_LABEL[params.roomType] ?? params.roomType,
    });
  },

  // --- 11. 챗불이 AI & 폼·설문 퍼널 ---
  chatBuliOpened: (entrySource: string) => {
    trackEvent("챗불이 열기", { 진입_출처: entrySource });
  },
  chatBuliQuestionSubmitted: (params: {
    requestId: string;
    entrySource: string;
  }) => {
    trackEvent("챗불이 질문 제출", {
      요청_ID: params.requestId,
      진입_출처: params.entrySource,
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
      요청_ID: params.requestId,
      진입_출처: params.entrySource,
      상태: CHATBULI_STATUS_LABEL[params.status] ?? params.status,
      ...(params.firstResponseMs !== undefined && {
        첫_응답_소요시간_ms: params.firstResponseMs,
      }),
      ...(params.totalMs !== undefined && { 총_소요시간_ms: params.totalMs }),
      ...(params.errorType !== undefined && { 오류_유형: params.errorType }),
    });
  },
  formViewed: (formId: number | string) => {
    trackEvent("폼 상세 열람", { 폼_ID: formId });
  },
  formStarted: (formId: number | string) => {
    trackEvent("폼 작성 시작", { 폼_ID: formId });
  },
  formSubmitted: (formId: number | string) => {
    trackEvent("폼 제출 완료", { 폼_ID: formId });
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
 * 모든 이벤트를 OTA 번들(`OTA_업데이트_ID`)별로 나눠 볼 수 있습니다.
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
    safeMixpanelCall("identifyUser", () => {
      mixpanel.identify(userId);
      if (traits) {
        mixpanel.people.set(traits);
      }
    });
  }
};

/**
 * 사용자 정보 초기화 (로그아웃 시 호출)
 */
export const resetMixpanel = () => {
  if (MIXPANEL_TOKEN) {
    safeMixpanelCall("resetMixpanel", () => {
      mixpanel.reset();
      registerBaseSuperProperties();
      registerStoredAppBuildInfo();
    });
  }
};
