import { describe, expect, it } from "vitest";
import {
  buildDormitoryInfoPreviewData,
  parseDormitoryInfoPreviewVariant,
} from "../dormitoryInfoPreview";

describe("dormitoryInfoPreview", () => {
  it("parses valid preview variants and returns null for unknown values", () => {
    expect(parseDormitoryInfoPreviewVariant("pledge_unsubmitted")).toBe("pledge_unsubmitted");
    expect(parseDormitoryInfoPreviewVariant("pledge_submitted")).toBe("pledge_submitted");
    expect(parseDormitoryInfoPreviewVariant("resident")).toBe("resident");
    expect(parseDormitoryInfoPreviewVariant("non_resident")).toBe("non_resident");
    expect(parseDormitoryInfoPreviewVariant("invalid")).toBeNull();
    expect(parseDormitoryInfoPreviewVariant(null)).toBeNull();
  });

  it("builds unsubmitted pledge mock data with full resident tabs", () => {
    const data = buildDormitoryInfoPreviewData("pledge_unsubmitted");
    expect(data.hasData).toBe(true);
    expect(data.profile?.year).toBe("2026");
    expect(data.profile?.term).toBe("40");
    expect(data.pledge?.consentStatus).toBe("0");
    expect(data.pledge?.consentDate).toBe("");
    expect(data.rewardList.length).toBeGreaterThan(0);
    expect(data.inOutList.length).toBeGreaterThan(0);
    expect(data.paymentList.length).toBeGreaterThan(0);
    expect(data.utilityList.length).toBeGreaterThan(0);
  });

  it("builds submitted pledge and resident mock data with consent date", () => {
    const submitted = buildDormitoryInfoPreviewData("pledge_submitted");
    const resident = buildDormitoryInfoPreviewData("resident");
    expect(submitted.pledge?.consentStatus).toBe("1");
    expect(submitted.pledge?.consentDate).toBe("2026-12-16");
    expect(resident.pledge?.consentStatus).toBe("1");
    expect(resident.addressList.length).toBeGreaterThan(0);
    expect(resident.applyList.length).toBeGreaterThan(0);
  });

  it("builds non-resident mock data with academic profile only", () => {
    const data = buildDormitoryInfoPreviewData("non_resident");
    expect(data.hasData).toBe(true);
    expect(data.profile?.studentId).toBe("202301234");
    expect(data.profile?.dormitoryType).toBe("");
    expect(data.pledge).toBeNull();
    expect(data.rewardList).toEqual([]);
    expect(data.inOutList).toEqual([]);
    expect(data.paymentList).toEqual([]);
    expect(data.utilityList).toEqual([]);
  });
});
