import type { AnnouncementPost } from "@/types/announcements";
import { isPledgeConsented, type DormitoryStudentInfo } from "@/utils/ssvParser";
import type { DormitoryPassResult } from "@/utils/dormitoryPassParser";
import { normalizeDormitoryTermCode } from "@/apis/mobileAgentBridge";
import { PATHS } from "@/constants/paths";

export const PASS_ANNOUNCEMENT_WINDOW_DAYS = 14;
export const MOVE_IN_ANNOUNCEMENT_WINDOW_DAYS = 21;
export const DISMISSED_SEASON_PROMPTS_STORAGE_KEY = "dismissedDormSeasonPromptKeys";

const MS_PER_DAY = 86_400_000;
const MAX_DISMISSED_KEYS = 20;

const MOVE_IN_EXCLUDE_KEYWORDS = [
  "퇴사",
  "환불",
  "변경",
  "별도선발",
  "대기자",
  "추가합격",
  "입사대비",
  "사무실",
] as const;

export type DormitorySeasonStage = "pass" | "pledge" | "card";
export type DormitoryPledgePromptVariant = "unconfirmed" | "unsubmitted";
export type DormitorySeasonAnnouncementKind = "move_in" | "pass";

export interface DormitorySeasonPromptItem {
  stage: DormitorySeasonStage;
  pledgeVariant?: DormitoryPledgePromptVariant;
  year: string;
  term: string;
  announcementId?: number;
  announcementDate?: string;
  dismissKey: string;
  targetPath: string;
  source: "move_in_notice" | "pass_notice" | "cached_pledge" | "preview";
}

export interface DormitorySeasonResidentState {
  isCurrentlyResident: boolean;
  isExpired: boolean;
  year: string;
  term: string;
  cardIssueStatus?: string | null;
}

export interface ClassifiedMoveInOutAnnouncement {
  kind: DormitorySeasonAnnouncementKind;
  year: string;
  term: string;
  announcementId: number;
  announcementDate: string;
  ageDays: number;
}

export interface ResolveDormitorySeasonPromptInput {
  announcements: AnnouncementPost[];
  dormInfo?: DormitoryStudentInfo | null;
  residentState?: DormitorySeasonResidentState | null;
  passResult?: DormitoryPassResult | null;
  dismissedKeys?: ReadonlySet<string>;
  now?: Date;
}

function mapSeasonNameToTermCode(rawSeason: string): string {
  switch (rawSeason.trim()) {
    case "1학기":
      return "10";
    case "2학기":
      return "20";
    case "하계방학":
    case "여름학기":
      return "30";
    case "동계방학":
    case "겨울학기":
      return "40";
    default:
      return "";
  }
}

export function extractAnnouncementYearTerm(
  title: string,
): { year: string; term: string } | null {
  if (!title || typeof title !== "string") return null;

  const academicMatch = title.match(
    /(\d{4})\s*학년도\s*(1학기|2학기|하계방학|동계방학)/,
  );
  if (academicMatch) {
    const term = mapSeasonNameToTermCode(academicMatch[2]);
    return term ? { year: academicMatch[1], term } : null;
  }

  const calendarMatch = title.match(
    /(\d{4})\s*년\s*(1학기|2학기|하계방학|동계방학|여름학기|겨울학기)/,
  );
  if (calendarMatch) {
    const term = mapSeasonNameToTermCode(calendarMatch[2]);
    return term ? { year: calendarMatch[1], term } : null;
  }

  return null;
}

export function classifyMoveInOutAnnouncement(
  post: Pick<AnnouncementPost, "id" | "title" | "createdDate" | "category">,
  now: Date = new Date(),
): ClassifiedMoveInOutAnnouncement | null {
  if (!post || (post.category && post.category !== "MOVE_IN_OUT")) {
    return null;
  }

  const createdMs = new Date(post.createdDate).getTime();
  if (!Number.isFinite(createdMs)) return null;

  const ageDays = (now.getTime() - createdMs) / MS_PER_DAY;
  if (ageDays < -1) return null;

  const title = (post.title || "").trim();
  const yearTerm = extractAnnouncementYearTerm(title);
  if (!yearTerm) return null;

  const isMoveInExcluded = MOVE_IN_EXCLUDE_KEYWORDS.some((keyword) =>
    title.includes(keyword),
  );
  if (
    !isMoveInExcluded &&
    /기숙사\s*입사\s*안내/.test(title) &&
    ageDays <= MOVE_IN_ANNOUNCEMENT_WINDOW_DAYS
  ) {
    return {
      kind: "move_in",
      year: yearTerm.year,
      term: yearTerm.term,
      announcementId: post.id,
      announcementDate: post.createdDate,
      ageDays,
    };
  }

  if (
    title.includes("합격") &&
    (title.includes("발표") || title.includes("납부")) &&
    ageDays <= PASS_ANNOUNCEMENT_WINDOW_DAYS
  ) {
    return {
      kind: "pass",
      year: yearTerm.year,
      term: yearTerm.term,
      announcementId: post.id,
      announcementDate: post.createdDate,
      ageDays,
    };
  }

  return null;
}

function matchesYearTerm(
  yearA?: string,
  termA?: string,
  yearB?: string,
  termB?: string,
): boolean {
  const cleanYearA = (yearA || "").trim();
  const cleanYearB = (yearB || "").trim();
  const codeA = normalizeDormitoryTermCode(termA);
  const codeB = normalizeDormitoryTermCode(termB);
  return Boolean(cleanYearA && cleanYearB && codeA && codeB && cleanYearA === cleanYearB && codeA === codeB);
}

function buildDismissKey(year: string, term: string, stage: DormitorySeasonStage): string {
  return `${year}-${term}_${stage}`;
}

export function readDismissedSeasonPromptKeys(): Set<string> {
  try {
    if (typeof localStorage === "undefined") return new Set();
    const raw = localStorage.getItem(DISMISSED_SEASON_PROMPTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string" && item.length > 0));
  } catch {
    return new Set();
  }
}

export function addDismissedSeasonPromptKey(key: string): Set<string> {
  const trimmed = key.trim();
  const current = Array.from(readDismissedSeasonPromptKeys()).filter((item) => item !== trimmed);
  if (trimmed) {
    current.push(trimmed);
  }
  const bounded = current.slice(-MAX_DISMISSED_KEYS);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(DISMISSED_SEASON_PROMPTS_STORAGE_KEY, JSON.stringify(bounded));
    }
  } catch {
    // 저장소 제한 환경에서는 메모리 상태만 갱신
  }
  return new Set(bounded);
}

export function buildPreviewSeasonPrompt(
  preview: string | null | undefined,
): DormitorySeasonPromptItem | null {
  if (
    preview !== "pass" &&
    preview !== "pledge" &&
    preview !== "pledge_unsubmitted" &&
    preview !== "card"
  ) {
    return null;
  }
  const year = "2026";
  const term = "40";
  const stage: DormitorySeasonStage =
    preview === "pledge_unsubmitted" ? "pledge" : preview;
  const targetPath =
    stage === "pass"
      ? `${PATHS.DORMITORY_PASS}?yy=${year}&tmGbn=${term}`
      : stage === "pledge"
      ? `${PATHS.DORMITORY_INFO}?tab=pledge`
      : PATHS.DORMITORY_CARD;

  return {
    stage,
    ...(stage === "pledge"
      ? {
          pledgeVariant:
            preview === "pledge_unsubmitted" ? "unsubmitted" : "unconfirmed",
        }
      : {}),
    year,
    term,
    dismissKey: buildDismissKey(year, term, stage),
    targetPath,
    source: "preview",
  };
}

export function resolveDormitorySeasonPrompt({
  announcements,
  dormInfo = null,
  residentState = null,
  passResult = null,
  dismissedKeys,
  now = new Date(),
}: ResolveDormitorySeasonPromptInput): DormitorySeasonPromptItem | null {
  const sorted = [...announcements].sort((a, b) => {
    const timeA = new Date(a.createdDate).getTime();
    const timeB = new Date(b.createdDate).getTime();
    return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
  });

  let latestMoveIn: ClassifiedMoveInOutAnnouncement | null = null;
  let latestPass: ClassifiedMoveInOutAnnouncement | null = null;

  for (const post of sorted) {
    const classified = classifyMoveInOutAnnouncement(post, now);
    if (!classified) continue;
    if (classified.kind === "move_in" && !latestMoveIn) {
      latestMoveIn = classified;
    } else if (classified.kind === "pass" && !latestPass) {
      latestPass = classified;
    }
    if (latestMoveIn && latestPass) break;
  }

  const dormYear = (dormInfo?.profile?.year || dormInfo?.appliedYear || residentState?.year || "").trim();
  const dormTerm = normalizeDormitoryTermCode(
    dormInfo?.profile?.term || dormInfo?.appliedSemester || residentState?.term,
    dormInfo?.profile?.rawFields,
  );

  const hasConfirmedUnsubmittedPledge = (targetYear: string, targetTerm: string) =>
    Boolean(
      dormInfo?.pledge &&
        matchesYearTerm(dormYear, dormTerm, targetYear, targetTerm) &&
        !isPledgeConsented(dormInfo.pledge.consentStatus),
    );

  let candidate: DormitorySeasonPromptItem | null = null;

  if (latestMoveIn) {
    const isPledgeDone = Boolean(
      dormInfo &&
        matchesYearTerm(dormYear, dormTerm, latestMoveIn.year, latestMoveIn.term) &&
        isPledgeConsented(dormInfo.pledge?.consentStatus),
    );

    if (!isPledgeDone) {
      candidate = {
        stage: "pledge",
        pledgeVariant: hasConfirmedUnsubmittedPledge(latestMoveIn.year, latestMoveIn.term)
          ? "unsubmitted"
          : "unconfirmed",
        year: latestMoveIn.year,
        term: latestMoveIn.term,
        announcementId: latestMoveIn.announcementId,
        announcementDate: latestMoveIn.announcementDate,
        dismissKey: buildDismissKey(latestMoveIn.year, latestMoveIn.term, "pledge"),
        targetPath: `${PATHS.DORMITORY_INFO}?tab=pledge`,
        source: "move_in_notice",
      };
    } else {
      const hasValidCard = Boolean(
        residentState?.isCurrentlyResident &&
          !residentState.isExpired &&
          matchesYearTerm(residentState.year, residentState.term, latestMoveIn.year, latestMoveIn.term) &&
          residentState.cardIssueStatus === "SUCCESS",
      );
      if (!hasValidCard) {
        candidate = {
          stage: "card",
          year: latestMoveIn.year,
          term: latestMoveIn.term,
          announcementId: latestMoveIn.announcementId,
          announcementDate: latestMoveIn.announcementDate,
          dismissKey: buildDismissKey(latestMoveIn.year, latestMoveIn.term, "card"),
          targetPath: PATHS.DORMITORY_CARD,
          source: "move_in_notice",
        };
      }
    }
  } else if (latestPass) {
    const hasPassCacheForTerm = Boolean(
      passResult &&
        matchesYearTerm(
          passResult.year || passResult.baseYear,
          passResult.term || passResult.baseTerm,
          latestPass.year,
          latestPass.term,
        ),
    );

    if (!hasPassCacheForTerm) {
      candidate = {
        stage: "pass",
        year: latestPass.year,
        term: latestPass.term,
        announcementId: latestPass.announcementId,
        announcementDate: latestPass.announcementDate,
        dismissKey: buildDismissKey(latestPass.year, latestPass.term, "pass"),
        targetPath: `${PATHS.DORMITORY_PASS}?yy=${encodeURIComponent(latestPass.year)}&tmGbn=${encodeURIComponent(latestPass.term)}`,
        source: "pass_notice",
      };
    } else if (passResult?.status === "PASSED") {
      const isPledgeDone = Boolean(
        dormInfo &&
          matchesYearTerm(dormYear, dormTerm, latestPass.year, latestPass.term) &&
          isPledgeConsented(dormInfo.pledge?.consentStatus),
      );
      if (!isPledgeDone) {
        candidate = {
          stage: "pledge",
          pledgeVariant: hasConfirmedUnsubmittedPledge(latestPass.year, latestPass.term)
            ? "unsubmitted"
            : "unconfirmed",
          year: latestPass.year,
          term: latestPass.term,
          announcementId: latestPass.announcementId,
          announcementDate: latestPass.announcementDate,
          dismissKey: buildDismissKey(latestPass.year, latestPass.term, "pledge"),
          targetPath: `${PATHS.DORMITORY_INFO}?tab=pledge`,
          source: "pass_notice",
        };
      }
    }
  } else if (
    dormInfo?.pledge &&
    !isPledgeConsented(dormInfo.pledge.consentStatus) &&
    residentState?.isCurrentlyResident &&
    !residentState.isExpired &&
    dormYear &&
    dormTerm
  ) {
    candidate = {
      stage: "pledge",
      pledgeVariant: "unsubmitted",
      year: dormYear,
      term: dormTerm,
      dismissKey: buildDismissKey(dormYear, dormTerm, "pledge"),
      targetPath: `${PATHS.DORMITORY_INFO}?tab=pledge`,
      source: "cached_pledge",
    };
  }

  if (candidate && dismissedKeys?.has(candidate.dismissKey)) {
    return null;
  }

  return candidate;
}
