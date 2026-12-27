import { describe, expect, it } from "vitest";
import {
  buildOpponentChecklistUrl,
  buildRoommateDetailUrl,
  parseRoommateDetailParams,
} from "../roommateRoute";

describe("roommateRoute", () => {
  describe("buildOpponentChecklistUrl", () => {
    it("roomId만 있으면 기본 쿼리로 URL을 만든다", () => {
      expect(buildOpponentChecklistUrl(42)).toBe(
        "/roommate/list/opponent?roomId=42",
      );
    });

    it("한글 및 공백이 포함된 partnerName을 인코딩한다", () => {
      const url = buildOpponentChecklistUrl(7, " 김철수 & 친구 ");
      const parsed = new URL(url, "https://unidorm.test");
      expect(parsed.pathname).toBe("/roommate/list/opponent");
      expect(parsed.searchParams.get("roomId")).toBe("7");
      expect(parsed.searchParams.get("partnerName")).toBe("김철수 & 친구");
    });

    it("빈 partnerName은 쿼리에 포함하지 않는다", () => {
      expect(buildOpponentChecklistUrl(9, "   ")).toBe(
        "/roommate/list/opponent?roomId=9",
      );
    });
  });

  describe("buildRoommateDetailUrl", () => {
    it("matchedFilterFields가 없거나 비어 있으면 쿼리를 붙이지 않는다", () => {
      expect(buildRoommateDetailUrl(123)).toBe("/roommate/list/123");
      expect(buildRoommateDetailUrl(123, [])).toBe("/roommate/list/123");
      expect(buildRoommateDetailUrl(123, ["  ", ""])).toBe("/roommate/list/123");
    });

    it("matchedFilterFields를 쉼표로 직렬화한다", () => {
      const url = buildRoommateDetailUrl(123, ["dormType", "smoking", " "]);
      const parsed = new URL(url, "https://unidorm.test");
      expect(parsed.pathname).toBe("/roommate/list/123");
      expect(parsed.searchParams.get("matched")).toBe("dormType,smoking");
    });
  });

  describe("parseRoommateDetailParams", () => {
    it("URL 쿼리를 location.state보다 우선한다", () => {
      const params = new URLSearchParams(
        "roomId=10&partnerName=쿼리상대&matched=dormType,bedTime",
      );
      const state = {
        roomId: 99,
        partnerName: "스테이트상대",
        matchedFilterFields: ["smoking"],
      };

      expect(parseRoommateDetailParams(params, state)).toEqual({
        roomId: 10,
        partnerName: "쿼리상대",
        matchedFilterFields: ["dormType", "bedTime"],
      });
    });

    it("쿼리가 없으면 location.state로 폴백한다", () => {
      const params = new URLSearchParams();
      const state = {
        roomId: 25,
        partnerName: "폴백상대",
        matchedFilterFields: ["mbti", "snoring"],
      };

      expect(parseRoommateDetailParams(params, state)).toEqual({
        roomId: 25,
        partnerName: "폴백상대",
        matchedFilterFields: ["mbti", "snoring"],
      });
    });

    it("잘못된 roomId(0, 음수, 문자열)는 무시하고 유효한 폴백을 사용한다", () => {
      expect(
        parseRoommateDetailParams(new URLSearchParams("roomId=0"), {
          roomId: -3,
        }),
      ).toEqual({
        roomId: undefined,
        partnerName: undefined,
        matchedFilterFields: undefined,
      });

      expect(
        parseRoommateDetailParams(new URLSearchParams("roomId=abc"), {
          roomId: 14,
        }),
      ).toEqual({
        roomId: 14,
        partnerName: undefined,
        matchedFilterFields: undefined,
      });
    });
  });
});
