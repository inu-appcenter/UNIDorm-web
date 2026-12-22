import { StudentInfo } from "@/types/portal";
import { AcademicInfoData } from "@/apis/mobileAgentBridge";

type AcademicInfoRecord = AcademicInfoData & {
  englishName?: string;
  genderName?: string;
  gender?: string;
  birthDate?: string;
  mobilePhone?: string;
  nationalityName?: string;
  courseName?: string;
  departmentCode?: string;
  majorCode?: string;
  majorName?: string;
  entranceClassification?: string;
  entranceType?: string;
  latestEnrollmentChangeDate?: string;
  completedSemesterCode?: string;
  completedSemesterName?: string;
  militaryStatusName?: string;
  capacityIoName?: string;
  skillStandardName?: string;
};

/**
 * 모바일 앱 브릿지에서 반환된 AcademicInfoData를 StudentInfo 형식으로 변환합니다.
 */
export function adaptAcademicInfoToStudentInfo(data: AcademicInfoData): StudentInfo {
  const extended = data as AcademicInfoRecord;
  const raw = data.rawFields || {};
  const display = data.displayFields || {};

  return {
    studentId: data.studentId || raw.stuno || "",
    koreanName: data.koreanName || raw.korNm || "",
    englishName: extended.englishName || raw.engNm || "",
    genderCode: raw.genGbn || "",
    genderName:
      extended.genderName ||
      extended.gender ||
      display["성별"] ||
      (raw.genGbn === "1" ? "남" : raw.genGbn === "2" ? "여" : ""),
    birthDate: extended.birthDate || raw.birthDt || display["생년월일"] || "",
    mobilePhone: extended.mobilePhone || raw.handpNo || display["휴대전화"] || "",
    nationalityCode: raw.natGbn || "",
    nationalityName: extended.nationalityName || display["국적"] || "",
    residentRegistrationNumberMasked: display["주민등록번호(마스킹)"] || "******-*******",

    enrollmentStatusCode: raw.schregStGbn || "",
    enrollmentStatusName: data.enrollmentStatus || display["학적 상태"] || "재학",
    courseCode: raw.corsGbn || "",
    courseName: extended.courseName || display["과정"] || "학사",
    collegeGroupCode: raw.colgGrscCd || "",
    collegeGroupName: "",
    collegeCode: raw.colgCd || "",
    collegeName: data.collegeName || display["단과대"] || null,
    departmentCode: extended.departmentCode || raw.deptCd || "",
    departmentName: data.departmentName || display["학과"] || null,
    majorCode: extended.majorCode || raw.hgMjCd || "",
    majorName: extended.majorName || data.departmentName || null,
    advisorProfessorName: data.advisorProfessorName || display["지도교수"] || "",

    entranceDate: extended.entranceDate || raw.entrDt || display["입학일"] || "",
    entranceClassificationCode: raw.entrClsfGbn || "",
    entranceClassificationName: extended.entranceClassification || display["입학 구분"] || "",
    entranceTypeCode: raw.entrGbn || "",
    entranceTypeName: extended.entranceType || display["입학 전형"] || "",
    latestEnrollmentChangeCode: raw.flSchregModGbn || "",
    latestEnrollmentChangeName: extended.latestEnrollmentChange || display["최근 학적 변동"] || "",
    latestEnrollmentChangeDate: extended.latestEnrollmentChangeDate || raw.flSchregModDt || display["학적 변동일"] || "",

    semesterSequenceCode: raw.hySeqGbn || "",
    semesterSequenceName: display["학기"] || "",
    completedSemesterCode: extended.completedSemesterCode || raw.cnpassHySeqGbn || "",
    completedSemesterName: extended.completedSemesterName || raw.cptnTmNm || display["이수 학기명"] || "",
    completedSemesterCount: extended.completedSemesterCount
      ? String(extended.completedSemesterCount).replace("학기", "").trim()
      : (raw.mrksCptnTmCnt || ""),
    acquiredCredits: String(data.acquiredCredits || raw.acqHp || "0").trim(),
    gradeAverage: String(data.gradeAverage || raw.mrksAvg || "0.0").trim(),

    militaryStatusCode: raw.milFinishGbn || "",
    militaryStatusName: extended.militaryStatusName || display["병역 상태"] || null,
    readmissionYn: raw.readmiYn === "1" ? "1" : "0",
    earlyGraduationYn: raw.earlyGrdtYn === "1" ? "1" : "0",
    graduationExpectedYn: raw.grdtExpcYn === "1" ? "1" : "0",
    bcrmstConnectionYn: raw.bcrmstConnYn === "1" ? "1" : "0",
    capacityIoCode: raw.capaIoGbn || "",
    capacityIoName: extended.capacityIoName || display["정원 내외 구분"] || "",
    skillStandardCode: raw.skilStdGbn || "",
    skillStandardName: extended.skillStandardName || display["특기 기준"] || "",
  };
}
