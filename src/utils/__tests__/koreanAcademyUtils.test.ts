import { describe, expect, it } from "vitest";
import {
  evaluateAcademyCardValidity,
  extractAcademyDormitoryAutoFill,
  getKstDateString,
  isKoreanAcademyUser,
  validateAcademyPassword,
} from "../koreanAcademyUtils";

describe("koreanAcademyUtils", () => {
  it("identifies Korean Academy accounts from userInfo or tokenInfo", () => {
    expect(isKoreanAcademyUser({ accountType: "KOREAN_ACADEMY" }, null)).toBe(true);
    expect(isKoreanAcademyUser(null, { accountType: "KOREAN_ACADEMY" })).toBe(true);
    expect(isKoreanAcademyUser({ accountType: "PORTAL" }, { accountType: "PORTAL" })).toBe(false);
    expect(isKoreanAcademyUser(null, null)).toBe(false);
  });

  it("validates 12-64 char password policy without forcing character class mix", () => {
    expect(validateAcademyPassword("")).toEqual({ valid: false, reason: "empty" });
    expect(validateAcademyPassword("12345678901")).toEqual({ valid: false, reason: "length" });
    expect(validateAcademyPassword("abcdefghijkl")).toEqual({ valid: true });
    expect(validateAcademyPassword("a".repeat(64))).toEqual({ valid: true });
    expect(validateAcademyPassword("a".repeat(65))).toEqual({ valid: false, reason: "length" });
  });

  it("evaluates KST 23:59:59 active boundary and next-day 00:00:00 expiration", () => {
    const baseInfo = {
      residencyStatus: "ACTIVE" as const,
      checkOutDate: "2026-06-20",
      terminationReason: null,
    };

    const beforeMidnight = new Date("2026-06-20T23:59:59+09:00");
    expect(getKstDateString(beforeMidnight)).toBe("2026-06-20");
    expect(evaluateAcademyCardValidity(baseInfo, beforeMidnight)).toEqual({
      isValid: true,
      status: "ACTIVE",
      terminationReason: null,
    });

    const afterMidnight = new Date("2026-06-21T00:00:00+09:00");
    expect(getKstDateString(afterMidnight)).toBe("2026-06-21");
    expect(evaluateAcademyCardValidity(baseInfo, afterMidnight)).toEqual({
      isValid: false,
      status: "EXPIRED",
      terminationReason: "PERIOD_EXPIRED",
    });
  });

  it("prioritizes WITHDRAWN status over active check-out dates", () => {
    const withdrawnInfo = {
      residencyStatus: "WITHDRAWN" as const,
      checkOutDate: "2026-12-31",
      terminationReason: "WITHDRAWN" as const,
    };
    const now = new Date("2026-06-01T12:00:00+09:00");
    expect(evaluateAcademyCardValidity(withdrawnInfo, now)).toEqual({
      isValid: false,
      status: "WITHDRAWN",
      terminationReason: "WITHDRAWN",
    });
  });

  it("extracts dormitory, floor, and room for complaint auto-fill while leaving block/bed empty", () => {
    expect(
      extractAcademyDormitoryAutoFill({
        dormitoryType: "1기숙사",
        roomNumber: "301호",
      }),
    ).toEqual({
      dormitoryIndex: 0,
      dormitoryBlockIndex: null,
      floor: "3층",
      room: "1호",
      bed: "",
    });

    expect(
      extractAcademyDormitoryAutoFill({
        dormitoryType: "제2기숙사",
        roomNumber: "1205",
      }),
    ).toEqual({
      dormitoryIndex: 1,
      dormitoryBlockIndex: null,
      floor: "12층",
      room: "5호",
      bed: "",
    });
  });
});
