import { PATHS } from "@/constants/paths";
import { MobilePlatform } from "@/utils/getMobilePlatform";
import { scoreGuideItem } from "@/utils/koreanGuideSearch";

export type DormitoryFilter = "all" | "1기숙사" | "2기숙사" | "3기숙사";

export type GuideActionType =
  | "app"
  | "iframe"
  | "external"
  | "internal"
  | "aichat"
  | "tel"
  | "info";

export type DormitoryGuideCategory =
  | "생활·시설"
  | "식단·캠퍼스"
  | "입·퇴사·행정"
  | "생활 정보"
  | "질문·문의";

export type GuideVisualKey =
  | "metaclub"
  | "intip"
  | "inu"
  | "unidorm"
  | "chatbuli"
  | "washing"
  | "wrench"
  | "lecture"
  | "rules"
  | "facilities"
  | "archive"
  | "qna"
  | "phone";

export type GuideTileTone =
  | "blue"
  | "orange"
  | "red"
  | "gold"
  | "teal"
  | "green";

export type GuideSourceChipKind =
  | "metaclub"
  | "unidorm"
  | "intip"
  | "inu"
  | "chatbuli"
  | "external"
  | "tel"
  | "info";

export interface GuideSourceChip {
  label: string;
  kind: GuideSourceChipKind;
}

export interface AppStoreLinks {
  android: string;
  ios: string;
}

export interface DormitoryGuideInfoModal {
  title: string;
  subtitle?: string;
  points: string[];
}

export interface DormitoryGuideItem {
  id: string;
  category: DormitoryGuideCategory;
  title: string;
  shortLabel: readonly [string, string];
  description: string;
  dorms: DormitoryFilter[];
  visual: GuideVisualKey;
  tileTone: GuideTileTone;
  sourceChip: GuideSourceChip;
  keywords?: string[];
  type: GuideActionType;
  url?: string;
  path?: string;
  tel?: string;
  appLinks?: AppStoreLinks;
  actionLabel?: string;
  infoModal?: DormitoryGuideInfoModal;
  secondaryApp?: {
    label: string;
    appLinks: AppStoreLinks;
  };
}

export interface DormitoryGuideSection {
  category: DormitoryGuideCategory;
  items: DormitoryGuideItem[];
}

export const DORMITORY_FILTER_OPTIONS: ReadonlyArray<{
  value: DormitoryFilter;
  label: string;
}> = [
  { value: "all", label: "전체" },
  { value: "1기숙사", label: "1기숙사" },
  { value: "2기숙사", label: "2기숙사" },
  { value: "3기숙사", label: "3기숙사" },
];

export const DORMITORY_GUIDE_CATEGORIES: readonly DormitoryGuideCategory[] = [
  "생활·시설",
  "식단·캠퍼스",
  "입·퇴사·행정",
  "생활 정보",
  "질문·문의",
];

export const DORMITORY_GUIDE_CATEGORY_TABS: ReadonlyArray<{
  category: DormitoryGuideCategory;
  label: string;
}> = [
  { category: "생활·시설", label: "생활·시설" },
  { category: "식단·캠퍼스", label: "식단" },
  { category: "입·퇴사·행정", label: "행정" },
  { category: "생활 정보", label: "정보" },
  { category: "질문·문의", label: "문의" },
];

export const METACLUB_STORE_LINKS: AppStoreLinks = {
  android: "https://play.google.com/store/apps/details?id=com.fingerverse.metapoint",
  ios: "https://apps.apple.com/kr/app/id6444430778",
};

export const INTIP_STORE_LINKS: AppStoreLinks = {
  android: "https://play.google.com/store/apps/details?id=inu.appcenter.intip_android",
  ios: "https://apps.apple.com/kr/app/id6740070975",
};

export const DORMITORY_GUIDE_ITEMS: readonly DormitoryGuideItem[] = [
  {
    id: "laundry-metaclub",
    category: "생활·시설",
    title: "세탁·건조기",
    shortLabel: ["세탁·건조기", "현황 보기"],
    description: "1·2기숙사 세탁기·건조기 현황 확인과 결제에 사용해요.",
    dorms: ["1기숙사", "2기숙사"],
    visual: "metaclub",
    tileTone: "blue",
    sourceChip: { label: "메타클럽 앱에서 열려요", kind: "metaclub" },
    keywords: ["세탁기", "건조기", "유니룩스", "빨래"],
    type: "app",
    appLinks: METACLUB_STORE_LINKS,
    actionLabel: "앱 열기",
  },
  {
    id: "laundry-dorm3",
    category: "생활·시설",
    title: "3기숙사 세탁실",
    shortLabel: ["세탁실", "이용 안내"],
    description: "전용 앱 없이 현금·충전카드로 이용해요. 눌러서 안내를 확인해 주세요.",
    dorms: ["3기숙사"],
    visual: "washing",
    tileTone: "blue",
    sourceChip: { label: "현장 결제 · 앱 미지원", kind: "info" },
    keywords: ["세탁기", "건조기", "고산실업", "현금", "충전카드", "빨래"],
    type: "info",
    infoModal: {
      title: "3기숙사 세탁실 이용 안내",
      subtitle: "전용 앱 미지원 · 현장 결제 이용",
      points: [
        "3기숙사 세탁실은 메타클럽 등 전용 앱을 지원하지 않아요.",
        "세탁실 내 결제 단말기에서 현금 또는 충전카드로 이용할 수 있어요.",
        "기기 고장이나 이용 중 문제가 생기면 에듀맥 시설 고장 신청 또는 제3기숙사 관리사무실(032-858-7222)로 문의해 주세요.",
      ],
    },
  },
  {
    id: "facility-dorm1",
    category: "생활·시설",
    title: "시설 고장·보수 신청",
    shortLabel: ["시설 고장", "신청하기"],
    description: "제1기숙사 시설 불편은 INU 포털 통합정보시스템에서 접수해요.",
    dorms: ["1기숙사"],
    visual: "inu",
    tileTone: "orange",
    sourceChip: { label: "INU 포털로 이동", kind: "inu" },
    keywords: ["고장", "수리", "보수", "시설불편"],
    type: "external",
    url: "https://portal.inu.ac.kr:444/enview/",
    actionLabel: "포털 열기",
  },
  {
    id: "facility-dorm23",
    category: "생활·시설",
    title: "시설 고장·보수 신청",
    shortLabel: ["시설 고장", "신청하기"],
    description: "제2·3기숙사(BTL) 고장·수리는 에듀맥 시설관리시스템에서 접수해요.",
    dorms: ["2기숙사", "3기숙사"],
    visual: "wrench",
    tileTone: "orange",
    sourceChip: { label: "에듀맥 웹으로 이동", kind: "external" },
    keywords: ["고장", "수리", "보수", "시설불편"],
    type: "external",
    url: "https://edumac.kr/mon/index.do?schlType=Univ",
    actionLabel: "에듀맥 열기",
  },
  {
    id: "unidorm-complain",
    category: "생활·시설",
    title: "기타 생활 민원",
    shortLabel: ["생활 민원", "접수하기"],
    description: "시설 고장 외 생활 불편은 유니돔 민원에서 접수하고 처리 현황을 볼 수 있어요.",
    dorms: ["all"],
    visual: "unidorm",
    tileTone: "red",
    sourceChip: { label: "유니돔에서 접수해요", kind: "unidorm" },
    keywords: ["민원", "불편", "신고", "건의"],
    type: "internal",
    path: PATHS.COMPLAIN.ROOT,
    actionLabel: "민원 이동",
  },
  {
    id: "intip-menu",
    category: "식단·캠퍼스",
    title: "기숙사 식당·학식 메뉴",
    shortLabel: ["오늘 학식", "메뉴 보기"],
    description: "제1기숙사 식당과 교내 학식 메뉴를 INTIP에서 확인해요.",
    dorms: ["all"],
    visual: "intip",
    tileTone: "gold",
    sourceChip: { label: "INTIP 식단 바로 보기", kind: "intip" },
    keywords: ["학식", "식단", "식당", "밥", "인팁"],
    type: "iframe",
    url: "https://intip.inuappcenter.kr/home/menu",
    actionLabel: "식단 보기",
    secondaryApp: {
      label: "INTIP 앱",
      appLinks: INTIP_STORE_LINKS,
    },
  },
  {
    id: "dorm-pass-result",
    category: "입·퇴사·행정",
    title: "기숙사 합격 조회",
    shortLabel: ["합격", "결과 조회"],
    description: "인천대 포털 생활원 합격 여부와 호실·기숙사비 납부 현황을 확인해요.",
    dorms: ["all"],
    visual: "unidorm",
    tileTone: "blue",
    sourceChip: { label: "유니돔에서 바로 보기", kind: "unidorm" },
    keywords: ["합격", "합격조회", "발표", "배정", "고지서", "기숙사비"],
    type: "internal",
    path: PATHS.DORMITORY_PASS,
    actionLabel: "조회하기",
  },
  {
    id: "portal-apply",
    category: "입·퇴사·행정",
    title: "재학생 입·퇴사 신청",
    shortLabel: ["재학생", "입·퇴사 신청"],
    description: "INU 포털에서 재학생 입사신청과 정기·중도퇴사를 신청해요.",
    dorms: ["all"],
    visual: "inu",
    tileTone: "blue",
    sourceChip: { label: "INU 포털로 이동", kind: "inu" },
    keywords: ["입사", "퇴사", "포털", "신청"],
    type: "external",
    url: "https://portal.inu.ac.kr:444/enview/",
    actionLabel: "포털 열기",
  },
  {
    id: "erp-freshman-apply",
    category: "입·퇴사·행정",
    title: "신·편입생 입사 신청",
    shortLabel: ["신·편입생", "입사 신청"],
    description: "포털 아이디가 없는 신·편입생 전용 입사신청 페이지예요.",
    dorms: ["all"],
    visual: "inu",
    tileTone: "blue",
    sourceChip: { label: "통합정보시스템으로 이동", kind: "inu" },
    keywords: ["신입생", "편입생", "입사", "통합정보시스템"],
    type: "external",
    url: "https://erp.inu.ac.kr:8443/dorm.html",
    actionLabel: "신청 이동",
  },
  {
    id: "dorm-lecture",
    category: "입·퇴사·행정",
    title: "생활원 교양강좌 신청",
    shortLabel: ["교양강좌", "신청하기"],
    description: "기숙사생 무료 교양강좌 일정 확인과 신청 안내예요.",
    dorms: ["all"],
    visual: "lecture",
    tileTone: "teal",
    sourceChip: { label: "유니돔에서 바로 보기", kind: "unidorm" },
    keywords: ["교양", "강좌", "특강", "프로그램"],
    type: "iframe",
    url: "https://dorm.inu.ac.kr/dorm/6533/subview.do",
    actionLabel: "안내 보기",
  },
  {
    id: "dorm-rules",
    category: "생활 정보",
    title: "생활 수칙",
    shortLabel: ["생활 수칙", "확인하기"],
    description: "출입 통제 시간(05:00~02:00), 외박·택배실·공용시설 이용 규정이에요.",
    dorms: ["all"],
    visual: "rules",
    tileTone: "teal",
    sourceChip: { label: "유니돔에서 바로 보기", kind: "unidorm" },
    keywords: ["통금", "외박", "택배", "규정", "출입"],
    type: "iframe",
    url: "https://dorm.inu.ac.kr/dorm/11480/subview.do",
    actionLabel: "보기",
  },
  {
    id: "dorm-facilities",
    category: "생활 정보",
    title: "기숙사별 편의시설 현황",
    shortLabel: ["편의시설", "위치 보기"],
    description: "편의점, 택배실, 체력단련실, 간이취사실 등 층별 위치를 확인해요.",
    dorms: ["all"],
    visual: "facilities",
    tileTone: "teal",
    sourceChip: { label: "유니돔에서 바로 보기", kind: "unidorm" },
    keywords: ["편의점", "헬스장", "체력단련실", "택배실", "취사실"],
    type: "iframe",
    url: "https://dorm.inu.ac.kr/dorm/6515/subview.do",
    actionLabel: "보기",
  },
  {
    id: "dorm-archive",
    category: "생활 정보",
    title: "상·벌점표 및 자료실",
    shortLabel: ["상·벌점표", "자료실"],
    description: "최신 기숙사 상·벌점 기준표와 생활 안내문 자료실이에요.",
    dorms: ["all"],
    visual: "archive",
    tileTone: "teal",
    sourceChip: { label: "유니돔에서 바로 보기", kind: "unidorm" },
    keywords: ["상점", "벌점", "상벌점", "서식"],
    type: "iframe",
    url: "https://dorm.inu.ac.kr/dorm/6530/subview.do",
    actionLabel: "보기",
  },
  {
    id: "dorm-home",
    category: "생활 정보",
    title: "인천대학교 생활원 홈페이지",
    shortLabel: ["생활원", "홈페이지"],
    description: "생활원 공식 홈페이지로 이동해요.",
    dorms: ["all"],
    visual: "inu",
    tileTone: "blue",
    sourceChip: { label: "생활원 웹으로 이동", kind: "external" },
    keywords: ["생활원", "공식", "홈페이지"],
    type: "external",
    url: "https://dorm.inu.ac.kr/",
    actionLabel: "열기",
  },
  {
    id: "chatbuli",
    category: "질문·문의",
    title: "챗불이에게 물어보기",
    shortLabel: ["챗불이", "질문하기"],
    description: "통금, 상·벌점, 입퇴사 등 기숙사 궁금증을 AI 챗봇에게 물어보세요.",
    dorms: ["all"],
    visual: "chatbuli",
    tileTone: "blue",
    sourceChip: { label: "유니돔 AI 상담", kind: "chatbuli" },
    keywords: ["AI", "챗봇", "질문", "문의"],
    type: "aichat",
    actionLabel: "질문하기",
  },
  {
    id: "dorm-qna",
    category: "질문·문의",
    title: "생활원 질문과 답변 (Q&A)",
    shortLabel: ["생활원 Q&A", "1:1 문의"],
    description: "생활원 행정실 공식 1:1 문의 게시판이에요.",
    dorms: ["all"],
    visual: "qna",
    tileTone: "blue",
    sourceChip: { label: "생활원 Q&A로 이동", kind: "external" },
    keywords: ["질문", "답변", "문의", "게시판"],
    type: "external",
    url: "https://dorm.inu.ac.kr/dorm/6529/subview.do",
    actionLabel: "열기",
  },
  {
    id: "tel-admin",
    category: "질문·문의",
    title: "통합행정실",
    shortLabel: ["통합행정실", "전화 연결"],
    description: "입·퇴사 및 일반 행정 문의 (032-835-9810)",
    dorms: ["all"],
    visual: "phone",
    tileTone: "green",
    sourceChip: { label: "전화로 바로 연결", kind: "tel" },
    keywords: ["전화", "연락처", "행정실"],
    type: "tel",
    tel: "032-835-9810",
    actionLabel: "전화 걸기",
  },
  {
    id: "tel-dorm2",
    category: "질문·문의",
    title: "제2기숙사 관리사무실",
    shortLabel: ["2기숙사", "관리실 전화"],
    description: "제2기숙사 시설·생활 문의 (032-858-7233)",
    dorms: ["2기숙사"],
    visual: "phone",
    tileTone: "blue",
    sourceChip: { label: "전화로 바로 연결", kind: "tel" },
    keywords: ["전화", "연락처", "관리실", "2기숙사"],
    type: "tel",
    tel: "032-858-7233",
    actionLabel: "전화 걸기",
  },
  {
    id: "tel-dorm3",
    category: "질문·문의",
    title: "제3기숙사 관리사무실",
    shortLabel: ["3기숙사", "관리실 전화"],
    description: "제3기숙사 시설·생활 문의 (032-858-7222)",
    dorms: ["3기숙사"],
    visual: "phone",
    tileTone: "gold",
    sourceChip: { label: "전화로 바로 연결", kind: "tel" },
    keywords: ["전화", "연락처", "관리실", "3기숙사"],
    type: "tel",
    tel: "032-858-7222",
    actionLabel: "전화 걸기",
  },
];

/**
 * 사용자의 기숙사 표기 문자열을 필터 값으로 정규화합니다.
 */
export function resolveDormitoryFilter(dormType?: string | null): DormitoryFilter {
  if (!dormType) return "all";
  const normalized = dormType.trim();

  if (normalized.includes("1기숙사")) return "1기숙사";
  if (normalized.includes("2기숙사")) return "2기숙사";
  if (normalized.includes("3기숙사")) return "3기숙사";

  return "all";
}

function matchesDormitoryFilter(
  item: DormitoryGuideItem,
  filter: DormitoryFilter,
): boolean {
  return (
    filter === "all" ||
    item.dorms.includes("all") ||
    item.dorms.includes(filter)
  );
}

/**
 * 선택한 기숙사 필터와 검색어에 맞는 안내 항목을 관련도 순으로 반환합니다.
 */
export function searchGuideItems(
  filter: DormitoryFilter,
  query: string,
): DormitoryGuideItem[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return DORMITORY_GUIDE_ITEMS.filter((item) =>
      matchesDormitoryFilter(item, filter),
    );
  }

  return DORMITORY_GUIDE_ITEMS.filter((item) =>
    matchesDormitoryFilter(item, filter),
  )
    .map((item, index) => ({
      item,
      index,
      score: scoreGuideItem(item, trimmed),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

/**
 * 선택한 기숙사 필터와 검색어에 맞는 안내 항목을 카테고리별로 묶어 반환합니다.
 */
export function filterGuideSections(
  filter: DormitoryFilter,
  query = "",
): DormitoryGuideSection[] {
  const matched = query.trim()
    ? searchGuideItems(filter, query)
    : DORMITORY_GUIDE_ITEMS.filter((item) =>
        matchesDormitoryFilter(item, filter),
      );

  return DORMITORY_GUIDE_CATEGORIES.map((category) => ({
    category,
    items: matched.filter((item) => item.category === category),
  })).filter((section) => section.items.length > 0);
}

/**
 * 화이트리스트에 등록된 인앱 iframe 뷰어 서비스만 ID로 조회합니다.
 */
export function getIframeGuideServiceById(
  id: string | null | undefined,
): DormitoryGuideItem | null {
  if (!id) return null;
  const trimmed = id.trim();
  if (!trimmed) return null;

  const found = DORMITORY_GUIDE_ITEMS.find(
    (item) => item.id === trimmed && item.type === "iframe" && Boolean(item.url),
  );
  return found ?? null;
}

/**
 * 플랫폼에 맞는 앱 스토어 URL을 반환합니다.
 */
export function resolveAppStoreUrl(
  appLinks: AppStoreLinks,
  platform: MobilePlatform,
): string {
  if (platform === "ios_unidorm_app" || platform === "ios_browser") {
    return appLinks.ios;
  }
  return appLinks.android;
}

/**
 * 선택한 기숙사 필터와 카테고리 탭에 맞는 안내 항목을 반환합니다.
 */
export function filterGuideItemsByCategory(
  filter: DormitoryFilter,
  category: DormitoryGuideCategory,
): DormitoryGuideItem[] {
  return DORMITORY_GUIDE_ITEMS.filter(
    (item) =>
      item.category === category && matchesDormitoryFilter(item, filter),
  );
}

export const SHORTCUT_STORAGE_KEY = "unidorm_guide_shortcuts_v1";
export const MAX_CUSTOM_SHORTCUT_COUNT = 6;

export const DEFAULT_SHORTCUT_IDS_BY_DORM: Readonly<
  Record<DormitoryFilter, readonly string[]>
> = {
  all: [
    "laundry-metaclub",
    "facility-dorm23",
    "unidorm-complain",
    "intip-menu",
    "dorm-rules",
  ],
  "1기숙사": [
    "laundry-metaclub",
    "facility-dorm1",
    "unidorm-complain",
    "intip-menu",
    "dorm-rules",
  ],
  "2기숙사": [
    "laundry-metaclub",
    "facility-dorm23",
    "unidorm-complain",
    "intip-menu",
    "dorm-rules",
  ],
  "3기숙사": [
    "laundry-dorm3",
    "facility-dorm23",
    "unidorm-complain",
    "intip-menu",
    "dorm-rules",
  ],
};

/**
 * 현재 기숙사 필터에서 바로가기로 선택 가능한 후보 항목을 반환합니다.
 * 상단 히어로 카드와 중복되는 챗불이 항목은 제외합니다.
 */
export function getEditableShortcutCandidates(
  filter: DormitoryFilter,
): DormitoryGuideItem[] {
  return DORMITORY_GUIDE_ITEMS.filter(
    (item) =>
      item.id !== "chatbuli" && matchesDormitoryFilter(item, filter),
  );
}

/**
 * 기숙사 필터와 사용자 커스텀 ID 목록에 맞는 바로가기 항목 배열을 반환합니다.
 */
export function getShortcutsForDorm(
  filter: DormitoryFilter,
  customIds?: readonly string[] | null,
): DormitoryGuideItem[] {
  const itemById = new Map(
    DORMITORY_GUIDE_ITEMS.map((item) => [item.id, item] as const),
  );

  if (customIds && customIds.length > 0) {
    const validCustom = customIds
      .map((id) => itemById.get(id))
      .filter((item): item is DormitoryGuideItem => item !== undefined)
      .filter(
        (item) =>
          item.id !== "chatbuli" && matchesDormitoryFilter(item, filter),
      );
    if (validCustom.length > 0) {
      return validCustom;
    }
  }

  return DEFAULT_SHORTCUT_IDS_BY_DORM[filter]
    .map((id) => itemById.get(id))
    .filter((item): item is DormitoryGuideItem => Boolean(item));
}

export function loadCustomShortcutIds(): string[] | null {
  try {
    const raw = window.localStorage.getItem(SHORTCUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const ids = parsed.filter((entry): entry is string => typeof entry === "string");
    return ids.length > 0 ? ids : null;
  } catch {
    return null;
  }
}

export function saveCustomShortcutIds(ids: readonly string[]): void {
  try {
    if (ids.length === 0) {
      window.localStorage.removeItem(SHORTCUT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // 스토리지 접근 불가 환경에서는 무시
  }
}

export function clearCustomShortcutIds(): void {
  try {
    window.localStorage.removeItem(SHORTCUT_STORAGE_KEY);
  } catch {
    // 스토리지 접근 불가 환경에서는 무시
  }
}

export interface HelpCardItem {
  id: string;
  title: string;
  subtitle: string;
  icon: "phone" | "wrench" | "qna";
  tone: "green" | "blue" | "gold" | "orange";
  action:
    | { type: "tel"; tel: string }
    | { type: "external"; url: string }
    | { type: "facility-modal" };
}

/**
 * 기숙사 필터에 따른 하단 '도움이 필요할 때' 3열 카드 항목을 반환합니다.
 */
export function getHelpCardItems(
  filter: DormitoryFilter,
): readonly [HelpCardItem, HelpCardItem, HelpCardItem] {
  const adminOffice: HelpCardItem = {
    id: "help-admin",
    title: "통합행정실",
    subtitle: "835-9810",
    icon: "phone",
    tone: "green",
    action: { type: "tel", tel: "032-835-9810" },
  };

  const qnaItem: HelpCardItem = {
    id: "help-qna",
    title: "생활원 Q&A",
    subtitle: "1:1 문의",
    icon: "qna",
    tone: "blue",
    action: {
      type: "external",
      url: "https://dorm.inu.ac.kr/dorm/6529/subview.do",
    },
  };

  let middleItem: HelpCardItem;
  if (filter === "2기숙사") {
    middleItem = {
      id: "help-dorm2",
      title: "2기숙사 관리실",
      subtitle: "858-7233",
      icon: "phone",
      tone: "blue",
      action: { type: "tel", tel: "032-858-7233" },
    };
  } else if (filter === "3기숙사") {
    middleItem = {
      id: "help-dorm3",
      title: "3기숙사 관리실",
      subtitle: "858-7222",
      icon: "phone",
      tone: "gold",
      action: { type: "tel", tel: "032-858-7222" },
    };
  } else if (filter === "1기숙사") {
    middleItem = {
      id: "help-facility-dorm1",
      title: "시설 고장 신청",
      subtitle: "INU 포털",
      icon: "wrench",
      tone: "orange",
      action: { type: "external", url: "https://portal.inu.ac.kr:444/enview/" },
    };
  } else {
    middleItem = {
      id: "help-facility-all",
      title: "시설 고장 신청",
      subtitle: "포털·에듀맥",
      icon: "wrench",
      tone: "orange",
      action: { type: "facility-modal" },
    };
  }

  return [adminOffice, middleItem, qnaItem];
}
