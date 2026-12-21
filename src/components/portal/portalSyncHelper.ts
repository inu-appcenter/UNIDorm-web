import type { AcademicInfoData } from "@/apis/mobileAgentBridge";
import { normalizeSemesterCode } from "@/utils/semesterGuard";
import type { DormitoryStudentInfo } from "@/utils/ssvParser";

export interface AcademicSupplementaryNeeds {
  hasPhoto: boolean;
  hasAcademicBasics: boolean;
  needsSupplementary: boolean;
}

/**
 * 1단계 사생정보 조회 결과에 증명사진과 기본 학적(이름·학과)이 이미 포함되었는지 판별합니다.
 */
export function resolveAcademicSupplementaryNeeds(
  dormData: DormitoryStudentInfo
): AcademicSupplementaryNeeds {
  const hasPhoto = Boolean(
    dormData.photoBase64 || dormData.profile?.photoBase64
  );
  const hasName = Boolean(dormData.studentName || dormData.profile?.name);
  const hasDept = Boolean(
    dormData.department ||
      dormData.departmentName ||
      dormData.profile?.department
  );
  const hasAcademicBasics = hasName && hasDept;

  return {
    hasPhoto,
    hasAcademicBasics,
    needsSupplementary: !hasPhoto || !hasAcademicBasics,
  };
}

/**
 * 캐시 또는 2차 학적 조회 응답에서 누락된 사진·이름·학과만 사생정보에 보강합니다.
 */
export function mergeAcademicDataIntoDormInfo(
  dormData: DormitoryStudentInfo,
  academicSource: Partial<AcademicInfoData & DormitoryStudentInfo> | null | undefined
): { merged: DormitoryStudentInfo; attachedPhoto: boolean } {
  if (!academicSource || typeof academicSource !== "object") {
    return { merged: dormData, attachedPhoto: false };
  }

  const rf = academicSource.rawFields || {};
  const sourcePhoto =
    academicSource.photoBase64 ||
    academicSource.profile?.photoBase64 ||
    rf.phtFile2 ||
    rf.phtFile1 ||
    rf.phtFile ||
    "";
  const sourceName =
    academicSource.koreanName ||
    academicSource.studentName ||
    academicSource.profile?.name ||
    "";
  const sourceDept =
    academicSource.departmentName ||
    academicSource.department ||
    academicSource.profile?.department ||
    "";

  const needsPhoto = !dormData.photoBase64 && !dormData.profile?.photoBase64;
  const attachedPhoto = Boolean(needsPhoto && sourcePhoto);

  const nextName = dormData.studentName || dormData.profile?.name || sourceName;
  const nextDept =
    dormData.department ||
    dormData.departmentName ||
    dormData.profile?.department ||
    sourceDept;

  const mergedProfile = dormData.profile
    ? {
        ...dormData.profile,
        name: dormData.profile.name || nextName,
        department: dormData.profile.department || nextDept,
        ...(attachedPhoto ? { photoBase64: sourcePhoto } : {}),
      }
    : dormData.profile;

  const merged: DormitoryStudentInfo = {
    ...dormData,
    studentName: dormData.studentName || nextName,
    department: dormData.department || nextDept,
    departmentName: dormData.departmentName || nextDept,
    ...(attachedPhoto ? { photoBase64: sourcePhoto } : {}),
    profile: mergedProfile,
  };

  return { merged, attachedPhoto };
}

/**
 * 사생증 새로고침 시 경량 배치 조회에서 제외된 온디맨드 탭(공공요금·서약서) 기존 캐시를 보존합니다.
 * 단, 연도 또는 학기가 바뀐 경우 이전 학기 서약서·공공요금 캐시가 이월되지 않도록 차단합니다.
 */
export function preserveHeavyTabsOnRefresh(
  freshData: DormitoryStudentInfo,
  existingCached: Partial<DormitoryStudentInfo> | null | undefined
): DormitoryStudentInfo {
  if (!existingCached || typeof existingCached !== "object") {
    return freshData;
  }

  const freshYear = (freshData.profile?.year || freshData.appliedYear || "").trim();
  const cachedYear = (
    existingCached.profile?.year ||
    existingCached.appliedYear ||
    ""
  ).trim();
  const freshTermNorm = normalizeSemesterCode(
    freshData.profile?.term || freshData.appliedSemester
  );
  const cachedTermNorm = normalizeSemesterCode(
    existingCached.profile?.term || existingCached.appliedSemester
  );

  const isTermChanged =
    Boolean(freshYear && cachedYear && freshYear !== cachedYear) ||
    Boolean(freshTermNorm && cachedTermNorm && freshTermNorm !== cachedTermNorm);

  if (isTermChanged) {
    return freshData;
  }

  const preservedUtility =
    freshData.utilityList.length > 0
      ? freshData.utilityList
      : Array.isArray(existingCached.utilityList) &&
          existingCached.utilityList.length > 0
        ? existingCached.utilityList
        : freshData.utilityList;

  const preservedPledge = freshData.pledge ?? existingCached.pledge ?? null;

  return {
    ...freshData,
    utilityList: preservedUtility,
    pledge: preservedPledge,
  };
}
