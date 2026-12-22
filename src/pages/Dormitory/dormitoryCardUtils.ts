import i18n from "@/i18n";
import type { DormitoryInOutItem, DormitoryStudentInfo } from "@/utils/ssvParser";

export function mapDormitoryType(
  code?: string,
  translate: (key: string) => string = (k) => i18n.t(k) as string,
): string {
  if (!code) return "";
  const trimmed = code.trim();
  switch (trimmed) {
    case "01":
      return translate("dormitory:card.dormNames.1");
    case "02":
      return translate("dormitory:card.dormNames.2");
    case "03":
      return translate("dormitory:card.dormNames.2_btl");
    case "04":
      return translate("dormitory:card.dormNames.3");
    case "05":
      return translate("dormitory:card.dormNames.3_btl");
    default:
      return trimmed;
  }
}

export function mapGrade(
  val?: string,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    k,
    o,
  ) => (o ? i18n.t(k, o) : i18n.t(k)) as string,
): string {
  if (!val) return "";
  const trimmed = val.trim();
  if (trimmed.endsWith("학년")) {
    return translate("dormitory:card.gradeUnit", {
      grade: trimmed.replace(/학년$/, ""),
    });
  }
  if (/^\d+$/.test(trimmed)) {
    return translate("dormitory:card.gradeUnit", { grade: trimmed });
  }
  return trimmed;
}

export function mapInOutStatus(code?: string): string {
  if (!code) return "";
  const trimmed = code.trim();
  switch (trimmed) {
    case "01":
      return "정규입사";
    case "02":
      return "정규퇴사";
    case "03":
      return "중도퇴사";
    default:
      return trimmed;
  }
}

export function formatSemesterTerm(
  term?: string,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    k,
    o,
  ) => (o ? i18n.t(k, o) : i18n.t(k)) as string,
): string {
  if (!term) return "";
  const trimmed = term.trim();
  if (trimmed === "10" || trimmed === "1") return translate("dormitory:card.semesters.10");
  if (trimmed === "20" || trimmed === "2") return translate("dormitory:card.semesters.20");
  if (trimmed === "30" || trimmed === "3") return translate("dormitory:card.semesters.30");
  if (trimmed === "40" || trimmed === "4") return translate("dormitory:card.semesters.40");
  return trimmed.endsWith("학기")
    ? translate("dormitory:card.semesters.suffix", { term: trimmed.replace(/학기$/, "") })
    : translate("dormitory:card.semesters.suffix", { term: trimmed });
}

export function normalizeSemesterTerm(term?: string): string {
  if (!term) return "";
  const trimmed = term.trim();
  if (trimmed === "10" || trimmed === "1" || trimmed.includes("1학기")) return "10";
  if (trimmed === "20" || trimmed === "2" || trimmed.includes("2학기")) return "20";
  if (trimmed === "30" || trimmed === "3" || trimmed.includes("여름")) return "30";
  if (trimmed === "40" || trimmed === "4" || trimmed.includes("겨울")) return "40";
  return trimmed.replace(/학기/g, "");
}

export interface ResidentEvaluationResult {
  isCurrentlyResident: boolean;
  isAdmittedStatus: boolean;
  hasValidDormAssignment: boolean;
  isPastRecord: boolean;
  isExplicitlyTerminated: boolean;
  year: string;
  term: string;
  status: string;
  rawStatus: string;
  resolvedDormType: string;
  resolvedDormBuilding: string;
  studentDormNo: string;
  roomNumber: string;
  bedNumber: string;
  lastHistory: DormitoryInOutItem | null;
}

export function evaluateDormitoryResidentStatus(
  dormInfo: DormitoryStudentInfo | null,
  overrideCurrentYear?: number
): ResidentEvaluationResult {
  const profile = dormInfo?.profile;
  const rawFields = dormInfo?.rawFields;

  const inOutList = Array.isArray(dormInfo?.inOutList) ? dormInfo.inOutList : [];

  const year = profile?.year || dormInfo?.appliedYear || rawFields?.yy || inOutList[0]?.year || "";
  const term = profile?.term || dormInfo?.appliedSemester || rawFields?.tmGbn || inOutList[0]?.term || "";

  const normalizedYear = (year || "").trim();
  const normalizedCurrentTerm = normalizeSemesterTerm(term);

  const currentSemesterInOut = inOutList.find(
    (io) =>
      io.year &&
      normalizedYear &&
      io.year.trim() === normalizedYear &&
      io.term &&
      normalizedCurrentTerm &&
      normalizeSemesterTerm(io.term) === normalizedCurrentTerm
  );

  const rawStatus =
    currentSemesterInOut?.status ||
    dormInfo?.status ||
    profile?.rawFields?.dormLeavdormGbn ||
    rawFields?.dormLeavdormGbn ||
    "";
  const status = rawStatus ? mapInOutStatus(rawStatus) : "-";

  const rawDormGbn =
    profile?.dormitoryType ||
    dormInfo?.dormitoryType ||
    currentSemesterInOut?.dormitoryType ||
    rawFields?.dormGbn ||
    inOutList[0]?.dormitoryType ||
    "";
  const mappedDormName = mapDormitoryType(rawDormGbn);
  const rawDormBd =
    profile?.dormitoryBuilding ||
    dormInfo?.dormitoryBuilding ||
    rawFields?.dormBdNm ||
    rawFields?.dormBdCd ||
    rawFields?.dmtyNm ||
    rawFields?.domNm ||
    "";

  const resolvedDormType =
    mappedDormName ||
    (rawDormBd.includes("A동") || rawDormBd.includes("B동") ? "제2기숙사" : "") ||
    (rawDormBd.includes("1기숙사") || rawDormBd.includes("본관") ? "제1기숙사" : "") ||
    (rawDormBd.includes("2기숙사") ? "제2기숙사" : "") ||
    (rawDormBd.includes("3기숙사") ? "제3기숙사" : "") ||
    (rawDormBd ? rawDormBd : "") ||
    "-";
  const resolvedDormBuilding = rawDormBd || "";

  const studentDormNo =
    profile?.studentDormNo ||
    dormInfo?.studentDormNo ||
    currentSemesterInOut?.studentDormNo ||
    rawFields?.domstuNo ||
    rawFields?.domStuNo ||
    inOutList[0]?.studentDormNo ||
    "-";

  const roomNumber = dormInfo?.roomNumber || rawFields?.roomNo || rawFields?.dormRoomNo || "";
  const bedNumber = dormInfo?.bedNumber || rawFields?.bedNo || rawFields?.dormBedNo || "";

  const currentYearNum = overrideCurrentYear ?? new Date().getFullYear();
  const dataYearNum = parseInt(year, 10);
  const isPastRecord = Boolean(dataYearNum && dataYearNum < currentYearNum - 1);

  const hasValidDormAssignment = Boolean(
    resolvedDormType && resolvedDormType !== "-" &&
    studentDormNo && studentDormNo !== "-"
  );

  const isExplicitlyTerminated = Boolean(
    rawStatus === "02" ||
    rawStatus === "정규퇴사" ||
    rawStatus === "03" ||
    rawStatus === "중도퇴사" ||
    currentSemesterInOut?.status === "02" ||
    currentSemesterInOut?.status === "03"
  );

  const isAdmittedStatus =
    !isExplicitlyTerminated &&
    (rawStatus === "01" || rawStatus === "정규입사" || hasValidDormAssignment);

  const isCurrentlyResident = isAdmittedStatus && hasValidDormAssignment && !isPastRecord && !isExplicitlyTerminated;

  const lastHistory = inOutList[0] || null;

  return {
    isCurrentlyResident,
    isAdmittedStatus,
    hasValidDormAssignment,
    isPastRecord,
    isExplicitlyTerminated,
    year,
    term,
    status,
    rawStatus,
    resolvedDormType,
    resolvedDormBuilding,
    studentDormNo,
    roomNumber,
    bedNumber,
    lastHistory,
  };
}

export type NonResidentReasonType = "UNASSIGNED" | "TERMINATED" | "PAST_RECORD" | "UNKNOWN";

export interface NonResidentReasonDetail {
  type: NonResidentReasonType;
  badgeLabel: string;
  badgeStatus: "01" | "02" | "default";
  title: string;
  description: string;
  statusSummary: string;
}

export function resolveNonResidentReasonDetail(
  evaluation: ResidentEvaluationResult,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    k,
    o,
  ) => (o ? i18n.t(k, o) : i18n.t(k)) as string,
): NonResidentReasonDetail {
  const { isPastRecord, isExplicitlyTerminated, hasValidDormAssignment, lastHistory } = evaluation;

  if (isPastRecord) {
    const formattedTerm = lastHistory
      ? `${lastHistory.year ? `${translate("dormitory:card.yearSuffix", { year: lastHistory.year })} ` : ""}${formatSemesterTerm(lastHistory.term, translate)}`
      : translate("dormitory:card.nonResident.prevTerm");
    return {
      type: "PAST_RECORD",
      badgeLabel: translate("dormitory:card.nonResident.pastBadge"),
      badgeStatus: "02",
      title: translate("dormitory:card.nonResident.pastTitle"),
      description: translate("dormitory:card.nonResident.pastDesc", {
        term: formattedTerm,
      }),
      statusSummary: translate("dormitory:card.nonResident.pastSummary", {
        term: formattedTerm,
      }),
    };
  }

  if (isExplicitlyTerminated) {
    const termType =
      evaluation.rawStatus === "03"
        ? translate("dormitory:card.nonResident.midtermCheckOut")
        : translate("dormitory:card.nonResident.regularCheckOut");
    return {
      type: "TERMINATED",
      badgeLabel: termType,
      badgeStatus: "02",
      title: translate("dormitory:card.nonResident.terminatedTitle"),
      description: translate("dormitory:card.nonResident.terminatedDesc"),
      statusSummary: translate("dormitory:card.nonResident.terminatedSummary", {
        type: termType,
      }),
    };
  }

  if (!hasValidDormAssignment) {
    return {
      type: "UNASSIGNED",
      badgeLabel: translate("dormitory:card.nonResident.unassignedBadge"),
      badgeStatus: "default",
      title: translate("dormitory:card.nonResident.unassignedTitle"),
      description: translate("dormitory:card.nonResident.unassignedDesc"),
      statusSummary: translate("dormitory:card.nonResident.unassignedBadge"),
    };
  }

  return {
    type: "UNKNOWN",
    badgeLabel: translate("dormitory:card.nonResident.unknownBadge"),
    badgeStatus: "default",
    title: translate("dormitory:card.nonResident.unknownTitle"),
    description: translate("dormitory:card.nonResident.unknownDesc"),
    statusSummary: translate("dormitory:card.nonResident.unknownSummary"),
  };
}
