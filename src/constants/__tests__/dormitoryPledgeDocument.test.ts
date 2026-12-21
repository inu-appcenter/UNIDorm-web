import { describe, it, expect } from "vitest";
import {
  OFFICIAL_DORMITORY_PLEDGE_EN,
  OFFICIAL_DORMITORY_PLEDGE_KO,
  resolveDormitoryPledgeDocument,
} from "../dormitoryPledgeDocument";

describe("resolveDormitoryPledgeDocument", () => {
  it("서버 본문(docCtnt)이 있으면 서버 본문을 우선 반환해야 한다", () => {
    const result = resolveDormitoryPledgeDocument("  서버에서 내려온 서약서 전문  ", "ko");
    expect(result).toEqual({
      content: "서버에서 내려온 서약서 전문",
      source: "server",
    });
  });

  it("서버 본문이 비어 있고 한국어이면 공식 1~12조 한국어 원문을 반환해야 한다", () => {
    const result = resolveDormitoryPledgeDocument("", "ko-KR");
    expect(result.source).toBe("official_default");
    expect(result.content).toBe(OFFICIAL_DORMITORY_PLEDGE_KO);
    expect(result.content).toContain("1. 본인은 기숙사 홈페이지에 있는");
    expect(result.content).toContain("12. 감염병 예방을 위한 생활원의 방침을 따르며");
  });

  it("서버 본문이 비어 있고 한국어 외 언어이면 공식 1~12조 영문 원문을 반환해야 한다", () => {
    for (const lang of ["en", "en-US", "zh", "vi"]) {
      const result = resolveDormitoryPledgeDocument(undefined, lang);
      expect(result.source).toBe("official_default");
      expect(result.content).toBe(OFFICIAL_DORMITORY_PLEDGE_EN);
      expect(result.content).toContain("1. I have read and fully understood");
      expect(result.content).toContain("12. I will comply with the dormitory’s policies");
    }
  });
});
