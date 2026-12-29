import { describe, expect, it } from "vitest";
import { escapeCsvField } from "../csvUtils";

describe("escapeCsvField", () => {
  it("일반 문자열과 null/undefined를 안전하게 처리한다", () => {
    expect(escapeCsvField("홍길동")).toBe("홍길동");
    expect(escapeCsvField(null)).toBe("");
    expect(escapeCsvField(undefined)).toBe("");
  });

  it("쉼표·따옴표·줄바꿈이 포함된 값을 RFC 4180 형식으로 감싼다", () => {
    expect(escapeCsvField('a,"b"')).toBe('"a,""b"""');
    expect(escapeCsvField("line1\nline2")).toBe('"line1\nline2"');
  });

  it("수식 인젝션 선두 문자(=, +, -, @)를 무력화한다", () => {
    expect(escapeCsvField("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvField("+1+1")).toBe("'+1+1");
    expect(escapeCsvField("-2+3")).toBe("'-2+3");
    expect(escapeCsvField("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
  });
});
