import { describe, expect, it } from "vitest";
import type { DormitoryStudentInfo } from "@/utils/ssvParser";
import {
  mergeAcademicDataIntoDormInfo,
  preserveHeavyTabsOnRefresh,
  resolveAcademicSupplementaryNeeds,
} from "../portalSyncHelper";

function createBaseDormInfo(
  overrides?: Partial<DormitoryStudentInfo>
): DormitoryStudentInfo {
  return {
    profile: {
      name: "김유니",
      englishName: "",
      gender: "",
      nationality: "",
      department: "컴퓨터공학부",
      grade: "3",
      dormitoryType: "02",
      dormitoryBuilding: "제2기숙사 B동",
      studentDormNo: "26-2-0402-A",
      phoneNumber: "",
      email: "",
      zipCode: "",
      address: "",
      detailedAddress: "",
      meritPoints: "0",
      demeritPoints: "0",
      nonOffsetDemeritPoints: "0",
      year: "2026",
      term: "20",
      studentId: "202301234",
      photoBase64: "base64-photo",
      rawFields: {},
    },
    addressList: [],
    rewardList: [],
    inOutList: [],
    applyList: [],
    paymentList: [],
    utilityList: [],
    pledge: null,
    hasData: true,
    rawDatasets: {},
    studentId: "202301234",
    studentName: "김유니",
    department: "컴퓨터공학부",
    departmentName: "컴퓨터공학부",
    dormitoryType: "02",
    dormitoryBuilding: "제2기숙사 B동",
    studentDormNo: "26-2-0402-A",
    roomNumber: "402",
    bedNumber: "A",
    roomType: "2인실",
    checkInDate: "",
    checkOutDate: "",
    status: "입사",
    mealType: "",
    meritPoints: 0,
    demeritPoints: 0,
    totalPoints: 0,
    pointsList: [],
    appliedYear: "2026",
    appliedSemester: "20",
    photoBase64: "base64-photo",
    rawFields: {},
    ...overrides,
  };
}

describe("portalSyncHelper", () => {
  it("skips 2nd academic fetch when photo, name, and department are already present", () => {
    const dormData = createBaseDormInfo();
    const needs = resolveAcademicSupplementaryNeeds(dormData);

    expect(needs.hasPhoto).toBe(true);
    expect(needs.hasAcademicBasics).toBe(true);
    expect(needs.needsSupplementary).toBe(false);
  });

  it("satisfies missing photo from cached academic data without needing a 2nd fetch", () => {
    const dormData = createBaseDormInfo({
      photoBase64: undefined,
      profile: {
        ...createBaseDormInfo().profile!,
        photoBase64: undefined,
      },
    });
    expect(resolveAcademicSupplementaryNeeds(dormData).needsSupplementary).toBe(true);

    const { merged, attachedPhoto } = mergeAcademicDataIntoDormInfo(dormData, {
      rawFields: { phtFile2: "cached-photo-base64" },
    });

    expect(attachedPhoto).toBe(true);
    expect(merged.photoBase64).toBe("cached-photo-base64");
    expect(merged.profile?.photoBase64).toBe("cached-photo-base64");
    expect(resolveAcademicSupplementaryNeeds(merged).needsSupplementary).toBe(false);
  });

  it("requests 2nd academic fetch when photo or department remains missing after cache merge", () => {
    const dormData = createBaseDormInfo({
      photoBase64: undefined,
      department: "",
      departmentName: "",
      profile: {
        ...createBaseDormInfo().profile!,
        photoBase64: undefined,
        department: "",
      },
    });

    const { merged } = mergeAcademicDataIntoDormInfo(dormData, {
      koreanName: "김유니",
      departmentName: "컴퓨터공학부",
    });

    const needs = resolveAcademicSupplementaryNeeds(merged);
    expect(needs.hasAcademicBasics).toBe(true);
    expect(needs.hasPhoto).toBe(false);
    expect(needs.needsSupplementary).toBe(true);
  });

  it("preserves existing utilityList and pledge on DormitoryCardPage refresh", () => {
    const freshData = createBaseDormInfo({
      utilityList: [],
      pledge: null,
    });
    const existingCached: Partial<DormitoryStudentInfo> = {
      utilityList: [
        {
          year: "2026",
          term: "20",
          month: "11",
          amount: "32000",
          isPaid: "Y",
          rawFields: {},
        },
      ],
      pledge: {
        studentInfo: "202301234 김유니",
        consentStatus: "1",
        consentDate: "2026-09-01",
        content: "입사서약서",
        rawFields: {},
      },
    };

    const preserved = preserveHeavyTabsOnRefresh(freshData, existingCached);

    expect(preserved.utilityList).toHaveLength(1);
    expect(preserved.utilityList[0].amount).toBe("32000");
    expect(preserved.pledge?.consentStatus).toBe("1");
  });

  it("does not carry over previous semester pledge or utilityList when year or term changes", () => {
    const winterFreshData = createBaseDormInfo({
      appliedYear: "2026",
      appliedSemester: "40",
      profile: {
        ...createBaseDormInfo().profile!,
        year: "2026",
        term: "40",
      },
      utilityList: [],
      pledge: null,
    });
    const fallCached: Partial<DormitoryStudentInfo> = {
      appliedYear: "2026",
      appliedSemester: "20",
      profile: {
        ...createBaseDormInfo().profile!,
        year: "2026",
        term: "20",
      },
      utilityList: [
        {
          year: "2026",
          term: "20",
          month: "11",
          amount: "32000",
          isPaid: "Y",
          rawFields: {},
        },
      ],
      pledge: {
        studentInfo: "202301234 김유니",
        consentStatus: "1",
        consentDate: "2026-09-01",
        documentContent: "입사서약서",
        rawFields: { yy: "2026", tmGbn: "20" },
      },
    };

    const result = preserveHeavyTabsOnRefresh(winterFreshData, fallCached);

    expect(result.utilityList).toHaveLength(0);
    expect(result.pledge).toBeNull();
  });
});
