import useUserStore from "@/stores/useUserStore";
import { secureStorage } from "@/utils/secureStorage";
import { mixpanelTrack } from "@/utils/mixpanel";
import {
  parseAcademicBasicInfo,
  parseTimetableList,
  parseTlsnTimetableList,
  parseFullAcademicReport,
  parseDormitoryStudentInfo,
  parseNexacroDatasets,
  parseSsvTransactionResult,
  isPledgeConsented,
  type ErpResponseFormat,
  TimetableCourseItem,
  FullAcademicReport,
  DormitoryStudentInfo,
  DormitoryPledgeItem,
} from "@/utils/ssvParser";
import {
  DormitoryAdminDatasetType,
  ParsedAdminDormitoryResult,
  parseAdminDormitoryBatchPayload,
} from "@/utils/dormitoryAdminParser";
import {
  DormitoryPassResult,
  parseDormitoryPassBatchPayload,
} from "@/utils/dormitoryPassParser";

/**
 * 로그인 세션 또는 로컬 스토리지에서 현재 사용자 학번을 안전하게 추출
 */
export function resolveCurrentStudentId(): string {
  try {
    const userStoreState = useUserStore.getState();
    const userInfo = userStoreState?.userInfo as { studentNumber?: string; studentId?: string } | undefined;
    if (userInfo?.studentNumber) {
      return String(userInfo.studentNumber).trim();
    }
    if (userInfo?.studentId) {
      return String(userInfo.studentId).trim();
    }
  } catch (err) {
    console.debug("[mobileAgentBridge] Failed to read studentId from userStore:", err);
  }
  try {
    const portalSaved = secureStorage.getItemSync<unknown>("portal_student_info") || localStorage.getItem("portal_student_info");
    if (portalSaved) {
      const parsed = (typeof portalSaved === "string" ? JSON.parse(portalSaved) : portalSaved) as Record<string, unknown>;
      const sid = parsed.studentId || parsed.stuno || "";
      if (sid) return String(sid).trim();
    }
  } catch (err) {
    console.debug("[mobileAgentBridge] Failed to read studentId from portal_student_info:", err);
  }
  try {
    const dormSaved = secureStorage.getItemSync<unknown>("portal_dormitory_student_info") || localStorage.getItem("portal_dormitory_student_info");
    if (dormSaved) {
      const parsed = (typeof dormSaved === "string" ? JSON.parse(dormSaved) : dormSaved) as {
        studentId?: unknown;
        profile?: { studentId?: unknown };
      };
      const sid = parsed.studentId || parsed.profile?.studentId || "";
      if (sid) return String(sid).trim();
    }
  } catch (err) {
    console.debug("[mobileAgentBridge] Failed to read studentId from portal_dormitory_student_info:", err);
  }
  try {
    const portalSid = localStorage.getItem("portal_student_id");
    if (portalSid && portalSid.trim()) return portalSid.trim();
  } catch (err) {
    console.debug("[mobileAgentBridge] Failed to read portal_student_id from localStorage:", err);
  }
  return "";
}

export interface AcademicInfoData {
  studentId: string;
  koreanName: string;
  departmentName: string;
  collegeName?: string;
  enrollmentStatus: string;
  completedSemesterCount?: string;
  acquiredCredits: string;
  gradeAverage: string;
  advisorProfessorName?: string;
  entranceDate?: string;
  latestEnrollmentChange?: string;
  displayFields?: Record<string, string>;
  rawFields: Record<string, string>;
}

/**
 * AI 요청에 포함해도 되는 비식별 학적 요약만 만든다.
 * 원본 학번·이름·지도교수 등 개인 식별 정보는 이 경계를 절대 넘지 않는다.
 */
function toAnonymousAcademicContext(data: Record<string, unknown>) {
  const studentId = String(data.studentId || data.student_id || "");
  const entryYear = /^\d{4}/.test(studentId) ? studentId.slice(0, 4) : undefined;
  const dept = String(data.departmentName || data.majorName || data.department_name || "");
  const status = String(data.enrollmentStatus || data.enrollmentStatusName || data.enrollment_status || "재학");

  return {
    ...(entryYear ? { entryYear } : {}),
    departmentName: dept,
    ...(data.collegeName ? { collegeName: data.collegeName } : {}),
    enrollmentStatus: status,
    ...(data.completedSemesterCount ? { completedSemesterCount: String(data.completedSemesterCount) } : {}),
    acquiredCredits: String(data.acquiredCredits || "0"),
    gradeAverage: String(data.gradeAverage || "0.0"),
    ...(data.entranceDate ? { entranceDate: String(data.entranceDate).slice(0, 4) } : {}),
    ...(data.latestEnrollmentChange ? { latestEnrollmentChange: data.latestEnrollmentChange } : {}),
    ...(data.advisorProfessorName ? { advisorProfessorName: data.advisorProfessorName } : {}),
  };
}

/**
 * UI 표시 및 안전한 캐싱을 위한 정제 학적 정보 생성.
 * rawFields 등 저수준 프로토콜 파편 및 불필요한 민감 필드를 배제합니다.
 */
export function toSanitizedAcademicDisplay(data: Record<string, unknown> | null | undefined) {
  if (!data) return undefined;
  const raw = (data.rawFields && typeof data.rawFields === "object"
    ? data.rawFields
    : {}) as Record<string, unknown>;
  return {
    studentId: String(data.studentId || raw.stuno || ""),
    koreanName: String(data.koreanName || raw.korNm || ""),
    departmentName: String(data.departmentName || raw.deptNm || ""),
    collegeName: String(data.collegeName || ""),
    enrollmentStatus: String(data.enrollmentStatus || "재학"),
    acquiredCredits: String(data.acquiredCredits || raw.acqHp || "0"),
    gradeAverage: String(data.gradeAverage || raw.mrksAvg || "0.0"),
    advisorProfessorName: String(data.advisorProfessorName || ""),
    completedSemesterCount: String(data.completedSemesterCount || raw.mrksCptnTmCnt || ""),
  };
}

export interface PortalDiagnosticMeta {
  requestedYear?: string;
  requestedTerm?: string;
  menuId?: string;
  pgmId?: string;
  responseFormat?: ErpResponseFormat;
  erpErrorCode?: number | null;
  responsePreview?: string;
  payloadType?: string;
  rawConsentStatus?: string;
  verifyConsentStatus?: string;
  hasVerifyPledge?: boolean;
  documentLength?: number;
}

export interface AgentActionResult<T = unknown> {
  success: boolean;
  data?: T;
  errorCode?: string;
  errorMessage?: string;
  /** 앱이 실패 후 대기 중(PORTAL_COOLDOWN)일 때 다시 조회할 수 있기까지 남은 초 */
  retryAfterSec?: number;
  /** 앱이 기록한 포털 로그인·ERP 조회 시간 요약(사생 정보 조회 성공 시) */
  timings?: PortalTimingSummary;
  /** Mixpanel 진단용 비식별 메타 정보 */
  diagnostics?: PortalDiagnosticMeta;
}

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

import { summarizePortalTimings, type PortalTimingSummary } from "@/utils/portalTimings";
import {
  createWebBridgeClient,
  isMobileAppEnvironment,
  isExtensionAgentEnvironment,
  isLocalActionRunnerAvailable,
} from '@inu-appcenter/inu-action-core/web';

export const isPortalAgentAvailable = isLocalActionRunnerAvailable;

export {
  isMobileAppEnvironment,
  isExtensionAgentEnvironment,
};

const unidormWebBridge = createWebBridgeClient({
  unavailableMessage:
    '유니돔 모바일 앱 또는 PC 크롬 확장(인천대 서비스 연동 도우미) 환경에서만 학교 시스템 직접 연동이 가능합니다.',
  nativeEventNames: ['unidormAgentResult', 'intipAgentResult'],
  onError: (info) => {
    mixpanelTrack.nativeBridgeError(info);
  },
});

const BACKGROUND_TIMEOUT_MESSAGE =
  "화면을 벗어나 조회가 중단되었습니다. 화면을 유지한 채 다시 시도해 주세요.";

async function sendBridgeAction<T = unknown>(
  type: string,
  payload?: unknown,
  timeoutMs = 15000
): Promise<AgentActionResult<T>> {
  const startedAt = Date.now();
  const canListenVisibility =
    typeof document !== "undefined" &&
    typeof document.addEventListener === "function" &&
    typeof document.removeEventListener === "function";
  let wasHidden =
    typeof document !== "undefined" && document.visibilityState === "hidden";
  const handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      wasHidden = true;
    }
  };
  if (canListenVisibility) {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  let res: AgentActionResult<T>;
  try {
    res = await unidormWebBridge.sendAction<T>(type, payload, timeoutMs);
  } finally {
    if (canListenVisibility) {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  }

  const durationMs = Date.now() - startedAt;

  if (res.success) {
    // 고빈도 단순 상태 확인 외에 유의미한 브릿지 액션 성공 시간을 기록
    if (type !== "checkPortalAccount" && type !== "checkLibraryAccount" && type !== "checkLmsAccount") {
      mixpanelTrack.agentBridgeActionCompleted({
        actionType: type,
        durationMs,
        timeoutMs,
      });
    }
    return res;
  }

  // 앱은 대기 시간을 응답 data(executeAgentAction은 결과 전체)에 담아 보낸다.
  const retryAfterSec = Number((res.data as { retryAfterSec?: unknown } | undefined)?.retryAfterSec);
  const hasRetryAfter = Number.isFinite(retryAfterSec) && retryAfterSec > 0;
  const withCooldown = hasRetryAfter ? { ...res, retryAfterSec } : res;
  const finalResult =
    withCooldown.errorCode === "TIMEOUT" && wasHidden
      ? {
          ...withCooldown,
          errorMessage: BACKGROUND_TIMEOUT_MESSAGE,
        }
      : withCooldown;

  mixpanelTrack.agentBridgeActionFailed({
    actionType: type,
    errorCode: finalResult.errorCode || "UNKNOWN",
    errorMessage: finalResult.errorMessage || "알 수 없는 오류",
    durationMs,
    timeoutMs,
    wasHidden,
    ...(hasRetryAfter ? { retryAfterSec } : {}),
  });

  return finalResult;
}

/**
 * 모바일 사생증 등 보안 화면 캡처 및 화면 녹화 방지(FLAG_SECURE) 활성화/해제
 */
export function setScreenCapturePrevented(enabled: boolean): void {
  if (!isMobileAppEnvironment()) return;
  try {
    window.ReactNativeWebView?.postMessage(
      JSON.stringify({
        type: "setScreenCapturePrevented",
        payload: { enabled },
      })
    );
  } catch (e) {
    console.warn("[mobileAgentBridge] setScreenCapturePrevented failed:", e);
    mixpanelTrack.screenCaptureGuardFailed({
      enabled,
      errorMessage: e instanceof Error ? e.message : String(e),
    });
  }
}

/**
 * 포털 계정(학번/비밀번호) 기기 내 등록 여부 확인
 */
export async function checkPortalAccountLinked(): Promise<{ linked: boolean; studentId?: string }> {
  const res = await sendBridgeAction<{ linked: boolean; studentId?: string }>('checkPortalAccount');
  if (res.success && res.data?.studentId) {
    try {
      localStorage.setItem('portal_student_id', res.data.studentId);
    } catch (err) {
      console.debug("[mobileAgentBridge] Failed to cache portal_student_id:", err);
    }
  }
  return {
    linked: Boolean(res.success && res.data?.linked),
    studentId: res.data?.studentId,
  };
}

/**
 * 포털 계정(학번/비밀번호) 기기 보안 저장소에 1회 등록
 */
export async function savePortalAccount(studentId: string, password: string): Promise<AgentActionResult<{ linked: boolean }>> {
  return sendBridgeAction<{ linked: boolean }>('savePortalAccount', { studentId, password });
}

/**
 * 포털 계정 등록 해제 (기기 보안 저장소 삭제)
 */
export async function deletePortalAccount(): Promise<AgentActionResult<{ linked: boolean }>> {
  return sendBridgeAction<{ linked: boolean }>('deletePortalAccount');
}

let inflightAcademicPromise: Promise<AgentActionResult<AcademicInfoData>> | null = null;

/**
 * 모바일 앱 백그라운드 SSO를 통해 최신 학적 정보 조회 실행 및 웹 중앙화 파서 적용
 */
export async function fetchAcademicInfoFromApp(forceRefresh = false): Promise<AgentActionResult<AcademicInfoData>> {
  if (inflightAcademicPromise && !forceRefresh) {
    return inflightAcademicPromise;
  }

  inflightAcademicPromise = (async () => {
    try {
      // The native SSO flow can include portal login and an ERP redirect. Its own
      // scraper budget is 35 seconds, so this must remain longer than that budget.
      const bridgeRes = await sendBridgeAction<unknown>('fetchAcademicInfo', null, 45000);
      if (!bridgeRes.success) {
        return {
          success: false,
          errorCode: bridgeRes.errorCode,
          errorMessage: bridgeRes.errorMessage,
          retryAfterSec: bridgeRes.retryAfterSec,
        };
      }

      try {
        const resData = bridgeRes.data as { rawSsv?: unknown; studentId?: unknown } | string | undefined;
        const rawPayload = (typeof resData === 'object' && resData !== null && resData.rawSsv) || resData;
        if (typeof rawPayload === 'string') {
          const parsed = parseAcademicBasicInfo(rawPayload);
          return {
            success: true,
            data: parsed as unknown as AcademicInfoData,
          };
        } else if (rawPayload && typeof rawPayload === 'object' && 'studentId' in rawPayload && rawPayload.studentId) {
          // 이미 파싱된 객체인 경우 (하위 호환)
          return {
            success: true,
            data: rawPayload as AcademicInfoData,
          };
        } else {
          throw new Error('ERP 원본 학적 응답 데이터가 비어있습니다.');
        }
      } catch (err: unknown) {
        return {
          success: false,
          errorCode: 'ERP_ERROR',
          errorMessage: err instanceof Error ? err.message : '학적 데이터 파싱 오류',
        };
      }
    } finally {
      inflightAcademicPromise = null;
    }
  })();

  return inflightAcademicPromise;
}

/**
 * 모바일 앱 백그라운드 SSO를 통해 포털 ERP에서 학생별 수강신청/시간표 목록 조회 및 파싱
 * (개인학적조회 M002043/P001878 수강탭 기반)
 */
export async function fetchStudentTimetableFromApp(params?: {
  yy?: string;
  tmGbn?: string;
  stuno?: string;
}): Promise<AgentActionResult<TimetableCourseItem[]>> {
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();
  const instruction = {
    actionId: 'PORTAL_GET_STUDENT_TIMETABLE',
    authDomain: 'PORTAL',
    request: {
      url: 'https://erp.inu.ac.kr:8443/uni/sreg/TsimCtr/findTlsnAplyDetaCtntList.do?menuId=M002043&pgmId=P001878',
      method: 'POST',
      datasetName: 'DS_COND02',
      params: {
        menuId: 'M002043',
        pgmId: 'P001878',
        ...(params?.yy ? { yy: params.yy } : {}),
        ...(params?.tmGbn ? { tmGbn: params.tmGbn } : {}),
        ...(targetStuno ? { stuno: targetStuno } : {}),
      },
      data: {
        ...(params?.yy ? { yy: params.yy } : {}),
        ...(params?.tmGbn ? { tmGbn: params.tmGbn } : {}),
        ...(targetStuno ? { stuno: targetStuno } : {}),
      },
    },
  };

  const res = await sendBridgeAction<unknown>('executeAgentAction', { instruction }, 45000);
  if (!res.success) {
    return {
      success: false,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      retryAfterSec: res.retryAfterSec,
    };
  }

  try {
    let rawPayload: unknown = res.data;
    if (typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)) {
      const record = rawPayload as Record<string, unknown>;
      if (typeof record.timetableSsv === 'string') {
        rawPayload = record.timetableSsv;
      } else if (typeof record.ssv === 'string') {
        rawPayload = record.ssv;
      } else if (typeof record.rawSsv === 'string') {
        rawPayload = record.rawSsv;
      } else if (typeof record.data === 'string') {
        rawPayload = record.data;
      }
    }

    if (typeof rawPayload === 'string') {
      // 신규 개인학적조회 수강탭 우선 시도 후 fallback
      let parsed = parseTlsnTimetableList(rawPayload);
      if (parsed.length === 0) {
        parsed = parseTimetableList(rawPayload);
      }
      return {
        success: true,
        data: parsed,
      };
    } else if (Array.isArray(rawPayload)) {
      return {
        success: true,
        data: rawPayload as TimetableCourseItem[],
      };
    } else {
      throw new Error('포털 시간표 원본 응답 데이터가 비어있습니다.');
    }
  } catch (err: unknown) {
    return {
      success: false,
      errorCode: 'ERP_ERROR',
      errorMessage: err instanceof Error ? err.message : '포털 시간표 파싱 오류',
    };
  }
}

/**
 * 파싱된 사생 정보가 실제로 유효한 학생/사생 데이터를 포함하는지 판별합니다.
 * 배치 요청이 전부 빈 문자열로 돌아온 경우(EMPTY_ERP_RESPONSE)를 구분하기 위해 사용합니다.
 */
export function hasValidDormitorySyncData(
  info: DormitoryStudentInfo | null | undefined
): boolean {
  return Boolean(
    info &&
      (info.hasData ||
        info.studentId ||
        info.studentName ||
        info.profile?.studentId ||
        info.profile?.name ||
        (info.rawFields && Object.keys(info.rawFields).length > 0))
  );
}

interface ErpBatchErrorDetail {
  message: string;
  responseFormat?: ErpResponseFormat;
  erpErrorCode?: number | null;
  responsePreview?: string;
}

function unwrapBridgePayloadObject(rawPayload: unknown): Record<string, unknown> | null {
  if (typeof rawPayload === "string") {
    const trimmed = rawPayload.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload)) {
    return rawPayload as Record<string, unknown>;
  }
  return null;
}

function extractErpBatchError(rawPayload: unknown): ErpBatchErrorDetail | null {
  const candidates: string[] = [];
  const objPayload = unwrapBridgePayloadObject(rawPayload);
  if (objPayload) {
    for (const val of Object.values(objPayload)) {
      if (typeof val === "string" && val.trim()) {
        candidates.push(val);
      }
    }
  } else if (typeof rawPayload === "string" && rawPayload.trim()) {
    candidates.push(rawPayload);
  }

  for (const raw of candidates) {
    if (raw.includes("파라미터 변경이 시도")) {
      return {
        message: "ERP 세션이 만료되었거나 파라미터 오류가 발생했습니다. 잠시 후 다시 시도해주세요.",
      };
    }
    if (raw.includes("ErrorCode")) {
      const tx = parseSsvTransactionResult(raw);
      if (!tx.ok && tx.errorMessage) {
        return {
          message: tx.errorMessage,
          responseFormat: tx.responseFormat,
          erpErrorCode: tx.rawErrorCode,
          responsePreview: tx.responsePreview,
        };
      }
    }
  }

  return null;
}

/**
 * 포털 학기 코드/한글명을 표준 학기 코드("10" | "20" | "30" | "40")로 정규화합니다.
 */
export function normalizeDormitoryTermCode(
  rawTerm?: string,
  rawFields?: Record<string, string>,
): string {
  const fromField = (rawFields?.["tmGbn"] || "").trim();
  if (fromField === "10" || fromField === "20" || fromField === "30" || fromField === "40") {
    return fromField;
  }

  const normalized = (rawTerm || "").trim();
  if (normalized === "10" || normalized === "20" || normalized === "30" || normalized === "40") {
    return normalized;
  }
  switch (normalized) {
    case "1학기":
    case "1":
      return "10";
    case "2학기":
    case "2":
      return "20";
    case "여름학기":
    case "여름":
      return "30";
    case "겨울학기":
    case "겨울":
      return "40";
    default:
      return "";
  }
}

function extractValidDormitoryYear(raw?: string): string {
  const trimmed = (raw || "").trim();
  return /^20\d{2}$/.test(trimmed) ? trimmed : "";
}

/**
 * findBasiYyTmComboList.do 응답(DS_YY_TMGBN)에서 유효한 기준 연도·학기를 추출합니다.
 * yy="9999" 등 전체 조회 센티넬 값은 빈 문자열로 반환합니다.
 */
export function extractBaseYearTermFromSsv(rawSsv: string): { yy: string; tmGbn: string } {
  if (!rawSsv || typeof rawSsv !== "string") {
    return { yy: "", tmGbn: "" };
  }
  try {
    const datasets = parseNexacroDatasets(rawSsv);
    const row = datasets["DS_YY_TMGBN"]?.[0];
    if (!row) return { yy: "", tmGbn: "" };
    return {
      yy: extractValidDormitoryYear(row["yy"]),
      tmGbn: normalizeDormitoryTermCode(row["tmGbnNm"] || row["tmGbn"], row),
    };
  } catch {
    return { yy: "", tmGbn: "" };
  }
}

function mergePortalTimings(
  first?: PortalTimingSummary,
  second?: PortalTimingSummary,
): PortalTimingSummary | undefined {
  if (!first) return second;
  if (!second) return first;

  const sumOptional = (a?: number, b?: number): number | undefined => {
    if (a === undefined && b === undefined) return undefined;
    return (a ?? 0) + (b ?? 0);
  };

  const firstSlowMs = first.slowestRequestMs;
  const secondSlowMs = second.slowestRequestMs;
  const useSecondSlowest =
    secondSlowMs !== undefined && (firstSlowMs === undefined || secondSlowMs > firstSlowMs);

  return {
    loginSsoMs: sumOptional(first.loginSsoMs, second.loginSsoMs),
    erpTotalMs: sumOptional(first.erpTotalMs, second.erpTotalMs),
    erpRequestCount: sumOptional(first.erpRequestCount, second.erpRequestCount),
    slowestRequestKey: useSecondSlowest ? second.slowestRequestKey : first.slowestRequestKey,
    slowestRequestMs: useSecondSlowest ? secondSlowMs : firstSlowMs,
    ...(second.stoppedEarly || first.stoppedEarly
      ? { stoppedEarly: second.stoppedEarly || first.stoppedEarly }
      : {}),
  };
}

/**
 * 현재 월 기준 생활원 기본 학기 코드(tmGbn) 계산.
 * 종강/입사 시즌 대칭 기준: 2~5월(1학기 "10"), 6~7월(여름 "30"), 8~11월(2학기 "20"), 12~1월(겨울 "40").
 */
export function resolveDefaultDormitoryTerm(date: Date = new Date()): string {
  const month = date.getMonth() + 1;
  if (month >= 2 && month <= 5) return "10";
  if (month === 6 || month === 7) return "30";
  if (month >= 8 && month <= 11) return "20";
  return "40";
}

/**
 * 현재 시점 기준 생활원 기본 연도·학기(yy, tmGbn) 계산.
 * 1월의 겨울학기("40")는 학사 기준 전년도 겨울학기이므로 year - 1로 보정한다.
 */
export function resolveDefaultDormitoryYearTerm(
  date: Date = new Date(),
): { yy: string; tmGbn: string } {
  const month = date.getMonth() + 1;
  const tmGbn = resolveDefaultDormitoryTerm(date);
  const year = month === 1 && tmGbn === "40" ? date.getFullYear() - 1 : date.getFullYear();
  return {
    yy: String(year),
    tmGbn,
  };
}

/**
 * 현재 시점에 유효할 수 있는 생활원 사생 학기 후보(최신 학기 우선)를 반환합니다.
 * - 입사서약서 사전 오픈 학기(방학·새 학기 전환기)를 1순위로 조회
 * - 직전 학기 및 24주 장기입사 유효 기간(2학기→익년 2월, 1학기→당해 8월)을 후순위로 함께 조회
 */
export function resolveDormitoryCandidateYearTerms(
  date: Date = new Date(),
): Array<{ yy: string; tmGbn: string }> {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;

  if (month === 1) {
    const prevYear = String(year - 1);
    return [
      { yy: prevYear, tmGbn: "40" },
      { yy: prevYear, tmGbn: "20" },
    ];
  }
  if (month >= 2 && month <= 5) {
    const currYear = String(year);
    const prevYear = String(year - 1);
    return [
      { yy: currYear, tmGbn: "10" },
      { yy: prevYear, tmGbn: "40" },
      { yy: prevYear, tmGbn: "20" },
    ];
  }
  if (month === 6 || month === 7) {
    const currYear = String(year);
    return [
      { yy: currYear, tmGbn: "30" },
      { yy: currYear, tmGbn: "10" },
    ];
  }
  if (month >= 8 && month <= 11) {
    const currYear = String(year);
    return [
      { yy: currYear, tmGbn: "20" },
      { yy: currYear, tmGbn: "30" },
      { yy: currYear, tmGbn: "10" },
    ];
  }
  const currYear = String(year);
  return [
    { yy: currYear, tmGbn: "40" },
    { yy: currYear, tmGbn: "20" },
  ];
}

function hasDormitoryMainRows(rawSsv: unknown): boolean {
  if (typeof rawSsv !== "string" || !rawSsv.trim()) return false;
  try {
    const datasets = parseNexacroDatasets(rawSsv);
    return (datasets["DS_DMTY209"]?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

const KNOWN_DORM_BATCH_KEYS = [
  "mainInfo",
  "academicInfo",
  "tab01Addr",
  "tab02Reward",
  "tab03InOut",
  "tab04Apply",
  "tab05Pay",
  "tab07Utility",
  "tab07Pledge",
  "ssv",
] as const;

function selectEffectiveDormitoryBatchPayload(
  rawPayload: unknown,
  candidates: Array<{ yy: string; tmGbn: string }>,
): {
  normalizedPayload: string | Record<string, unknown>;
  winner: { yy: string; tmGbn: string };
  winnerIndex: number;
  hasMainRows: boolean;
} {
  const fallbackWinner = candidates[0] ?? resolveDefaultDormitoryYearTerm();
  const obj = unwrapBridgePayloadObject(rawPayload);
  if (!obj) {
    return {
      normalizedPayload: typeof rawPayload === "string" ? rawPayload : "",
      winner: fallbackWinner,
      winnerIndex: 0,
      hasMainRows: hasDormitoryMainRows(rawPayload),
    };
  }

  const hasAnyBatchKey =
    KNOWN_DORM_BATCH_KEYS.some((key) => key in obj) ||
    Object.keys(obj).some((key) => key.startsWith("mainInfoAlt"));
  if (!hasAnyBatchKey) {
    return {
      normalizedPayload: obj,
      winner: fallbackWinner,
      winnerIndex: 0,
      hasMainRows: false,
    };
  }

  let winnerIndex = -1;
  for (let i = 0; i < candidates.length; i += 1) {
    const mainKey = i === 0 ? "mainInfo" : `mainInfoAlt${i}`;
    if (hasDormitoryMainRows(obj[mainKey])) {
      winnerIndex = i;
      break;
    }
  }

  const pickIdx = winnerIndex >= 0 ? winnerIndex : 0;
  const mainKey = pickIdx === 0 ? "mainInfo" : `mainInfoAlt${pickIdx}`;
  const addrKey = pickIdx === 0 ? "tab01Addr" : `tab01AddrAlt${pickIdx}`;
  const rewardKey = pickIdx === 0 ? "tab02Reward" : `tab02RewardAlt${pickIdx}`;

  // ssvParser의 동일 데이터셋 덮어쓰기(DS_DMTY209, TAB01, TAB02)와 네이티브 ssv 중복 키를 차단하기 위해
  // 선택된 학기 후보 1개의 정식 키만 남긴다.
  const cleaned: Record<string, unknown> = {
    mainInfo:
      typeof obj[mainKey] === "string"
        ? obj[mainKey]
        : pickIdx === 0 && typeof obj.ssv === "string"
          ? obj.ssv
          : "",
    tab01Addr: typeof obj[addrKey] === "string" ? obj[addrKey] : "",
    tab02Reward: typeof obj[rewardKey] === "string" ? obj[rewardKey] : "",
  };

  for (const sharedKey of [
    "academicInfo",
    "tab03InOut",
    "tab04Apply",
    "tab05Pay",
    "tab07Utility",
    "tab07Pledge",
  ] as const) {
    if (typeof obj[sharedKey] === "string") {
      cleaned[sharedKey] = obj[sharedKey];
    }
  }

  if (obj.timings !== undefined) {
    cleaned.timings = obj.timings;
  }

  return {
    normalizedPayload: cleaned,
    winner: candidates[pickIdx] ?? fallbackWinner,
    winnerIndex,
    hasMainRows: winnerIndex >= 0,
  };
}

/**
 * 모바일 앱 백그라운드 브릿지를 통해 포털 ERP에서 생활원 사생정보조회(학생) 및 파싱
 * (부속행정 > 생활원 > 사생관리 > 사생정보조회)
 *
 * 단 1회 포털 로그인(1-Pass 배치) 안에서 현재 유효 가능한 학기 후보(최신 학기 우선)의
 * mainInfo·tab01Addr·tab02Reward와 전 학기 공통 academicInfo·tab03InOut·tab04Apply·tab05Pay를 일괄 조회합니다.
 */
export async function fetchDormitoryStudentInfoFromApp(params?: {
  yy?: string;
  tmGbn?: string;
  stuno?: string;
  includeHeavyTabs?: boolean;
}): Promise<AgentActionResult<DormitoryStudentInfo>> {
  const defaultYearTerm = resolveDefaultDormitoryYearTerm();
  const explicitYy = extractValidDormitoryYear(params?.yy);
  const explicitTmGbn = normalizeDormitoryTermCode(params?.tmGbn);
  const hasExplicitTerm = Boolean(explicitYy || explicitTmGbn);
  const candidates = hasExplicitTerm
    ? [
        {
          yy: explicitYy || defaultYearTerm.yy,
          tmGbn: explicitTmGbn || defaultYearTerm.tmGbn,
        },
      ]
    : resolveDormitoryCandidateYearTerms();
  const primaryCandidate = candidates[0] ?? defaultYearTerm;
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();

  if (!targetStuno) {
    return {
      success: false,
      errorCode: "MISSING_STUDENT_ID",
      errorMessage: "학번 정보가 확인되지 않아 조회를 안전하게 중단했습니다. 학적 정보를 먼저 조회해주세요.",
    };
  }

  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const buildDormCondBody = (yy: string, tmGbn: string) =>
    `Dataset:DS_COND${RS}_RowType_${US}stuno${US}persNo${US}yy${US}tmGbn${RS}N${US}${targetStuno}${US}${targetStuno}${US}${yy}${US}${tmGbn}${RS}`;
  const primaryCondBody = buildDormCondBody(primaryCandidate.yy, primaryCandidate.tmGbn);
  const academicCondBody = `Dataset:DS_COND${RS}_RowType_${US}stuno${US}korNm${US}gbn${US}colgGrscCd${US}colgCd${US}earnMintStom${RS}U${US}${targetStuno}${US}\x03${US}\x03${US}\x03${US}\x03${US}1${RS}`;

  const mainRequests = candidates.map((cand, idx) => ({
    key: idx === 0 ? "mainInfo" : `mainInfoAlt${idx}`,
    url: "/aff/dmty/Dmsm0120Ctr/findDmty209List.do",
    menuId: "M001035",
    pgmId: "P000886",
    body: buildDormCondBody(cand.yy, cand.tmGbn),
  }));

  const termScopedTabRequests = candidates.flatMap((cand, idx) => {
    const suffix = idx === 0 ? "" : `Alt${idx}`;
    const body = buildDormCondBody(cand.yy, cand.tmGbn);
    return [
      {
        key: `tab01Addr${suffix}`,
        url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab01.do",
        menuId: "M001035",
        pgmId: "P000886",
        body,
      },
      {
        key: `tab02Reward${suffix}`,
        url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab02.do",
        menuId: "M001035",
        pgmId: "P000886",
        body,
      },
    ];
  });

  // 화면 판별에 필수인 mainInfo 후보군·학적·전 학기 입퇴사/신청/납부 이력을 앞쪽에 배치한다.
  const coreBatchRequests = [
    ...mainRequests,
    {
      key: "academicInfo",
      url: "/uni/sreg/TsimCtr/findBaseSchregInfoOne.do",
      menuId: "M002043",
      pgmId: "P001878",
      body: academicCondBody,
    },
    {
      key: "tab03InOut",
      url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab03.do",
      menuId: "M001035",
      pgmId: "P000886",
      body: primaryCondBody,
    },
    {
      key: "tab04Apply",
      url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab04.do",
      menuId: "M001035",
      pgmId: "P000886",
      body: primaryCondBody,
    },
    {
      key: "tab05Pay",
      url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab05.do",
      menuId: "M001035",
      pgmId: "P000886",
      body: primaryCondBody,
    },
    ...termScopedTabRequests,
    ...(params?.includeHeavyTabs
      ? [
          {
            key: "tab07Utility",
            url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab07.do",
            menuId: "M001035",
            pgmId: "P000886",
            body: primaryCondBody,
          },
          {
            key: "tab07Pledge",
            url: "/aff/dmty/Dmsm0120Ctr/findJoinPledgeData.do",
            menuId: "M001035",
            pgmId: "P000886",
            body: primaryCondBody,
          },
        ]
      : []),
  ];

  const instruction = {
    actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
    authDomain: "PORTAL",
    request: {
      url: "https://erp.inu.ac.kr:8443/aff/dmty/Dmsm0120Ctr/findDmty209List.do?menuId=M001035&pgmId=P000886",
      method: "POST",
      datasetName: "DS_COND",
      params: {
        menuId: "M001035",
        pgmId: "P000886",
        yy: primaryCandidate.yy,
        tmGbn: primaryCandidate.tmGbn,
        ...(targetStuno ? { stuno: targetStuno, persNo: targetStuno } : {}),
      },
      data: {
        yy: primaryCandidate.yy,
        tmGbn: primaryCandidate.tmGbn,
        ...(targetStuno ? { stuno: targetStuno, persNo: targetStuno } : {}),
      },
      batchRequests: coreBatchRequests,
    },
  };

  const baseDiagnostics: PortalDiagnosticMeta = {
    requestedYear: primaryCandidate.yy,
    requestedTerm: primaryCandidate.tmGbn,
    menuId: "M001035",
    pgmId: "P000886",
  };

  const res = await sendBridgeAction<unknown>("executeAgentAction", { instruction }, 50000);
  let timings = summarizePortalTimings(res.data);
  if (!res.success) {
    return {
      success: false,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      retryAfterSec: res.retryAfterSec,
      timings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof res.data,
      },
    };
  }

  try {
    const selection = selectEffectiveDormitoryBatchPayload(res.data, candidates);
    let effectivePayload = selection.normalizedPayload;
    const resolvedDiagnostics: PortalDiagnosticMeta = {
      ...baseDiagnostics,
      requestedYear: selection.winner.yy,
      requestedTerm: selection.winner.tmGbn,
      payloadType: typeof res.data,
    };

    // includeHeavyTabs=true인데 후순위 학기 후보가 선택된 경우에만 해당 학기로 tab07을 보정 조회한다.
    if (
      params?.includeHeavyTabs &&
      selection.winnerIndex > 0 &&
      effectivePayload &&
      typeof effectivePayload === "object"
    ) {
      const winnerBody = buildDormCondBody(selection.winner.yy, selection.winner.tmGbn);
      const heavyInstruction = {
        actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
        authDomain: "PORTAL",
        request: {
          url: "https://erp.inu.ac.kr:8443/aff/dmty/Dmsm0120Ctr/findJoinPledgeData.do?menuId=M001035&pgmId=P000886",
          method: "POST",
          datasetName: "DS_COND",
          params: {
            menuId: "M001035",
            pgmId: "P000886",
            yy: selection.winner.yy,
            tmGbn: selection.winner.tmGbn,
            stuno: targetStuno,
            persNo: targetStuno,
          },
          data: {
            yy: selection.winner.yy,
            tmGbn: selection.winner.tmGbn,
            stuno: targetStuno,
            persNo: targetStuno,
          },
          batchRequests: [
            {
              key: "tab07Utility",
              url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab07.do",
              menuId: "M001035",
              pgmId: "P000886",
              body: winnerBody,
            },
            {
              key: "tab07Pledge",
              url: "/aff/dmty/Dmsm0120Ctr/findJoinPledgeData.do",
              menuId: "M001035",
              pgmId: "P000886",
              body: winnerBody,
            },
          ],
        },
      };
      const heavyRes = await sendBridgeAction<unknown>(
        "executeAgentAction",
        { instruction: heavyInstruction },
        45000,
      );
      timings = mergePortalTimings(timings, summarizePortalTimings(heavyRes.data));
      const heavyObj = heavyRes.success ? unwrapBridgePayloadObject(heavyRes.data) : null;
      effectivePayload = {
        ...(effectivePayload as Record<string, unknown>),
        tab07Utility: typeof heavyObj?.tab07Utility === "string" ? heavyObj.tab07Utility : "",
        tab07Pledge: typeof heavyObj?.tab07Pledge === "string" ? heavyObj.tab07Pledge : "",
      };
    }

    const parsed = parseDormitoryStudentInfo(effectivePayload);
    if (!hasValidDormitorySyncData(parsed)) {
      const erpError = extractErpBatchError(res.data);
      return {
        success: false,
        errorCode: "EMPTY_ERP_RESPONSE",
        errorMessage:
          erpError?.message ||
          "포털 ERP에서 사생 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.",
        timings,
        diagnostics: {
          ...resolvedDiagnostics,
          responseFormat: erpError?.responseFormat,
          erpErrorCode: erpError?.erpErrorCode,
          responsePreview: erpError?.responsePreview,
        },
      };
    }

    return {
      success: true,
      data: parsed,
      timings,
      diagnostics: resolvedDiagnostics,
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorCode: "PARSE_ERROR",
      errorMessage: err instanceof Error ? err.message : "생활원 사생정보 데이터 파싱 실패",
      timings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof res.data,
      },
    };
  }
}

/**
 * 특정 무거운 탭(공공요금 또는 서약서)을 단독으로 안전하게 조회하는 온디맨드 함수
 */
export async function fetchDormitoryTabSpecificFromApp(
  tabType: "utility" | "pledge",
  params?: { yy?: string; tmGbn?: string; stuno?: string; domstuNo?: string }
): Promise<AgentActionResult<Partial<DormitoryStudentInfo>>> {
  const defaultYearTerm = resolveDefaultDormitoryYearTerm();
  const currentYy = extractValidDormitoryYear(params?.yy) || defaultYearTerm.yy;
  const currentTmGbn = normalizeDormitoryTermCode(params?.tmGbn) || defaultYearTerm.tmGbn;
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();
  const targetDomstuNo = (params?.domstuNo || "").trim();

  if (!targetStuno) {
    return {
      success: false,
      errorCode: "MISSING_STUDENT_ID",
      errorMessage: "학번 정보가 확인되지 않아 조회를 안전하게 중단했습니다. 학적 정보를 먼저 조회해주세요.",
    };
  }

  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const includeDomstuNo = tabType === "utility" && Boolean(targetDomstuNo);
  const dormCondBody = includeDomstuNo
    ? `Dataset:DS_COND${RS}_RowType_${US}stuno${US}persNo${US}yy${US}tmGbn${US}domstuNo${RS}N${US}${targetStuno}${US}${targetStuno}${US}${currentYy}${US}${currentTmGbn}${US}${targetDomstuNo}${RS}`
    : `Dataset:DS_COND${RS}_RowType_${US}stuno${US}persNo${US}yy${US}tmGbn${RS}N${US}${targetStuno}${US}${targetStuno}${US}${currentYy}${US}${currentTmGbn}${RS}`;

  const targetRequest =
    tabType === "utility"
      ? {
          key: "tab07Utility",
          url: "/aff/dmty/Dmsm0010Ctr/findDmty209ListTab07.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: dormCondBody,
        }
      : {
          key: "tab07Pledge",
          url: "/aff/dmty/Dmsm0120Ctr/findJoinPledgeData.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: dormCondBody,
        };

  const instruction = {
    actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
    authDomain: "PORTAL",
    request: {
      url: `https://erp.inu.ac.kr:8443${targetRequest.url}?menuId=M001035&pgmId=P000886`,
      method: "POST",
      datasetName: "DS_COND",
      params: {
        menuId: "M001035",
        pgmId: "P000886",
        yy: currentYy,
        tmGbn: currentTmGbn,
        ...(targetStuno ? { stuno: targetStuno, persNo: targetStuno } : {}),
        ...(includeDomstuNo ? { domstuNo: targetDomstuNo } : {}),
      },
      data: {
        yy: currentYy,
        tmGbn: currentTmGbn,
        ...(targetStuno ? { stuno: targetStuno, persNo: targetStuno } : {}),
        ...(includeDomstuNo ? { domstuNo: targetDomstuNo } : {}),
      },
      batchRequests: [targetRequest],
    },
  };

  const baseDiagnostics: PortalDiagnosticMeta = {
    requestedYear: currentYy,
    requestedTerm: currentTmGbn,
    menuId: targetRequest.menuId,
    pgmId: targetRequest.pgmId,
  };

  const res = await sendBridgeAction<unknown>("executeAgentAction", { instruction }, 45000);
  const timings = summarizePortalTimings(res.data);
  if (!res.success) {
    return {
      success: false,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      retryAfterSec: res.retryAfterSec,
      timings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof res.data,
      },
    };
  }

  try {
    const rawPayload = res.data;
    const erpError = extractErpBatchError(rawPayload);
    if (erpError) {
      return {
        success: false,
        errorCode: "ERP_ERROR",
        errorMessage: erpError.message,
        timings,
        diagnostics: {
          ...baseDiagnostics,
          payloadType: typeof rawPayload,
          responseFormat: erpError.responseFormat,
          erpErrorCode: erpError.erpErrorCode,
          responsePreview: erpError.responsePreview,
        },
      };
    }
    const parsed = parseDormitoryStudentInfo(rawPayload as string | Record<string, unknown>);
    return {
      success: true,
      data: parsed,
      timings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof rawPayload,
        ...(tabType === "pledge"
          ? {
              rawConsentStatus: parsed.pledge?.consentStatus ?? "",
              documentLength: parsed.pledge?.documentContent?.length ?? 0,
            }
          : {}),
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorCode: "PARSE_ERROR",
      errorMessage: err instanceof Error ? err.message : "단일 탭 데이터 파싱 실패",
      timings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof res.data,
      },
    };
  }
}

/**
 * 포털 ERP 입사서약서 동의(제출) 실행 및 재조회 검증
 * (dmsm0120_tab07.xfdl: saveJoinPledgeData.do -> findJoinPledgeData.do)
 * 저장 API는 쓰기 권한(permGbn=5)이 있는 menuId=M001069(입사신청, pgmId=P000886)를 사용합니다.
 */
export async function submitDormitoryPledgeFromApp(params?: {
  yy?: string;
  tmGbn?: string;
  stuno?: string;
}): Promise<AgentActionResult<DormitoryPledgeItem>> {
  const defaultYearTerm = resolveDefaultDormitoryYearTerm();
  const currentYy = extractValidDormitoryYear(params?.yy) || defaultYearTerm.yy;
  const currentTmGbn = normalizeDormitoryTermCode(params?.tmGbn) || defaultYearTerm.tmGbn;
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();
  const pledgeSaveMenuId = "M001069";
  const pledgeSavePgmId = "P000886";

  const baseDiagnostics: PortalDiagnosticMeta = {
    requestedYear: currentYy,
    requestedTerm: currentTmGbn,
    menuId: pledgeSaveMenuId,
    pgmId: pledgeSavePgmId,
  };

  if (!targetStuno) {
    return {
      success: false,
      errorCode: "MISSING_STUDENT_ID",
      errorMessage: "학번 정보를 확인하지 못했어요. 사생 정보를 먼저 불러와 주세요.",
      diagnostics: baseDiagnostics,
    };
  }

  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const pledgeCondBody = `Dataset:DS_COND${RS}_RowType_${US}persNo${US}yy${US}tmGbn${RS}N${US}${targetStuno}${US}${currentYy}${US}${currentTmGbn}${RS}`;

  const instruction = {
    actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
    authDomain: "PORTAL",
    request: {
      url: `https://erp.inu.ac.kr:8443/aff/dmty/Dmsm0120Ctr/saveJoinPledgeData.do?menuId=${pledgeSaveMenuId}&pgmId=${pledgeSavePgmId}`,
      method: "POST",
      datasetName: "DS_COND",
      params: {
        menuId: pledgeSaveMenuId,
        pgmId: pledgeSavePgmId,
        yy: currentYy,
        tmGbn: currentTmGbn,
        stuno: targetStuno,
        persNo: targetStuno,
      },
      data: {
        yy: currentYy,
        tmGbn: currentTmGbn,
        stuno: targetStuno,
        persNo: targetStuno,
      },
      batchRequests: [
        {
          key: "savePledge",
          url: "/aff/dmty/Dmsm0120Ctr/saveJoinPledgeData.do",
          menuId: pledgeSaveMenuId,
          pgmId: pledgeSavePgmId,
          body: pledgeCondBody,
        },
      ],
    },
  };

  const saveRes = await sendBridgeAction<unknown>("executeAgentAction", { instruction }, 45000);
  const saveTimings = summarizePortalTimings(saveRes.data);
  const payloadType = typeof saveRes.data;
  if (!saveRes.success) {
    return {
      success: false,
      errorCode: saveRes.errorCode,
      errorMessage: saveRes.errorMessage || "입사서약서 제출에 실패했어요.",
      retryAfterSec: saveRes.retryAfterSec,
      timings: saveTimings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType,
      },
    };
  }

  const parsedPayloadObj = unwrapBridgePayloadObject(saveRes.data);
  const rawSaveSsv = parsedPayloadObj
    ? String(parsedPayloadObj.savePledge ?? parsedPayloadObj.ssv ?? "")
    : typeof saveRes.data === "string"
      ? saveRes.data
      : "";
  const txResult = parseSsvTransactionResult(rawSaveSsv);
  const txDiagnostics: PortalDiagnosticMeta = {
    ...baseDiagnostics,
    payloadType,
    responseFormat: txResult.responseFormat,
    erpErrorCode: txResult.rawErrorCode,
    responsePreview: txResult.responsePreview,
  };
  if (!txResult.ok) {
    return {
      success: false,
      errorCode: "PLEDGE_SAVE_FAILED",
      errorMessage: txResult.errorMessage,
      timings: saveTimings,
      diagnostics: txDiagnostics,
    };
  }

  const verifyRes = await fetchDormitoryTabSpecificFromApp("pledge", {
    yy: currentYy,
    tmGbn: currentTmGbn,
    stuno: targetStuno,
  });
  const combinedTimings = verifyRes.timings ?? saveTimings;
  if (!verifyRes.success) {
    return {
      success: false,
      errorCode: verifyRes.errorCode || "PLEDGE_VERIFY_FETCH_FAILED",
      errorMessage:
        verifyRes.errorMessage ||
        "제출 요청은 전달됐지만 포털 반영 여부를 다시 조회하지 못했어요. 잠시 후 서약서를 다시 불러와 확인해 주세요.",
      retryAfterSec: verifyRes.retryAfterSec,
      timings: combinedTimings,
      diagnostics: {
        ...txDiagnostics,
        ...(verifyRes.diagnostics?.responseFormat !== undefined
          ? { responseFormat: verifyRes.diagnostics.responseFormat }
          : {}),
        ...(verifyRes.diagnostics?.erpErrorCode !== undefined
          ? { erpErrorCode: verifyRes.diagnostics.erpErrorCode }
          : {}),
        ...(verifyRes.diagnostics?.responsePreview !== undefined
          ? { responsePreview: verifyRes.diagnostics.responsePreview }
          : {}),
      },
    };
  }

  const verifiedPledge = verifyRes.data?.pledge;
  const verifyDiagnostics: PortalDiagnosticMeta = {
    ...txDiagnostics,
    hasVerifyPledge: Boolean(verifiedPledge),
    verifyConsentStatus: verifiedPledge?.consentStatus ?? "",
    documentLength: verifiedPledge?.documentContent?.length ?? 0,
  };
  if (!verifiedPledge || !isPledgeConsented(verifiedPledge.consentStatus)) {
    return {
      success: false,
      errorCode: "PLEDGE_VERIFY_FAILED",
      errorMessage:
        "제출 요청은 전달됐지만 포털 반영 여부를 확인하지 못했어요. 잠시 후 서약서를 다시 불러와 확인해 주세요.",
      timings: combinedTimings,
      diagnostics: verifyDiagnostics,
    };
  }

  return {
    success: true,
    data: verifiedPledge,
    timings: combinedTimings,
    diagnostics: verifyDiagnostics,
  };
}

/**
 * 모바일 앱·크롬 확장 브릿지를 통해 포털 ERP 합격조회(dmsl0030) 결과를 조회합니다.
 * 읽기 전용 API만 호출하며 민감정보는 파서 단계에서 제외합니다.
 *
 * 기본 1회 배치(Fast-Path)로 포털 기준 학기(basiYyTm)와 합격 결과를 함께 조회하고,
 * 포털 기준 학기가 "9999"/빈 값이 아닌 다른 유효 학기(20xx)를 내려준 경우에만 조건부 2차 보정 조회를 수행합니다.
 */
export async function fetchDormitoryPassResultFromApp(params?: {
  yy?: string;
  tmGbn?: string;
  stuno?: string;
  userNm?: string;
}): Promise<AgentActionResult<DormitoryPassResult>> {
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();

  if (!targetStuno) {
    return {
      success: false,
      errorCode: "MISSING_STUDENT_ID",
      errorMessage: "학번 정보를 확인하지 못했어요. 다시 로그인한 뒤 시도해 주세요.",
    };
  }

  const targetUserNm = (params?.userNm || "").trim();
  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const NULL_CHAR = String.fromCharCode(3);

  const buildPassCondBody = (yy: string, tmGbn: string) =>
    `Dataset:DS_COND${RS}_RowType_${US}persNo:STRING(256)${US}userNm:STRING(256)${US}yy:STRING(256)${US}tmGbn:STRING(256)${US}dormGbn:STRING(256)${RS}` +
    `N${US}${targetStuno}${US}${targetUserNm || NULL_CHAR}${US}${yy}${US}${tmGbn}${US}01${RS}${RS}`;

  const commonCodeBody =
    `rpstCd=BE018|BE016|BE002|UF013|BE004${RS}` +
    `useYn=1|1|1|1|1${RS}` +
    `textMode=N|N|N|N|N${RS}` +
    `dataSet=DS_APLY_DORM_ROOM_TYPE_GBN|DS_DORM_HY_SEQ_GBN|DS_DORM_GBN|DS_DORM_PAY_GBN|DS_APLY_DORM_MVIN_TERM_GBN${RS}`;

  const defaultYearTerm = resolveDefaultDormitoryYearTerm();
  const explicitYy = extractValidDormitoryYear(params?.yy);
  const explicitTmGbn = normalizeDormitoryTermCode(params?.tmGbn);
  const hasExplicitTerm = Boolean(explicitYy && explicitTmGbn);
  const initialYy = explicitYy || defaultYearTerm.yy;
  const initialTmGbn = explicitTmGbn || defaultYearTerm.tmGbn;

  const instruction = {
    actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
    authDomain: "PORTAL",
    request: {
      url: "https://erp.inu.ac.kr:8443/aff/dmty/Dmsl0030Ctr/findDmty101List.do?menuId=M001035&pgmId=P000886",
      method: "POST",
      datasetName: "DS_COND",
      params: {
        menuId: "M001035",
        pgmId: "P000886",
        yy: initialYy,
        tmGbn: initialTmGbn,
        persNo: targetStuno,
      },
      data: {
        yy: initialYy,
        tmGbn: initialTmGbn,
        persNo: targetStuno,
      },
      batchRequests: [
        {
          key: "basiYyTm",
          url: "/uni/cmmn/UnivCtr/findBasiYyTmComboList.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: `deptClsfCd=0000587${RS}`,
        },
        {
          key: "termAuth",
          url: "/uni/cmmn/UnivCtr/findCourTermAuthOne.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: `deptClsfCd=0000587${RS}yy=${initialYy}${RS}tmGbn=${initialTmGbn}${RS}`,
        },
        {
          key: "passResult",
          url: "/aff/dmty/Dmsl0030Ctr/findDmty101List.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: buildPassCondBody(initialYy, initialTmGbn),
        },
        {
          key: "commonCodes",
          url: "/com/CodeCtr/findCodeComboList.do",
          menuId: "M001035",
          pgmId: "P000886",
          body: commonCodeBody,
        },
      ],
    },
  };

  let baseDiagnostics: PortalDiagnosticMeta = {
    requestedYear: initialYy,
    requestedTerm: initialTmGbn,
    menuId: "M001035",
    pgmId: "P000886",
  };

  const stage1Res = await sendBridgeAction<unknown>("executeAgentAction", { instruction }, 45000);
  let combinedTimings = summarizePortalTimings(stage1Res.data);
  if (!stage1Res.success) {
    return {
      success: false,
      errorCode: stage1Res.errorCode,
      errorMessage: stage1Res.errorMessage,
      retryAfterSec: stage1Res.retryAfterSec,
      timings: combinedTimings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof stage1Res.data,
      },
    };
  }

  let effectivePayload: unknown = stage1Res.data;
  let resolvedYy = initialYy;
  let resolvedTmGbn = initialTmGbn;

  const stage1Obj = unwrapBridgePayloadObject(stage1Res.data);
  if (!hasExplicitTerm && stage1Obj) {
    const basiYyTmSsv = typeof stage1Obj.basiYyTm === "string" ? stage1Obj.basiYyTm : "";
    const extracted = extractBaseYearTermFromSsv(basiYyTmSsv);
    const nextYy = explicitYy || extracted.yy || initialYy;
    const nextTmGbn = explicitTmGbn || extracted.tmGbn || initialTmGbn;

    if (nextYy !== initialYy || nextTmGbn !== initialTmGbn) {
      resolvedYy = nextYy;
      resolvedTmGbn = nextTmGbn;
      baseDiagnostics = {
        ...baseDiagnostics,
        requestedYear: resolvedYy,
        requestedTerm: resolvedTmGbn,
      };

      const stage2Instruction = {
        actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
        authDomain: "PORTAL",
        request: {
          url: "https://erp.inu.ac.kr:8443/aff/dmty/Dmsl0030Ctr/findDmty101List.do?menuId=M001035&pgmId=P000886",
          method: "POST",
          datasetName: "DS_COND",
          params: {
            menuId: "M001035",
            pgmId: "P000886",
            yy: resolvedYy,
            tmGbn: resolvedTmGbn,
            persNo: targetStuno,
          },
          data: {
            yy: resolvedYy,
            tmGbn: resolvedTmGbn,
            persNo: targetStuno,
          },
          batchRequests: [
            {
              key: "termAuth",
              url: "/uni/cmmn/UnivCtr/findCourTermAuthOne.do",
              menuId: "M001035",
              pgmId: "P000886",
              body: `deptClsfCd=0000587${RS}yy=${resolvedYy}${RS}tmGbn=${resolvedTmGbn}${RS}`,
            },
            {
              key: "passResult",
              url: "/aff/dmty/Dmsl0030Ctr/findDmty101List.do",
              menuId: "M001035",
              pgmId: "P000886",
              body: buildPassCondBody(resolvedYy, resolvedTmGbn),
            },
          ],
        },
      };

      const stage2Res = await sendBridgeAction<unknown>(
        "executeAgentAction",
        { instruction: stage2Instruction },
        45000,
      );
      combinedTimings = mergePortalTimings(combinedTimings, summarizePortalTimings(stage2Res.data));
      if (!stage2Res.success) {
        return {
          success: false,
          errorCode: stage2Res.errorCode,
          errorMessage: stage2Res.errorMessage,
          retryAfterSec: stage2Res.retryAfterSec,
          timings: combinedTimings,
          diagnostics: {
            ...baseDiagnostics,
            payloadType: typeof stage2Res.data,
          },
        };
      }

      const stage2Obj = unwrapBridgePayloadObject(stage2Res.data) || {};
      effectivePayload = {
        ...stage1Obj,
        ...stage2Obj,
      };
    }
  }

  try {
    const parsed = parseDormitoryPassBatchPayload(effectivePayload, {
      fallbackYear: resolvedYy,
      fallbackTerm: resolvedTmGbn,
    });
    return {
      success: true,
      data: parsed,
      timings: combinedTimings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof effectivePayload,
      },
    };
  } catch (err: unknown) {
    const erpError = extractErpBatchError(effectivePayload);
    return {
      success: false,
      errorCode: "PARSE_ERROR",
      errorMessage:
        erpError?.message ||
        (err instanceof Error ? err.message : "합격조회 데이터를 불러오지 못했어요."),
      timings: combinedTimings,
      diagnostics: {
        ...baseDiagnostics,
        payloadType: typeof effectivePayload,
        responseFormat: erpError?.responseFormat,
        erpErrorCode: erpError?.erpErrorCode,
        responsePreview: erpError?.responsePreview,
      },
    };
  }
}

export interface PortalExtensionStatus {
  linked: boolean;
  hasCredentials: boolean;
  hasBrowserSession: boolean;
  studentId?: string;
}

/**
 * PC 크롬 확장 프로그램의 포털 세션/연동 상태를 조회합니다.
 */
export async function getPortalExtensionStatusFromBridge(): Promise<
  AgentActionResult<PortalExtensionStatus>
> {
  if (!isExtensionAgentEnvironment()) {
    return {
      success: false,
      errorCode: "EXTENSION_NOT_INSTALLED",
      errorMessage: "PC 크롬 확장 프로그램이 설치되어 있지 않아요.",
    };
  }
  return sendBridgeAction<PortalExtensionStatus>("getExtensionStatus", null, 8000);
}

/**
 * PC 크롬 확장 프로그램을 통해 인천대 포털 로그인 새 탭을 엽니다.
 */
export async function openPortalLoginTabFromBridge(): Promise<AgentActionResult> {
  if (!isExtensionAgentEnvironment()) {
    return {
      success: false,
      errorCode: "EXTENSION_NOT_INSTALLED",
      errorMessage: "PC 크롬 확장 프로그램이 설치되어 있지 않아요.",
    };
  }
  return sendBridgeAction("openPortalLoginTab", null, 8000);
}

const ADMIN_DORM_PRESETS: Record<
  DormitoryAdminDatasetType,
  {
    url: string;
    menuId: string;
    pgmId: string;
  }
> = {
  RESIDENT: {
    url: "/aff/dmty/Dmsm0120Ctr/findDmty209List.do",
    menuId: "M001035",
    pgmId: "P000886",
  },
  APPLICATION: {
    url: "/aff/dmty/Dmmi0010Ctr/findDmty101List.do",
    menuId: "M001069",
    pgmId: "P000886",
  },
};

/**
 * 관리자 PC 브라우저의 크롬 확장 프로그램 세션으로 기숙사 사생정보(findDmty209List.do) 또는
 * 입사신청 목록(findDmty101List.do)을 조회하고 정제된 결과를 반환합니다.
 */
export async function fetchAdminDormitoryListFromExtension(params: {
  datasetType: DormitoryAdminDatasetType;
  yy: string;
  tmGbn: string;
  dormGbn?: string;
}): Promise<AgentActionResult<ParsedAdminDormitoryResult>> {
  if (!isExtensionAgentEnvironment()) {
    return {
      success: false,
      errorCode: "EXTENSION_NOT_INSTALLED",
      errorMessage:
        "UNIDorm 포털 연동 크롬 확장 프로그램이 설치된 PC 크롬 브라우저에서만 조회할 수 있어요.",
    };
  }

  const preset = ADMIN_DORM_PRESETS[params.datasetType];
  const yy = params.yy.trim();
  const tmGbn = params.tmGbn.trim();
  const dormGbn = (params.dormGbn || "").trim();

  const RS = String.fromCharCode(30);
  const US = String.fromCharCode(31);
  const NULL_CHAR = String.fromCharCode(3);

  const mainCondBody =
    params.datasetType === "APPLICATION"
      ? `Dataset:DS_COND${RS}_RowType_${US}persNo:STRING(256)${US}userNm:STRING(256)${US}yy:STRING(256)${US}tmGbn:STRING(256)${US}queryGbn:STRING(256)${RS}N${US}${NULL_CHAR}${US}${NULL_CHAR}${US}${yy}${US}${tmGbn}${US}0${RS}${RS}`
      : `Dataset:DS_COND${RS}_RowType_${US}yy:STRING(256)${US}tmGbn:STRING(256)${US}dormGbn:STRING(256)${RS}N${US}${yy}${US}${tmGbn}${US}${dormGbn || NULL_CHAR}${RS}${RS}`;

  const commonCodeBody =
    `rpstCd=BE004|UB011|BE033|BE002${RS}` +
    `useYn=1|1|1|1${RS}` +
    `textMode=N|N|N|N${RS}` +
    `dataSet=DS_APLY_DORM_MVIN_TERM_GBN|DS_TM_GBN|DS_DORM_APLY_ST_GBN|DS_DORM_GBN${RS}`;

  const groupCodeBody =
    `rpstGrpCd=BE01800|BE00301|BE00600${RS}` +
    `grpCd=1|01|20${RS}` +
    `useYn=1|1|1${RS}` +
    `textMode=N|N|N${RS}` +
    `dataSet=DS_APLY_DORM_ROOM_TYPE_GBN|DS_DORM_JOIN_GBN|DS_DORM_PREF_SLT_OBJ_GBN${RS}`;

  const instruction = {
    actionId: "PORTAL_GET_FULL_ACADEMIC_RECORD",
    authDomain: "PORTAL",
    request: {
      url: `https://erp.inu.ac.kr:8443${preset.url}?menuId=${preset.menuId}&pgmId=${preset.pgmId}`,
      method: "POST",
      datasetName: "DS_COND",
      params: {
        menuId: preset.menuId,
        pgmId: preset.pgmId,
        yy,
        tmGbn,
        ...(dormGbn ? { dormGbn } : {}),
      },
      data: {
        yy,
        tmGbn,
        ...(dormGbn ? { dormGbn } : {}),
      },
      batchRequests: [
        {
          key: "userRole",
          url: "/com/UserCtr/findUserGbList.do",
          menuId: "edu",
          pgmId: "edu",
          body: "",
        },
        {
          key: "mainList",
          url: preset.url,
          menuId: preset.menuId,
          pgmId: preset.pgmId,
          body: mainCondBody,
        },
        {
          key: "commonCodes",
          url: "/com/CodeCtr/findCodeComboList.do",
          menuId: preset.menuId,
          pgmId: preset.pgmId,
          body: commonCodeBody,
        },
        {
          key: "groupCodes",
          url: "/com/CodeCtr/findGroupCodeComboList.do",
          menuId: preset.menuId,
          pgmId: preset.pgmId,
          body: groupCodeBody,
        },
      ],
    },
  };

  const res = await sendBridgeAction<unknown>(
    "executeAgentAction",
    { instruction },
    60000,
  );
  if (!res.success) {
    return {
      success: false,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      retryAfterSec: res.retryAfterSec,
    };
  }

  try {
    const parsed = parseAdminDormitoryBatchPayload(res.data, {
      datasetType: params.datasetType,
      year: yy,
      term: tmGbn,
      dormGbn,
      endpoint: preset.url,
    });
    return {
      success: true,
      data: parsed,
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorCode: "PARSE_ERROR",
      errorMessage:
        err instanceof Error
          ? err.message
          : "기숙사 목록 데이터를 해석하는 중 오류가 발생했어요.",
    };
  }
}


/**
 * 모바일 앱 백그라운드 SSO를 통해 개인학적조회(M002043) 종합 데이터(시간표, 학기별성적, 과목별성적, 이수학점, 장학금 등) 조회
 * (개인정보는 서버로 전송되지 않고 클라이언트 웹에서만 파싱되어 메모리/로컬스토리지에 보관됨)
 */
export async function fetchFullAcademicReportFromApp(params?: {
  yy?: string;
  tmGbn?: string;
  stuno?: string;
}): Promise<AgentActionResult<FullAcademicReport>> {
  const targetStuno = (params?.stuno || resolveCurrentStudentId()).trim();
  const instruction = {
    actionId: 'PORTAL_GET_FULL_ACADEMIC_RECORD',
    authDomain: 'PORTAL',
    request: {
      url: 'https://erp.inu.ac.kr:8443/uni/sreg/TsimCtr/findBaseSchregInfoOne.do?menuId=M002043&pgmId=P001878',
      method: 'POST',
      params: {
        menuId: 'M002043',
        pgmId: 'P001878',
        ...(params?.yy ? { yy: params.yy } : {}),
        ...(params?.tmGbn ? { tmGbn: params.tmGbn } : {}),
        ...(targetStuno ? { stuno: targetStuno } : {}),
      },
      data: {
        ...(params?.yy ? { yy: params.yy } : {}),
        ...(params?.tmGbn ? { tmGbn: params.tmGbn } : {}),
        ...(targetStuno ? { stuno: targetStuno } : {}),
      },
    },
  };

  const res = await sendBridgeAction<unknown>('executeAgentAction', { instruction }, 50000);
  if (!res.success) {
    return {
      success: false,
      errorCode: res.errorCode,
      errorMessage: res.errorMessage,
      retryAfterSec: res.retryAfterSec,
    };
  }

  try {
    const parsed = parseFullAcademicReport(res.data as string | Record<string, unknown>);
    return {
      success: true,
      data: parsed,
    };
  } catch (err: unknown) {
    return {
      success: false,
      errorCode: 'PARSE_ERROR',
      errorMessage: err instanceof Error ? err.message : '포털 학업 종합 데이터 파싱 오류',
    };
  }
}


/**
 * 도서관 계정 연동 상태 확인
 */
export async function checkLibraryAccountLinked(): Promise<{ linked: boolean; user?: Record<string, unknown> }> {
  const res = await sendBridgeAction<{ linked: boolean; user?: Record<string, unknown> }>('checkLibraryAccount');
  return {
    linked: Boolean(res.success && res.data?.linked),
    user: res.data?.user,
  };
}

/**
 * 도서관 계정 정보 기기 보안 저장소에 등록
 */
export async function saveLibraryAccount(loginId: string, password: string): Promise<AgentActionResult<unknown>> {
  return sendBridgeAction('saveLibraryAccount', { loginId, password });
}

/**
 * AI 에이전트 범용 액션 실행 브릿지 호출 (모바일 기기에서 학교 시스템 직접 실행)
 */
export async function executeAgentActionBridge(instruction: unknown): Promise<AgentActionResult<unknown>> {
  return sendBridgeAction('executeAgentAction', { instruction }, 20000);
}

/**
 * 이러닝(LMS) 계정 연동 상태 확인
 */
export async function checkLmsAccountLinked(): Promise<{ linked: boolean; user?: Record<string, unknown> }> {
  const res = await sendBridgeAction<{ linked: boolean; user?: Record<string, unknown> }>('checkLmsAccount');
  return {
    linked: Boolean(res.success && res.data?.linked),
    user: res.data?.user,
  };
}

/**
 * LMS 계정 정보 기기 보안 저장소에 등록
 */
export async function saveLmsAccount(username: string, password: string): Promise<AgentActionResult<unknown>> {
  return sendBridgeAction('saveLmsAccount', { username, password });
}

export interface LocalWatchJob {
  id: string;
  type: 'STUDY_ROOM_SNIPER' | 'SPECIFIC_SEAT_SNIPER' | 'SEAT_EXPIRATION' | 'ASSIGNMENT_REMINDER';
  title: string;
  targetName: string;
  targetId?: string | number;
  roomId?: number;
  roomName?: string;
  seatId?: number;
  seatNo?: string;
  hopeDate?: string;
  targetHour?: number;
  durationMinutes?: number;
  seatName?: string;
  endTime?: string;
  createdAt: number;
  expiresAt: number;
  status: 'ACTIVE' | 'NOTIFIED' | 'EXPIRED' | 'CANCELLED';
}

/**
 * 모바일 기기 로컬 감시(스터디룸 스나이퍼 등) 목록 조회
 */
export async function getLocalWatchJobsFromApp(): Promise<AgentActionResult<LocalWatchJob[]>> {
  return sendBridgeAction<LocalWatchJob[]>('getLocalWatchJobs');
}

/**
 * 모바일 기기 로컬 감시 등록
 */
export async function registerLocalWatchJobInApp(payload: {
  watchType: 'STUDY_ROOM_SNIPER' | 'SPECIFIC_SEAT_SNIPER' | 'SEAT_EXPIRATION' | 'ASSIGNMENT_REMINDER';
  roomId?: number;
  roomName?: string;
  seatId?: number;
  seatNo?: string;
  hopeDate?: string;
  targetHour?: number;
  durationMinutes?: number;
  seatName?: string;
  endTime?: string;
}): Promise<AgentActionResult<LocalWatchJob>> {
  return sendBridgeAction<LocalWatchJob>('registerLocalWatchJob', payload);
}

/**
 * 모바일 기기 로컬 감시 취소
 */
export async function cancelLocalWatchJobInApp(id: string): Promise<AgentActionResult<{ id: string; cancelled: boolean }>> {
  return sendBridgeAction<{ id: string; cancelled: boolean }>('cancelLocalWatchJob', { id });
}

/**
 * 도서관 좌석 이용 중 실시간 잔여시간 & 원클릭 반납/연장 Ongoing Bar 등록
 */
export async function startLibrarySeatSessionBridge(params: {
  seatId?: number;
  seatNo: string;
  roomName: string;
  roomId?: number;
  startTime?: number | string;
  endTime: number | string;
  totalMinutes?: number;
}): Promise<AgentActionResult> {
  return sendBridgeAction('startLibrarySeatSession', params);
}

/**
 * 도서관 좌석 이용 세션 Ongoing Bar 취소/종료
 */
export async function cancelLibrarySeatSessionBridge(): Promise<AgentActionResult> {
  return sendBridgeAction('cancelLibrarySeatSession');
}

/**
 * LMS 마감 임박 Ongoing Bar 등록
 */
export async function startLmsDeadlineOngoingBridge(params: {
  id?: string | number;
  courseName: string;
  itemName: string;
  type?: 'ASSIGNMENT' | 'QUIZ' | 'VOD';
  dueTime: number | string;
  courseId?: number;
  cmid?: number;
}): Promise<AgentActionResult> {
  return sendBridgeAction('startLmsDeadlineOngoing', params);
}

/**
 * LMS 마감 임박 Ongoing Bar 취소
 */
export async function cancelLmsDeadlineOngoingBridge(): Promise<AgentActionResult> {
  return sendBridgeAction('cancelLmsDeadlineOngoing');
}

/**
 * AI 에이전트 질문 전송 시 기기 보안 영역(SSO)의 실시간 컨텍스트(학적, LMS 과제)를 신속하게 수집
 */
export async function resolveClientContext(): Promise<Record<string, unknown>> {
  const isApp = isMobileAppEnvironment();
  const isExtension = isExtensionAgentEnvironment();
  const context: Record<string, unknown> = { isApp, isExtension };

  if (!isPortalAgentAvailable()) {
    return context;
  }

  try {
    const [portalLinked, lmsLinked] = await Promise.all([
      checkPortalAccountLinked(),
      checkLmsAccountLinked(),
    ]);

    const tasks: Promise<unknown>[] = [];

    // 포털 계정이 연동되어 있으면 실시간 최신 학적 정보를 모바일 앱 브릿지로 조회
    if (portalLinked) {
      context.portal = { linked: true };
      tasks.push(
        fetchAcademicInfoFromApp()
          .then((res) => {
            if (res?.success && res.data) {
              context.academicDisplay = toSanitizedAcademicDisplay(res.data as unknown as Record<string, unknown>);
              context.academic = toAnonymousAcademicContext(res.data as unknown as Record<string, unknown>);
              try {
                const cachedData = {
                  ...res.data,
                  rawFields: undefined,
                };
                void secureStorage.setItem("portal_student_info", cachedData);
                localStorage.setItem("portal_info_last_updated", new Date().toISOString());
              } catch (err) {
                console.debug("[mobileAgentBridge] Failed to cache portal_student_info:", err);
              }
            }
            context.portal = {
              linked: true,
              ...(res?.success ? {} : {
                academicErrorCode: res?.errorCode,
                academicErrorMessage: res?.errorMessage,
              }),
            };
          })
          .catch((err) => {
            context.portal = {
              linked: true,
              academicErrorCode: 'FETCH_ERROR',
              academicErrorMessage: err?.message || '학적 정보 조회 중 오류가 발생했습니다.',
            };
          })
      );
    } else {
      context.portal = { linked: false };
    }

    // LMS 계정이 연동되어 있으면 과제 일정 수집 (최대 2.5초 대기)
    if (lmsLinked) {
      const nowSec = Math.floor(Date.now() / 1000);
      tasks.push(
        Promise.race([
          Promise.all([
            executeAgentActionBridge({
            actionId: `ctx_lms_${Date.now()}`,
            authDomain: 'LMS',
            request: {
              method: 'GET',
              url: 'https://lms.inu.ac.kr/webservice/rest/server.php',
              params: {
                wsfunction: 'core_calendar_get_action_events_by_timesort',
                moodlewsrestformat: 'json',
                timesortfrom: nowSec - 86400,
                timesortto: nowSec + 86400 * 14,
                limitnum: 10,
              },
            },
            }),
            lmsLinked.user?.id ? executeAgentActionBridge({
              actionId: `ctx_lms_courses_${Date.now()}`,
              authDomain: 'LMS',
              request: {
                method: 'GET',
                url: 'https://lms.inu.ac.kr/webservice/rest/server.php',
                params: { wsfunction: 'core_enrol_get_users_courses', userid: lmsLinked.user.id, moodlewsrestformat: 'json' },
              },
            }) : Promise.resolve(null),
          ]),
          new Promise<null>((r) => setTimeout(() => r(null), 2500)),
        ]).then((result: unknown) => {
          const [res, coursesRes] = (Array.isArray(result) ? result : []) as [
            AgentActionResult<{ error?: unknown; events?: unknown[] }> | undefined,
            AgentActionResult<unknown[]> | null | undefined,
          ];
          if (res?.success && res.data && !res.data.error) {
            context.lms = {
              events: Array.isArray(res.data.events) ? res.data.events : [],
              courses: coursesRes?.success && Array.isArray(coursesRes.data) ? coursesRes.data : [],
            };
          }
        }).catch(() => {})
      );
    }

    await Promise.all(tasks);
  } catch (err) {
    console.debug('[resolveClientContext] non-blocking context gathering error:', err);
  }

  return context;
}
