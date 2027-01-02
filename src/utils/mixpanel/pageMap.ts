export interface PageTrackingInfo {
  pageName: string;
  routePattern: string;
  domain: string;
  itemId?: string;
  chatType?: string;
}

interface RouteTrackingRule {
  pattern: string;
  pageName: string;
  domain: string;
  regex: RegExp;
  extractParams?: (match: RegExpMatchArray) => Pick<PageTrackingInfo, "itemId" | "chatType">;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildExactRule(pattern: string, pageName: string, domain: string): RouteTrackingRule {
  return {
    pattern,
    pageName,
    domain,
    regex: new RegExp(`^${escapeRegex(pattern)}/?$`),
  };
}

/**
 * Router.tsx의 모든 라우트 패턴을 한국어 페이지명과 도메인으로 매핑합니다.
 * 동적 식별자(:boardId, :id 등)는 페이지명에서 분리해 Mixpanel 고카디널리티를 방지합니다.
 */
export const ROUTE_TRACKING_RULES: RouteTrackingRule[] = [
  // --- 루트 / 인증 / 온보딩 ---
  buildExactRule("/", "루트 리다이렉트", "인증"),
  buildExactRule("/login", "로그인", "인증"),
  buildExactRule("/login/freshman", "신입생 로그인", "인증"),
  buildExactRule("/login/freshman/signup", "신입생 회원가입", "인증"),
  buildExactRule("/logout", "로그아웃", "인증"),
  buildExactRule("/onboarding", "온보딩", "온보딩"),
  buildExactRule("/agreement", "약관 동의", "인증"),

  // --- 메인 탭 ---
  buildExactRule("/home", "홈", "홈"),
  buildExactRule("/roommate", "룸메이트 메인", "룸메이트"),
  buildExactRule("/roommate/my", "내 룸메이트", "룸메이트"),
  buildExactRule("/groupPurchase", "공동구매 목록", "공동구매"),
  buildExactRule("/chat", "채팅 목록", "채팅"),
  buildExactRule("/complain", "민원 목록", "민원"),
  buildExactRule("/mypage", "마이페이지", "마이페이지"),

  // --- 마이페이지 서브 ---
  buildExactRule("/myinfoedit", "내 정보 수정", "마이페이지"),
  buildExactRule("/myinfoedit/freshman-migration", "신입생 계정 통합", "인증"),
  buildExactRule("/notification-setting", "알림 설정", "마이페이지"),
  buildExactRule("/myposts", "내가 쓴 글", "마이페이지"),
  buildExactRule("/liked", "좋아요한 글", "마이페이지"),
  buildExactRule("/settings", "설정", "마이페이지"),
  buildExactRule("/settings/logs", "디버그 로그", "마이페이지"),
  buildExactRule("/mypage/portal", "포털 계정 연동", "생활원"),

  // --- 룸메이트 상세 ---
  buildExactRule("/roommate/list", "룸메이트 목록", "룸메이트"),
  {
    pattern: "/roommate/list/:boardId",
    pageName: "룸메이트 상세",
    domain: "룸메이트",
    regex: /^\/roommate\/list\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/roommate/filter", "룸메이트 필터", "룸메이트"),
  buildExactRule("/roommate/checklist", "룸메이트 체크리스트", "룸메이트"),
  buildExactRule("/roommate/add", "룸메이트 등록", "룸메이트"),
  buildExactRule("/roommate/find/settings", "룸메이트 매칭 설정", "룸메이트"),

  // --- 채팅 상세 ---
  buildExactRule("/chat/open/create", "오픈채팅방 만들기", "채팅"),
  {
    pattern: "/chat/open/:id/edit",
    pageName: "오픈채팅방 수정",
    domain: "채팅",
    regex: /^\/chat\/open\/([^/]+)\/edit\/?$/,
    extractParams: (m) => ({ itemId: m[1], chatType: "오픈채팅" }),
  },
  buildExactRule("/chat/blocked", "차단 목록", "채팅"),
  {
    pattern: "/chat/:chatType/:id/members",
    pageName: "채팅방 멤버",
    domain: "채팅",
    regex: /^\/chat\/([^/]+)\/([^/]+)\/members\/?$/,
    extractParams: (m) => ({ chatType: mapChatTypeLabel(m[1]), itemId: m[2] }),
  },
  {
    pattern: "/chat/:chatType/:id/notifications",
    pageName: "채팅방 알림 설정",
    domain: "채팅",
    regex: /^\/chat\/([^/]+)\/([^/]+)\/notifications\/?$/,
    extractParams: (m) => ({ chatType: mapChatTypeLabel(m[1]), itemId: m[2] }),
  },
  {
    pattern: "/chat/:chatType/:id",
    pageName: "채팅방",
    domain: "채팅",
    regex: /^\/chat\/([^/]+)\/([^/]+)\/?$/,
    extractParams: (m) => ({ chatType: mapChatTypeLabel(m[1]), itemId: m[2] }),
  },

  // --- 공동구매 상세 ---
  buildExactRule("/groupPurchase/write", "공동구매 글쓰기", "공동구매"),
  buildExactRule("/groupPurchase/keywordSetting", "공동구매 키워드 알림 설정", "공동구매"),
  {
    pattern: "/groupPurchase/:boardId",
    pageName: "공동구매 상세",
    domain: "공동구매",
    regex: /^\/groupPurchase\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },

  // --- 공지사항 / 꿀팁 / 민원 / 폼 / 알림 / 일정 ---
  buildExactRule("/announcements", "공지사항 목록", "공지사항"),
  buildExactRule("/announcements/write", "공지사항 작성", "공지사항"),
  {
    pattern: "/announcements/:boardId",
    pageName: "공지사항 상세",
    domain: "공지사항",
    regex: /^\/announcements\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/tips", "꿀팁 목록", "꿀팁"),
  buildExactRule("/tips/write", "꿀팁 작성", "꿀팁"),
  {
    pattern: "/tips/:boardId",
    pageName: "꿀팁 상세",
    domain: "꿀팁",
    regex: /^\/tips\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/complain/write", "민원 작성", "민원"),
  {
    pattern: "/complain/:complainId",
    pageName: "민원 상세",
    domain: "민원",
    regex: /^\/complain\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/form", "폼 목록", "폼"),
  {
    pattern: "/form/:formId",
    pageName: "폼 상세",
    domain: "폼",
    regex: /^\/form\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/notification", "알림함", "알림"),
  buildExactRule("/calendar", "생활원 일정", "일정"),

  // --- 생활원 / 포털 ---
  buildExactRule("/dormitory/info", "사생정보 조회", "생활원"),
  buildExactRule("/dormitory/card", "모바일 사생증", "생활원"),
  buildExactRule("/dormitory/pass", "기숙사 합격조회", "생활원"),
  buildExactRule("/dormitory/guide", "입사 가이드", "생활원"),
  buildExactRule("/dormitory/viewer", "생활원 웹뷰어", "생활원"),

  // --- 관리자 ---
  buildExactRule("/admin", "관리자 메인", "관리자"),
  buildExactRule("/admin/calendar", "관리자 일정 관리", "관리자"),
  buildExactRule("/admin/complain", "관리자 민원 관리", "관리자"),
  {
    pattern: "/admin/complain/answer/:complainId",
    pageName: "관리자 민원 답변 작성",
    domain: "관리자",
    regex: /^\/admin\/complain\/answer\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/admin/popup-notifications", "관리자 팝업 목록", "관리자"),
  buildExactRule("/admin/popup-notifications/create", "관리자 팝업 생성", "관리자"),
  {
    pattern: "/admin/popup-notifications/edit/:popupNotificationId",
    pageName: "관리자 팝업 수정",
    domain: "관리자",
    regex: /^\/admin\/popup-notifications\/edit\/([^/]+)\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/admin/notification/create", "관리자 알림 생성", "관리자"),
  buildExactRule("/admin/form/create", "관리자 폼 생성", "관리자"),
  {
    pattern: "/admin/form/:formId/result",
    pageName: "관리자 폼 결과",
    domain: "관리자",
    regex: /^\/admin\/form\/([^/]+)\/result\/?$/,
    extractParams: (m) => ({ itemId: m[1] }),
  },
  buildExactRule("/admin/fcm", "관리자 푸시 발송", "관리자"),
  buildExactRule("/admin/feature-flag", "관리자 기능 플래그", "관리자"),
  buildExactRule("/admin/statistics", "관리자 통계", "관리자"),
  buildExactRule("/admin/open-chat-reports", "관리자 오픈채팅 신고", "관리자"),
  buildExactRule("/admin/open-chat-bot", "관리자 오픈채팅 봇", "관리자"),
  buildExactRule("/admin/open-chat-rooms", "관리자 오픈채팅방 관리", "관리자"),
  buildExactRule("/admin/dormitory-residents", "관리자 사생 조회", "관리자"),
  buildExactRule("/admin/portal-preview", "관리자 포털 미리보기", "관리자"),
];

/** 채팅 URL 타입 세그먼트를 한국어 라벨로 변환합니다. */
export function mapChatTypeLabel(chatType?: string): string {
  switch ((chatType || "").toLowerCase()) {
    case "open":
      return "오픈채팅";
    case "roommate":
      return "룸메이트채팅";
    case "grouppurchase":
      return "공동구매채팅";
    case "personal":
      return "개인채팅";
    case "derived":
      return "파생채팅";
    default:
      return "기타채팅";
  }
}

/**
 * 현재 pathname을 정규화된 한국어 페이지 정보로 변환합니다.
 */
export function resolvePageTrackingInfo(pathname: string): PageTrackingInfo {
  const cleanPath = (pathname || "/").split("?")[0].split("#")[0] || "/";
  for (const rule of ROUTE_TRACKING_RULES) {
    const match = cleanPath.match(rule.regex);
    if (match) {
      const extracted = rule.extractParams ? rule.extractParams(match) : {};
      return {
        pageName: rule.pageName,
        routePattern: rule.pattern,
        domain: rule.domain,
        ...extracted,
      };
    }
  }
  return {
    pageName: "알 수 없는 페이지",
    routePattern: "미등록 경로",
    domain: "기타",
  };
}

/** 스크립트 검증용: 등록된 전체 라우트 패턴 목록을 반환합니다. */
export function getRegisteredRoutePatterns(): string[] {
  return ROUTE_TRACKING_RULES.map((rule) => rule.pattern);
}
