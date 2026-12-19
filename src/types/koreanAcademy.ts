export type AcademyResidencyStatus = "ACTIVE" | "WITHDRAWN" | "EXPIRED";

export type AcademyTerminationReason = "WITHDRAWN" | "PERIOD_EXPIRED" | null;

export interface KoreanAcademyDormCardInfo {
  personalNumber: string;
  name: string;
  dormitoryType: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  department?: string | null;
  residencyStatus: AcademyResidencyStatus;
  terminationReason?: AcademyTerminationReason;
  serverFetchedAt: string;
}

export type AcademyPledgeAvailability =
  | "WRITABLE"
  | "ALREADY_SUBMITTED"
  | "OUT_OF_PERIOD"
  | "NOT_REGISTERED"
  | "NOT_TARGET";

export interface AcademyPledgeStudentSnapshot {
  name: string;
  personalNumber: string;
  dormitoryType: string;
  roomNumber: string;
}

export interface AcademyCurrentPledgeInfo {
  pledgeId: number | null;
  year: number;
  semester: number;
  semesterLabel: string;
  title: string;
  content: string;
  startDate: string;
  endDate: string;
  availability: AcademyPledgeAvailability;
  student: AcademyPledgeStudentSnapshot;
  submission?: {
    submissionId: number;
    submittedAt: string;
  } | null;
}

export interface AcademyPledgeSubmitResponse {
  submissionId: number;
  pledgeId: number;
  pledgeTitle: string;
  submittedAt: string;
}

export type AcademyPledgeSubmissionStatus = "SUBMITTED" | "NOT_SUBMITTED";

export interface AcademyPledgeSubmissionSummary {
  submissionId: number | null;
  pledgeId: number;
  semesterLabel: string;
  pledgeTitle: string;
  status: AcademyPledgeSubmissionStatus;
  submittedAt: string | null;
  canWrite: boolean;
}

export interface AcademyPledgeSubmissionDetail {
  submissionId: number;
  pledgeId: number;
  semesterLabel: string;
  pledgeTitle: string;
  contentSnapshot: string;
  agreed: boolean;
  submittedAt: string;
  student: AcademyPledgeStudentSnapshot;
}

export interface AdminAcademyStudent {
  studentId: number;
  personalNumber: string;
  name: string;
  dormitoryType: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  department?: string | null;
  gender?: string | null;
  nationality?: string | null;
  phoneNumber?: string | null;
  residencyStatus: AcademyResidencyStatus;
  mustChangePassword?: boolean;
}

export interface AdminAcademyStudentListResponse {
  items: AdminAcademyStudent[];
  totalCount: number;
  page: number;
  size: number;
}

export interface AdminAcademyStudentCreateRequest {
  personalNumber: string;
  name: string;
  dormitoryType: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  department?: string;
  gender?: string;
  nationality?: string;
  phoneNumber?: string;
}

export interface AdminAcademyStudentCreateResponse {
  student: AdminAcademyStudent;
  temporaryPassword: string;
}

export interface AdminAcademyStudentUpdateRequest {
  name: string;
  dormitoryType: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  residencyStatus: "ACTIVE" | "WITHDRAWN";
  department?: string;
  gender?: string;
  nationality?: string;
  phoneNumber?: string;
}

export interface AdminAcademyTempPasswordResponse {
  studentId: number;
  personalNumber: string;
  name: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
  resetAt: string;
}

export interface AdminAcademyBulkCreatedItem {
  rowNumber: number;
  student: AdminAcademyStudent;
  temporaryPassword: string;
}

export interface AdminAcademyBulkFailedItem {
  rowNumber: number;
  personalNumber: string;
  name: string;
  code: string;
  message: string;
}

export interface AdminAcademyBulkRegisterResponse {
  totalCount: number;
  successCount: number;
  failureCount: number;
  created: AdminAcademyBulkCreatedItem[];
  failed: AdminAcademyBulkFailedItem[];
}

export interface AdminAcademyPledgeSetting {
  pledgeId: number | null;
  year: number;
  semester: number;
  targetType: "KOREAN_ACADEMY";
  title: string;
  content: string;
  startDate: string;
  endDate: string;
  updatedAt?: string;
}

export interface AdminAcademyPledgeProgressItem {
  studentId: number;
  personalNumber: string;
  name: string;
  dormitoryType: string;
  roomNumber: string;
  pledgeTitle: string;
  status: AcademyPledgeSubmissionStatus;
  submittedAt: string | null;
}

export interface AdminAcademyPledgeProgressResponse {
  year: number;
  semester: number;
  targetType: "KOREAN_ACADEMY";
  pledgeTitle: string;
  summary: {
    totalCount: number;
    submittedCount: number;
    notSubmittedCount: number;
  };
  items: AdminAcademyPledgeProgressItem[];
}

export interface AcademyApiErrorPayload {
  code?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
}
