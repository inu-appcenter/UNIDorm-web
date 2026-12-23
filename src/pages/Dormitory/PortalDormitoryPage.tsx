import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useCountUp } from "@/hooks/useCountUp";
import EmptyState from "@/components/common/EmptyState";
import DormitoryBadge from "@/components/common/DormitoryBadge";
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
  isPledgeConsented,
  parseDormitoryStudentInfo,
} from "@/utils/ssvParser";
import PortalReauthModal from "@/components/portal/PortalReauthModal";
import { usePortalReauth } from "@/hooks/usePortalReauth";
import { usePortalCooldown } from "@/hooks/usePortalCooldown";
import {
  classifyPortalSyncError,
  extractCooldownSeconds,
  type PortalReauthReason,
} from "@/utils/portalSyncErrors";
import PortalSyncProgressModal from "@/components/portal/PortalSyncProgressModal";
import DormitoryPledgePanel from "@/components/portal/DormitoryPledgePanel";
import { resolveDormitoryPledgeDocument } from "@/constants/dormitoryPledgeDocument";
import {
  buildDormitoryInfoPreviewData,
  parseDormitoryInfoPreviewVariant,
} from "@/utils/dormitoryInfoPreview";
import { parseDormRoomAndBed } from "@/components/portal/mobileDormitoryCardUtils";
import { formatTimeAgo } from "@/utils/portalDateUtils";
import { openUnidormAppOrStore } from "@/utils/portalAppLauncher";
import { secureStorage } from "@/utils/secureStorage";
import { typography } from "@/styles/unidormTypography";
import { MOBILE_PAGE_GUTTER, DESKTOP_MEDIA } from "@/styles/unidormResponsive";
import {
  Smartphone,
  User,
  RefreshCw,
  Inbox,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from "lucide-react";

const STALE_THRESHOLD_MS = 12 * 60 * 60 * 1000;

function formatShortDateTime(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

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

export default function PortalDormitoryPage() {
  const { t, i18n } = useTranslation("dormitory");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleOpenDormitoryCard = useCallback(() => {
    mixpanelTrack.dormitoryCardEntryClicked("사생정보조회");
    if (!guardPortalAgent({ navigate })) return;
    navigate(PATHS.DORMITORY_CARD);
  }, [navigate]);

  useSetHeader({
    title: t("portalInfo.pageTitle"),
    showDormitoryCard: true,
    dormitoryCardOnClick: handleOpenDormitoryCard,
  });

  const initialTabParam = searchParams.get("tab") as ActiveTab | null;
  const previewDormVariant = parseDormitoryInfoPreviewVariant(
    searchParams.get("preview_dorm"),
  );
  const isPreviewMode = Boolean(previewDormVariant);
  const validTabs: ActiveTab[] = [
    "reward",
    "inout",
    "pledge",
    "utility",
    "apply",
    "payment",
    "academic",
    "address",
  ];
  const resolvedInitialTab: ActiveTab =
    initialTabParam && validTabs.includes(initialTabParam) ? initialTabParam : "reward";

  const [dormInfo, setDormInfo] = useState<DormitoryStudentInfo | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [isCacheStale, setIsCacheStale] = useState(false);
  const [isCacheHydrated, setIsCacheHydrated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [reauthReason, setReauthReason] = useState<PortalReauthReason | null>(null);
  const { goToReauth, isFreshmanAccount } = usePortalReauth("portal_dormitory");
  const { remainingSec: cooldownSec, isCoolingDown, startCooldown } = usePortalCooldown();

  /** 앱이 조회를 거절한 이유가 재로그인·대기·진행 중이면 안내하고 true를 돌려준다. */
  const handlePortalIssue = useCallback(
    (res: { errorCode?: string; retryAfterSec?: number }) => {
      const issue = classifyPortalSyncError(res);
      if (!issue) {
        const cooldownSec = extractCooldownSeconds(res);
        if (cooldownSec) startCooldown(cooldownSec);
        return false;
      }
      if (issue.kind === "reauth") {
        setReauthReason(issue.reason);
      } else if (issue.kind === "cooldown") {
        startCooldown(issue.retryAfterSec);
        setFeedbackError(t("portalReauth.cooldown", { sec: issue.retryAfterSec }));
      } else {
        setFeedbackError(t("portalReauth.busy"));
      }
      return true;
    },
    [startCooldown, t]
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedInitialTab);
  const [showDetailInfo, setShowDetailInfo] = useState(false);
  const [copiedAccountIdx, setCopiedAccountIdx] = useState<number | null>(null);
  const [isSubmittingPledge, setIsSubmittingPledge] = useState(false);
  const [pledgeSubmitError, setPledgeSubmitError] = useState<string | null>(null);
  const [pledgeSubmitSuccess, setPledgeSubmitSuccess] = useState<string | null>(null);

  const [fallbackAcademic, setFallbackAcademic] = useState<FallbackAcademicData | null>(null);

  useEffect(() => {
    if (previewDormVariant) {
      setDormInfo(buildDormitoryInfoPreviewData(previewDormVariant));
      setLastUpdated(new Date().toISOString());
      setIsCacheStale(false);
      setFeedbackError(null);
      setPledgeSubmitError(null);
      setPledgeSubmitSuccess(null);
      setIsCacheHydrated(true);
      return;
    }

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
            const updatedMs = new Date(cachedTime).getTime();
            const isOld = !isNaN(updatedMs) && Date.now() - updatedMs > STALE_THRESHOLD_MS;
            setIsCacheStale(Boolean(cachedResult?.isExpired || isOld));
          } else {
            setIsCacheStale(Boolean(cachedResult?.isExpired));
          }
        } else if (academicParsed) {
          setDormInfo(academicParsed as DormitoryStudentInfo);
        }
      } catch (e) {
        console.warn("Dormitory cache load error:", e);
      } finally {
        if (isMounted) {
          setIsCacheHydrated(true);
        }
      }
    };

    void restoreDormData();
    return () => {
      isMounted = false;
    };
  }, [previewDormVariant]);

  const loadDormitoryInfo = useCallback(async () => {
    if (previewDormVariant) {
      setDormInfo(buildDormitoryInfoPreviewData(previewDormVariant));
      setLastUpdated(new Date().toISOString());
      setIsCacheStale(false);
      setFeedbackError(null);
      setPledgeSubmitError(null);
      setPledgeSubmitSuccess(null);
      setIsCacheHydrated(true);
      return;
    }

    const startTime = Date.now();
    if (!guardPortalAgent({ navigate })) {
      mixpanelTrack.dormitoryInfoSyncFailed({
        stage: "AGENT_UNAVAILABLE",
        issueKind: "error",
        errorCode: "AGENT_UNAVAILABLE",
        errorMessage: "유니돔 앱 또는 크롬 확장 환경이 아닙니다.",
        durationMs: 0,
      });
      return;
    }

    mixpanelTrack.dormitoryInfoSyncStarted({
      hasCachedData: Boolean(dormInfo),
      isCacheStale,
      activeTab,
    });

    try {
      setIsLoading(true);
      setFeedbackError(null);
      setLoadingMessage("사생 정보와 탭 데이터를 조회하고 있습니다...");

      const accountStatus = await checkPortalAccountLinked();
      if (!accountStatus.linked) {
        mixpanelTrack.dormitoryInfoSyncFailed({
          stage: "CHECK_ACCOUNT",
          issueKind: "reauth",
          errorCode: "PORTAL_ACCOUNT_MISSING",
          errorMessage: "포털 계정이 기기에 등록되어 있지 않습니다.",
          durationMs: Date.now() - startTime,
        });
        setReauthReason("missing");
        setIsLoading(false);
        return;
      }

      let myStudentId = accountStatus.studentId || resolveCurrentStudentId();
      if (!myStudentId) {
        try {
          const academicRes = await fetchAcademicInfoFromApp(false);
          if (academicRes.success && academicRes.data?.studentId) {
            myStudentId = academicRes.data.studentId.trim();
          }
        } catch {
          // 세션 기반으로 계속 진행
        }
      }

      const res = await fetchDormitoryStudentInfoFromApp({ stuno: myStudentId });

      if (res.success && res.data) {
        const returnedId = res.data.profile?.studentId || res.data.studentId || "";

        if (myStudentId && returnedId && returnedId !== myStudentId) {
          mixpanelTrack.dormitoryInfoSyncFailed({
            stage: "ID_MISMATCH",
            issueKind: "error",
            errorCode: "ID_MISMATCH",
            errorMessage: "조회된 학번이 로그인된 계정과 일치하지 않습니다.",
            durationMs: Date.now() - startTime,
          });
          setFeedbackError(t("portalDormitoryExtra.idMismatchAlert"));
          return;
        }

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
        setIsCacheStale(false);

        try {
          const sanitizedDormData = {
            ...finalDormData,
            rawDatasets: {},
            rawFields: undefined,
          };
          await secureStorage.setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, sanitizedDormData);
          localStorage.setItem(STORAGE_KEY_DORMITORY_UPDATED, nowIso);
        } catch (storageErr) {
          console.warn("Dormitory cache save error:", storageErr);
          mixpanelTrack.dormitoryInfoSyncFailed({
            stage: "STORAGE_SAVE",
            issueKind: "error",
            errorCode: "STORAGE_SAVE_FAILED",
            errorMessage: storageErr instanceof Error ? storageErr.message : "캐시 저장 실패",
            durationMs: Date.now() - startTime,
          });
        }

        mixpanelTrack.dormitoryInfoSyncCompleted({
          durationMs: Date.now() - startTime,
          hasDormInfo: Boolean(finalDormData.hasData),
          hasPhoto: Boolean(finalDormData.photoBase64 || finalDormData.profile?.photoBase64),
          rewardCount: finalDormData.rewardList?.length ?? 0,
          inoutCount: finalDormData.inOutList?.length ?? 0,
          applyCount: finalDormData.applyList?.length ?? 0,
          paymentCount: finalDormData.paymentList?.length ?? 0,
          utilityCount: finalDormData.utilityList?.length ?? 0,
          addressCount: finalDormData.addressList?.length ?? 0,
          hasPledge: Boolean(finalDormData.pledge),
          pledgeConsented: Boolean(
            finalDormData.pledge && isPledgeConsented(finalDormData.pledge.consentStatus),
          ),
          year: finalDormData.profile?.year || finalDormData.appliedYear || undefined,
          term: finalDormData.profile?.term || finalDormData.appliedSemester || undefined,
          timings: res.timings,
        });

        // 학적 조회는 포털 로그인을 한 번 더 하므로 사진이 비었을 때만 한다.
        // (학적 캐시만 채우려고 학교 서버에 다시 로그인하지 않는다)
        if (!finalDormData.photoBase64 && !finalDormData.profile?.photoBase64) {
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
                }
              }
            })
            .catch((err) => {
              void err;
            });
        }
      } else {
        const issue = classifyPortalSyncError(res);
        const errorMsg = res.errorMessage || t("portalDormitoryExtra.fetchError");
        mixpanelTrack.dormitoryInfoSyncFailed({
          stage: "DORM_FETCH",
          issueKind: issue?.kind ?? "error",
          errorCode: res.errorCode || "FETCH_FAILED",
          errorMessage: errorMsg,
          durationMs: Date.now() - startTime,
          year: res.diagnostics?.requestedYear,
          term: res.diagnostics?.requestedTerm,
          responseFormat: res.diagnostics?.responseFormat,
          erpErrorCode: res.diagnostics?.erpErrorCode,
          responsePreview: res.diagnostics?.responsePreview,
          timings: res.timings,
        });
        if (!handlePortalIssue(res)) {
          setFeedbackError(errorMsg);
        }
      }
    } catch (e: unknown) {
      const errorMsg = e instanceof Error ? e.message : t("portalDormitoryExtra.fetchFailed");
      mixpanelTrack.dormitoryInfoSyncFailed({
        stage: "UNKNOWN",
        issueKind: "error",
        errorCode: "UNEXPECTED_ERROR",
        errorMessage: errorMsg,
        durationMs: Date.now() - startTime,
      });
      setFeedbackError(errorMsg);
    } finally {
      setIsLoading(false);
      setLoadingMessage("");
    }
  }, [activeTab, dormInfo, handlePortalIssue, isCacheStale, navigate, previewDormVariant, t]);

  const [tabLoading, setTabLoading] = useState<string | null>(null);
  const handleFetchTabSpecific = useCallback(
    async (tabType: "utility" | "pledge") => {
      if (previewDormVariant) {
        setDormInfo((prev) => prev || buildDormitoryInfoPreviewData(previewDormVariant));
        setFeedbackError(null);
        return;
      }

      const startTime = Date.now();
      if (!guardPortalAgent({ navigate })) {
        mixpanelTrack.dormitoryTabFetchFailed({
          tab: tabType,
          stage: "AGENT_UNAVAILABLE",
          issueKind: "error",
          errorCode: "AGENT_UNAVAILABLE",
          errorMessage: "유니돔 앱 또는 크롬 확장 환경이 아닙니다.",
          durationMs: 0,
        });
        return;
      }

      const profileYear = dormInfo?.profile?.year || undefined;
      const profileTerm = dormInfo?.profile?.term || undefined;
      mixpanelTrack.dormitoryTabFetchStarted({
        tab: tabType,
        year: profileYear,
        term: profileTerm,
        hasProfileYear: Boolean(profileYear),
        hasProfileTerm: Boolean(profileTerm),
      });
      setTabLoading(tabType);
      setFeedbackError(null);
      try {
        const myStudentId = resolveCurrentStudentId();
        const myDomstuNo =
          dormInfo?.profile?.studentDormNo || dormInfo?.studentDormNo || undefined;
        const res = await fetchDormitoryTabSpecificFromApp(tabType, {
          yy: profileYear,
          tmGbn: profileTerm,
          stuno: myStudentId,
          domstuNo: myDomstuNo,
        });
        if (res.success && res.data) {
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
            void secureStorage.setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, updated).catch((storageErr) => {
              mixpanelTrack.dormitoryTabFetchFailed({
                tab: tabType,
                stage: "STORAGE_SAVE",
                issueKind: "error",
                errorCode: "STORAGE_SAVE_FAILED",
                errorMessage: storageErr instanceof Error ? storageErr.message : "캐시 저장 실패",
                durationMs: Date.now() - startTime,
                year: res.diagnostics?.requestedYear ?? profileYear,
                term: res.diagnostics?.requestedTerm ?? profileTerm,
              });
            });
            return updated;
          });

          const fetchedPledge = res.data.pledge;
          mixpanelTrack.dormitoryTabFetchCompleted({
            tab: tabType,
            durationMs: Date.now() - startTime,
            year: res.diagnostics?.requestedYear ?? profileYear,
            term: res.diagnostics?.requestedTerm ?? profileTerm,
            ...(tabType === "utility"
              ? { itemCount: res.data.utilityList?.length ?? 0 }
              : {
                  hasPledge: Boolean(fetchedPledge),
                  pledgeConsented: Boolean(
                    fetchedPledge && isPledgeConsented(fetchedPledge.consentStatus),
                  ),
                  rawConsentStatus: fetchedPledge?.consentStatus ?? "",
                  hasDocument: Boolean(fetchedPledge?.documentContent),
                  documentLength: fetchedPledge?.documentContent?.length ?? 0,
                  hasConsentDate: Boolean(fetchedPledge?.consentDate),
                  hasStudentInfo: Boolean(fetchedPledge?.studentInfo),
                }),
            timings: res.timings,
          });
        } else {
          const issue = classifyPortalSyncError(res);
          const errorMsg = res.errorMessage || t("portalDormitoryExtra.tabFetchError");
          mixpanelTrack.dormitoryTabFetchFailed({
            tab: tabType,
            stage: res.errorCode === "PARSE_ERROR" ? "PARSE" : "FETCH",
            issueKind: issue?.kind ?? "error",
            errorCode: res.errorCode || "TAB_FETCH_FAILED",
            errorMessage: errorMsg,
            durationMs: Date.now() - startTime,
            year: res.diagnostics?.requestedYear ?? profileYear,
            term: res.diagnostics?.requestedTerm ?? profileTerm,
            responseFormat: res.diagnostics?.responseFormat,
            erpErrorCode: res.diagnostics?.erpErrorCode,
            responsePreview: res.diagnostics?.responsePreview,
            timings: res.timings,
          });
          if (!handlePortalIssue(res)) {
            setFeedbackError(errorMsg);
          }
        }
      } catch (e: unknown) {
        const errorMsg = e instanceof Error ? e.message : t("portalDormitoryExtra.tabFetchFailed");
        mixpanelTrack.dormitoryTabFetchFailed({
          tab: tabType,
          stage: "UNKNOWN",
          issueKind: "error",
          errorCode: "UNEXPECTED_ERROR",
          errorMessage: errorMsg,
          durationMs: Date.now() - startTime,
          year: profileYear,
          term: profileTerm,
        });
        setFeedbackError(errorMsg);
      } finally {
        setTabLoading(null);
      }
    },
    [
      dormInfo?.profile?.studentDormNo,
      dormInfo?.profile?.term,
      dormInfo?.profile?.year,
      dormInfo?.studentDormNo,
      handlePortalIssue,
      navigate,
      previewDormVariant,
      t,
    ]
  );

  const handleSubmitPledge = useCallback(async () => {
    if (previewDormVariant) {
      const today = new Date().toISOString().slice(0, 10);
      setPledgeSubmitError(null);
      setDormInfo((prev) => {
        if (!prev?.pledge) return prev;
        return {
          ...prev,
          pledge: {
            ...prev.pledge,
            consentStatus: "1",
            consentDate: today,
          },
        };
      });
      setPledgeSubmitSuccess(t("portalDormitoryExtra.pledgeSubmitSuccess"));
      return;
    }

    const startTime = Date.now();
    const profileYear = dormInfo?.profile?.year || undefined;
    const profileTerm = dormInfo?.profile?.term || undefined;
    const currentPledge = dormInfo?.pledge || null;

    if (!guardPortalAgent({ navigate })) {
      mixpanelTrack.dormitoryPledgeSubmitFailed({
        stage: "AGENT_UNAVAILABLE",
        issueKind: "error",
        errorCode: "AGENT_UNAVAILABLE",
        errorMessage: "유니돔 앱 또는 크롬 확장 환경이 아닙니다.",
        durationMs: 0,
        year: profileYear,
        term: profileTerm,
      });
      return;
    }

    mixpanelTrack.dormitoryPledgeSubmitStarted({
      hasYear: Boolean(profileYear),
      hasTerm: Boolean(profileTerm),
      year: profileYear,
      term: profileTerm,
      rawConsentStatus: currentPledge?.consentStatus ?? "",
      hasDocument: Boolean(currentPledge?.documentContent),
      documentLength: currentPledge?.documentContent?.length ?? 0,
    });

    setIsSubmittingPledge(true);
    setPledgeSubmitError(null);
    setPledgeSubmitSuccess(null);

    try {
      const myStudentId = resolveCurrentStudentId();
      const res = await submitDormitoryPledgeFromApp({
        yy: profileYear,
        tmGbn: profileTerm,
        stuno: myStudentId,
      });

      if (res.success && res.data) {
        setDormInfo((prev) => {
          if (!prev) return prev;
          const updated: DormitoryStudentInfo = {
            ...prev,
            rawFields: undefined,
            rawDatasets: {},
            pledge: res.data!,
          };
          void secureStorage
            .setCacheWithTtl(STORAGE_KEY_DORMITORY_DATA, updated, 24 * 60 * 60 * 1000)
            .catch((storageErr) => {
              mixpanelTrack.dormitoryPledgeSubmitFailed({
                stage: "STORAGE_SAVE",
                issueKind: "error",
                errorCode: "STORAGE_SAVE_FAILED",
                errorMessage: storageErr instanceof Error ? storageErr.message : "캐시 저장 실패",
                durationMs: Date.now() - startTime,
                year: res.diagnostics?.requestedYear ?? profileYear,
                term: res.diagnostics?.requestedTerm ?? profileTerm,
                menuId: res.diagnostics?.menuId,
              });
            });
          return updated;
        });
        mixpanelTrack.dormitoryPledgeSubmitCompleted({
          durationMs: Date.now() - startTime,
          isConsented: isPledgeConsented(res.data.consentStatus),
          hasConsentDate: Boolean(res.data.consentDate),
          year: res.diagnostics?.requestedYear ?? profileYear,
          term: res.diagnostics?.requestedTerm ?? profileTerm,
          rawConsentStatus: res.data.consentStatus ?? "",
          documentLength: res.data.documentContent?.length ?? 0,
          menuId: res.diagnostics?.menuId,
          timings: res.timings,
        });
        setPledgeSubmitSuccess(t("portalDormitoryExtra.pledgeSubmitSuccess"));
      } else {
        const issue = classifyPortalSyncError(res);
        const stage =
          res.errorCode === "MISSING_STUDENT_ID"
            ? "MISSING_STUDENT_ID"
            : res.errorCode === "PLEDGE_SAVE_FAILED"
              ? "SAVE_TX_ERROR"
              : res.errorCode === "PLEDGE_VERIFY_FETCH_FAILED"
                ? "VERIFY_FETCH"
                : res.errorCode === "PLEDGE_VERIFY_NOT_CONSENTED" ||
                    res.errorCode === "PLEDGE_VERIFY_FAILED"
                  ? "VERIFY_NOT_CONSENTED"
                  : "SAVE_REQUEST";
        const errorMsg = res.errorMessage || t("portalDormitoryExtra.pledgeSubmitError");
        mixpanelTrack.dormitoryPledgeSubmitFailed({
          stage,
          issueKind: issue?.kind ?? "error",
          errorCode: res.errorCode || "PLEDGE_SUBMIT_FAILED",
          errorMessage: errorMsg,
          durationMs: Date.now() - startTime,
          year: res.diagnostics?.requestedYear ?? profileYear,
          term: res.diagnostics?.requestedTerm ?? profileTerm,
          menuId: res.diagnostics?.menuId,
          responseFormat: res.diagnostics?.responseFormat,
          erpErrorCode: res.diagnostics?.erpErrorCode,
          responsePreview: res.diagnostics?.responsePreview,
          payloadType: res.diagnostics?.payloadType,
          verifyConsentStatus: res.diagnostics?.verifyConsentStatus,
          hasVerifyPledge: res.diagnostics?.hasVerifyPledge,
          timings: res.timings,
        });
        handlePortalIssue(res);
        setPledgeSubmitError(errorMsg);
      }
    } catch (e: unknown) {
      const errorMsg =
        e instanceof Error ? e.message : t("portalDormitoryExtra.pledgeSubmitException");
      mixpanelTrack.dormitoryPledgeSubmitFailed({
        stage: "UNKNOWN",
        issueKind: "error",
        errorCode: "UNEXPECTED_ERROR",
        errorMessage: errorMsg,
        durationMs: Date.now() - startTime,
        year: profileYear,
        term: profileTerm,
      });
      setPledgeSubmitError(errorMsg);
    } finally {
      setIsSubmittingPledge(false);
    }
  }, [
    dormInfo?.pledge,
    dormInfo?.profile?.term,
    dormInfo?.profile?.year,
    handlePortalIssue,
    navigate,
    previewDormVariant,
    t,
  ]);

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

  // 상벌점 카운트업
  const meritPrefix = String(meritPoints).trim().startsWith("+") ? "+" : "";
  const animatedMeritPoints = useCountUp(meritPoints, { duration: 600 });
  const animatedDemeritPoints = useCountUp(demeritPoints, { duration: 600 });
  const animatedNonOffsetPoints = useCountUp(nonOffsetDemeritPoints, { duration: 600 });
  const dormitoryDisplay =
    dormitoryType && dormitoryType !== "-" && dormitoryBuilding && !dormitoryType.includes(dormitoryBuilding)
      ? `${dormitoryType} ${dormitoryBuilding}`
      : dormitoryType && dormitoryType !== "-"
        ? dormitoryType
        : dormitoryBuilding || "-";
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

  const addressList = dormInfo?.addressList || [];
  const rewardList = dormInfo?.rewardList || [];
  const inOutList = dormInfo?.inOutList || [];
  const applyList = dormInfo?.applyList || [];
  const paymentList = dormInfo?.paymentList || [];
  const utilityList = dormInfo?.utilityList || [];
  const pledge = dormInfo?.pledge || null;

  const hasLoadedData = Boolean(
    dormInfo && (dormInfo.hasData || studentName || studentId || studentDormNo),
  );

  const lastPledgeTrackKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeTab !== "pledge") {
      lastPledgeTrackKeyRef.current = null;
      return;
    }
    if (!isCacheHydrated || isLoading || tabLoading === "pledge" || !hasLoadedData) {
      return;
    }
    const hasPledge = Boolean(pledge);
    const isConsented = Boolean(pledge && isPledgeConsented(pledge.consentStatus));
    const resolvedDoc = pledge
      ? resolveDormitoryPledgeDocument(
          pledge.documentContent,
          i18n.resolvedLanguage || i18n.language,
        )
      : null;
    const hasDocument = Boolean(resolvedDoc?.content);
    const documentLength = resolvedDoc?.content.length ?? 0;
    const hasConsentDate = Boolean(pledge?.consentDate);
    const hasStudentInfo = Boolean(pledge?.studentInfo);
    const rawConsentStatus = pledge?.consentStatus ?? "";
    const isSubmitButtonVisible = hasPledge && !isConsented;
    const profileYear = dormInfo?.profile?.year || undefined;
    const profileTerm = dormInfo?.profile?.term || undefined;
    const key = `${hasPledge}_${isConsented}_${hasDocument}_${hasConsentDate}_${rawConsentStatus}_${hasStudentInfo}_${profileYear ?? ""}_${profileTerm ?? ""}`;
    if (lastPledgeTrackKeyRef.current === key) return;
    lastPledgeTrackKeyRef.current = key;
    mixpanelTrack.dormitoryPledgeViewed({
      hasPledge,
      isConsented,
      hasDocument,
      hasConsentDate,
      year: profileYear,
      term: profileTerm,
      rawConsentStatus,
      documentLength,
      hasStudentInfo,
      isSubmitButtonVisible,
    });
  }, [
    activeTab,
    dormInfo?.profile?.term,
    dormInfo?.profile?.year,
    hasLoadedData,
    i18n.language,
    i18n.resolvedLanguage,
    isCacheHydrated,
    isLoading,
    pledge,
    tabLoading,
  ]);

  const handleTabChange = useCallback(
    (tab: ActiveTab) => {
      setActiveTab((prev) => {
        if (prev !== tab) {
          mixpanelTrack.dormitoryInfoTabChanged({
            tab,
            hasData: hasLoadedData,
          });
        }
        return tab;
      });
    },
    [hasLoadedData],
  );
  const shortUpdatedTime = formatShortDateTime(lastUpdated);
  const relativeUpdatedTime = lastUpdated ? formatTimeAgo(lastUpdated) : "";

  const syncStatusType: "error" | "empty" | "stale" | "fresh" = feedbackError
    ? "error"
    : !hasLoadedData
      ? "empty"
      : isCacheStale
        ? "stale"
        : "fresh";

  const syncStatusText = (() => {
    if (syncStatusType === "error") return feedbackError || "";
    if (syncStatusType === "empty") return t("portalInfo.syncEmpty");
    if (syncStatusType === "stale") {
      return relativeUpdatedTime
        ? `${relativeUpdatedTime} · ${t("portalInfo.syncStale")}`
        : t("portalInfo.syncStale");
    }
    return relativeUpdatedTime
      ? `${t("portalInfo.syncFresh")} · ${relativeUpdatedTime}`
      : t("portalInfo.syncFresh");
  })();

  const isRefreshNeeded = !hasLoadedData || isCacheStale || Boolean(feedbackError);
  const floatingButtonLabel = isLoading
    ? loadingMessage || t("portalInfo.loadingUtility")
    : !hasLoadedData
      ? t("portalInfo.fetchNow")
      : isCacheStale
        ? t("portalInfo.refreshRecommendedBtn")
        : t("portalInfo.refresh");

  const handleCopyAccount = useCallback((account: string, idx: number) => {
    if (!account) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(account)
        .then(() => {
          setCopiedAccountIdx(idx);
          setTimeout(() => {
            setCopiedAccountIdx((prev) => (prev === idx ? null : prev));
          }, 2000);
        })
        .catch(() => {
          // 클립보드 권한 거부 시 무시
        });
    }
  }, []);

  const hasMeritScore = Number(meritPoints) > 0;
  const hasDemeritScore = Number(demeritPoints) > 0;
  const hasNonOffsetScore = Number(nonOffsetDemeritPoints) > 0;

  return (
    <Container as="main">
      {isPreviewMode && (
        <PreviewModeBanner role="status">
          목업 미리보기 모드 · 실제 포털 요청이 전송되지 않아요
        </PreviewModeBanner>
      )}

      {!isPreviewMode && !isPortalAgentAvailable() && (
        <WebFallbackCard>
          <Smartphone size={28} color="var(--interactive-primary)" />
          <div className="title">{t("portalSync.appOnlyTitle").replace("\n", " ")}</div>
          <div className="desc">{t("portalSync.appOnlyDesc")}</div>
          <CapsuleButton
            variant="brand"
            onClick={() => openUnidormAppOrStore()}
          >
            {t("portalSync.openAppBtn")}
          </CapsuleButton>
        </WebFallbackCard>
      )}

      {/* 데이터 로드 상태 & 신선도 표시 */}
      <SyncStatusStrip
        $status={syncStatusType}
        role={syncStatusType === "error" ? "alert" : "status"}
      >
        <StatusLeft>
          <StatusDot $status={syncStatusType} aria-hidden="true" />
          <StatusMessage>{syncStatusText}</StatusMessage>
        </StatusLeft>
        {shortUpdatedTime ? (
          <StatusTimestamp>{shortUpdatedTime}</StatusTimestamp>
        ) : null}
      </SyncStatusStrip>

      {/* 1. 상단 사생정보 카드 또는 미조회 안내 */}
      {!hasLoadedData ? (
        <EmptyDataSection as="section">
          <EmptyDataTitle>{t("portalInfo.emptyStateTitle")}</EmptyDataTitle>
          <EmptyDataDesc>{t("portalInfo.emptyStateDesc")}</EmptyDataDesc>
        </EmptyDataSection>
      ) : (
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
                {(department || grade) ? (
                  <div className="dept-line">
                    {[department, grade].filter(Boolean).join(" · ")}
                  </div>
                ) : null}
                {dormitoryType && dormitoryType !== "-" ? (
                  <div className="tags-row">
                    <DormitoryBadge
                      dormType={dormitoryDisplay}
                      variant="subtle"
                      size="sm"
                    />
                  </div>
                ) : null}
              </IdentityWrapper>
            </ProfileTopArea>

            {/* 핵심 배정 정보 + 접이식 상세 정보 */}
            <InfoGrid>
              <InfoCell fullWidth>
                <span className="label">{t("portalInfo.dormNoLabel")}</span>
                <span className="value font-mono">
                  {studentDormNo || "-"}
                  {parseDormRoomAndBed(studentDormNo)
                    ? ` (${parseDormRoomAndBed(studentDormNo)?.room} · ${parseDormRoomAndBed(studentDormNo)?.bed})`
                    : ""}
                </span>
              </InfoCell>

              {showDetailInfo && (
                <>
                  <InfoCell>
                    <span className="label">{t("portalInfo.nationalityGenderLabel")}</span>
                    <span className="value">
                      {gender || "-"}{nationality ? ` / ${nationality}` : ""}
                    </span>
                  </InfoCell>
                  <InfoCell>
                    <span className="label">{t("portalInfo.phoneLabel")}</span>
                    <span className="value">{phoneNumber || "-"}</span>
                  </InfoCell>
                  <InfoCell fullWidth>
                    <span className="label">{t("portalInfo.emailLabel")}</span>
                    <span className="value">{email || "-"}</span>
                  </InfoCell>
                  <InfoCell fullWidth>
                    <span className="label">{t("portalInfo.tabs.address")}</span>
                    <span className="value">
                      {zipCode ? `[${zipCode}] ` : ""}
                      {address || ""} {detailedAddress || ""}
                      {!zipCode && !address && !detailedAddress ? "-" : ""}
                    </span>
                  </InfoCell>
                </>
              )}
            </InfoGrid>

            <DetailToggleButton
              type="button"
              onClick={() => setShowDetailInfo((prev) => !prev)}
              aria-expanded={showDetailInfo}
            >
              <span>
                {showDetailInfo ? t("portalInfo.hideDetailInfo") : t("portalInfo.showDetailInfo")}
              </span>
              {showDetailInfo ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </DetailToggleButton>

            {/* 상벌점 요약 바 */}
            <PointBar>
              <PointChip>
                <span className="title">{t("portalInfo.merit")}</span>
                <span className={`score ${hasMeritScore ? "merit" : ""}`}>
                  {meritPrefix}{animatedMeritPoints}
                </span>
              </PointChip>
              <PointChip>
                <span className="title">{t("portalInfo.generalDemerit")}</span>
                <span className={`score ${hasDemeritScore ? "demerit" : ""}`}>
                  {animatedDemeritPoints}
                </span>
              </PointChip>
              <PointChip>
                <span className="title">{t("portalInfo.nonOffsetDemerit")}</span>
                <span className={`score ${hasNonOffsetScore ? "fixed" : ""}`}>
                  {animatedNonOffsetPoints}
                </span>
              </PointChip>
            </PointBar>
          </CardContainer>
        </SectionBlock>
      )}

      {/* 2. 하단 탭 네비게이션 */}
      <SectionBlock as="section">
        <TabsWrapper>
          <TabsScrollContainer role="tablist" aria-label={t("portalInfo.pageTitle")}>
            <TabChip
              role="tab"
              aria-selected={activeTab === "reward"}
              $active={activeTab === "reward"}
              onClick={() => handleTabChange("reward")}
            >
              {t("portalInfo.pointsCount", { count: rewardList.length })}
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "inout"}
              $active={activeTab === "inout"}
              onClick={() => handleTabChange("inout")}
            >
              {t("portalInfo.tabs.stay")} ({inOutList.length})
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "pledge"}
              $active={activeTab === "pledge"}
              onClick={() => handleTabChange("pledge")}
            >
              {t("portalInfo.tabs.pledge")} {pledge ? "(1)" : "(0)"}
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "utility"}
              $active={activeTab === "utility"}
              onClick={() => handleTabChange("utility")}
            >
              {t("portalInfo.tabs.fee")} ({utilityList.length})
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "apply"}
              $active={activeTab === "apply"}
              onClick={() => handleTabChange("apply")}
            >
              {t("portalInfo.tabs.apply")} ({applyList.length})
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "payment"}
              $active={activeTab === "payment"}
              onClick={() => handleTabChange("payment")}
            >
              {t("portalInfo.tabs.payment")} ({paymentList.length})
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "academic"}
              $active={activeTab === "academic"}
              onClick={() => handleTabChange("academic")}
            >
              {t("portalInfo.tabs.academic")}
            </TabChip>
            <TabChip
              role="tab"
              aria-selected={activeTab === "address"}
              $active={activeTab === "address"}
              onClick={() => handleTabChange("address")}
            >
              {t("portalInfo.tabs.address")} ({addressList.length})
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
                        <span className="k">{t("portalInfo.zipCodeLabel")}</span>
                        <span className="v font-mono">{item.zipCode || "-"}</span>
                      </DetailRow>
                      <DetailRow>
                        <span className="k">{t("portalInfo.tabs.address")}</span>
                        <span className="v">{item.address || "-"}</span>
                      </DetailRow>
                      <DetailRow>
                        <span className="k">{t("portalInfo.tabs.detailAddress")}</span>
                        <span className="v">{item.detailedAddress || "-"}</span>
                      </DetailRow>
                      <DetailRow>
                        <span className="k">{t("portalInfo.tabs.guardianPhone")}</span>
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
                            <AccountCopyWrap>
                              <span className="v font-mono">{ut.virtualAccount}</span>
                              <CopyAccountButton
                                type="button"
                                onClick={() => handleCopyAccount(ut.virtualAccount!, idx)}
                                aria-label={t("portalInfo.copyAccount")}
                              >
                                {copiedAccountIdx === idx ? (
                                  <>
                                    <Check size={12} />
                                    <span>{t("portalInfo.copiedAccount")}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} />
                                    <span>{t("portalInfo.copyAccount")}</span>
                                  </>
                                )}
                              </CopyAccountButton>
                            </AccountCopyWrap>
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
                year={year}
                term={term}
                isLoadingPledge={tabLoading === "pledge"}
                isSubmitting={isSubmittingPledge}
                submitError={pledgeSubmitError}
                submitSuccessMessage={pledgeSubmitSuccess}
                onRefreshPledge={() => handleFetchTabSpecific("pledge")}
                onSubmitPledge={handleSubmitPledge}
                onSubmitClick={() => mixpanelTrack.dormitoryPledgeSubmitClicked()}
                onConfirmCancel={() => mixpanelTrack.dormitoryPledgeConfirmCancelled()}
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

      {isPortalAgentAvailable() && (
        <FloatingRefreshWrapper>
          <FloatingRefreshButton
            type="button"
            disabled={isLoading || isCoolingDown}
            $emphasized={isRefreshNeeded}
            onClick={loadDormitoryInfo}
          >
            <RefreshCw size={15} className={isLoading ? "spin" : ""} />
            <span>
              {!isLoading && isCoolingDown
                ? t("portalReauth.cooldownBtn", { sec: cooldownSec })
                : floatingButtonLabel}
            </span>
          </FloatingRefreshButton>
        </FloatingRefreshWrapper>
      )}

      <PortalReauthModal
        reason={reauthReason}
        isFreshmanAccount={isFreshmanAccount}
        onClose={() => setReauthReason(null)}
        onConfirm={(reason) => {
          setReauthReason(null);
          goToReauth(reason);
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
  padding: 12px ${MOBILE_PAGE_GUTTER} calc(96px + var(--safe-area-bottom, 0px));
  max-width: 600px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  box-sizing: border-box;
  min-width: 0;
  overflow-x: clip;

  @media ${DESKTOP_MEDIA} {
    max-width: 760px;
    padding: 20px 0 calc(104px + var(--safe-area-bottom, 0px));
  }
`;

const SyncStatusStrip = styled.div<{ $status: "error" | "empty" | "stale" | "fresh" }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 2px;
  width: 100%;
  box-sizing: border-box;
`;

const StatusLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
`;

const StatusDot = styled.span<{ $status: "error" | "empty" | "stale" | "fresh" }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background-color: ${({ $status }) =>
    $status === "error"
      ? "var(--text-error)"
      : $status === "stale"
        ? "var(--orange-500)"
        : $status === "fresh"
          ? "var(--green-500)"
          : "var(--text-disabled)"};
`;

const StatusMessage = styled.span`
  ${typography.caption1}
  font-weight: 600;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  word-break: keep-all;
`;

const StatusTimestamp = styled.span`
  ${typography.caption1}
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
`;

const EmptyDataSection = styled.div`
  padding: 28px 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-top: 1px solid var(--border-default);
  border-bottom: 1px solid var(--border-default);
`;

const EmptyDataTitle = styled.h2`
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
  word-break: keep-all;
`;

const EmptyDataDesc = styled.p`
  margin: 0;
  ${typography.body2}
  color: var(--text-secondary);
  line-height: 1.5;
  word-break: keep-all;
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
    font-variant-numeric: tabular-nums;
  }

  .dept-line {
    ${typography.caption1}
    color: var(--text-tertiary);
    word-break: keep-all;
  }

  .tags-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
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
    word-break: keep-all;
    overflow-wrap: anywhere;

    &.font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
  }
`;

const DetailToggleButton = styled.button`
  width: 100%;
  min-height: 40px;
  padding: 8px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background-color: var(--bg-base);
  border: none;
  border-top: 1px solid var(--border-default);
  color: var(--text-secondary);
  ${typography.caption1}
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: var(--bg-subtle);
  }
`;

const PointBar = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  width: 100%;
  box-sizing: border-box;
  padding: 12px 0;
  background-color: var(--bg-subtle);
  border-top: 1px solid var(--border-default);
`;

const PointChip = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  min-width: 0;

  & + & {
    border-left: 1px solid var(--border-default);
  }

  .title {
    ${typography.caption1}
    color: var(--text-tertiary);
    word-break: keep-all;
    text-align: center;
  }

  .score {
    ${typography.heading2}
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);

    &.merit { color: var(--text-brand); }
    &.demerit { color: var(--text-error); }
    &.fixed { color: var(--text-warn); }
  }
`;

const TabsWrapper = styled.div`
  position: sticky;
  top: calc(70px + var(--safe-area-top, 0px));
  z-index: 10;
  background: var(--page-bg, var(--layout-bg, #f9fafb));
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  padding: 4px 0;

  &::after {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 24px;
    pointer-events: none;
    background: linear-gradient(to right, transparent, var(--page-bg, var(--layout-bg, #f9fafb)));
  }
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
  padding: 4px 24px 6px 0;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
`;

const TabChip = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 7px 14px;
  ${typography.label3}
  font-weight: ${({ $active }) => ($active ? "700" : "500")};
  color: ${({ $active }) => ($active ? "var(--text-inverse)" : "var(--text-secondary)")};
  background-color: ${({ $active }) => ($active ? "var(--text-primary)" : "var(--bg-muted)")};
  border: 1px solid ${({ $active }) => ($active ? "transparent" : "var(--border-default)")};
  border-radius: var(--radius-full);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;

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
    word-break: keep-all;
    overflow-wrap: anywhere;

    &.font-bold {
      font-weight: 600;
    }

    &.font-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
  }
`;

const AccountCopyWrap = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  justify-content: flex-end;
`;

const CopyAccountButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background-color: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: var(--bg-muted);
  }
`;

const FloatingRefreshWrapper = styled.div`
  position: fixed;
  bottom: calc(20px + var(--safe-area-bottom, 0px));
  left: 50%;
  transform: translateX(-50%);
  z-index: 990;
  pointer-events: none;
`;

const FloatingRefreshButton = styled.button<{ $emphasized: boolean }>`
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 999px;
  border: 1px solid ${({ $emphasized }) => ($emphasized ? "transparent" : "var(--border-default)")};
  background-color: ${({ $emphasized }) =>
    $emphasized ? "var(--interactive-primary)" : "var(--bg-base)"};
  color: ${({ $emphasized }) =>
    $emphasized ? "var(--text-inverse)" : "var(--text-primary)"};
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
  transition:
    background-color 0.15s ease,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  -webkit-tap-highlight-color: transparent;

  &:hover:not(:disabled) {
    background-color: ${({ $emphasized }) =>
      $emphasized ? "var(--interactive-primary-hover)" : "var(--bg-subtle)"};
  }

  &:active:not(:disabled) {
    transform: scale(0.96);
  }

  &:disabled {
    opacity: 0.7;
    cursor: default;
  }

  .spin {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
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

const PreviewModeBanner = styled.div`
  ${typography.caption1}
  width: 100%;
  box-sizing: border-box;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background-color: var(--bg-subtle);
  border: 1px solid var(--border-default);
  color: var(--text-secondary);
  font-weight: 600;
  word-break: keep-all;
`;
