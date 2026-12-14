import { parseNexacroDatasets, parseSsvTransactionResult } from "@/utils/ssvParser";

export type DormitoryPassStatus =
  | "PASSED"
  | "FAILED"
  | "CANCELLED"
  | "WITHDRAWN"
  | "NO_INFO";

export interface DormitoryPassResult {
  year: string;
  term: string;
  baseYear: string;
  baseTerm: string;
  requestedYear: string;
  requestedTerm: string;
  isTermOpen: boolean;
  termNoticeMessage: string;
  checkedAt: string;

  status: DormitoryPassStatus;
  rawPassCode: string;
  studentName: string;
  studentId: string;
  departmentName: string;
  grade: string;

  applyDate: string;
  dormCode: string;
  dormName: string;
  roomTypeName: string;
  stayPeriodName: string;
  studentDormNo: string;
  buildingName: string;
  roomNumber: string;
  bedNumber: string;

  totalAmount: number | null;
  firstAmount: number | null;
  secondAmount: number | null;
  isInstallment: boolean;
  paymentStatusCode: string;
  paymentStatusLabel: string;
  paidDate: string;
  canPrintBill: boolean;

  roommateStudentId: string;
  isRoommateMatched: boolean;
}

export interface ParseDormitoryPassOptions {
  fallbackYear: string;
  fallbackTerm: string;
  checkedAt?: string;
}

const RECORD_SEPARATOR = String.fromCharCode(30);
const ETX_NULL = String.fromCharCode(3);

const DEFAULT_DORM_TYPE_MAP: Record<string, string> = {
  "01": "제1기숙사",
  "02": "제2기숙사",
  "03": "제2기숙사(BTL)",
  "04": "제3기숙사",
  "05": "제3기숙사(BTL)",
};

const DEFAULT_BUILDING_MAP: Record<string, string> = {
  "1": "A동",
  "2": "B동",
  "3": "C동",
  "4": "D동",
  "5": "E동",
  "6": "F동",
  "7": "G동",
};

const DEFAULT_PAY_STATUS_MAP: Record<string, string> = {
  "00": "미납",
  "01": "완납",
  "02": "부분납부",
  "1": "완납",
  "0": "미납",
  Y: "완납",
  N: "미납",
};

function cleanField(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = raw.split(ETX_NULL).join("").trim();
  if (
    !cleaned ||
    cleaned === "." ||
    cleaned === "-" ||
    cleaned.toLowerCase() === "null" ||
    cleaned.toLowerCase() === "undefined"
  ) {
    return "";
  }
  return cleaned;
}

function parseValidYear(raw?: string): string {
  const clean = cleanField(raw);
  return /^20\d{2}$/.test(clean) ? clean : "";
}

function formatDate(raw?: string): string {
  const clean = cleanField(raw);
  if (!clean) return "";
  if (/^\d{8}$/.test(clean) || /^\d{14}$/.test(clean)) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  }
  return clean;
}

function parseAmount(raw?: string): number | null {
  const clean = cleanField(raw).replace(/,/g, "");
  if (!clean) return null;
  const num = Number(clean);
  return Number.isFinite(num) ? num : null;
}

function extractSsvParam(rawSsv: string, key: string): string {
  if (!rawSsv || typeof rawSsv !== "string") return "";
  const records = rawSsv.split(RECORD_SEPARATOR);
  for (const record of records) {
    const trimmed = record.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const rawKey = trimmed.slice(0, eqIndex);
    const paramName = rawKey.split(":")[0]?.trim();
    if (paramName === key) {
      return cleanField(trimmed.slice(eqIndex + 1));
    }
  }
  return "";
}

function buildCodeLookup(
  datasets: Record<string, Record<string, string>[]>,
  datasetName: string,
): Record<string, string> {
  const rows = datasets[datasetName] || [];
  const map: Record<string, string> = {};
  for (const row of rows) {
    const code = cleanField(row["code"]);
    const label = cleanField(row["korCdNm"] || row["fullNm"] || row["korAbbNm"]);
    if (code && label) {
      map[code] = label;
    }
  }
  return map;
}

function resolveDormBuildingName(rawBdCd: string, rawBldNm: string): string {
  const explicit = cleanField(rawBldNm);
  if (explicit) return explicit;
  const code = cleanField(rawBdCd);
  if (!code) return "";
  return DEFAULT_BUILDING_MAP[code] || code;
}

function resolvePassStatus(rawPassCode: string, studentName: string): DormitoryPassStatus {
  if (!rawPassCode) return "NO_INFO";
  if (rawPassCode === "01") {
    return studentName ? "PASSED" : "FAILED";
  }
  if (rawPassCode === "02" || rawPassCode === "04" || rawPassCode === "06") {
    return "FAILED";
  }
  if (rawPassCode === "03") return "CANCELLED";
  if (rawPassCode === "05") return "WITHDRAWN";
  return "NO_INFO";
}

function formatGrade(rawGrade: string, gradeMap: Record<string, string>): string {
  const clean = cleanField(rawGrade);
  if (!clean) return "";
  if (gradeMap[clean]) return gradeMap[clean];
  if (/^\d+$/.test(clean)) return `${clean}학년`;
  return clean;
}

function formatRoomNumber(rawRoom: string): string {
  const clean = cleanField(rawRoom);
  if (!clean) return "";
  if (/^\d+$/.test(clean)) return `${clean}호`;
  return clean;
}

/**
 * 포털 ERP 합격조회(dmsl0030) 배치 응답을 도메인 모델로 변환합니다.
 * 전화번호·계좌번호·생년월일 등 민감 컬럼은 파싱 단계에서 읽지 않습니다.
 */
export function parseDormitoryPassBatchPayload(
  payload: unknown,
  options: ParseDormitoryPassOptions,
): DormitoryPassResult {
  let obj: Record<string, unknown> = {};
  if (typeof payload === "string") {
    const trimmed = payload.trim();
    if (trimmed.startsWith("{")) {
      try {
        obj = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        obj = { passResult: payload };
      }
    } else {
      obj = { passResult: payload };
    }
  } else if (payload && typeof payload === "object") {
    obj = payload as Record<string, unknown>;
  }

  const basiYyTmSsv = typeof obj.basiYyTm === "string" ? obj.basiYyTm : "";
  const termAuthSsv = typeof obj.termAuth === "string" ? obj.termAuth : "";
  const passResultSsv =
    (typeof obj.passResult === "string" && obj.passResult) ||
    (typeof obj.ssv === "string" && obj.ssv) ||
    "";
  const commonCodesSsv = typeof obj.commonCodes === "string" ? obj.commonCodes : "";

  const basiDatasets = parseNexacroDatasets(basiYyTmSsv);
  const basiRow = basiDatasets["DS_YY_TMGBN"]?.[0] || {};
  const baseYear = parseValidYear(basiRow["yy"]) || options.fallbackYear;
  const baseTerm = cleanField(basiRow["tmGbn"]) || options.fallbackTerm;

  const ynValue = extractSsvParam(termAuthSsv, "yn");
  const isTermOpen = ynValue === "1" || ynValue === "";
  const termNoticeMessage = isTermOpen ? "" : ynValue;
  const checkedAt = options.checkedAt || new Date().toISOString();

  if (!isTermOpen) {
    return {
      year: baseYear,
      term: baseTerm,
      baseYear,
      baseTerm,
      requestedYear: options.fallbackYear,
      requestedTerm: options.fallbackTerm,
      isTermOpen: false,
      termNoticeMessage,
      checkedAt,
      status: "NO_INFO",
      rawPassCode: "",
      studentName: "",
      studentId: "",
      departmentName: "",
      grade: "",
      applyDate: "",
      dormCode: "",
      dormName: "",
      roomTypeName: "",
      stayPeriodName: "",
      studentDormNo: "",
      buildingName: "",
      roomNumber: "",
      bedNumber: "",
      totalAmount: null,
      firstAmount: null,
      secondAmount: null,
      isInstallment: false,
      paymentStatusCode: "",
      paymentStatusLabel: "",
      paidDate: "",
      canPrintBill: false,
      roommateStudentId: "",
      isRoommateMatched: false,
    };
  }

  if (passResultSsv.trim()) {
    const tx = parseSsvTransactionResult(passResultSsv);
    if (!tx.ok) {
      throw new Error(tx.errorMessage || "합격조회 응답 오류가 발생했어요.");
    }
  }

  const codeDatasets = parseNexacroDatasets(commonCodesSsv);
  const dormMap = {
    ...DEFAULT_DORM_TYPE_MAP,
    ...buildCodeLookup(codeDatasets, "DS_DORM_GBN"),
  };
  const roomTypeMap = buildCodeLookup(codeDatasets, "DS_APLY_DORM_ROOM_TYPE_GBN");
  const gradeMap = buildCodeLookup(codeDatasets, "DS_DORM_HY_SEQ_GBN");
  const payStatusMap = {
    ...DEFAULT_PAY_STATUS_MAP,
    ...buildCodeLookup(codeDatasets, "DS_DORM_PAY_GBN"),
  };
  const stayPeriodMap = buildCodeLookup(codeDatasets, "DS_APLY_DORM_MVIN_TERM_GBN");

  const mainDatasets = parseNexacroDatasets(passResultSsv);
  const row = mainDatasets["DS_DMTY101"]?.[0];

  if (!row) {
    return {
      year: baseYear,
      term: baseTerm,
      baseYear,
      baseTerm,
      requestedYear: options.fallbackYear,
      requestedTerm: options.fallbackTerm,
      isTermOpen: true,
      termNoticeMessage: "",
      checkedAt,
      status: "NO_INFO",
      rawPassCode: "",
      studentName: "",
      studentId: "",
      departmentName: "",
      grade: "",
      applyDate: "",
      dormCode: "",
      dormName: "",
      roomTypeName: "",
      stayPeriodName: "",
      studentDormNo: "",
      buildingName: "",
      roomNumber: "",
      bedNumber: "",
      totalAmount: null,
      firstAmount: null,
      secondAmount: null,
      isInstallment: false,
      paymentStatusCode: "",
      paymentStatusLabel: "",
      paidDate: "",
      canPrintBill: false,
      roommateStudentId: "",
      isRoommateMatched: false,
    };
  }

  const rawPassCode = cleanField(row["dormPassGbn"]);
  const studentName = cleanField(row["nm"] || row["korNm"]);
  const status = resolvePassStatus(rawPassCode, studentName);

  const dormCode = cleanField(row["dormGbn"]);
  const dormName = dormMap[dormCode] || dormCode;
  const rawRoomType = cleanField(row["aplyDormRoomTypeGbn"]);
  const roomTypeName = roomTypeMap[rawRoomType] || rawRoomType;
  const rawStayPeriod = cleanField(row["aplyDormMvinTermGbn"]);
  const stayPeriodName = stayPeriodMap[rawStayPeriod] || rawStayPeriod;

  const paymentStatusCode = cleanField(row["flRecivYn"]);
  const paymentStatusLabel =
    payStatusMap[paymentStatusCode] || (paymentStatusCode ? paymentStatusCode : "");

  return {
    year: parseValidYear(row["yy"]) || baseYear,
    term: cleanField(row["tmGbn"]) || baseTerm,
    baseYear,
    baseTerm,
    requestedYear: options.fallbackYear,
    requestedTerm: options.fallbackTerm,
    isTermOpen: true,
    termNoticeMessage: "",
    checkedAt,

    status,
    rawPassCode,
    studentName,
    studentId: cleanField(row["persNo"]),
    departmentName: cleanField(row["deptNm"]),
    grade: formatGrade(row["dormHySeqGbn"] || "", gradeMap),

    applyDate: formatDate(row["aplyDt"]),
    dormCode,
    dormName,
    roomTypeName,
    stayPeriodName,
    studentDormNo: cleanField(row["domstuNo"]),
    buildingName: resolveDormBuildingName(row["dormBdCd"] || "", row["dormBldNm"] || ""),
    roomNumber: formatRoomNumber(row["dormRoomCd"] || ""),
    bedNumber: cleanField(row["dormBedCd"] || row["dormDadCd"]),

    totalAmount: parseAmount(row["totAmt"]),
    firstAmount: parseAmount(row["fstAmt"]),
    secondAmount: parseAmount(row["sndAmt"]),
    isInstallment: cleanField(row["partAplyYn"]) === "1",
    paymentStatusCode,
    paymentStatusLabel,
    paidDate: formatDate(row["flRecivDt"]),
    canPrintBill: cleanField(row["printYn"]) === "1",

    roommateStudentId: cleanField(row["aplyRmmatePersNo"]),
    isRoommateMatched: cleanField(row["aplyRmmatePersYn"]) === "1",
  };
}
