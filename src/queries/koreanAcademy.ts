import { useQuery } from "@tanstack/react-query";
import {
  getAcademyCurrentPledge,
  getAcademyDormitoryCard,
  getAcademyPledgeDetail,
  getAcademyPledgeHistory,
  getAdminAcademyPledgeProgress,
  getAdminAcademyPledgeSetting,
  getAdminAcademyStudentDetail,
  getAdminAcademyStudents,
  type GetAdminAcademyStudentsParams,
} from "@/apis/koreanAcademy";

export const koreanAcademyKeys = {
  all: ["koreanAcademy"] as const,
  dormCard: () => [...koreanAcademyKeys.all, "dormCard"] as const,
  currentPledge: () => [...koreanAcademyKeys.all, "currentPledge"] as const,
  pledgeHistory: () => [...koreanAcademyKeys.all, "pledgeHistory"] as const,
  pledgeDetail: (submissionId: number) =>
    [...koreanAcademyKeys.all, "pledgeDetail", submissionId] as const,
  adminStudents: (params: GetAdminAcademyStudentsParams) =>
    [...koreanAcademyKeys.all, "adminStudents", params] as const,
  adminStudentDetail: (studentId: number) =>
    [...koreanAcademyKeys.all, "adminStudentDetail", studentId] as const,
  adminPledgeSetting: (year: number, semester: number) =>
    [...koreanAcademyKeys.all, "adminPledgeSetting", year, semester] as const,
  adminPledgeProgress: (year: number, semester: number) =>
    [...koreanAcademyKeys.all, "adminPledgeProgress", year, semester] as const,
};

/**
 * KA-08: 등록 정보 갱신은 학생이 '새로고침' 버튼을 누른 경우에만 수행한다.
 * 화면 재진입, 앱 복귀, 웹 탭 활성화로 자동 갱신하지 않기 위해 sync: "none" 및 자동 재조회 비활성화.
 */
export const useAcademyDormitoryCard = (enabled = true) =>
  useQuery({
    queryKey: koreanAcademyKeys.dormCard(),
    queryFn: () => getAcademyDormitoryCard().then((res) => res.data),
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retry: false,
    meta: { sync: "none" },
  });

export const useAcademyCurrentPledge = (enabled = true) =>
  useQuery({
    queryKey: koreanAcademyKeys.currentPledge(),
    queryFn: () => getAcademyCurrentPledge().then((res) => res.data),
    enabled,
    retry: false,
  });

export const useAcademyPledgeHistory = (enabled = true) =>
  useQuery({
    queryKey: koreanAcademyKeys.pledgeHistory(),
    queryFn: () =>
      getAcademyPledgeHistory().then((res) => res.data.items ?? []),
    enabled,
    retry: false,
  });

export const useAcademyPledgeDetail = (
  submissionId: number | undefined,
  enabled = true,
) =>
  useQuery({
    queryKey: koreanAcademyKeys.pledgeDetail(submissionId ?? 0),
    queryFn: () =>
      getAcademyPledgeDetail(submissionId!).then((res) => res.data),
    enabled: enabled && Boolean(submissionId && submissionId > 0),
    retry: false,
  });

export const useAdminAcademyStudents = (
  params: GetAdminAcademyStudentsParams,
  enabled = true,
) =>
  useQuery({
    queryKey: koreanAcademyKeys.adminStudents(params),
    queryFn: () => getAdminAcademyStudents(params).then((res) => res.data),
    enabled,
    retry: false,
  });

export const useAdminAcademyStudentDetail = (
  studentId: number | undefined,
  enabled = true,
) =>
  useQuery({
    queryKey: koreanAcademyKeys.adminStudentDetail(studentId ?? 0),
    queryFn: () =>
      getAdminAcademyStudentDetail(studentId!).then((res) => res.data),
    enabled: enabled && Boolean(studentId && studentId > 0),
    retry: false,
  });

export const useAdminAcademyPledgeSetting = (
  year: number,
  semester: number,
  enabled = true,
) =>
  useQuery({
    queryKey: koreanAcademyKeys.adminPledgeSetting(year, semester),
    queryFn: () =>
      getAdminAcademyPledgeSetting(year, semester).then((res) => res.data),
    enabled,
    retry: false,
  });

export const useAdminAcademyPledgeProgress = (
  year: number,
  semester: number,
  enabled = true,
) =>
  useQuery({
    queryKey: koreanAcademyKeys.adminPledgeProgress(year, semester),
    queryFn: () =>
      getAdminAcademyPledgeProgress(year, semester).then((res) => res.data),
    enabled,
    retry: false,
  });
