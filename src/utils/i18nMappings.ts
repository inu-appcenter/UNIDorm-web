import i18n from "@/i18n";

const DAY_KEY_MAP: Record<string, string> = {
  월: "mon",
  화: "tue",
  수: "wed",
  목: "thu",
  금: "fri",
  토: "sat",
  일: "sun",
};

const DORM_KEY_MAP: Record<string, string> = {
  "1기숙사": "common:dormitory.dorm1",
  "2기숙사": "common:dormitory.dorm2",
  "3기숙사": "common:dormitory.dorm3",
  해당없음: "common:dormitoryExtra.none",
};

const COMPLAIN_TYPE_KEY_MAP: Record<string, string> = {
  소음: "noise",
  흡연: "smoking",
  음주: "drinking",
  호실변경신청: "roomChange",
  공용공간: "commonArea",
};

const COMPLAIN_STATUS_KEY_MAP: Record<string, string> = {
  대기중: "waiting",
  "담당자 배정": "assigned",
  처리중: "inProgress",
  처리완료: "completed",
  반려: "rejected",
  확인: "confirmed",
};

const GROUP_PURCHASE_CATEGORY_KEY_MAP: Record<string, string> = {
  전체: "all",
  배달: "delivery",
  식자재: "grocery",
  생활용품: "daily",
  기타: "etc",
};

const GROUP_PURCHASE_SORT_KEY_MAP: Record<string, string> = {
  마감임박순: "deadline",
  최신순: "latest",
  인기순: "popular",
  낮은가격순: "lowPrice",
};

const ROOMMATE_OPTION_KEY_MAP: Record<string, string> = {
  안피워요: "nonSmoker",
  "안 피워요": "nonSmoker",
  피워요: "smoker",
  안골아요: "noSnoring",
  "안 골아요": "noSnoring",
  골아요: "snoring",
  안갈아요: "noGrinding",
  "안 갈아요": "noGrinding",
  갈아요: "grinding",
  밝아요: "lightSleeper",
  어두워요: "deepSleeper",
  몰라요: "unknownSleeper",
  아침: "morning",
  저녁: "evening",
  둘다: "both",
  "10분 이내": "within10m",
  "30분 이내": "within30m",
  "1시간 이내": "within1h",
  "일찍 자요": "earlyBed",
  "늦게 자요": "lateBed",
  "때마다 달라요": "irregularBed",
  깔끔해요: "clean",
  개방적이에요: "open",
  애매해요: "moderate",
  기독교: "christian",
  불교: "buddhist",
  천주교: "catholic",
  이슬람교: "islam",
  힌두교: "hindu",
  유대교: "jewish",
  무교: "none",
  기타: "etc",
};

/** 요일(월~일) 문자열을 현재 언어로 변환 */
export const translateDay = (day?: string | null): string => {
  if (!day) return "";
  const key = DAY_KEY_MAP[day.trim()];
  return key ? i18n.t(`common:days.${key}`, { defaultValue: day }) : day;
};

/** 단과대학 문자열을 현재 언어로 변환 */
export const translateCollege = (college?: string | null): string => {
  if (!college) return "";
  const trimmed = college.trim();
  return i18n.t(`common:colleges.${trimmed}`, { defaultValue: trimmed });
};

/** 기숙사 명칭 문자열을 현재 언어로 변환 */
export const translateDormitory = (dorm?: string | null): string => {
  if (!dorm) return "";
  const trimmed = dorm.trim();
  const directKey = DORM_KEY_MAP[trimmed];
  if (directKey) return i18n.t(directKey, { defaultValue: trimmed });
  if (trimmed.includes("1기숙사") || trimmed.includes("제1")) {
    return i18n.t("common:dormitory.dorm1", { defaultValue: trimmed });
  }
  if (trimmed.includes("2기숙사") || trimmed.includes("제2")) {
    return i18n.t("common:dormitory.dorm2", { defaultValue: trimmed });
  }
  if (trimmed.includes("3기숙사") || trimmed.includes("제3")) {
    return i18n.t("common:dormitory.dorm3", { defaultValue: trimmed });
  }
  return trimmed;
};

/** 기숙사 동("A동" 등)을 현재 언어로 변환 */
export const translateDormBlock = (block?: string | null): string => {
  if (!block) return "";
  const trimmed = block.trim();
  const match = trimmed.match(/^([A-Za-z])동?$/);
  if (match) {
    return i18n.t("common:dormitoryExtra.block", {
      block: match[1].toUpperCase(),
      defaultValue: trimmed,
    });
  }
  return trimmed;
};

/** 룸메이트 체크리스트/맞춤설정 선택지 값을 현재 언어로 변환 */
export const translateRoommateOption = (value?: string | null): string => {
  if (!value) return "";
  const trimmed = value.trim();
  if (DAY_KEY_MAP[trimmed]) return translateDay(trimmed);
  if (DORM_KEY_MAP[trimmed]) return translateDormitory(trimmed);
  const optionKey = ROOMMATE_OPTION_KEY_MAP[trimmed];
  if (optionKey) {
    return i18n.t(`roommate:options.${optionKey}`, { defaultValue: trimmed });
  }
  return translateCollege(trimmed);
};

/** 민원 유형을 현재 언어로 변환 */
export const translateComplainType = (type?: string | null): string => {
  if (!type) return "";
  const trimmed = type.trim();
  const key = COMPLAIN_TYPE_KEY_MAP[trimmed];
  return key
    ? i18n.t(`board:complain.types.${key}`, { defaultValue: trimmed })
    : trimmed;
};

/** 민원 처리 상태를 현재 언어로 변환 */
export const translateComplainStatus = (status?: string | null): string => {
  if (!status) return "";
  const trimmed = status.trim();
  const key = COMPLAIN_STATUS_KEY_MAP[trimmed];
  return key
    ? i18n.t(`board:complain.statuses.${key}`, { defaultValue: trimmed })
    : trimmed;
};

/** 공동구매 카테고리를 현재 언어로 변환 */
export const translateGroupPurchaseCategory = (
  category?: string | null,
): string => {
  if (!category) return "";
  const trimmed = category.trim();
  const key = GROUP_PURCHASE_CATEGORY_KEY_MAP[trimmed];
  return key
    ? i18n.t(`board:groupPurchase.categories.${key}`, { defaultValue: trimmed })
    : trimmed;
};

/** 공동구매 정렬 옵션을 현재 언어로 변환 */
export const translateGroupPurchaseSort = (sort?: string | null): string => {
  if (!sort) return "";
  const trimmed = sort.trim();
  const key = GROUP_PURCHASE_SORT_KEY_MAP[trimmed];
  return key
    ? i18n.t(`board:groupPurchase.sortOptions.${key}`, { defaultValue: trimmed })
    : trimmed;
};
