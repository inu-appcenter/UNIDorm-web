import { describe, expect, it, beforeEach, vi } from "vitest";
import type { AnnouncementPost } from "@/types/announcements";
import type { DormitoryStudentInfo } from "@/utils/ssvParser";
import type { DormitoryPassResult } from "@/utils/dormitoryPassParser";
import {
  DISMISSED_SEASON_PROMPTS_STORAGE_KEY,
  addDismissedSeasonPromptKey,
  buildPreviewSeasonPrompt,
  classifyMoveInOutAnnouncement,
  extractAnnouncementYearTerm,
  readDismissedSeasonPromptKeys,
  resolveDormitorySeasonPrompt,
} from "../dormitorySeasonPrompt";

function makeAnnouncement(
  id: number,
  title: string,
  createdDate: string,
  category: AnnouncementPost["category"] = "MOVE_IN_OUT",
): AnnouncementPost {
  return {
    id,
    title,
    createdDate,
    updatedDate: createdDate,
    category,
    type: "DORMITORY",
    content: "",
    viewCount: 0,
    emergency: false,
  };
}

function makeDormInfo(params: {
  year: string;
  term: string;
  consentStatus?: string;
  hasPledge?: boolean;
}): DormitoryStudentInfo {
  return {
    profile: {
      name: "김유니",
      englishName: "",
      gender: "",
      nationality: "",
      department: "컴퓨터공학부",
      grade: "3",
      dormitoryType: "03",
      dormitoryBuilding: "B동",
      studentDormNo: "03205052",
      phoneNumber: "",
      email: "",
      zipCode: "",
      address: "",
      detailedAddress: "",
      meritPoints: "0",
      demeritPoints: "0",
      nonOffsetDemeritPoints: "0",
      year: params.year,
      term: params.term,
      studentId: "202301234",
      professorName: "",
      averageScore: "",
      completedCredits: "",
      entranceDate: "",
      academicStatus: "",
      expectedGraduation: "",
      maskedRrn: "",
      rawFields: { yy: params.year, tmGbn: params.term },
    },
    addressList: [],
    rewardList: [],
    inOutList: [],
    applyList: [],
    paymentList: [],
    utilityList: [],
    pledge:
      params.hasPledge === false
        ? null
        : {
            studentInfo: "김유니",
            consentStatus: params.consentStatus ?? "0",
            consentDate: "",
            documentContent: "서약서",
            rawFields: {},
          },
    hasData: true,
    rawDatasets: {},
    studentId: "202301234",
    studentName: "김유니",
    department: "컴퓨터공학부",
    departmentName: "컴퓨터공학부",
    dormitoryType: "03",
    dormitoryBuilding: "B동",
    studentDormNo: "03205052",
    roomNumber: "505호",
    bedNumber: "2",
    roomType: "2인실",
    checkInDate: "",
    checkOutDate: "",
    status: "입사",
    mealType: "",
    meritPoints: 0,
    demeritPoints: 0,
    totalPoints: 0,
    pointsList: [],
    appliedYear: params.year,
    appliedSemester: params.term,
    rawFields: { yy: params.year, tmGbn: params.term },
  };
}

function makePassResult(params: {
  year: string;
  term: string;
  status: DormitoryPassResult["status"];
}): DormitoryPassResult {
  return {
    year: params.year,
    term: params.term,
    baseYear: params.year,
    baseTerm: params.term,
    requestedYear: params.year,
    requestedTerm: params.term,
    isTermOpen: true,
    termNoticeMessage: "",
    checkedAt: "2026-12-04T09:00:00Z",
    status: params.status,
    rawPassCode: params.status === "PASSED" ? "01" : "02",
    studentName: "김유니",
    studentId: "202301234",
    departmentName: "컴퓨터공학부",
    grade: "3학년",
    applyDate: "",
    dormCode: "03",
    dormName: "제2기숙사(BTL)",
    roomTypeName: "2인실",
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

describe("dormitorySeasonPrompt", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  it("extracts year and term code from real INU dormitory announcement titles", () => {
    expect(extractAnnouncementYearTerm("2026학년도 동계방학 기숙사 입사 안내")).toEqual({
      year: "2026",
      term: "40",
    });
    expect(extractAnnouncementYearTerm("2026학년도 2학기 기숙사 입사 안내")).toEqual({
      year: "2026",
      term: "20",
    });
    expect(extractAnnouncementYearTerm("2026학년도 하계방학 기숙사 입사 안내")).toEqual({
      year: "2026",
      term: "30",
    });
    expect(extractAnnouncementYearTerm("2027학년도 1학기 기숙사생(신입생 수시) 합격자 발표 및 납부 안내")).toEqual({
      year: "2027",
      term: "10",
    });
    expect(extractAnnouncementYearTerm("기숙사 룸메이트 배정 원칙 안내")).toBeNull();
  });

  it("classifies real pass announcement titles (6 cases)", () => {
    const now = new Date("2026-12-05T12:00:00+09:00");
    const samples: Array<[string, { year: string; term: string }]> = [
      ["2026학년도 동계방학 기숙사생(입사보장자) 합격발표 및 납부 안내(2026.11.26 14:15 본문에 납부기간 오류 수정)", { year: "2026", term: "40" }],
      ["(신규입사자) 2026학년도 동계방학 기숙사생 합격 및 납부 안내", { year: "2026", term: "40" }],
      ["2026학년도 2학기 기숙사생 대기자 추가합격 발표 및 납부안내", { year: "2026", term: "20" }],
      ["2026학년도 2학기 기숙사생(재학생 신규선발) 합격자 발표 및 납부 안내", { year: "2026", term: "20" }],
      ["2026학년도 1학기 기숙사생(신입생 수시) 합격자 발표 및 납부 안내", { year: "2026", term: "10" }],
      ["2026학년도 하계방학 기숙사생(신규입사자) 합격자 발표 및 납부 안내", { year: "2026", term: "30" }],
    ];

    for (const [idx, [title, expected]] of samples.entries()) {
      const classified = classifyMoveInOutAnnouncement(
        makeAnnouncement(idx + 1, title, "2026-12-03T18:00:00+09:00"),
        now,
      );
      expect(classified).toMatchObject({ kind: "pass", ...expected });
    }
  });

  it("classifies real move-in announcement titles (4 cases)", () => {
    const now = new Date("2026-12-16T12:00:00+09:00");
    const samples: Array<[string, { year: string; term: string }]> = [
      ["2026학년도 동계방학 기숙사 입사 안내", { year: "2026", term: "40" }],
      ["2026학년도 2학기 기숙사 입사 안내", { year: "2026", term: "20" }],
      ["2026학년도 하계방학 기숙사 입사 안내", { year: "2026", term: "30" }],
      ["2026학년도 1학기 기숙사 입사 안내", { year: "2026", term: "10" }],
    ];

    for (const [idx, [title, expected]] of samples.entries()) {
      const classified = classifyMoveInOutAnnouncement(
        makeAnnouncement(100 + idx, title, "2026-12-14T18:00:00+09:00"),
        now,
      );
      expect(classified).toMatchObject({ kind: "move_in", ...expected });
    }
  });

  it("rejects non-target announcements to prevent false positives (6 cases)", () => {
    const now = new Date("2026-12-15T12:00:00+09:00");
    const falsePositiveCandidates = [
      "2026학년도 2학기 정기퇴사 안내",
      "2026학년도 동계방학 기숙사 사용료 환불 기준 안내",
      "2027학년도 1학기 기숙사생 선발 안내",
      "2026학년도 2학기 별도선발 납부 및 입사 안내",
      "[중요] 2026학년도 2학기 입사대비 주말 기숙사 사무실 운영 시간 안내",
      "2025학년도 1학기 기숙사생 입사 기간 및 퇴사일 변경 안내",
    ];

    for (const [idx, title] of falsePositiveCandidates.entries()) {
      expect(
        classifyMoveInOutAnnouncement(
          makeAnnouncement(200 + idx, title, "2026-12-14T18:00:00+09:00"),
          now,
        ),
        title,
      ).toBeNull();
    }
  });

  it("enforces 14-day window for pass announcements and 21-day window for move-in announcements", () => {
    const basePostPass = makeAnnouncement(
      1,
      "(신규입사자) 2026학년도 동계방학 기숙사생 합격 및 납부 안내",
      "2026-12-01T00:00:00Z",
    );
    expect(classifyMoveInOutAnnouncement(basePostPass, new Date("2026-12-15T00:00:00Z"))).not.toBeNull();
    expect(classifyMoveInOutAnnouncement(basePostPass, new Date("2026-12-16T00:00:01Z"))).toBeNull();

    const basePostMoveIn = makeAnnouncement(
      2,
      "2026학년도 동계방학 기숙사 입사 안내",
      "2026-12-01T00:00:00Z",
    );
    expect(classifyMoveInOutAnnouncement(basePostMoveIn, new Date("2026-12-22T00:00:00Z"))).not.toBeNull();
    expect(classifyMoveInOutAnnouncement(basePostMoveIn, new Date("2026-12-23T00:00:01Z"))).toBeNull();
  });

  it("transitions across pass -> pledge -> card -> hidden using local caches", () => {
    const now = new Date("2026-12-15T12:00:00+09:00");
    const passOnly = [
      makeAnnouncement(
        362,
        "(신규입사자) 2026학년도 동계방학 기숙사생 합격 및 납부 안내",
        "2026-12-03T18:00:00+09:00",
      ),
    ];

    // 1. 합격 공지 + 미조회 -> pass (공지 연도·학기 쿼리 포함)
    expect(
      resolveDormitorySeasonPrompt({ announcements: passOnly, now }),
    ).toMatchObject({
      stage: "pass",
      year: "2026",
      term: "40",
      targetPath: "/dormitory/pass?yy=2026&tmGbn=40",
      source: "pass_notice",
    });

    // 2. 합격 공지 + PASSED 캐시 (서약서 미조회) -> pledge (unconfirmed)
    expect(
      resolveDormitorySeasonPrompt({
        announcements: passOnly,
        passResult: makePassResult({ year: "2026", term: "40", status: "PASSED" }),
        now,
      }),
    ).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unconfirmed",
      targetPath: "/dormitory/info?tab=pledge",
      source: "pass_notice",
    });

    // 3. 합격 공지 + FAILED 캐시 -> 숨김
    expect(
      resolveDormitorySeasonPrompt({
        announcements: passOnly,
        passResult: makePassResult({ year: "2026", term: "40", status: "FAILED" }),
        now,
      }),
    ).toBeNull();

    // 4-1. 입사 안내 공지 + 해당 학기 사생 캐시 없음 -> pledge (unconfirmed)
    const moveInNotices = [
      makeAnnouncement(368, "2026학년도 동계방학 기숙사 입사 안내", "2026-12-14T18:00:00+09:00"),
      ...passOnly,
    ];
    expect(
      resolveDormitorySeasonPrompt({
        announcements: moveInNotices,
        now,
      }),
    ).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unconfirmed",
      targetPath: "/dormitory/info?tab=pledge",
      source: "move_in_notice",
    });

    // 4-2. 입사 안내 공지 + 서약서 미동의 확정 -> pledge (unsubmitted)
    expect(
      resolveDormitorySeasonPrompt({
        announcements: moveInNotices,
        dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "0" }),
        now,
      }),
    ).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unsubmitted",
      targetPath: "/dormitory/info?tab=pledge",
      source: "move_in_notice",
    });

    // 5. 입사 안내 공지 + 서약서 완료 + 사생증 미발급 -> card
    expect(
      resolveDormitorySeasonPrompt({
        announcements: moveInNotices,
        dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "1" }),
        residentState: {
          isCurrentlyResident: true,
          isExpired: false,
          year: "2026",
          term: "40",
          cardIssueStatus: "FAILED",
        },
        now,
      }),
    ).toMatchObject({
      stage: "card",
      targetPath: "/dormitory/card",
      source: "move_in_notice",
    });

    // 6. 입사 안내 공지 + 서약서 완료 + 유효 사생증 -> 숨김
    expect(
      resolveDormitorySeasonPrompt({
        announcements: moveInNotices,
        dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "Y" }),
        residentState: {
          isCurrentlyResident: true,
          isExpired: false,
          year: "2026",
          term: "40",
          cardIssueStatus: "SUCCESS",
        },
        now,
      }),
    ).toBeNull();
  });

  it("shows fallback pledge prompt when no notice exists but current resident cache is unconsented", () => {
    const result = resolveDormitorySeasonPrompt({
      announcements: [],
      dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "0" }),
      residentState: {
        isCurrentlyResident: true,
        isExpired: false,
        year: "2026",
        term: "40",
      },
      now: new Date("2026-12-22T12:00:00+09:00"),
    });

    expect(result).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unsubmitted",
      year: "2026",
      term: "40",
      source: "cached_pledge",
      dismissKey: "2026-40_pledge",
    });
  });

  it("persists dismissed keys per term/stage and does not fall back to another stage after dismiss", () => {
    const now = new Date("2026-12-15T12:00:00+09:00");
    const announcements = [
      makeAnnouncement(368, "2026학년도 동계방학 기숙사 입사 안내", "2026-12-14T18:00:00+09:00"),
      makeAnnouncement(362, "(신규입사자) 2026학년도 동계방학 기숙사생 합격 및 납부 안내", "2026-12-03T18:00:00+09:00"),
    ];

    const updated = addDismissedSeasonPromptKey("2026-40_pledge");
    expect(updated.has("2026-40_pledge")).toBe(true);
    expect(readDismissedSeasonPromptKeys().has("2026-40_pledge")).toBe(true);
    expect(JSON.parse(localStorage.getItem(DISMISSED_SEASON_PROMPTS_STORAGE_KEY) || "[]")).toEqual([
      "2026-40_pledge",
    ]);

    // pledge를 닫았을 때 pass 공지가 남아 있어도 즉시 pass 카드로 치환되지 않음
    expect(
      resolveDormitorySeasonPrompt({
        announcements,
        dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "0" }),
        dismissedKeys: updated,
        now,
      }),
    ).toBeNull();

    // 다음 단계(card)는 정상 노출
    expect(
      resolveDormitorySeasonPrompt({
        announcements,
        dormInfo: makeDormInfo({ year: "2026", term: "40", consentStatus: "1" }),
        residentState: {
          isCurrentlyResident: false,
          isExpired: true,
          year: "2026",
          term: "20",
        },
        dismissedKeys: updated,
        now,
      }),
    ).toMatchObject({ stage: "card", dismissKey: "2026-40_card" });

    // 다음 학기(2027-10) 공지가 올라오면 다시 노출
    expect(
      resolveDormitorySeasonPrompt({
        announcements: [
          makeAnnouncement(401, "2027학년도 1학기 기숙사 입사 안내", "2026-12-15T09:00:00+09:00"),
        ],
        dismissedKeys: updated,
        now,
      }),
    ).toMatchObject({ stage: "pledge", year: "2027", term: "10", dismissKey: "2027-10_pledge" });
  });

  it("builds preview prompt items only for valid stage strings", () => {
    expect(buildPreviewSeasonPrompt("pass")).toMatchObject({
      stage: "pass",
      source: "preview",
      targetPath: "/dormitory/pass?yy=2026&tmGbn=40",
    });
    expect(buildPreviewSeasonPrompt("pledge")).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unconfirmed",
      targetPath: "/dormitory/info?tab=pledge",
    });
    expect(buildPreviewSeasonPrompt("pledge_unsubmitted")).toMatchObject({
      stage: "pledge",
      pledgeVariant: "unsubmitted",
      targetPath: "/dormitory/info?tab=pledge",
    });
    expect(buildPreviewSeasonPrompt("card")).toMatchObject({
      stage: "card",
      targetPath: "/dormitory/card",
    });
    expect(buildPreviewSeasonPrompt("invalid")).toBeNull();
  });
});
