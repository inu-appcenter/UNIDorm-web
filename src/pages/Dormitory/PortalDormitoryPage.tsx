import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useCountUp } from "@/hooks/useCountUp";
import TitleContentArea from "@/components/common/TitleContentArea";
import EmptyState from "@/components/common/EmptyState";
import CapsuleButton from "@/components/common/CapsuleButton";
import { PATHS } from "@/constants/paths";
import { mixpanelTrack } from "@/utils/mixpanel";
import {
  checkPortalAccountLinked,
  fetchAcademicInfoFromApp,
  fetchDormitoryStudentInfoFromApp,
  fetchDormitoryTabSpecificFromApp,
  submitDormitoryPledgeFromApp,
  resolveCurrentStudentId,
  isMobileAppEnvironment,
  isExtensionAgentEnvironment,
  isPortalAgentAvailable,
} from "@/apis/mobileAgentBridge";
import { guardPortalAgent } from "@/utils/guard";
import {
  DormitoryStudentInfo,
  DormitoryAddressItem,
  DormitoryRewardItem,
  DormitoryInOutItem,
  DormitoryApplyItem,
  DormitoryPaymentItem,
  DormitoryUtilityItem,
  parseDormitoryStudentInfo,
} from "@/utils/ssvParser";
import { PortalAccountModal } from "@/components/portal/PortalAccountModal";
import PortalSyncProgressModal from "@/components/portal/PortalSyncProgressModal";
import DormitoryPledgePanel from "@/components/portal/DormitoryPledgePanel";
import { parseDormRoomAndBed } from "@/components/portal/MobileDormitoryCard";
import { formatKoreanDateTime } from "@/utils/portalDateUtils";
import { secureStorage } from "@/utils/secureStorage";
import { typography } from "@/styles/unidormTypography";
import { MOBILE_PAGE_GUTTER, DESKTOP_MEDIA } from "@/styles/unidormResponsive";
import {
  Clock,
  Smartphone,
  MapPin,
  Award,
  LogIn,
  ClipboardList,
  CreditCard,
  Zap,
  FileCheck,
  User,
  Database,
  RefreshCw,
  Inbox,
  GraduationCap,
  Terminal,
  Copy,
  Check,
  AlertTriangle,
} from "lucide-react";

const STORAGE_KEY_DORMITORY_DATA = "portal_dormitory_student_info";
const STORAGE_KEY_DORMITORY_UPDATED = "portal_dormitory_last_updated";

type ActiveTab = "address" | "reward" | "inout" | "apply" | "payment" | "utility" | "pledge" | "academic";

/**
 * Base64 이미지를 안전한 Data URL로 변환
 */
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

/**
 * 생활원 기숙사 구분 코드 매핑
 */
function mapDormitoryType(code?: string): string {
  if (!code) return "";
  const trimmed = code.trim();
  switch (trimmed) {
    case "01":
      return "제1기숙사";
    case "02":
      return "제2기숙사";
    case "03":
      return "제2기숙사(BTL)";
    case "04":
      return "제3기숙사";
    case "05":
      return "제3기숙사(BTL)";
    default:
      return trimmed;
  }
}

/**
 * 학년 구분 매핑
 */
function mapGrade(val?: string): string {
  if (!val) return "";
  const trimmed = val.trim();
  if (trimmed.endsWith("학년")) return trimmed;
  if (/^\d+$/.test(trimmed)) return `${trimmed}학년`;
  return `${trimmed}학년`;
}

/**
 * 성별 코드 매핑
 */
function mapGender(code?: string): string {
  if (!code) return "";
  const trimmed = code.trim().toUpperCase();
  if (trimmed === "M") return "남성";
  if (trimmed === "F") return "여성";
  return trimmed;
}

/**
 * 국적 코드 매핑
 */
function mapNationality(code?: string): string {
  if (!code) return "";
  const trimmed = code.trim().toUpperCase();
  if (trimmed === "KR") return "대한민국";
  return trimmed;
}

/**
 * 학기 코드 매핑
 */
function mapSemester(term?: string): string {
  if (!term) return "";
  const trimmed = term.trim();
  switch (trimmed) {
    case "10":
      return "1";
    case "20":
      return "2";
    case "30":
      return "여름";
    case "40":
      return "겨울";
    default:
      return trimmed.replace(/학기$/, "");
  }
}

/**
 * 상벌점 구분 매핑
 */
function mapRewardType(code?: string, score?: string): string {
  const trimmed = code?.trim();
  if (trimmed === "01") return "상점";
  if (trimmed === "02") return "벌점";
  if (trimmed?.includes("벌점")) return "벌점";
  if (trimmed?.includes("상점")) return "상점";
  const num = Number(score);
  if (!isNaN(num) && score !== undefined && score !== "") {
    return num < 0 ? "벌점" : "상점";
  }
  return trimmed || "상벌점";
}

/**
 * 입퇴사 상태 코드 매핑
 */
function mapInOutStatus(code?: string): string {
  if (!code) return "-";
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

/**
 * 기숙사 신청구분 매핑
 */
function mapApplyType(code?: string): string {
  if (!code) return "-";
  const trimmed = code.trim();
  switch (trimmed) {
    case "01":
      return "정규선발";
    case "02":
      return "추가선발";
    case "03":
      return "방학/계절학기";
    case "04":
      return "잔류신청";
    default:
      return trimmed;
  }
}

/**
 * 선발 결과 매핑
 */
function mapPassStatus(code?: string): string {
  if (!code) return "";
  const trimmed = code.trim();
  switch (trimmed) {
    case "01":
      return "접수완료";
    case "02":
      return "1차합격";
    case "03":
      return "불합격";
    case "04":
      return "예비후보";
    case "05":
      return "최종합격";
    case "06":
      return "입사포기";
    default:
      return trimmed;
  }
}

/**
 * 수납 구분 매핑
 */
function mapPaymentType(code?: string): string {
  if (!code) return "-";
  const trimmed = code.trim();
  switch (trimmed) {
    case "1":
    case "01":
      return "등록";
    case "2":
    case "02":
      return "환불";
    default:
      return trimmed;
  }
}

/**
 * 공공요금 납부상태 매핑
 */
function mapPaymentStatus(status?: string): string {
  if (!status) return "-";
  const trimmed = status.trim();
  if (trimmed === "1" || trimmed === "Y" || trimmed === "납부") return "납부완료";
  if (trimmed === "0" || trimmed === "N" || trimmed === "미납") return "미납";
  return trimmed;
}

/**
 * 원시 날짜를 'YYYY.MM.DD' 형식으로 정돈
 */
function formatPortalDate(raw?: string | null): string {
  if (!raw) return "-";
  const str = String(raw).trim();
  if (!str || str === "-") return "-";
  const digits = str.replace(/\D/g, "");
  if (digits.length >= 8) {
    const y = digits.substring(0, 4);
    const m = digits.substring(4, 6);
    const d = digits.substring(6, 8);
    return `${y}.${m}.${d}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.substring(0, 10).replace(/-/g, ".");
  }
  return str;
}

/**
 * 일시 값을 'YYYY.MM.DD HH:mm' 형식으로 정돈
 */
function formatPortalTimestamp(raw?: string | null): string {
  if (!raw) return "-";
  const str = String(raw).trim();
  if (!str || str === "-") return "-";
  const digits = str.replace(/\D/g, "");
  if (digits.length >= 12) {
    const y = digits.substring(0, 4);
    const m = digits.substring(4, 6);
    const d = digits.substring(6, 8);
    const hh = digits.substring(8, 10);
    const mm = digits.substring(10, 12);
    if (hh === "00" && mm === "00") {
      return `${y}.${m}.${d}`;
    }
    return `${y}.${m}.${d} ${hh}:${mm}`;
  }
  return formatPortalDate(str);
}

/**
 * 사용월을 'YYYY년 M월' 형식으로 정돈
 */
function formatPortalMonth(raw?: string | null): string {
  if (!raw) return "-";
  const str = String(raw).trim();
  if (!str || str === "-") return "-";
  const digits = str.replace(/\D/g, "");
  if (digits.length === 6) {
    return `${digits.substring(0, 4)}년 ${parseInt(digits.substring(4, 6), 10)}월`;
  }
  if (str.includes("-")) {
    const parts = str.split("-");
    if (parts.length === 2) {
      return `${parts[0]}년 ${parseInt(parts[1], 10)}월`;
    }
  }
  return str;
}

interface FallbackAcademicData extends Partial<DormitoryStudentInfo> {
  name?: string;
  korNm?: string;
  englishName?: string;
  stuno?: string;
  gender?: string;
  nationality?: string;
  department?: string;
  grade?: string;
  phoneNumber?: string;
  email?: string;
  profNm?: string;
  mrksAvg?: string;
  cptnTmNm?: string;
  entrDt?: string;
  schregStGbn?: string;
  grdtExpcYn?: string;
  rrn?: string;
  photoBase64?: string;
  profile?: DormitoryStudentInfo["profile"];
  rawFields?: Record<string, string>;
  studentName?: string;
}

// 디버그 패널(진단 로그 및 원시 데이터) 임시 렌더링 제어
const SHOW_DEBUG_PANEL = false;

export default function PortalDormitoryPage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useSetHeader({
    title: t("portalInfo.pageTitle"),
  });

  const initialTabParam = searchParams.get("tab") as ActiveTab | null;
  const validTabs: ActiveTab[] = [
    "address",
    "reward",
    "inout",
    "apply",
    "payment",
    "utility",
    "pledge",
    "academic",
  ];
  const resolvedInitialTab: ActiveTab =
    initialTabParam && validTabs.includes(initialTabParam) ? initialTabParam : "address";

  const [dormInfo, setDormInfo] = useState<DormitoryStudentInfo | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [isPortalAccountModalOpen, setIsPortalAccountModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedInitialTab);
  const [showRawFields, setShowRawFields] = useState(false);
  const [isSubmittingPledge, setIsSubmittingPledge] = useState(false);
  const [pledgeSubmitError, setPledgeSubmitError] = useState<string | null>(null);
  const [pledgeSubmitSuccess, setPledgeSubmitSuccess] = useState<string | null>(null);

  // 진행 진단 로그 상태
  const [logs, setLogs] = useState<Array<{
    id: string;
    timestamp: string;
    stage: string;
    level: "info" | "success" | "warn" | "error";
    message: string;
    detail?: string;
    elapsedMs?: number;
  }>>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [isCopiedLogs, setIsCopiedLogs] = useState(false);
  const startTimeRef = useRef<number>(0);

  const addLog = useCallback(
    (
      stage: string,
      message: string,
      level: "info" | "success" | "warn" | "error" = "info",
      detail?: string
    ) => {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}.${String(
        now.getMilliseconds()
      ).padStart(3, "0")}`;
      const elapsedMs = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
      setLogs((prev) => [
        ...prev,
        {
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: timeStr,
          stage,
          level,
          message,
          detail,
          elapsedMs,
        },
      ]);
    },
    []
  );

  const handleCopyLogs = useCallback(() => {
    if (logs.length === 0) return;
    const header =
      `[포털 기숙사 조회 진단 로그]\n` +
      `- 생성시각: ${new Date().toLocaleString()}\n` +
      `- 접속환경: ${isMobileAppEnvironment() ? "모바일 앱 (ReactNativeWebView)" : isExtensionAgentEnvironment() ? "PC Chrome 확장 (UNIDorm Extension)" : "일반 웹 브라우저"}\n` +
      `- 기록수: ${logs.length}건\n` +
      `--------------------------------------------------\n`;
    const body = logs
      .map((l) => {
        let line = `[${l.timestamp}] [${l.stage}] [${l.level.toUpperCase()}] ${l.message} (+${l.elapsedMs}ms)`;
        if (l.detail) line += `\n  - 상세: ${l.detail}`;
        return line;
      })
      .join("\n");
    const footer = `\n--------------------------------------------------`;
    const fullText = header + body + footer;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(fullText)
        .then(() => {
          setIsCopiedLogs(true);
          setTimeout(() => setIsCopiedLogs(false), 2000);
        })
        .catch(() => {
          prompt("아래 진단 로그를 복사하세요:", fullText);
        });
    } else {
      prompt("아래 진단 로그를 복사하세요:", fullText);
    }
  }, [logs]);

  const [fallbackAcademic, setFallbackAcademic] = useState<FallbackAcademicData | null>(null);

  useEffect(() => {
    let isMounted = true;
    const restoreDormData = async () => {
      try {
        const cachedResult = await secureStorage.getCacheWithTtl(STORAGE_KEY_DORMITORY_DATA);
        const cached = cachedResult?.data;
        const cachedTime = localStorage.getItem(STORAGE_KEY_DORMITORY_UPDATED);
        const academicCached = await secureStorage.getItem("portal_student_info");
        let academicParsed: FallbackAcademicData | null = null;
        if (academicCached) {
          try {
            academicParsed = parseDormitoryStudentInfo(academicCached) as FallbackAcademicData;
          } catch (err) {
            void err;
          }
        }

        if (!isMounted) return;
        if (academicParsed) {
          setFallbackAcademic(academicParsed);
        }
        if (cached) {
          const restored = parseDormitoryStudentInfo(cached);
          const hasValidRf = restored.rawFields && Object.keys(restored.rawFields).length > 0;
          if ((!restored.studentName || !hasValidRf) && academicParsed) {
            setDormInfo({
              ...academicParsed,
              ...restored,
              studentName: restored.studentName || academicParsed.studentName,
              studentId: restored.studentId || academicParsed.studentId,
              profile: restored.profile || academicParsed.profile,
              rawFields: hasValidRf ? restored.rawFields : academicParsed.rawFields,
            } as DormitoryStudentInfo);
          } else {
            setDormInfo(restored);
          }
          if (cachedTime) {
            setLastUpdated(cachedTime);
          }
        } else if (academicParsed) {
          setDormInfo(academicParsed as DormitoryStudentInfo);
        }
      } catch (e) {
        console.warn("Dormitory cache load error:", e);
      }
    };

    void restoreDormData();
    return () => {
      isMounted = false;
    };
  }, []);

  const loadDormitoryInfo = useCallback(async () => {
    startTimeRef.current = Date.now();
    setLogs([]);
    addLog("INIT", "사생정보 조회 프로세스 시작", "info");

    if (!guardPortalAgent({ navigate })) {
      addLog("ENV_CHECK", "최신 모바일 앱 환경이 아닙니다. (웹 또는 구버전 앱 감지)", "warn");
      return;
    }
    addLog("ENV_CHECK", "모바일 앱 브릿지 환경 확인 완료 (ReactNativeWebView)", "info");

    try {
      setIsLoading(true);
      setLoadingMessage("사생 정보와 탭 데이터를 조회하고 있습니다...");

      addLog("AUTH_CHECK", "기기 보안 저장소 내 포털 계정 등록 여부 확인 중...", "info");
      const accountStatus = await checkPortalAccountLinked();
      if (!accountStatus.linked) {
        addLog("AUTH_CHECK", "포털 계정이 등록되지 않았습니다. 계정 입력창 호출", "warn");
        setIsPortalAccountModalOpen(true);
        setIsLoading(false);
        return;
      }
      addLog("AUTH_CHECK", "포털 계정 연동 확인 완료", "success");

      let myStudentId = accountStatus.studentId || resolveCurrentStudentId();
      if (!myStudentId) {
        addLog("ID_RESOLVE", "로컬에 학번 정보가 없어 학적 조회를 통해 본인 학번을 먼저 확인합니다...", "info");
        try {
          const academicRes = await fetchAcademicInfoFromApp(false);
          if (academicRes.success && academicRes.data?.studentId) {
            myStudentId = academicRes.data.studentId.trim();
            addLog("ID_RESOLVE", `본인 학번 확인 완료 (${myStudentId})`, "success");
          }
        } catch {
          addLog("ID_RESOLVE", "학적 사전 확인 실패, 세션 기반으로 진행합니다.", "warn");
        }
      } else {
        addLog("ID_RESOLVE", `확인된 본인 학번: ${myStudentId}`, "info");
      }

      addLog("DISPATCH", `사생정보 조회 요청 전송 (학번: ${myStudentId || "세션"})`, "info");
      const res = await fetchDormitoryStudentInfoFromApp({ stuno: myStudentId });

      if (res.success && res.data) {
        const returnedId = res.data.profile?.studentId || res.data.studentId || "";

        if (myStudentId && returnedId && returnedId !== myStudentId) {
          const warnMsg = `조회된 사생 학번(${returnedId})이 본인 학번(${myStudentId})과 일치하지 않습니다.`;
          addLog("SECURITY_ALERT", warnMsg, "error", "타인 정보 노출 방지를 위해 데이터를 거부했습니다.");
          setShowLogs(true);
          alert(t("portalDormitoryExtra.idMismatchAlert"));
          return;
        }

        const studentNm = res.data.profile?.name || res.data.studentName || "(이름 없음)";
        const rawCount = Object.keys(res.data.rawFields || {}).length;
        addLog(
          "PARSE_SUCCESS",
          `사생정보 전체 탭 수신 및 파싱 완료 (사생: ${studentNm}, 학번: ${returnedId || "-"}, 원시 필드: ${rawCount}개)`,
          "success"
        );

        let finalDormData = res.data;
        try {
          const academicCached = await secureStorage.getItem("portal_student_info");
          if (academicCached) {
            const parsedAc = typeof academicCached === "string" ? JSON.parse(academicCached) : academicCached;
            const acRf = parsedAc.rawFields || {};
            const photo = parsedAc.photoBase64 || acRf.phtFile2 || acRf.phtFile1 || acRf.phtFile;
            if (photo && !finalDormData.photoBase64 && !finalDormData.profile?.photoBase64) {
              finalDormData = {
                ...finalDormData,
                photoBase64: photo,
                profile: finalDormData.profile ? { ...finalDormData.profile, photoBase64: photo } : finalDormData.profile,
                rawFields: { ...acRf, ...(finalDormData.rawFields || {}) },
              };
            }
          }
        } catch (err) {
          void err;
        }

        setDormInfo(finalDormData);
        const nowIso = new Date().toISOString();
        setLastUpdated(nowIso);

        try {
          const sanitizedDormData = {
            ...finalDormData,
            rawDatasets: {},
            rawFields: undefined,
          };
          await secureStorage.setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, sanitizedDormData);
          localStorage.setItem(STORAGE_KEY_DORMITORY_UPDATED, nowIso);
          addLog("CACHE_SAVED", "보안 스토리지에 최신 사생정보 암호화 캐싱 완료 (TTL 24h)", "info");
        } catch (storageErr) {
          console.warn("Dormitory cache save error:", storageErr);
          addLog("CACHE_WARN", "보안 스토리지 캐시 저장 실패", "warn", String(storageErr));
        }

        const existingAcademic = await secureStorage.getItem("portal_student_info").catch(() => null);
        if (!existingAcademic || (!finalDormData.photoBase64 && !finalDormData.profile?.photoBase64)) {
          addLog("ACADEMIC_SYNC", "학적 및 추가 사생 프로필 정보를 동기화하는 중...", "info");
          fetchAcademicInfoFromApp(false)
            .then((acRes) => {
              if (acRes.success && acRes.data) {
                const rf = acRes.data.rawFields || {};
                const photo = (acRes.data as { photoBase64?: string }).photoBase64 || rf.phtFile2 || rf.phtFile1 || rf.phtFile;
                void secureStorage.setCacheWithTtl("portal_student_info", acRes.data);
                if (photo && (!finalDormData.photoBase64 && !finalDormData.profile?.photoBase64)) {
                  setDormInfo((prev) => {
                    if (!prev) return prev;
                    const updated = {
                      ...prev,
                      photoBase64: photo,
                      profile: prev.profile ? { ...prev.profile, photoBase64: photo } : prev.profile,
                      rawFields: undefined,
                      rawDatasets: {},
                    };
                    void secureStorage.setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, updated);
                    return updated;
                  });
                  addLog("ACADEMIC_SYNC", "학적 증명사진 동기화 완료", "success");
                }
              }
            })
            .catch((err) => {
              void err;
            });
        }
      } else {
        const errMsg = res.errorMessage || "사생 정보 조회 중 오류가 발생했습니다.";
        addLog("FAILED", `조회 실패: ${errMsg}`, "error");
        setShowLogs(true);
        alert(errMsg);
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : "사생 정보 조회 실패";
      addLog("EXCEPTION", `예외 발생: ${errMsg}`, "error", String(e));
      setShowLogs(true);
      alert(errMsg);
    } finally {
      setIsLoading(false);
      setLoadingMessage("");
      addLog("FINISH", `프로세스 종료 (소요시간: ${Date.now() - startTimeRef.current}ms)`, "info");
    }
  }, [addLog, navigate]);

  const [tabLoading, setTabLoading] = useState<string | null>(null);
  const handleFetchTabSpecific = useCallback(
    async (tabType: "utility" | "pledge") => {
      const tabName = tabType === "utility" ? "공공요금" : "입사서약서";
      startTimeRef.current = Date.now();
      addLog("TAB_INIT", `[${tabName}] 단독 상세 탭 조회 시작`, "info");

      if (!guardPortalAgent({ navigate })) {
        addLog("ENV_CHECK", "최신 모바일 앱 환경이 아닙니다. (웹 또는 구버전 앱 감지)", "warn");
        return;
      }

      setTabLoading(tabType);
      try {
        const myStudentId = resolveCurrentStudentId();
        addLog("TAB_DISPATCH", `[${tabName}] 상세 요청 전송`, "info");
        const res = await fetchDormitoryTabSpecificFromApp(tabType, { stuno: myStudentId });
        if (res.success && res.data) {
          addLog("TAB_SUCCESS", `[${tabName}] 데이터 수신 완료`, "success");
          setDormInfo((prev) => {
            if (!prev) return res.data as DormitoryStudentInfo;
            const updated: DormitoryStudentInfo = {
              ...prev,
              rawFields: undefined,
              rawDatasets: {},
              ...(tabType === "utility" && res.data?.utilityList
                ? { utilityList: res.data.utilityList }
                : {}),
              ...(tabType === "pledge" && res.data?.pledge
                ? { pledge: res.data.pledge }
                : {}),
            };
            void secureStorage.setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, updated);
            addLog("TAB_CACHE", `[${tabName}] 캐시 병합 완료`, "info");
            return updated;
          });
        } else {
          const errMsg = res.errorMessage || "상세 내역을 불러오는 중 오류가 발생했습니다.";
          addLog("TAB_FAILED", `[${tabName}] 실패: ${errMsg}`, "error");
          setShowLogs(true);
          alert(errMsg);
        }
      } catch (e: unknown) {
        const errMsg = e instanceof Error ? e.message : "상세 내역 조회 실패";
        addLog("TAB_EXCEPTION", `[${tabName}] 예외: ${errMsg}`, "error", String(e));
        setShowLogs(true);
        alert(errMsg);
      } finally {
        setTabLoading(null);
        addLog("TAB_FINISH", `[${tabName}] 종료 (소요시간: ${Date.now() - startTimeRef.current}ms)`, "info");
      }
    },
    [addLog, navigate]
  );

  const handleSubmitPledge = useCallback(async () => {
    if (!guardPortalAgent({ navigate })) {
      return;
    }

    startTimeRef.current = Date.now();
    setIsSubmittingPledge(true);
    setPledgeSubmitError(null);
    setPledgeSubmitSuccess(null);
    addLog("PLEDGE_SUBMIT_INIT", "입사서약서 제출 요청 시작", "info");

    try {
      const myStudentId = resolveCurrentStudentId();
      const res = await submitDormitoryPledgeFromApp({
        yy: dormInfo?.profile?.year || undefined,
        tmGbn: dormInfo?.profile?.term || undefined,
        stuno: myStudentId,
      });

      if (res.success && res.data) {
        addLog("PLEDGE_SUBMIT_SUCCESS", "입사서약서 제출 및 포털 반영 검증 완료", "success");
        setDormInfo((prev) => {
          if (!prev) return prev;
          const updated: DormitoryStudentInfo = {
            ...prev,
            rawFields: undefined,
            rawDatasets: {},
            pledge: res.data!,
          };
          void secureStorage.setCacheWithTtl(
            STORAGE_KEY_DORMITORY_DATA,
            updated,
            24 * 60 * 60 * 1000,
          );
          return updated;
        });
        setPledgeSubmitSuccess(t("portalDormitoryExtra.pledgeSubmitSuccess"));
      } else {
        const errMsg = res.errorMessage || t("portalDormitoryExtra.pledgeSubmitError");
        addLog("PLEDGE_SUBMIT_ERROR", `입사서약서 제출 실패: ${errMsg}`, "error");
        setPledgeSubmitError(errMsg);
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : t("portalDormitoryExtra.pledgeSubmitException");
      addLog("PLEDGE_SUBMIT_ERROR", `입사서약서 제출 예외: ${errMsg}`, "error", String(e));
      setPledgeSubmitError(errMsg);
    } finally {
      setIsSubmittingPledge(false);
    }
  }, [addLog, dormInfo?.profile?.term, dormInfo?.profile?.year, navigate]);

  const profile = dormInfo?.profile;

  const studentName =
    profile?.name ||
    dormInfo?.studentName ||
    dormInfo?.rawFields?.korNm ||
    dormInfo?.rawFields?.nm ||
    fallbackAcademic?.name ||
    fallbackAcademic?.korNm ||
    fallbackAcademic?.rawFields?.korNm ||
    fallbackAcademic?.rawFields?.nm ||
    "";

  const englishName =
    profile?.englishName ||
    dormInfo?.rawFields?.engNm ||
    fallbackAcademic?.englishName ||
    fallbackAcademic?.rawFields?.engNm ||
    "";

  const studentId =
    profile?.studentId ||
    dormInfo?.studentId ||
    dormInfo?.rawFields?.persNo ||
    dormInfo?.rawFields?.stuno ||
    fallbackAcademic?.studentId ||
    fallbackAcademic?.stuno ||
    fallbackAcademic?.rawFields?.persNo ||
    fallbackAcademic?.rawFields?.stuno ||
    "";

  const rawGender =
    profile?.gender ||
    dormInfo?.rawFields?.genGbn ||
    fallbackAcademic?.gender ||
    fallbackAcademic?.rawFields?.genGbn ||
    "";
  const gender = mapGender(rawGender);

  const rawNationality =
    profile?.nationality ||
    dormInfo?.rawFields?.natGbn ||
    fallbackAcademic?.nationality ||
    fallbackAcademic?.rawFields?.natGbn ||
    "";
  const nationality = mapNationality(rawNationality);

  const department =
    profile?.department ||
    dormInfo?.rawFields?.deptNm ||
    dormInfo?.rawFields?.hgNm ||
    fallbackAcademic?.department ||
    fallbackAcademic?.rawFields?.deptNm ||
    fallbackAcademic?.rawFields?.hgNm ||
    "";

  const rawGrade =
    profile?.grade ||
    dormInfo?.rawFields?.hySeqGbn ||
    fallbackAcademic?.grade ||
    fallbackAcademic?.rawFields?.hySeqGbn ||
    "";
  const grade = mapGrade(rawGrade);

  const rawDormGbn = dormInfo?.rawFields?.dormGbn || profile?.dormitoryType || "";
  const mappedDormName = mapDormitoryType(rawDormGbn);
  const dormitoryType = mappedDormName || dormInfo?.dormitoryBuilding || dormInfo?.rawFields?.dormBdNm || "-";
  const dormitoryBuilding = profile?.dormitoryBuilding || dormInfo?.dormitoryBuilding || dormInfo?.rawFields?.dormBdNm || dormInfo?.rawFields?.dormBdCd || "";
  const studentDormNo = profile?.studentDormNo || dormInfo?.rawFields?.domstuNo || dormInfo?.rawFields?.domStuNo || "";

  const phoneNumber =
    profile?.phoneNumber ||
    dormInfo?.rawFields?.handpNo ||
    fallbackAcademic?.phoneNumber ||
    fallbackAcademic?.rawFields?.handpNo ||
    "";

  const email =
    profile?.email ||
    dormInfo?.rawFields?.email ||
    fallbackAcademic?.email ||
    fallbackAcademic?.rawFields?.email ||
    "";

  const zipCode = profile?.zipCode || dormInfo?.rawFields?.zipNo || "";
  const address = profile?.address || dormInfo?.rawFields?.addr || "";
  const detailedAddress = profile?.detailedAddress || dormInfo?.rawFields?.detaAddr || "";
  const meritPoints = profile?.meritPoints ?? dormInfo?.meritPoints ?? dormInfo?.rawFields?.ardScr1 ?? "0";
  const demeritPoints = profile?.demeritPoints ?? dormInfo?.demeritPoints ?? dormInfo?.rawFields?.ardScr2 ?? "0";
  const nonOffsetDemeritPoints = profile?.nonOffsetDemeritPoints ?? dormInfo?.rawFields?.ardScr3 ?? "0";

  // Apple & Toss 스타일 상벌점 0.6초 카운트업
  const meritPrefix = String(meritPoints).trim().startsWith("+") ? "+" : "";
  const animatedMeritPoints = useCountUp(meritPoints, { duration: 600 });
  const animatedDemeritPoints = useCountUp(demeritPoints, { duration: 600 });
  const animatedNonOffsetPoints = useCountUp(nonOffsetDemeritPoints, { duration: 600 });
  const year = profile?.year || dormInfo?.appliedYear || dormInfo?.rawFields?.yy || "";
  const term = profile?.term || dormInfo?.appliedSemester || dormInfo?.rawFields?.tmGbn || "";

  const professorName =
    profile?.professorName ||
    dormInfo?.rawFields?.profNm ||
    fallbackAcademic?.profNm ||
    fallbackAcademic?.rawFields?.profNm ||
    "";
  const averageScore =
    profile?.averageScore ||
    dormInfo?.rawFields?.mrksAvg ||
    fallbackAcademic?.mrksAvg ||
    fallbackAcademic?.rawFields?.mrksAvg ||
    "";
  const completedCredits =
    profile?.completedCredits ||
    dormInfo?.rawFields?.cptnTmNm ||
    fallbackAcademic?.cptnTmNm ||
    fallbackAcademic?.rawFields?.cptnTmNm ||
    "";
  const entranceDate =
    profile?.entranceDate ||
    dormInfo?.rawFields?.entrDt ||
    fallbackAcademic?.entrDt ||
    fallbackAcademic?.rawFields?.entrDt ||
    "";
  const academicStatus =
    profile?.academicStatus ||
    dormInfo?.rawFields?.schregStGbn ||
    fallbackAcademic?.schregStGbn ||
    fallbackAcademic?.rawFields?.schregStGbn ||
    "";
  const expectedGraduation =
    profile?.expectedGraduation ||
    dormInfo?.rawFields?.grdtExpcYn ||
    fallbackAcademic?.grdtExpcYn ||
    fallbackAcademic?.rawFields?.grdtExpcYn ||
    "";
  const maskedRrn =
    profile?.maskedRrn ||
    dormInfo?.rawFields?.rrn ||
    fallbackAcademic?.rrn ||
    fallbackAcademic?.rawFields?.rrn ||
    "";

  const profilePhotoSrc = useMemo(() => {
    const rawPhoto =
      profile?.photoBase64 ||
      dormInfo?.photoBase64 ||
      profile?.rawFields?.phtFile2 ||
      profile?.rawFields?.phtFile1 ||
      profile?.rawFields?.phtFile ||
      dormInfo?.rawFields?.phtFile2 ||
      dormInfo?.rawFields?.phtFile1 ||
      dormInfo?.rawFields?.phtFile ||
      fallbackAcademic?.rawFields?.phtFile2 ||
      fallbackAcademic?.rawFields?.phtFile1 ||
      fallbackAcademic?.rawFields?.phtFile;

    if (rawPhoto) {
      return toImageSrc(rawPhoto);
    }
    return null;
  }, [profile, dormInfo, fallbackAcademic]);

  const rawEntries = useMemo(() => {
    let rf = profile?.rawFields || dormInfo?.rawFields;
    if (!rf || Object.keys(rf).length === 0) {
      if (fallbackAcademic?.rawFields && Object.keys(fallbackAcademic.rawFields).length > 0) {
        rf = fallbackAcademic.rawFields;
      }
    }
    rf = rf || {};
    return Object.entries(rf).sort(([a], [b]) => a.localeCompare(b));
  }, [profile, dormInfo, fallbackAcademic]);

  const addressList = dormInfo?.addressList || [];
  const rewardList = dormInfo?.rewardList || [];
  const inOutList = dormInfo?.inOutList || [];
  const applyList = dormInfo?.applyList || [];
  const paymentList = dormInfo?.paymentList || [];
  const utilityList = dormInfo?.utilityList || [];
  const pledge = dormInfo?.pledge || null;

  return (
    <Container as="main">
      <TitleContentArea
        title={t("portalInfo.pageTitle")}
        description={t("portalInfo.pageDescription")}
      >
        {!isPortalAgentAvailable() && (
          <WebFallbackCard>
            <Smartphone size={28} color="var(--interactive-primary)" />
            <div className="title">{t("portalSync.appOnlyTitle").replace("\n", " ")}</div>
            <div className="desc">{t("portalSync.appOnlyDesc")}</div>
            <CapsuleButton
              variant="brand"
              onClick={() => guardPortalAgent({ navigate })}
            >
              {t("portalSync.openAppBtn")}
            </CapsuleButton>
          </WebFallbackCard>
        )}

        <ActionBar>
          <ButtonGroupRow>
            <CapsuleButton
              variant="secondary"
              disabled={isLoading}
              onClick={loadDormitoryInfo}
              style={{ flex: 1 }}
            >
              <RefreshCw size={14} className={isLoading ? "spin" : ""} style={{ marginRight: 6 }} />
              {isLoading ? (loadingMessage || t("portalInfo.loadingUtility")) : t("portalInfo.refresh")}
            </CapsuleButton>
            <CapsuleButton
              variant="primary"
              onClick={() => {
                mixpanelTrack.dormitoryCardEntryClicked("사생정보조회");
                if (!guardPortalAgent({ navigate })) return;
                navigate(PATHS.DORMITORY_CARD);
              }}
              style={{ flex: 1 }}
            >
              <CreditCard size={14} style={{ marginRight: 6 }} />
              {t("portalInfo.dormCardBtn")}
            </CapsuleButton>
          </ButtonGroupRow>
          {lastUpdated && (
            <UpdatedTimeText>
              <Clock size={12} />
              {formatKoreanDateTime(lastUpdated)}
            </UpdatedTimeText>
          )}
        </ActionBar>

        {/* 1. 상단 사생정보 카드 */}
        <SectionBlock as="section" data-mp-mask="true">
          <SectionHeader>
            <span className="title">{t("portalInfo.basicSectionTitle")}</span>
            {year && term ? (
              <span className="term-badge">
                {t("card.yearSuffix", { year })} {t(`card.semesters.${term}`, { defaultValue: mapSemester(term) })}
              </span>
            ) : null}
          </SectionHeader>

          <CardContainer>
            {/* 상단 프로필 헤더 */}
            <ProfileTopArea>
              <AvatarWrapper>
                {profilePhotoSrc ? (
                  <img src={profilePhotoSrc} alt={t("card.photoAlt", { name: studentName || "" })} className="avatar-img" />
                ) : (
                  <div className="avatar-placeholder">
                    <User size={30} strokeWidth={1.5} />
                    <span>-</span>
                  </div>
                )}
              </AvatarWrapper>

              <IdentityWrapper>
                <div className="name-row">
                  <span className="name">{studentName || "-"}</span>
                  {englishName ? <span className="eng-name">{englishName}</span> : null}
                </div>
                {studentId ? <div className="student-id">{t("card.studentId")}: {studentId}</div> : null}
                <div className="tags-row">
                  {department ? <span className="tag">{department}</span> : null}
                  {grade ? <span className="tag">{grade}</span> : null}
                  {dormitoryBuilding ? <span className="tag highlight">{dormitoryBuilding}</span> : null}
                </div>
              </IdentityWrapper>
            </ProfileTopArea>

            {/* 상세 항목 그리드 */}
            <InfoGrid>
              <InfoCell>
                <span className="label">{t("portalInfo.dormTypeLabel")}</span>
                <span className="value">{dormitoryType || "-"}</span>
              </InfoCell>
              <InfoCell>
                <span className="label">{t("card.dormitory")}</span>
                <span className="value">{dormitoryBuilding || "-"}</span>
              </InfoCell>
              <InfoCell>
                <span className="label">{t("portalInfo.dormNoLabel")}</span>
                <span className="value font-mono">
                  {studentDormNo || "-"}
                  {parseDormRoomAndBed(studentDormNo)
                    ? ` (${parseDormRoomAndBed(studentDormNo)?.room} · ${parseDormRoomAndBed(studentDormNo)?.bed})`
                    : ""}
                </span>
              </InfoCell>
              <InfoCell>
                <span className="label">{t("portalInfo.nationalityGenderLabel")}</span>
                <span className="value">
                  {gender || "-"}{nationality ? ` / ${nationality}` : ""}
                </span>
              </InfoCell>
              <InfoCell>
                <span className="label">{t("common:phone", { defaultValue: "Phone" })}</span>
                <span className="value">{phoneNumber || "-"}</span>
              </InfoCell>
              <InfoCell>
                <span className="label">Email</span>
                <span className="value">{email || "-"}</span>
              </InfoCell>
              <InfoCell fullWidth>
                <span className="label">{t("portalInfo.tabs.address", { defaultValue: "Address" })}</span>
                <span className="value">
                  {zipCode ? `[${zipCode}] ` : ""}
                  {address || ""} {detailedAddress || ""}
                  {!zipCode && !address && !detailedAddress ? "-" : ""}
                </span>
              </InfoCell>
            </InfoGrid>

            {/* 상벌점 요약 바 */}
            <PointBar>
              <PointChip>
                <span className="title">{t("portalInfo.merit")}</span>
                <span className="score merit">{meritPrefix}{animatedMeritPoints}</span>
              </PointChip>
              <PointChip>
                <span className="title">{t("portalInfo.generalDemerit")}</span>
                <span className="score demerit">{animatedDemeritPoints}</span>
              </PointChip>
              <PointChip>
                <span className="title">{t("portalInfo.nonOffsetDemerit")}</span>
                <span className="score fixed">{animatedNonOffsetPoints}</span>
              </PointChip>
            </PointBar>
          </CardContainer>
        </SectionBlock>

        {/* 2. 하단 탭 네비게이션 */}
        <SectionBlock as="section">
          <TabsWrapper>
            <TabsScrollContainer role="tablist" aria-label={t("portalInfo.pageTitle")}>
              <TabChip
                role="tab"
                aria-selected={activeTab === "address"}
                $active={activeTab === "address"}
                onClick={() => setActiveTab("address")}
              >
                <MapPin size={13} />
                {t("portalInfo.tabs.address", { defaultValue: "Address" })} ({addressList.length})
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "reward"}
                $active={activeTab === "reward"}
                onClick={() => setActiveTab("reward")}
              >
                <Award size={13} />
                {t("portalInfo.pointsCount", { count: rewardList.length })}
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "inout"}
                $active={activeTab === "inout"}
                onClick={() => setActiveTab("inout")}
              >
                <LogIn size={13} />
                {t("portalInfo.tabs.stay")} ({inOutList.length})
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "apply"}
                $active={activeTab === "apply"}
                onClick={() => setActiveTab("apply")}
              >
                <ClipboardList size={13} />
                {t("portalInfo.tabs.apply")} ({applyList.length})
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "payment"}
                $active={activeTab === "payment"}
                onClick={() => setActiveTab("payment")}
              >
                <CreditCard size={13} />
                {t("portalInfo.tabs.payment")} ({paymentList.length})
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "utility"}
                $active={activeTab === "utility"}
                onClick={() => setActiveTab("utility")}
              >
                <Zap size={13} />
                {t("portalInfo.tabs.fee")} ({utilityList.length})
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "pledge"}
                $active={activeTab === "pledge"}
                onClick={() => setActiveTab("pledge")}
              >
                <FileCheck size={13} />
                {t("portalInfo.tabs.pledge")} {pledge ? "(1)" : "(0)"}
              </TabChip>
              <TabChip
                role="tab"
                aria-selected={activeTab === "academic"}
                $active={activeTab === "academic"}
                onClick={() => setActiveTab("academic")}
              >
                <GraduationCap size={13} />
                {t("portalInfo.tabs.academic")}
              </TabChip>
            </TabsScrollContainer>
          </TabsWrapper>

          {/* 3. 탭별 상세 카드 목록 */}
          <TabBody>
            {/* 탭 1: 주소사항 */}
            {activeTab === "address" && (
              <div>
                {addressList.length > 0 ? (
                  <CardsList>
                    {addressList.map((item: DormitoryAddressItem, idx: number) => (
                      <DetailCard key={idx}>
                        <DetailRow>
                          <span className="k">ZIP</span>
                          <span className="v font-mono">{item.zipCode || "-"}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.tabs.address", { defaultValue: "Address" })}</span>
                          <span className="v">{item.address || "-"}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.tabs.detailAddress", { defaultValue: "Detail" })}</span>
                          <span className="v">{item.detailedAddress || "-"}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.tabs.guardianPhone", { defaultValue: "Guardian" })}</span>
                          <span className="v font-mono">{item.guardianPhone || "-"}</span>
                        </DetailRow>
                      </DetailCard>
                    ))}
                  </CardsList>
                ) : (
                  <EmptyState padding="28px 0">{t("portalInfo.empty")}</EmptyState>
                )}
              </div>
            )}

            {/* 탭 2: 상벌점이력 */}
            {activeTab === "reward" && (
              <div>
                {rewardList.length > 0 ? (
                  <CardsList>
                    {rewardList.map((rw: DormitoryRewardItem, idx: number) => {
                      const typeName = mapRewardType(rw.type, rw.score);
                      const isDemerit = typeName === "벌점" || rw.type === "02" || parseInt(rw.score, 10) < 0;
                      const displayType = isDemerit ? t("portalInfo.demerit") : t("portalInfo.merit");
                      return (
                        <DetailCard key={idx}>
                          <DetailCardHeader>
                            <span className={`status-pill ${isDemerit ? "demerit" : "merit"}`}>
                              {displayType} {t("portalInfo.scoreUnit", { score: Math.abs(Number(rw.score) || 0) })}
                            </span>
                            <span className="sub-text">{formatPortalTimestamp(rw.imposedDate)}</span>
                          </DetailCardHeader>
                          <DetailRow>
                            <span className="k">{t("portalInfo.pointName")}</span>
                            <span className="v font-bold">{rw.name || "-"}</span>
                          </DetailRow>
                          <DetailRow>
                            <span className="k">{t("portalInfo.pointReason")}</span>
                            <span className="v">{rw.reason || "-"}</span>
                          </DetailRow>
                        </DetailCard>
                      );
                    })}
                  </CardsList>
                ) : (
                  <EmptyState padding="28px 0">{t("portalInfo.emptyPoints")}</EmptyState>
                )}
              </div>
            )}

            {/* 탭 3: 입퇴사이력 */}
            {activeTab === "inout" && (
              <div>
                {inOutList.length > 0 ? (
                  <CardsList>
                    {inOutList.map((io: DormitoryInOutItem, idx: number) => (
                      <DetailCard key={idx}>
                        <DetailCardHeader>
                          <span className="status-pill neutral">
                            {io.year ? `${t("card.yearSuffix", { year: io.year })} ` : ""}
                            {io.term ? `${t(`card.semesters.${io.term}`, { defaultValue: mapSemester(io.term) })} ` : ""}
                            ({mapDormitoryType(io.dormitoryType) || t("card.dormitory")})
                          </span>
                          <span className="sub-text font-bold">{mapInOutStatus(io.status)}</span>
                        </DetailCardHeader>
                        <DetailRow>
                          <span className="k">{t("portalInfo.dormNoLabel")}</span>
                          <span className="v font-mono">
                            {io.studentDormNo || "-"}
                            {parseDormRoomAndBed(io.studentDormNo)
                              ? ` (${parseDormRoomAndBed(io.studentDormNo)?.room} · ${parseDormRoomAndBed(io.studentDormNo)?.bed})`
                              : ""}
                          </span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.checkInDate")}</span>
                          <span className="v">{formatPortalDate(io.checkInDate)}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.checkOutDate")}</span>
                          <span className="v">{formatPortalDate(io.checkOutDate)}</span>
                        </DetailRow>
                      </DetailCard>
                    ))}
                  </CardsList>
                ) : (
                  <EmptyState padding="28px 0">{t("portalInfo.emptyStay")}</EmptyState>
                )}
              </div>
            )}

            {/* 탭 4: 신청이력 */}
            {activeTab === "apply" && (
              <div>
                {applyList.length > 0 ? (
                  <CardsList>
                    {applyList.map((ap: DormitoryApplyItem, idx: number) => (
                      <DetailCard key={idx}>
                        <DetailCardHeader>
                          <span className="status-pill neutral">
                            {ap.year ? `${t("card.yearSuffix", { year: ap.year })} ` : ""}
                            {ap.term ? t(`card.semesters.${ap.term}`, { defaultValue: mapSemester(ap.term) }) : ""}
                          </span>
                          <span className="sub-text font-bold">
                            {mapPassStatus(ap.passStatus) || mapApplyType(ap.applyType) || t("portalInfo.applyFallback")}
                          </span>
                        </DetailCardHeader>
                        <DetailRow>
                          <span className="k">{t("portalInfo.applyType")}</span>
                          <span className="v">{mapApplyType(ap.applyType)}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.applyDate")}</span>
                          <span className="v">{formatPortalDate(ap.applyDate)}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.stayPeriod")}</span>
                          <span className="v">
                            {formatPortalDate(ap.periodStart)} ~ {formatPortalDate(ap.periodEnd)}
                          </span>
                        </DetailRow>
                      </DetailCard>
                    ))}
                  </CardsList>
                ) : (
                  <EmptyState padding="28px 0">{t("portalInfo.emptyApply")}</EmptyState>
                )}
              </div>
            )}

            {/* 탭 5: 등록/환불이력 */}
            {activeTab === "payment" && (
              <div>
                {paymentList.length > 0 ? (
                  <CardsList>
                    {paymentList.map((pm: DormitoryPaymentItem, idx: number) => (
                      <DetailCard key={idx}>
                        <DetailCardHeader>
                          <span className={`status-pill ${pm.type.includes("환불") || pm.type === "2" || pm.type === "02" ? "demerit" : "merit"}`}>
                            {mapPaymentType(pm.type)}
                          </span>
                          <span className="sub-text">{formatPortalDate(pm.date)}</span>
                        </DetailCardHeader>
                        <DetailRow>
                          <span className="k">{t("portalInfo.semesterLabel")}</span>
                          <span className="v">
                            {t("card.yearSuffix", { year: pm.year })} {t(`card.semesters.${pm.term}`, { defaultValue: mapSemester(pm.term) })}
                          </span>
                        </DetailRow>
                        {pm.dormitoryType ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.dormTypeLabel")}</span>
                            <span className="v">{mapDormitoryType(pm.dormitoryType)}</span>
                          </DetailRow>
                        ) : null}
                        <DetailRow>
                          <span className="k">{t("portalInfo.amountLabel")}</span>
                          <span className="v font-bold">
                            {t("portalInfo.currencyUnit", { amount: pm.amount ? Number(pm.amount).toLocaleString() : "0" })}
                          </span>
                        </DetailRow>
                        {pm.dormFee ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.dormFeeLabel")}</span>
                            <span className="v">{t("portalInfo.currencyUnit", { amount: Number(pm.dormFee).toLocaleString() })}</span>
                          </DetailRow>
                        ) : null}
                        {pm.mealFee ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.mealFeeLabel")}</span>
                            <span className="v">{t("portalInfo.currencyUnit", { amount: Number(pm.mealFee).toLocaleString() })}</span>
                          </DetailRow>
                        ) : null}
                        {pm.depositFee ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.depositFeeLabel")}</span>
                            <span className="v">{t("portalInfo.currencyUnit", { amount: Number(pm.depositFee).toLocaleString() })}</span>
                          </DetailRow>
                        ) : null}
                        {pm.bankName || pm.accountNumber ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.refundAccountLabel")}</span>
                            <span className="v">{pm.bankName || ""} {pm.accountNumber || ""}</span>
                          </DetailRow>
                        ) : null}
                      </DetailCard>
                    ))}
                  </CardsList>
                ) : (
                  <EmptyState padding="28px 0">{t("portalInfo.emptyPayment")}</EmptyState>
                )}
              </div>
            )}

            {/* 탭 6: 공공요금 부과내역 */}
            {activeTab === "utility" && (
              <div>
                {utilityList.length > 0 ? (
                  <CardsList>
                    {utilityList.map((ut: DormitoryUtilityItem, idx: number) => (
                      <DetailCard key={idx}>
                        <DetailCardHeader>
                          <span className="status-pill neutral">
                            {t("portalInfo.useMonth", { month: formatPortalMonth(ut.useMonth) })}
                          </span>
                          <span className="sub-text font-bold">
                            {t("portalInfo.totalAmount", { amount: ut.totalFee ? Number(ut.totalFee).toLocaleString() : "0" })}
                          </span>
                        </DetailCardHeader>
                        <DetailRow>
                          <span className="k">{t("portalInfo.electricUsageLabel")}</span>
                          <span className="v">
                            {ut.electricUsage || "0"} / {t("portalInfo.currencyUnit", { amount: Number(ut.electricFee || "0").toLocaleString() })}
                          </span>
                        </DetailRow>
                        {ut.prevElectricIndex || ut.currElectricIndex ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.electricMeterLabel")}</span>
                            <span className="v">{ut.prevElectricIndex || "-"} / {ut.currElectricIndex || "-"}</span>
                          </DetailRow>
                        ) : null}
                        <DetailRow>
                          <span className="k">{t("portalInfo.waterUsageLabel")}</span>
                          <span className="v">
                            {ut.waterUsage || "0"} / {t("portalInfo.currencyUnit", { amount: Number(ut.waterFee || "0").toLocaleString() })}
                          </span>
                        </DetailRow>
                        {ut.prevWaterIndex || ut.currWaterIndex ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.waterMeterLabel")}</span>
                            <span className="v">{ut.prevWaterIndex || "-"} / {ut.currWaterIndex || "-"}</span>
                          </DetailRow>
                        ) : null}
                        <DetailRow>
                          <span className="k">{t("portalInfo.hotWaterHeatingLabel")}</span>
                          <span className="v">{ut.hotWaterUsage || "0"} / {ut.heatingUsage || "0"}</span>
                        </DetailRow>
                        <DetailRow>
                          <span className="k">{t("portalInfo.subtotalFacilityLabel")}</span>
                          <span className="v">
                            {t("portalInfo.currencyUnit", { amount: Number(ut.subtotalFee || "0").toLocaleString() })} /{" "}
                            {t("portalInfo.currencyUnit", { amount: Number(ut.facilityFee || "0").toLocaleString() })}
                          </span>
                        </DetailRow>
                        {ut.paymentDueDate || ut.paymentStatus ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.paymentStatusDeadline")}</span>
                            <span className="v font-bold">{mapPaymentStatus(ut.paymentStatus)} {ut.paymentDueDate ? `(~${formatPortalDate(ut.paymentDueDate)})` : ""}</span>
                          </DetailRow>
                        ) : null}
                        {ut.virtualAccount ? (
                          <DetailRow>
                            <span className="k">{t("portalInfo.virtualAccount")}</span>
                            <span className="v font-mono">{ut.virtualAccount}</span>
                          </DetailRow>
                        ) : null}
                      </DetailCard>
                    ))}
                  </CardsList>
                ) : (
                  <EmptyActionCard>
                    <Inbox size={24} color="var(--text-tertiary)" />
                    <span className="empty-title">{t("portalInfo.emptyUtilityTitle")}</span>
                    <span className="empty-desc">{t("portalInfo.emptyUtilityDesc")}</span>
                    <CapsuleButton
                      variant="brand"
                      disabled={tabLoading === "utility"}
                      onClick={() => handleFetchTabSpecific("utility")}
                    >
                      <RefreshCw size={13} className={tabLoading === "utility" ? "spin" : ""} style={{ marginRight: 6 }} />
                      {tabLoading === "utility" ? t("portalInfo.loadingUtility") : t("portalInfo.loadUtilityBtn")}
                    </CapsuleButton>
                  </EmptyActionCard>
                )}
              </div>
            )}

            {/* 탭 7: 입사서약서 */}
            {activeTab === "pledge" && (
              <DormitoryPledgePanel
                pledge={pledge}
                isLoadingPledge={tabLoading === "pledge"}
                isSubmitting={isSubmittingPledge}
                submitError={pledgeSubmitError}
                submitSuccessMessage={pledgeSubmitSuccess}
                onRefreshPledge={() => handleFetchTabSpecific("pledge")}
                onSubmitPledge={handleSubmitPledge}
                formatConsentDate={formatPortalTimestamp}
              />
            )}

            {/* 탭 8: 학적/학생정보 */}
            {activeTab === "academic" && (
              <div>
                <DetailCard>
                  <DetailCardHeader>
                    <span className="status-pill merit">
                      {academicStatus || t("portalInfo.academicStatusFallback")}
                    </span>
                    <span className="sub-text font-bold font-mono">
                      {studentId || "-"}
                    </span>
                  </DetailCardHeader>
                  <DetailRow>
                    <span className="k">{t("portalInfo.nameEnLabel")}</span>
                    <span className="v font-bold">{studentName || "-"} {englishName ? `(${englishName})` : ""}</span>
                  </DetailRow>
                  <DetailRow>
                    <span className="k">{t("portalInfo.deptGradeLabel")}</span>
                    <span className="v">{department || "-"} {grade ? `(${grade})` : ""}</span>
                  </DetailRow>
                  <DetailRow>
                    <span className="k">{t("portalInfo.advisorLabel")}</span>
                    <span className="v font-bold">{professorName || "-"}</span>
                  </DetailRow>
                  <DetailRow>
                    <span className="k">{t("portalInfo.gpaLabel")}</span>
                    <span className="v font-bold font-mono">{averageScore || "-"}</span>
                  </DetailRow>
                  <DetailRow>
                    <span className="k">{t("portalInfo.creditsSemesterLabel")}</span>
                    <span className="v">{completedCredits || "-"}</span>
                  </DetailRow>
                  <DetailRow>
                    <span className="k">{t("portalInfo.admissionDateLabel")}</span>
                    <span className="v">{formatPortalDate(entranceDate)}</span>
                  </DetailRow>
                  {expectedGraduation ? (
                    <DetailRow>
                      <span className="k">{t("portalInfo.graduationExpectedLabel")}</span>
                      <span className="v">
                        {expectedGraduation === "1" ? t("portalInfo.graduationExpected") : t("portalInfo.notApplicable")}
                      </span>
                    </DetailRow>
                  ) : null}
                  {maskedRrn ? (
                    <DetailRow>
                      <span className="k">{t("portalInfo.rrnLabel")}</span>
                      <span className="v font-mono">{maskedRrn}</span>
                    </DetailRow>
                  ) : null}
                  <DetailRow>
                    <span className="k">{t("portalInfo.nationalityGenderLabel")}</span>
                    <span className="v">{nationality || "-"}{gender ? ` / ${gender}` : ""}</span>
                  </DetailRow>
                </DetailCard>
              </div>
            )}
          </TabBody>
        </SectionBlock>

        {/* 4. 진행 진단 로그 및 5. 원시 파싱 데이터 토글 (임시 렌더링 비활성화) */}
        {SHOW_DEBUG_PANEL && (
          <>
            {/* 4. 진행 진단 로그 콘솔 */}
            <DebugSection as="section">
          <DebugHeader
            role="button"
            tabIndex={0}
            onClick={() => setShowLogs(!showLogs)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setShowLogs(!showLogs);
              }
            }}
          >
            <div className="title">
              <Terminal size={13} />
              <span>{t("portalDormitoryExtra.logHeader", { count: logs.length })}</span>
              {logs.some((l) => l.level === "error") && (
                <span className="log-badge error">
                  <AlertTriangle size={10} /> {t("portalDormitoryExtra.errorDetected")}
                </span>
              )}
              {isLoading && (
                <span className="log-badge running">
                  <RefreshCw size={10} className="spin" /> {t("portalDormitoryExtra.inProgress")}
                </span>
              )}
            </div>
            <span className="toggle-hint">
              {showLogs ? t("portalDormitoryExtra.fold") : t("portalDormitoryExtra.expand")}
            </span>
          </DebugHeader>

          {showLogs && (
            <LogConsoleBody>
              <LogToolbar>
                <span className="log-meta">
                  {t("portalDormitoryExtra.logSummary", { count: logs.length })}
                </span>
                <div className="log-actions">
                  <LogActionButton
                    onClick={handleCopyLogs}
                    disabled={logs.length === 0}
                  >
                    {isCopiedLogs ? (
                      <>
                        <Check size={12} color="var(--border-success)" />
                        <span style={{ color: "var(--border-success)" }}>
                          {t("portalDormitoryExtra.copySuccess")}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>{t("portalDormitoryExtra.copyLogs")}</span>
                      </>
                    )}
                  </LogActionButton>
                  {logs.length > 0 && (
                    <LogActionButton onClick={() => setLogs([])}>
                      {t("portalDormitoryExtra.clearLogs")}
                    </LogActionButton>
                  )}
                </div>
              </LogToolbar>

              {logs.length === 0 ? (
                <LogEmptyNotice>
                  {t("portalDormitoryExtra.emptyLogs")}
                </LogEmptyNotice>
              ) : (
                <LogStream>
                  {logs.map((log) => (
                    <LogLine key={log.id} $level={log.level}>
                      <span className="time">{log.timestamp}</span>
                      <span className="stage">[{log.stage}]</span>
                      <span className="level">[{log.level.toUpperCase()}]</span>
                      <span className="msg">{log.message}</span>
                      {log.elapsedMs !== undefined && (
                        <span className="elapsed">+{log.elapsedMs}ms</span>
                      )}
                      {log.detail && <div className="detail">↳ {log.detail}</div>}
                    </LogLine>
                  ))}
                </LogStream>
              )}
            </LogConsoleBody>
          )}
        </DebugSection>

        {/* 5. 원시 파싱 데이터 토글 */}
        <DebugSection as="section">
          <DebugHeader
            role="button"
            tabIndex={0}
            onClick={() => setShowRawFields(!showRawFields)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setShowRawFields(!showRawFields);
              }
            }}
          >
            <div className="title">
              <Database size={13} />
              <span>{t("portalDormitoryExtra.rawFieldsHeader", { count: rawEntries.length })}</span>
            </div>
            <span className="toggle-hint">
              {showRawFields ? t("portalDormitoryExtra.fold") : t("portalDormitoryExtra.expand")}
            </span>
          </DebugHeader>

          {showRawFields && (
            <DebugBody>
              <MiniTable>
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {rawEntries.map(([k, v]) => {
                    const isPhoto =
                      k === "phtFile2" ||
                      k === "phtFile" ||
                      k.toLowerCase().includes("photo") ||
                      (typeof v === "string" &&
                        v.length > 80 &&
                        (v.startsWith("data:image") ||
                          v.startsWith("/9j/") ||
                          v.startsWith("iVBOR") ||
                          v.startsWith("Qk")));

                    return (
                      <tr key={k}>
                        <td className="key">{k}</td>
                        <td className="val">
                          {v === "" ? (
                            <span className="empty-val">{t("portalDormitoryExtra.emptyValue")}</span>
                          ) : isPhoto ? (
                            <span
                              className="photo-val"
                              title={t("portalDormitoryExtra.photoTitle", { count: v.length })}
                            >
                              {String(v).slice(0, 45)}...
                            </span>
                          ) : (
                            String(v)
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </MiniTable>
            </DebugBody>
          )}
        </DebugSection>
          </>
        )}
      </TitleContentArea>

      <PortalAccountModal
        isOpen={isPortalAccountModalOpen}
        onClose={() => setIsPortalAccountModalOpen(false)}
        onSuccess={() => {
          setIsPortalAccountModalOpen(false);
          loadDormitoryInfo();
        }}
      />

      <PortalSyncProgressModal
        isOpen={isLoading}
        title={t("portalInfo.fetchingModalTitle")}
        currentMessage={loadingMessage}
      />
    </Container>
  );
}

const Container = styled.div`
  padding: 16px ${MOBILE_PAGE_GUTTER} calc(28px + var(--safe-area-bottom, 0px));
  max-width: 600px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  box-sizing: border-box;
  min-width: 0;
  overflow-x: hidden;

  @media ${DESKTOP_MEDIA} {
    max-width: 1200px;
    padding: 24px 0 calc(32px + var(--safe-area-bottom, 0px));
  }
`;

const WebFallbackCard = styled.div`
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--space-2);
  margin-top: 12px;
  width: 100%;
  box-sizing: border-box;

  .title {
    ${typography.label1}
    color: var(--text-primary);
  }

  .desc {
    ${typography.body2}
    color: var(--text-secondary);
    line-height: 1.5;
    margin-bottom: 4px;
    max-width: 320px;
  }
`;

const ActionBar = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: 10px;
  width: 100%;
  box-sizing: border-box;

  .spin {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;

const ButtonGroupRow = styled.div`
  display: flex;
  gap: var(--space-2);
  width: 100%;
  align-items: stretch;
`;

const UpdatedTimeText = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  ${typography.caption1}
  color: var(--text-tertiary);
  width: 100%;
  box-sizing: border-box;
`;

const SectionBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: 4px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  box-sizing: border-box;

  .title {
    ${typography.label1}
    color: var(--text-primary);
  }

  .term-badge {
    ${typography.caption1}
    padding: 3px 8px;
    border-radius: var(--radius-full);
    background-color: var(--bg-muted);
    color: var(--text-secondary);
    font-weight: 600;
  }
`;

const CardContainer = styled.div`
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  overflow: hidden;
`;

const ProfileTopArea = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  background-color: var(--bg-base);
  border-bottom: 1px solid var(--border-default);
  width: 100%;
  box-sizing: border-box;
`;

const AvatarWrapper = styled.div`
  width: 76px;
  height: 98px;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background-color: var(--bg-subtle);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;

  .avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    color: var(--text-tertiary);
    ${typography.caption1}
  }
`;

const IdentityWrapper = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;

  .name-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex-wrap: wrap;

    .name {
      ${typography.title2}
      color: var(--text-primary);
    }

    .eng-name {
      ${typography.caption1}
      color: var(--text-tertiary);
    }
  }

  .student-id {
    ${typography.body2}
    color: var(--text-secondary);
    font-weight: 500;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }

  .tags-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;

    .tag {
      ${typography.caption1}
      padding: 2px 6px;
      border-radius: var(--radius-sm);
      background-color: var(--bg-muted);
      color: var(--text-secondary);

      &.highlight {
        background-color: var(--bg-brand);
        color: var(--text-brand);
        font-weight: 600;
      }
    }
  }
`;

const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  width: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  gap: 10px 14px;

  @media (max-width: 380px) {
    grid-template-columns: 1fr;
    gap: 8px;
  }
`;

const InfoCell = styled.div<{ fullWidth?: boolean }>`
  grid-column: ${({ fullWidth }) => (fullWidth ? "1 / -1" : "auto")};
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  .label {
    ${typography.caption1}
    color: var(--text-tertiary);
  }

  .value {
    ${typography.body2}
    color: var(--text-primary);
    font-weight: 500;
    word-break: break-all;

    &.font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
  }
`;

const PointBar = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  width: 100%;
  box-sizing: border-box;
  gap: 8px;
  padding: 12px 16px 14px;
  background-color: var(--bg-subtle);
  border-top: 1px solid var(--border-default);
`;

const PointChip = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  padding: 6px 4px;
  min-width: 0;

  .title {
    ${typography.caption1}
    color: var(--text-tertiary);
  }

  .score {
    ${typography.heading2}
    font-weight: 800;

    &.merit { color: var(--text-brand); }
    &.demerit { color: var(--text-error); }
    &.fixed { color: var(--text-warn); }
  }
`;

const TabsWrapper = styled.div`
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
`;

const TabsScrollContainer = styled.div`
  display: flex;
  gap: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 4px 0 6px;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const TabChip = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 7px 12px;
  ${typography.label3}
  font-weight: ${({ $active }) => ($active ? "700" : "500")};
  color: ${({ $active }) => ($active ? "var(--text-inverse)" : "var(--text-secondary)")};
  background-color: ${({ $active }) => ($active ? "var(--text-primary)" : "var(--bg-muted)")};
  border: 1px solid ${({ $active }) => ($active ? "transparent" : "var(--border-default)")};
  border-radius: var(--radius-full);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;

  &:focus-visible {
    outline: 2px solid var(--border-brand);
  }
`;

const TabBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
`;

const CardsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
`;

const DetailCard = styled.div`
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
`;

const DetailCardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
  width: 100%;
  box-sizing: border-box;

  .status-pill {
    ${typography.caption1}
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: 600;

    &.merit {
      background-color: var(--bg-brand);
      color: var(--text-brand);
    }
    &.demerit {
      background-color: var(--bg-error);
      color: var(--text-error);
    }
    &.neutral {
      background-color: var(--bg-muted);
      color: var(--text-secondary);
    }
  }

  .sub-text {
    ${typography.caption1}
    color: var(--text-tertiary);

    &.font-bold {
      font-weight: 600;
      color: var(--text-primary);
    }
  }
`;

const DetailRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  ${typography.body2}
  width: 100%;
  box-sizing: border-box;
  gap: 8px;

  .k {
    color: var(--text-tertiary);
    flex-shrink: 0;
  }

  .v {
    color: var(--text-primary);
    text-align: right;
    word-break: break-all;

    &.font-bold {
      font-weight: 600;
    }

    &.font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
  }
`;

const EmptyActionCard = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-2);
  padding: 32px 16px;
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  width: 100%;
  box-sizing: border-box;

  .empty-title {
    ${typography.label1}
    color: var(--text-primary);
  }

  .empty-desc {
    ${typography.caption1}
    color: var(--text-tertiary);
    margin-bottom: 4px;
  }
`;

const DebugSection = styled.div`
  margin-top: 8px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  background-color: var(--bg-base);
  overflow: hidden;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
`;

const DebugHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background-color: var(--bg-subtle);
  cursor: pointer;
  user-select: none;
  width: 100%;
  box-sizing: border-box;

  &:focus-visible {
    outline: 2px solid var(--border-brand);
  }

  .title {
    display: flex;
    align-items: center;
    gap: 6px;
    ${typography.label3}
    color: var(--text-secondary);
  }

  .log-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: var(--radius-sm);
    font-weight: 600;

    &.error {
      background-color: var(--bg-error);
      color: var(--text-error);
    }

    &.running {
      background-color: var(--bg-brand);
      color: var(--text-brand);
    }
  }

  .toggle-hint {
    ${typography.caption1}
    color: var(--text-tertiary);
  }
`;

const LogConsoleBody = styled.div`
  background-color: var(--gray-1000);
  padding: 12px;
  width: 100%;
  box-sizing: border-box;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
`;

const LogToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--gray-800);
  font-size: 11px;

  .log-meta {
    color: var(--gray-400);
    font-size: 10px;
  }

  .log-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
`;

const LogActionButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: var(--gray-900);
  border: 1px solid var(--gray-700);
  color: var(--gray-200);
  font-size: 11px;
  border-radius: var(--radius-sm);
  padding: 3px 8px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background-color: var(--gray-800);
    color: var(--text-inverse);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const LogEmptyNotice = styled.div`
  padding: 16px;
  text-align: center;
  color: var(--gray-500);
  font-size: 11px;
`;

const LogStream = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
  padding-right: 4px;
  scrollbar-width: thin;
`;

const LogLine = styled.div<{ $level: string }>`
  font-size: 11px;
  line-height: 1.4;
  word-break: break-all;

  .time {
    color: var(--gray-500);
    margin-right: 6px;
    font-size: 10px;
  }

  .stage {
    color: var(--blue-300);
    margin-right: 4px;
    font-weight: 600;
  }

  .level {
    margin-right: 6px;
    font-weight: 700;
    color: ${({ $level }) =>
      $level === "error"
        ? "var(--red-500)"
        : $level === "warn"
        ? "var(--orange-500)"
        : $level === "success"
        ? "var(--green-500)"
        : "var(--gray-400)"};
  }

  .msg {
    color: var(--text-inverse);
  }

  .elapsed {
    color: var(--gray-500);
    margin-left: 6px;
    font-size: 10px;
  }

  .detail {
    margin-top: 2px;
    margin-left: 12px;
    color: var(--gray-400);
    background-color: rgba(255, 255, 255, 0.08);
    padding: 3px 6px;
    border-radius: 4px;
    font-size: 10px;
  }
`;

const DebugBody = styled.div`
  padding: 10px;
  overflow-x: auto;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
`;

const MiniTable = styled.table`
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 11px;

  th {
    background-color: var(--bg-muted);
    color: var(--text-secondary);
    padding: 6px 8px;
    text-align: left;
    border-bottom: 1px solid var(--border-strong);
  }

  td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--border-default);
    font-family: monospace;
  }

  .key {
    color: var(--text-brand);
    width: 35%;
    word-break: break-all;
  }

  .val {
    color: var(--text-primary);
    width: 65%;
    word-break: break-all;
  }

  .empty-val {
    color: var(--text-disabled);
  }

  .photo-val {
    color: var(--border-success);
  }
`;
