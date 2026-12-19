import type { TokenInfo, UserInfo } from "@/types/members";
import type {
  AcademyResidencyStatus,
  AcademyTerminationReason,
  KoreanAcademyDormCardInfo,
} from "@/types/koreanAcademy";
import type { DormitoryFormAutoFill } from "@/utils/complainDormitoryAdapter";

export const ACADEMY_PASSWORD_MIN_LENGTH = 12;
export const ACADEMY_PASSWORD_MAX_LENGTH = 64;

/**
 * 한국어학당 계정 여부를 판별합니다.
 */
export function isKoreanAcademyUser(
  userInfo?: Partial<UserInfo> | null,
  tokenInfo?: Partial<TokenInfo> | null,
): boolean {
  return (
    userInfo?.accountType === "KOREAN_ACADEMY" ||
    tokenInfo?.accountType === "KOREAN_ACADEMY"
  );
}

export interface PasswordValidationResult {
  valid: boolean;
  reason?: "empty" | "length";
}

/**
 * 한국어학당 비밀번호 정책(12~64자, 특정 문자 조합 강제 없음)을 검증합니다.
 */
export function validateAcademyPassword(
  password: string,
): PasswordValidationResult {
  if (!password) {
    return { valid: false, reason: "empty" };
  }
  if (
    password.length < ACADEMY_PASSWORD_MIN_LENGTH ||
    password.length > ACADEMY_PASSWORD_MAX_LENGTH
  ) {
    return { valid: false, reason: "length" };
  }
  return { valid: true };
}

/**
 * 한국 표준시(Asia/Seoul) 기준 YYYY-MM-DD 날짜 문자열을 반환합니다.
 */
export function getKstDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export interface AcademyCardValidityResult {
  isValid: boolean;
  status: AcademyResidencyStatus;
  terminationReason: AcademyTerminationReason;
}

/**
 * 한국 표준시(Asia/Seoul) 기준 사생증 유효 상태를 판정합니다.
 * - 관리자 퇴사(WITHDRAWN) 시 기간과 무관하게 이용 종료
 * - 입사 종료일 당일 23:59:59까지 유효, 다음 날 00:00:00부터 기간 종료
 */
export function evaluateAcademyCardValidity(
  info: Pick<
    KoreanAcademyDormCardInfo,
    "residencyStatus" | "checkOutDate" | "terminationReason"
  >,
  now: Date = new Date(),
): AcademyCardValidityResult {
  if (info.residencyStatus === "WITHDRAWN") {
    return {
      isValid: false,
      status: "WITHDRAWN",
      terminationReason: "WITHDRAWN",
    };
  }

  const todayKst = getKstDateString(now);
  if (
    info.residencyStatus === "EXPIRED" ||
    (Boolean(info.checkOutDate) && todayKst > info.checkOutDate)
  ) {
    return {
      isValid: false,
      status: "EXPIRED",
      terminationReason: info.terminationReason ?? "PERIOD_EXPIRED",
    };
  }

  return {
    isValid: true,
    status: "ACTIVE",
    terminationReason: null,
  };
}

/**
 * 관리자 등록 한국어학당 입사 정보(기숙사, 호실)를 민원 작성 폼 규격으로 변환합니다.
 * 동/침대 정보는 배정 데이터에 없으므로 비워 두어 학생이 직접 선택할 수 있게 합니다.
 */
export function extractAcademyDormitoryAutoFill(
  info?: Pick<KoreanAcademyDormCardInfo, "dormitoryType" | "roomNumber"> | null,
): DormitoryFormAutoFill {
  const result: DormitoryFormAutoFill = {
    dormitoryIndex: null,
    dormitoryBlockIndex: null,
    floor: "",
    room: "",
    bed: "",
  };

  if (!info) return result;

  const dormText = (info.dormitoryType || "").trim();
  if (dormText.includes("1")) {
    result.dormitoryIndex = 0;
  } else if (dormText.includes("2")) {
    result.dormitoryIndex = 1;
  } else if (dormText.includes("3")) {
    result.dormitoryIndex = 2;
  }

  const roomDigitsMatch = (info.roomNumber || "").match(/\d+/);
  if (roomDigitsMatch) {
    const fullNum = parseInt(roomDigitsMatch[0], 10);
    if (!Number.isNaN(fullNum) && fullNum >= 100) {
      const floorNum = Math.floor(fullNum / 100);
      const roomNum = fullNum % 100;
      if (floorNum > 0) {
        result.floor = `${floorNum}층`;
      }
      if (roomNum > 0) {
        result.room = `${roomNum}호`;
      }
    }
  }

  return result;
}

/**
 * ISO 일시 문자열을 "YYYY.MM.DD HH:mm" 형식으로 포맷합니다.
 */
export function formatKstDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")} ${get("hour")}:${get("minute")}`;
}
