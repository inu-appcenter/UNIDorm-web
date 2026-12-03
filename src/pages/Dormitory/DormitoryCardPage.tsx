import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import i18n from "@/i18n";
import styled, { keyframes } from "styled-components";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";
import {
  DormitoryStudentInfo,
  DormitoryInOutItem,
  isPledgeConsented,
  parseDormitoryStudentInfo,
} from "@/utils/ssvParser";
import { secureStorage } from "@/utils/secureStorage";
import { MobileDormitoryCard } from "@/components/portal/MobileDormitoryCard";
import { MOBILE_PAGE_GUTTER } from "@/styles/unidormResponsive";
import { PATHS } from "@/constants/paths";
import { ChevronRight, RotateCw, Clock } from "lucide-react";
import PortalSyncProgressModal from "@/components/portal/PortalSyncProgressModal";
import { isDormitorySemesterExpired } from "@/utils/semesterGuard";
import PortalSyncOnboarding from "@/components/portal/PortalSyncOnboarding";
import {
  setScreenCapturePrevented,
  isPortalAgentAvailable,
  checkPortalAccountLinked,
  fetchDormitoryStudentInfoFromApp,
  resolveCurrentStudentId,
} from "@/apis/mobileAgentBridge";
import CapsuleButton from "@/components/common/CapsuleButton";
import Skeleton from "@/components/common/Skeleton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import { guardPortalAgent } from "@/utils/guard";

const STORAGE_KEY_DORMITORY_DATA = "portal_dormitory_student_info";

const MOCK_PREVIEW_DORM_INFO: DormitoryStudentInfo = {
  hasData: true,
  studentName: "김유니",
  studentId: "202301234",
  department: "컴퓨터공학부",
  departmentName: "컴퓨터공학부",
  dormitoryType: "02",
  dormitoryBuilding: "제2기숙사 B동",
  studentDormNo: "24-2-0402-A",
  roomNumber: "402",
  bedNumber: "A",
  status: "01",
  profile: {
    studentId: "202301234",
    name: "김유니",
    englishName: "KIM UNIDORM",
    gender: "남",
    nationality: "대한민국",
    department: "컴퓨터공학부",
    grade: "3학년",
    dormitoryType: "02",
    dormitoryBuilding: "제2기숙사 B동",
    studentDormNo: "24-2-0402-A",
    phoneNumber: "010-1234-5678",
    email: "unidorm@inu.ac.kr",
    zipCode: "22012",
    address: "인천광역시 연수구 아카데미로 119",
    detailedAddress: "기숙사",
    meritPoints: "3",
    demeritPoints: "0",
    nonOffsetDemeritPoints: "0",
    year: String(new Date().getFullYear()),
    term: "1학기",
    rawFields: {},
  },
  addressList: [],
  rewardList: [],
  inOutList: [
    {
      year: String(new Date().getFullYear()),
      term: "10",
      status: "01",
      dormitoryType: "02",
      studentDormNo: "24-2-0402-A",
      checkInDate: `${new Date().getFullYear()}-03-01`,
      checkOutDate: "",
      rawFields: {},
    },
  ],
  applyList: [],
  paymentList: [],
  utilityList: [],
  pledge: null,
  rawDatasets: {},
};

const MOCK_PREVIEW_PROFILE = MOCK_PREVIEW_DORM_INFO.profile!;

function toImageSrc(base64?: string): string | null {
  if (!base64 || typeof base64 !== "string") return null;
  const clean = base64.replace(/\s/g, "");
  if (!clean) return null;
  if (clean.startsWith("data:")) return clean;
  if (clean.startsWith("Qk")) return `data:image/bmp;base64,${clean}`;
  if (clean.startsWith("/9j/")) return `data:image/jpeg;base64,${clean}`;
  if (clean.startsWith("iVBOR")) return `data:image/png;base64,${clean}`;
  return `data:image/bmp;base64,${clean}`;
}

function mapDormitoryType(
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

function mapGrade(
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

function mapInOutStatus(code?: string): string {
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

function formatSemesterTerm(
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

  // 학기 정규화 (20 vs 2학기, 10 vs 1학기 등)
  const normalizedYear = (year || "").trim();
  const normalizedCurrentTerm = normalizeSemesterTerm(term);

  // 기본 사생정보의 당해 학기(year, term)와 정확히 일치하는 입퇴사 레코드 탐색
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

  // 현재 활성 사생(정규입사) 여부 3중 교차 검증
  // 1. 연도 유효성: 현재 연도 기준 2년 이상 지난 과거 학기 데이터 차단
  const currentYearNum = overrideCurrentYear ?? new Date().getFullYear();
  const dataYearNum = parseInt(year, 10);
  const isPastRecord = Boolean(dataYearNum && dataYearNum < currentYearNum - 1);

  // 2. 당해 학기 기숙사 유효 배정 정보(사생번호, 기숙사 구분) 확인
  const hasValidDormAssignment = Boolean(
    resolvedDormType && resolvedDormType !== "-" &&
    studentDormNo && studentDormNo !== "-"
  );

  // 3. 입퇴사 상태 검증: 현재 학기에 명시적으로 퇴사(02 정규퇴사, 03 중도퇴사)된 경우 즉시 차단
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

  // 최종 활성 사생 여부
  const isCurrentlyResident = isAdmittedStatus && hasValidDormAssignment && !isPastRecord && !isExplicitlyTerminated;

  // 가장 최근 과거 입퇴사 기록 (비사생 안내 카드 표시용: 정렬된 최신순 [0])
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

  // 1) 과거 학기 기록만 남아 있는 경우 (상위는 '배정 내역 없음', 세부 사유로 이전 거주 안내)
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

  // 2) 이번 학기 퇴사 처리된 경우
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

  // 3) 이번 학기 배정 정보가 아예 없는 경우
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

export default function MobileDormitoryCardPage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const modeParam = searchParams.get("mode");

  const [isForceOnboarding, setIsForceOnboarding] = useState<boolean>(() => {
    return modeParam === "issue" || modeParam === "renew";
  });

  useEffect(() => {
    if (modeParam === "issue" || modeParam === "renew") {
      setIsForceOnboarding(true);
    }
  }, [modeParam]);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [dormInfo, setDormInfo] = useState<DormitoryStudentInfo | null>(null);
  const [fallbackAcademic, setFallbackAcademic] = useState<any | null>(null);
  const [lastSyncTimeText, setLastSyncTimeText] = useState<string>("");

  const updateLastSyncTime = useCallback((timestamp?: number | string | null) => {
    try {
      let date: Date | null = null;
      if (timestamp) {
        date = typeof timestamp === "number" ? new Date(timestamp) : new Date(timestamp);
      } else {
        const stored = localStorage.getItem("portal_dormitory_last_updated");
        if (stored) {
          date = new Date(stored);
        }
      }
      if (date && !isNaN(date.getTime())) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        const d = String(date.getDate()).padStart(2, "0");
        const hh = String(date.getHours()).padStart(2, "0");
        const mm = String(date.getMinutes()).padStart(2, "0");
        setLastSyncTimeText(`${y}.${m}.${d} ${hh}:${mm}`);
      }
    } catch {
      // ignore
    }
  }, []);

  const isPreviewMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "true";

  const [previewSimulatedStatus, setPreviewSimulatedStatus] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("status");
    }
    return null;
  });

  const fetchCached = useCallback(async () => {
    setIsInitialLoading(true);
    if (isPreviewMode) {
      if (previewSimulatedStatus === "terminated") {
        setDormInfo({
          ...MOCK_PREVIEW_DORM_INFO,
          status: "02",
          inOutList: [
            {
              year: String(new Date().getFullYear()),
              term: "20",
              status: "02",
              dormitoryType: "02",
              studentDormNo: "24-2-0402-A",
              checkInDate: "",
              checkOutDate: "2026.10.15",
              rawFields: {},
            },
          ],
        });
      } else if (previewSimulatedStatus === "past_record") {
        setDormInfo({
          ...MOCK_PREVIEW_DORM_INFO,
          status: "02",
          studentDormNo: "",
          roomNumber: "",
          bedNumber: "",
          dormitoryBuilding: "",
          profile: {
            ...MOCK_PREVIEW_PROFILE,
            year: "2024",
            term: "1학기",
            studentDormNo: "",
          },
          inOutList: [
            {
              year: "2024",
              term: "10",
              status: "02",
              dormitoryType: "01",
              studentDormNo: "",
              checkInDate: "",
              checkOutDate: "2024.06.21",
              rawFields: {},
            },
          ],
        });
      } else if (previewSimulatedStatus === "unassigned" || previewSimulatedStatus === "non_resident") {
        setDormInfo({
          ...MOCK_PREVIEW_DORM_INFO,
          status: "",
          studentDormNo: "",
          roomNumber: "",
          bedNumber: "",
          dormitoryType: "",
          dormitoryBuilding: "",
          profile: {
            ...MOCK_PREVIEW_PROFILE,
            studentDormNo: "",
            dormitoryType: "",
            dormitoryBuilding: "",
          },
          inOutList: [],
        });
      } else {
        setDormInfo(MOCK_PREVIEW_DORM_INFO);
      }
      updateLastSyncTime(Date.now());
      setIsInitialLoading(false);
      return;
    }
    try {
      const cachedResult = await secureStorage.getCacheWithTtl<unknown>(STORAGE_KEY_DORMITORY_DATA);
      const cached = cachedResult?.data;
      const academicCached = await secureStorage.getItem<unknown>("portal_student_info");
      let academicParsed: any = null;
      if (academicCached) {
        try {
          academicParsed = parseDormitoryStudentInfo(academicCached);
        } catch (err) {
          void err;
        }
      }

      if (academicParsed) {
        setFallbackAcademic(academicParsed);
      }

      if (cached) {
        const restored = parseDormitoryStudentInfo(cached);
        const hasValidRf = Boolean(restored.rawFields && Object.keys(restored.rawFields).length > 0);
        const academicDept =
          academicParsed?.profile?.department ||
          academicParsed?.departmentName ||
          academicParsed?.department ||
          "";

        if ((!restored.studentName || !hasValidRf) && academicParsed) {
          const mergedProfile = {
            ...(academicParsed.profile || {}),
            ...(restored.profile || {}),
            department: restored.profile?.department || academicDept,
          };
          setDormInfo({
            ...academicParsed,
            ...restored,
            studentName: restored.studentName || academicParsed.studentName,
            studentId: restored.studentId || academicParsed.studentId,
            department: restored.department || academicDept,
            departmentName: restored.departmentName || academicDept,
            profile: mergedProfile,
            rawFields: hasValidRf ? restored.rawFields : academicParsed.rawFields,
          });
        } else {
          if (academicParsed && (!restored.profile?.department || !restored.department)) {
            const enrichedProfile = restored.profile
              ? {
                  ...restored.profile,
                  department: restored.profile.department || academicDept,
                }
              : restored.profile;
            setDormInfo({
              ...restored,
              profile: enrichedProfile,
              department: restored.department || academicDept,
              departmentName: restored.departmentName || academicDept,
            });
          } else {
            setDormInfo(restored);
          }
        }

        // 비사생 캐시인데 24시간 TTL이 만료된 경우, 오래된 비사생 화면 대신 온보딩 화면을 우선 유도
        if (cachedResult?.isExpired) {
          const evalRes = evaluateDormitoryResidentStatus(restored);
          if (!evalRes.isCurrentlyResident) {
            setIsForceOnboarding(true);
          }
        }
      } else {
        // 사생 정보 캐시가 없으면 학적 정보만으로 사생 정보를 채우지 않고 null 유지 (온보딩 유도)
        setDormInfo(null);
      }
      if (cachedResult?.savedAt) {
        updateLastSyncTime(cachedResult.savedAt);
      } else {
        updateLastSyncTime();
      }
    } catch (e) {
      console.error("사생정보 로드 실패", e);
    } finally {
      setIsInitialLoading(false);
    }
  }, [isPreviewMode, previewSimulatedStatus, updateLastSyncTime]);

  useEffect(() => {
    void fetchCached();
  }, [fetchCached]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      if (isPreviewMode) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const now = new Date();
        updateLastSyncTime(now.getTime());
        if (previewSimulatedStatus === "expired") {
          setPreviewSimulatedStatus(null);
        }
        return;
      }
      if (!isPortalAgentAvailable()) {
        setRefreshError(t("card.refreshFailed"));
        return;
      }
      const accountStatus = await checkPortalAccountLinked().catch(() => ({
        linked: false,
        studentId: undefined,
      }));
      if (!accountStatus.linked) {
        setRefreshError(t("card.refreshUnlinked"));
        return;
      }
      const studentId = accountStatus.studentId || resolveCurrentStudentId();
      const res = await fetchDormitoryStudentInfoFromApp({ stuno: studentId });
      if (res.success && res.data) {
        const nowIso = new Date().toISOString();
        await secureStorage.setCacheWithTtl(
          STORAGE_KEY_DORMITORY_DATA,
          res.data,
          24 * 60 * 60 * 1000
        );
        localStorage.setItem("portal_dormitory_last_updated", nowIso);
        updateLastSyncTime(nowIso);
        await fetchCached();
      } else {
        setRefreshError(res.errorMessage || t("card.refreshFailed"));
      }
    } catch (e) {
      console.error("사생증 정보 새로고침 실패", e);
      setRefreshError(e instanceof Error ? e.message : t("card.refreshFailed"));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchCached, isPreviewMode, isRefreshing, previewSimulatedStatus, t, updateLastSyncTime]);

  useSetHeader({
    title: t("card.pageTitle"),
  });

  // 로컬 포털 에이전트(모바일 앱 또는 PC 크롬 확장) 환경이 아니면 안내 표시
  useEffect(() => {
    if (isPreviewMode) return;
    if (!isPortalAgentAvailable()) {
      guardPortalAgent({
        onCancelNavigateBack: true,
        navigate,
      });
    }
  }, [navigate, isPreviewMode]);

  // 사생증 화면 캡처 및 녹화 방지 브릿지 연동
  // 활성 사생증 카드가 표시될 때만 FLAG_SECURE를 켜고, 비사생 안내 화면이거나 화면 이탈 시 즉시 해제
  const residentEvaluation = evaluateDormitoryResidentStatus(dormInfo);
  const {
    isCurrentlyResident,
    isPastRecord,
    isExplicitlyTerminated,
    hasValidDormAssignment,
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
  } = residentEvaluation;

  const isSemesterExpired =
    !isPreviewMode
      ? isDormitorySemesterExpired({
          dormYear: year,
          dormTerm: term,
        })
      : previewSimulatedStatus === "expired";

  const profile = dormInfo?.profile;
  const rawFields = dormInfo?.rawFields;

  const hasTrackedOutcomeRef = useRef<string | null>(null);
  const pendingSyncOutcomeRef = useRef<"issue" | "renew" | null>(null);

  useEffect(() => {
    if (isCurrentlyResident) {
      setScreenCapturePrevented(true);
    } else {
      setScreenCapturePrevented(false);
    }

    const handleRelease = () => {
      setScreenCapturePrevented(false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setScreenCapturePrevented(false);
      } else if (document.visibilityState === "visible" && isCurrentlyResident) {
        setScreenCapturePrevented(true);
      }
    };

    window.addEventListener("pagehide", handleRelease);
    window.addEventListener("beforeunload", handleRelease);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      handleRelease();
      window.removeEventListener("pagehide", handleRelease);
      window.removeEventListener("beforeunload", handleRelease);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isCurrentlyResident]);

  const studentName =
    dormInfo?.studentName ||
    profile?.name ||
    rawFields?.korNm ||
    rawFields?.nm ||
    fallbackAcademic?.studentName ||
    fallbackAcademic?.profile?.name ||
    fallbackAcademic?.rawFields?.korNm ||
    fallbackAcademic?.rawFields?.nm ||
    "-";

  const englishName =
    profile?.englishName ||
    rawFields?.engNm ||
    fallbackAcademic?.profile?.englishName ||
    fallbackAcademic?.rawFields?.engNm ||
    "";

  const studentId =
    profile?.studentId ||
    dormInfo?.studentId ||
    rawFields?.persNo ||
    rawFields?.stuno ||
    fallbackAcademic?.studentId ||
    fallbackAcademic?.profile?.studentId ||
    fallbackAcademic?.rawFields?.persNo ||
    fallbackAcademic?.rawFields?.stuno ||
    "-";

  const department =
    dormInfo?.department ||
    dormInfo?.departmentName ||
    profile?.department ||
    rawFields?.deptNm ||
    rawFields?.deptKorNm ||
    rawFields?.hgNm ||
    fallbackAcademic?.department ||
    fallbackAcademic?.departmentName ||
    fallbackAcademic?.profile?.department ||
    fallbackAcademic?.rawFields?.deptNm ||
    fallbackAcademic?.rawFields?.deptKorNm ||
    fallbackAcademic?.rawFields?.hgNm ||
    fallbackAcademic?.rawFields?.sustNm ||
    fallbackAcademic?.rawFields?.dpmjNm ||
    "-";

  const rawGrade =
    profile?.grade ||
    rawFields?.hySeqGbn ||
    fallbackAcademic?.profile?.grade ||
    fallbackAcademic?.grade ||
    fallbackAcademic?.rawFields?.hySeqGbn ||
    "";
  const grade = mapGrade(rawGrade) || "-";

  const photoSrc = toImageSrc(
    dormInfo?.photoBase64 ||
    profile?.photoBase64 ||
    rawFields?.phtFile ||
    fallbackAcademic?.photoBase64 ||
    fallbackAcademic?.profile?.photoBase64 ||
    fallbackAcademic?.rawFields?.phtFile2 ||
    fallbackAcademic?.rawFields?.phtFile1 ||
    fallbackAcademic?.rawFields?.phtFile
  );

  // 포털에서 사생 정보가 한 번이라도 동기화되어 캐시에 존재하는지 확인
  // (사생 정보가 없으면 온보딩 화면으로 유도, 동기화 후 비사생이면 비사생 차단 화면으로 정상 전환)
  const hasValidData = Boolean(
    dormInfo &&
    (
      dormInfo.hasData ||
      dormInfo.studentId ||
      dormInfo.studentName ||
      dormInfo.profile?.studentId ||
      dormInfo.profile?.name ||
      (dormInfo.rawFields && Object.keys(dormInfo.rawFields).length > 0)
    )
  );

  // 발급 화면(PortalSyncOnboarding) 표출 조건:
  // 1. 포털 캐시 데이터가 아예 없는 경우 (!hasValidData)
  // 2. 홈 발급 유도 모달 등에서 발급/갱신을 시도하러 들어왔거나(isForceOnboarding),
  //    현재 활성 사생이 아니거나 학기가 만료된 경우
  const shouldShowOnboarding =
    !hasValidData ||
    (isForceOnboarding && (!isCurrentlyResident || isSemesterExpired));

  // 1. 페이지 진입 트래킹은 공통 라우터(ScrollToTop)에서 1회 기록하므로 중복 호출하지 않음

  // 2. 발급 상태 결과 트래킹 (온보딩 노출 / 비사생 차단 / 발급 성공)
  useEffect(() => {
    if (isInitialLoading) return;

    // 온보딩(발급) 화면이 표시 중인 경우에는 비사생 차단 이벤트를 전송하지 않음 (트래킹 누수 방지)
    if (shouldShowOnboarding) {
      if (hasTrackedOutcomeRef.current !== "onboarding") {
        hasTrackedOutcomeRef.current = "onboarding";
        mixpanelTrack.dormitoryCardOnboardingViewed();
      }
      return;
    }

    if (!hasValidData) {
      if (hasTrackedOutcomeRef.current !== "onboarding") {
        hasTrackedOutcomeRef.current = "onboarding";
        mixpanelTrack.dormitoryCardOnboardingViewed();
      }
      return;
    }

    if (!isCurrentlyResident) {
      localStorage.setItem("unidorm_dorm_card_issue_status", "FAILED");
      if (hasTrackedOutcomeRef.current !== "non_resident") {
        hasTrackedOutcomeRef.current = "non_resident";
        const reason = isPastRecord
          ? "과거학기"
          : isExplicitlyTerminated
          ? "퇴사"
          : !hasValidDormAssignment
          ? "미배정"
          : "기타";
        const cacheStatus = dormInfo
          ? "DORM_CACHED"
          : fallbackAcademic
          ? "ACADEMIC_ONLY"
          : "NO_CACHE";
        mixpanelTrack.dormitoryCardNonResidentBlocked({
          reason,
          debug_dormGbn: rawFields?.dormGbn || profile?.dormitoryType || "",
          debug_dormBdNm: rawFields?.dormBdNm || profile?.dormitoryBuilding || "",
          debug_hasDomstuNo: Boolean(studentDormNo && studentDormNo !== "-"),
          debug_rawStatus: rawStatus,
          debug_year: year,
          debug_term: term,
          debug_mainRowsCount: dormInfo?.rawDatasets?.["DS_DMTY209"]?.length ?? 0,
          debug_inOutCount: Array.isArray(dormInfo?.inOutList) ? dormInfo.inOutList.length : 0,
          debug_cacheStatus: cacheStatus,
        });
      }
      return;
    }

    if (isCurrentlyResident) {
      localStorage.setItem("unidorm_dorm_card_issue_status", "SUCCESS");
      if (hasTrackedOutcomeRef.current !== "success") {
        hasTrackedOutcomeRef.current = "success";
        const pendingOutcome = pendingSyncOutcomeRef.current;
        if (pendingOutcome === "issue") {
          pendingSyncOutcomeRef.current = null;
          localStorage.setItem("unidorm_dorm_card_issued_once", "true");
          mixpanelTrack.dormitoryCardIssueSuccess({
            dormitoryType: resolvedDormType,
            year,
            term,
          });
        } else if (pendingOutcome === "renew") {
          pendingSyncOutcomeRef.current = null;
          localStorage.setItem("unidorm_dorm_card_issued_once", "true");
          mixpanelTrack.dormitoryCardRenewSuccess({
            dormitoryType: resolvedDormType,
            year,
            term,
          });
        }
      }
    }
  }, [
    isInitialLoading,
    hasValidData,
    shouldShowOnboarding,
    isCurrentlyResident,
    isPastRecord,
    isExplicitlyTerminated,
    hasValidDormAssignment,
    resolvedDormType,
    year,
    term,
  ]);

  if (isInitialLoading) {
    return (
      <PageContainer as="main">
        <CardWrapper as="section" data-mp-mask="true">
          <Skeleton
            width="100%"
            height="100%"
            style={{
              maxWidth: 360,
              maxHeight: 560,
              borderRadius: 24,
              minHeight: 460,
            }}
          />
        </CardWrapper>
      </PageContainer>
    );
  }

  if (!isInitialLoading && shouldShowOnboarding) {
    return (
      <PageContainer as="main">
        <PortalSyncOnboarding
          onSuccess={async () => {
            const isRenewal =
              modeParam === "renew" ||
              localStorage.getItem("unidorm_dorm_card_issued_once") === "true";
            pendingSyncOutcomeRef.current = isRenewal ? "renew" : "issue";
            hasTrackedOutcomeRef.current = null;
            setIsForceOnboarding(false);
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.delete("mode");
                return next;
              },
              { replace: true }
            );
            await fetchCached();
          }}
        />
      </PageContainer>
    );
  }

  // 학기가 만료된 경우 만료 안내 화면 표출
  if (!isInitialLoading && hasValidData && isSemesterExpired) {
    const translateDorm = (k: string, o?: Record<string, unknown>) =>
      (o ? t(k.replace(/^dormitory:/, ""), o) : t(k.replace(/^dormitory:/, ""))) as string;
    return (
      <PageContainer as="main" $isScrollable>
        <NonResidentWrapper>
          <NonResidentCard as="section">
            <NonResidentTitle>{t("card.expiredTitle")}</NonResidentTitle>
            <NonResidentDesc>{t("card.expiredDesc")}</NonResidentDesc>

            <HistorySummaryBox>
              <HistorySummaryHeader>
                <HistorySummaryTitle>{t("card.expiredBoxTitle")}</HistorySummaryTitle>
                <HistoryStatusBadge $status="02">{t("card.expiredBadge")}</HistoryStatusBadge>
              </HistorySummaryHeader>
              <HistorySummaryDetail>
                <HistoryItem>
                  <span className="label">{t("card.issuedTermLabel")}</span>
                  <span className="value">
                    {year ? `${t("card.yearSuffix", { year })} ` : ""}
                    {formatSemesterTerm(term, translateDorm) || "-"}
                  </span>
                </HistoryItem>
                {resolvedDormType && resolvedDormType !== "-" && (
                  <HistoryItem>
                    <span className="label">{t("card.dormitory")}</span>
                    <DormitoryBadge
                      dormType={resolvedDormType}
                      variant="subtle"
                      size="sm"
                    />
                  </HistoryItem>
                )}
                {roomNumber && (
                  <HistoryItem>
                    <span className="label">{t("card.roomLabel")}</span>
                    <span className="value">
                      {t("card.roomUnit", { room: roomNumber.replace(/호$/, "") })}{" "}
                      {bedNumber ? `(${bedNumber})` : ""}
                    </span>
                  </HistoryItem>
                )}
              </HistorySummaryDetail>
            </HistorySummaryBox>

            {refreshError && (
              <RefreshErrorBar role="alert">{refreshError}</RefreshErrorBar>
            )}

            <ButtonGroupColumn>
              <CapsuleButton
                variant="primary"
                fullWidth
                onClick={() => {
                  mixpanelTrack.dormitoryCardEntryClicked("만료사생증_갱신하기");
                  setIsForceOnboarding(true);
                }}
              >
                {t("card.renewBtn")}
              </CapsuleButton>

              <CapsuleButton
                variant="secondary"
                fullWidth
                disabled={isRefreshing}
                onClick={handleRefresh}
              >
                <RefreshIconWrapper $isSpinning={isRefreshing}>
                  <RotateCw size={16} />
                </RefreshIconWrapper>
                <span>{isRefreshing ? t("card.syncingBtn") : t("card.refreshButton")}</span>
              </CapsuleButton>

              <CapsuleButton
                variant="secondary"
                fullWidth
                onClick={() => {
                  mixpanelTrack.dormitoryCardNonResidentHomeClicked();
                  navigate(PATHS.HOME);
                }}
              >
                {t("card.homeBtn")}
              </CapsuleButton>
            </ButtonGroupColumn>
          </NonResidentCard>

          <FootnoteNotice>{t("card.expiredFootnote")}</FootnoteNotice>
        </NonResidentWrapper>
        <PortalSyncProgressModal isOpen={isRefreshing} />
      </PageContainer>
    );
  }

  // 현재 기숙사생이 아니거나 과거 퇴사자 데이터인 경우 안내 화면 표출
  if (!isInitialLoading && !isCurrentlyResident) {
    const translateDorm = (k: string, o?: Record<string, unknown>) =>
      (o ? t(k.replace(/^dormitory:/, ""), o) : t(k.replace(/^dormitory:/, ""))) as string;
    const reasonDetail = resolveNonResidentReasonDetail(residentEvaluation, translateDorm);

    return (
      <PageContainer as="main" $isScrollable>
        <NonResidentWrapper>
          <NonResidentCard as="section">
            <NonResidentTitle>{reasonDetail.title}</NonResidentTitle>
            <NonResidentDesc>{reasonDetail.description}</NonResidentDesc>

            <HistorySummaryBox>
              <HistorySummaryHeader>
                <HistorySummaryTitle>{t("card.portalCheckedTitle")}</HistorySummaryTitle>
                <HistoryStatusBadge $status={reasonDetail.badgeStatus}>
                  {reasonDetail.badgeLabel}
                </HistoryStatusBadge>
              </HistorySummaryHeader>
              <HistorySummaryDetail>
                <HistoryItem>
                  <span className="label">{t("card.reasonLabel")}</span>
                  <span className="value">{reasonDetail.statusSummary}</span>
                </HistoryItem>
                {lastHistory?.year && (
                  <HistoryItem>
                    <span className="label">{t("card.recentTermLabel")}</span>
                    <span className="value">
                      {t("card.yearSuffix", { year: lastHistory.year })}{" "}
                      {formatSemesterTerm(lastHistory.term, translateDorm)}
                    </span>
                  </HistoryItem>
                )}
                {lastHistory?.dormitoryType && (
                  <HistoryItem>
                    <span className="label">{t("card.dormitory")}</span>
                    <DormitoryBadge
                      dormType={mapDormitoryType(lastHistory.dormitoryType)}
                      variant="subtle"
                      size="sm"
                    />
                  </HistoryItem>
                )}
                {lastHistory?.checkOutDate && (
                  <HistoryItem>
                    <span className="label">{t("card.checkOutDateLabel")}</span>
                    <span className="value">{lastHistory.checkOutDate}</span>
                  </HistoryItem>
                )}
              </HistorySummaryDetail>
            </HistorySummaryBox>

            <ActionGuideBox>
              <GuideStep>
                <StepBadge>1</StepBadge>
                <StepText>{t("card.guideStep1")}</StepText>
              </GuideStep>
              <GuideStep>
                <StepBadge>2</StepBadge>
                <StepText>
                  {t("card.guideStep2Prefix")}
                  <InquiryLink
                    href="https://forms.gle/PGkiDutmmT8gzddF7"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("card.guideStep2Link")}
                  </InquiryLink>
                  {t("card.guideStep2Suffix")}
                </StepText>
              </GuideStep>
            </ActionGuideBox>

            {refreshError && (
              <RefreshErrorBar role="alert">{refreshError}</RefreshErrorBar>
            )}

            <ButtonGroupColumn>
              <CapsuleButton
                variant="primary"
                fullWidth
                onClick={() => {
                  mixpanelTrack.dormitoryCardEntryClicked("비사생_다시발급하기");
                  setIsForceOnboarding(true);
                }}
              >
                {t("card.reissueBtn")}
              </CapsuleButton>

              <CapsuleButton
                variant="secondary"
                fullWidth
                disabled={isRefreshing}
                onClick={handleRefresh}
              >
                <RefreshIconWrapper $isSpinning={isRefreshing}>
                  <RotateCw size={16} />
                </RefreshIconWrapper>
                <span>{isRefreshing ? t("card.syncingBtn") : t("card.refreshButton")}</span>
              </CapsuleButton>

              <CapsuleButton
                variant="secondary"
                fullWidth
                onClick={() => {
                  mixpanelTrack.dormitoryCardNonResidentHomeClicked();
                  navigate(PATHS.HOME);
                }}
              >
                {t("card.homeBtn")}
              </CapsuleButton>
            </ButtonGroupColumn>
          </NonResidentCard>

          <FootnoteNotice>{t("card.nonResidentFootnote")}</FootnoteNotice>
        </NonResidentWrapper>
        <PortalSyncProgressModal isOpen={isRefreshing} />
      </PageContainer>
    );
  }

  return (
    <PageContainer as="main">
      <CardWrapper as="section" data-mp-mask="true">
        {isPreviewMode && (
          <PreviewBadge>{t("card.previewBadge")}</PreviewBadge>
        )}
        <MobileDormitoryCard
          fullscreen
          studentName={studentName}
          englishName={englishName}
          studentId={studentId}
          department={department}
          grade={mapGrade(grade, (k, o) => (o ? t(k.replace(/^dormitory:/, ""), o) : t(k.replace(/^dormitory:/, ""))) as string)}
          photoSrc={photoSrc}
          dormitoryType={resolvedDormType}
          dormitoryBuilding={resolvedDormBuilding}
          studentDormNo={studentDormNo}
          roomNumber={roomNumber}
          bedNumber={bedNumber}
          year={year}
          term={term}
          status={status}
        />
        <SyncInfoBar>
          <SyncTimeWrapper>
            <Clock size={12} color="var(--text-tertiary)" />
            <span>
              {t("card.lastSyncPrefix", {
                time: lastSyncTimeText || t("card.checkingSync"),
              })}
            </span>
          </SyncTimeWrapper>
          <SyncInlineButton
            type="button"
            disabled={isRefreshing}
            onClick={handleRefresh}
            aria-label={t("card.refreshAriaLabel")}
          >
            <RotateCw size={12} className={isRefreshing ? "spin-icon" : ""} />
            <span>{isRefreshing ? t("card.syncingShort") : t("card.refreshButton")}</span>
          </SyncInlineButton>
        </SyncInfoBar>
      </CardWrapper>

      <PortalSyncProgressModal isOpen={isRefreshing} />

      {refreshError && (
        <RefreshErrorBar role="alert">{refreshError}</RefreshErrorBar>
      )}

      {isCurrentlyResident &&
        dormInfo?.pledge &&
        !isPledgeConsented(dormInfo.pledge.consentStatus) && (
          <PledgeNoticeBar>
            <PledgeNoticeText>{t("card.pledgeNotice")}</PledgeNoticeText>
            <PledgeActionButton
              type="button"
              onClick={() => navigate(`${PATHS.DORMITORY_INFO}?tab=pledge`)}
            >
              {t("card.pledgeSubmitShort")}
            </PledgeActionButton>
          </PledgeNoticeBar>
        )}

      <BottomButtonWrapper>
        <DormitoryInfoButton
          type="button"
          onClick={() => {
            mixpanelTrack.dormitoryCardInfoButtonClicked("사생증화면");
            navigate(PATHS.DORMITORY_INFO);
          }}
        >
          <span>{t("card.viewStudentInfoBtn")}</span>
          <ChevronRight size={18} color="var(--interactive-primary)" />
        </DormitoryInfoButton>
      </BottomButtonWrapper>
    </PageContainer>
  );
}

const spinKeyframes = keyframes`
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
`;

const RefreshErrorBar = styled.div`
  width: 100%;
  max-width: 400px;
  margin: 10px auto 0;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--bg-error);
  border: 1px solid var(--border-error-subtle);
  color: var(--text-error);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.45;
  word-break: keep-all;
  box-sizing: border-box;
`;

const PledgeNoticeBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  max-width: 400px;
  margin: 10px auto 0;
  padding: 10px 14px;
  background: var(--bg-warn);
  border: 1px solid var(--border-warn);
  border-radius: 14px;
  box-sizing: border-box;
`;

const PledgeNoticeText = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: var(--yellow-700);
  word-break: keep-all;
`;

const PledgeActionButton = styled.button`
  flex-shrink: 0;
  min-height: 34px;
  padding: 6px 12px;
  border: none;
  border-radius: 999px;
  background: var(--interactive-primary);
  color: var(--text-inverse);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
`;

const SyncInfoBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  max-width: 400px;
  margin-top: 10px;
  padding: 6px 10px 6px 14px;
  background: var(--bg-muted);
  border-radius: 14px;
  box-sizing: border-box;
`;

const SyncTimeWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
`;

const SyncInlineButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  border: 1px solid var(--border-default);
  background: var(--bg-base);
  color: var(--text-brand);
  font-size: 12px;
  font-weight: 700;
  padding: 6px 12px;
  border-radius: 10px;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  transition:
    background-color 0.15s ease,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--bg-subtle);
  }

  &:active {
    transform: scale(0.96);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .spin-icon {
    animation: ${spinKeyframes} 0.8s linear infinite;
  }
`;

const PreviewBadge = styled.div`
  background: var(--bg-muted);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 12px;
  margin-bottom: 8px;
  text-align: center;
  align-self: center;
`;

const PageContainer = styled.div<{ $isScrollable?: boolean }>`
  width: 100%;
  max-width: 440px;
  flex: 1;
  min-height: calc(100dvh - 70px - var(--safe-area-top, 0px));
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  padding: 8px ${MOBILE_PAGE_GUTTER} calc(16px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;

  @media (min-width: 768px) {
    min-height: 600px;
    padding: 20px 0 calc(20px + var(--safe-area-bottom, 0px));
  }
`;

const CardWrapper = styled.section`
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 0;
`;

const BottomButtonWrapper = styled.div`
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
  padding-top: 10px;
  flex-shrink: 0;
`;

const DormitoryInfoButton = styled.button`
  width: 100%;
  height: 52px;
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease, transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background: var(--bg-subtle);
  }

  &:active {
    transform: scale(0.99);
    background: var(--bg-muted);
  }
`;

const NonResidentWrapper = styled.div`
  width: 100%;
  max-width: 400px;
  margin: auto auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px 0 24px;
  box-sizing: border-box;
`;

const NonResidentCard = styled.div`
  width: 100%;
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-xl);
  padding: 32px 24px 28px;
  box-sizing: border-box;
  text-align: center;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);
`;



const NonResidentTitle = styled.h2`
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary, #191f28);
  margin: 0 0 8px;
  line-height: 1.4;
  letter-spacing: -0.3px;
`;

const NonResidentDesc = styled.p`
  font-size: 15px;
  font-weight: 400;
  color: var(--text-secondary, #4e5968);
  margin: 0 0 24px;
  line-height: 1.5;
  word-break: keep-all;
`;

const HistorySummaryBox = styled.div`
  background: var(--bg-muted, #f2f4f6);
  border-radius: 16px;
  padding: 16px 18px;
  margin-bottom: 24px;
  text-align: left;
`;

const HistorySummaryHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const HistorySummaryTitle = styled.span`
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary, #4e5968);
`;

const HistoryStatusBadge = styled.span<{ $status?: string }>`
  font-size: 12px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 6px;
  background-color: ${(props) =>
    props.$status === "01"
      ? "var(--bg-brand)"
      : props.$status === "02"
      ? "var(--bg-error)"
      : "var(--bg-muted)"};
  color: ${(props) =>
    props.$status === "01"
      ? "var(--text-brand)"
      : props.$status === "02"
      ? "var(--text-error)"
      : "var(--text-secondary)"};
`;

const ActionGuideBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: 16px;
  padding: 16px 18px;
  margin-bottom: 24px;
  text-align: left;
`;

const GuideStep = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
`;

const StepBadge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-brand);
  color: var(--text-brand);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  margin-top: 1px;
`;

const StepText = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
  word-break: keep-all;
`;

const InquiryLink = styled.a`
  color: var(--text-brand);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;

  &:hover {
    filter: brightness(0.9);
  }
`;

const HistorySummaryDetail = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const HistoryItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;

  .label {
    color: var(--text-tertiary, #8b95a1);
  }

  .value {
    color: var(--text-primary, #191f28);
    font-weight: 600;
  }
`;

const ButtonGroupColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
`;

const FootnoteNotice = styled.p`
  font-size: 13px;
  color: var(--text-tertiary, #8b95a1);
  margin: 16px 0 0;
  text-align: center;
  line-height: 1.5;
  word-break: keep-all;
`;

const spinAnimation = keyframes`
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
`;

const RefreshIconWrapper = styled.span<{ $isSpinning?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 6px;

  svg {
    animation: ${(props) => (props.$isSpinning ? spinAnimation : "none")} 1s linear infinite;
  }
`;

