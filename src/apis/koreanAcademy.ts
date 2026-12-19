import tokenInstance from "@/apis/tokenInstance";
import type { AxiosResponse } from "axios";
import type {
  AcademyCurrentPledgeInfo,
  AcademyPledgeSubmissionDetail,
  AcademyPledgeSubmissionSummary,
  AcademyPledgeSubmitResponse,
  AdminAcademyBulkRegisterResponse,
  AdminAcademyPledgeProgressResponse,
  AdminAcademyPledgeSetting,
  AdminAcademyStudent,
  AdminAcademyStudentCreateRequest,
  AdminAcademyStudentCreateResponse,
  AdminAcademyStudentListResponse,
  AdminAcademyStudentUpdateRequest,
  AdminAcademyTempPasswordResponse,
  KoreanAcademyDormCardInfo,
} from "@/types/koreanAcademy";
import type { UserInfo } from "@/types/members";

export const setInitialAcademyPassword = async (
  newPassword: string,
  confirmPassword: string,
): Promise<AxiosResponse<{ mustChangePassword: boolean; updatedAt: string }>> => {
  return tokenInstance.post("/users/password/initial", {
    newPassword,
    confirmPassword,
  });
};

export const changeAcademyPassword = async (
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<AxiosResponse<{ updatedAt: string }>> => {
  return tokenInstance.put("/users/password", {
    currentPassword,
    newPassword,
    confirmPassword,
  });
};

export const updateAcademyProfile = async (
  nickname: string,
): Promise<AxiosResponse<UserInfo>> => {
  return tokenInstance.put<UserInfo>("/users/korean-academy/profile", {
    nickname,
  });
};

export const getAcademyDormitoryCard = async (): Promise<
  AxiosResponse<KoreanAcademyDormCardInfo>
> => {
  return tokenInstance.get<KoreanAcademyDormCardInfo>(
    "/korean-academy/me/dormitory-card",
  );
};

export const getAcademyCurrentPledge = async (): Promise<
  AxiosResponse<AcademyCurrentPledgeInfo>
> => {
  return tokenInstance.get<AcademyCurrentPledgeInfo>(
    "/korean-academy/me/pledges/current",
  );
};

export const submitAcademyPledge = async (
  pledgeId: number,
  agreed: boolean,
  idempotencyKey?: string,
): Promise<AxiosResponse<AcademyPledgeSubmitResponse>> => {
  return tokenInstance.post<AcademyPledgeSubmitResponse>(
    `/korean-academy/me/pledges/${pledgeId}/submissions`,
    { agreed },
    idempotencyKey
      ? { headers: { "Idempotency-Key": idempotencyKey } }
      : undefined,
  );
};

export const getAcademyPledgeHistory = async (): Promise<
  AxiosResponse<{ items: AcademyPledgeSubmissionSummary[] }>
> => {
  return tokenInstance.get<{ items: AcademyPledgeSubmissionSummary[] }>(
    "/korean-academy/me/pledges/submissions",
  );
};

export const getAcademyPledgeDetail = async (
  submissionId: number,
): Promise<AxiosResponse<AcademyPledgeSubmissionDetail>> => {
  return tokenInstance.get<AcademyPledgeSubmissionDetail>(
    `/korean-academy/me/pledges/submissions/${submissionId}`,
  );
};

export interface GetAdminAcademyStudentsParams {
  keyword?: string;
  status?: "ALL" | "ACTIVE" | "WITHDRAWN" | "EXPIRED";
  page?: number;
  size?: number;
}

export const getAdminAcademyStudents = async (
  params: GetAdminAcademyStudentsParams = {},
): Promise<AxiosResponse<AdminAcademyStudentListResponse>> => {
  return tokenInstance.get<AdminAcademyStudentListResponse>(
    "/admin/korean-academy/students",
    { params },
  );
};

export const createAdminAcademyStudent = async (
  payload: AdminAcademyStudentCreateRequest,
): Promise<AxiosResponse<AdminAcademyStudentCreateResponse>> => {
  return tokenInstance.post<AdminAcademyStudentCreateResponse>(
    "/admin/korean-academy/students",
    payload,
  );
};

export const getAdminAcademyStudentDetail = async (
  studentId: number,
): Promise<AxiosResponse<AdminAcademyStudent>> => {
  return tokenInstance.get<AdminAcademyStudent>(
    `/admin/korean-academy/students/${studentId}`,
  );
};

export const updateAdminAcademyStudent = async (
  studentId: number,
  payload: AdminAcademyStudentUpdateRequest,
): Promise<AxiosResponse<AdminAcademyStudent>> => {
  return tokenInstance.put<AdminAcademyStudent>(
    `/admin/korean-academy/students/${studentId}`,
    payload,
  );
};

export const resetAdminAcademyStudentPassword = async (
  studentId: number,
): Promise<AxiosResponse<AdminAcademyTempPasswordResponse>> => {
  return tokenInstance.post<AdminAcademyTempPasswordResponse>(
    `/admin/korean-academy/students/${studentId}/reset-password`,
  );
};

export const downloadAdminAcademyBulkTemplate = async (): Promise<
  AxiosResponse<Blob>
> => {
  return tokenInstance.get<Blob>("/admin/korean-academy/students/bulk-template", {
    responseType: "blob",
  });
};

export const uploadAdminAcademyStudentsExcel = async (
  file: File,
): Promise<AxiosResponse<AdminAcademyBulkRegisterResponse>> => {
  const formData = new FormData();
  formData.append("file", file);

  return tokenInstance.post<AdminAcademyBulkRegisterResponse>(
    "/admin/korean-academy/students/bulk",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
};

export const getAdminAcademyPledgeSetting = async (
  year: number,
  semester: number,
): Promise<AxiosResponse<AdminAcademyPledgeSetting>> => {
  return tokenInstance.get<AdminAcademyPledgeSetting>(
    "/admin/korean-academy/pledges",
    { params: { year, semester } },
  );
};

export interface SaveAdminAcademyPledgeRequest {
  year: number;
  semester: number;
  title: string;
  content: string;
  startDate: string;
  endDate: string;
}

export const saveAdminAcademyPledgeSetting = async (
  payload: SaveAdminAcademyPledgeRequest,
): Promise<AxiosResponse<AdminAcademyPledgeSetting>> => {
  return tokenInstance.put<AdminAcademyPledgeSetting>(
    "/admin/korean-academy/pledges",
    payload,
  );
};

export const getAdminAcademyPledgeProgress = async (
  year: number,
  semester: number,
): Promise<AxiosResponse<AdminAcademyPledgeProgressResponse>> => {
  return tokenInstance.get<AdminAcademyPledgeProgressResponse>(
    "/admin/korean-academy/pledges/submissions",
    { params: { year, semester } },
  );
};
