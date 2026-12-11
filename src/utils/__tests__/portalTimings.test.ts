import { describe, expect, it } from "vitest";
import { summarizePortalTimings } from "../portalTimings";

describe("summarizePortalTimings", () => {
  const timings = {
    loginSsoMs: 4210.4,
    erpTotalMs: 2380,
    requests: [
      { key: "mainInfo", ms: 410, status: 200 },
      { key: "academicInfo", ms: 920, status: 200 },
      { key: "tab01Addr", ms: 300, status: 200 },
    ],
  };

  it("가장 느린 요청과 총시간을 뽑는다", () => {
    expect(summarizePortalTimings({ mainInfo: "x", timings })).toEqual({
      loginSsoMs: 4210,
      erpTotalMs: 2380,
      erpRequestCount: 3,
      slowestRequestKey: "academicInfo",
      slowestRequestMs: 920,
    });
  });

  it("JSON 문자열 응답도 읽고, 멈춘 이유를 남긴다", () => {
    const raw = JSON.stringify({ timings: { ...timings, stoppedEarly: "timeout" } });
    expect(summarizePortalTimings(raw)?.stoppedEarly).toBe("timeout");
  });

  it("오래된 앱처럼 timings가 없으면 undefined", () => {
    expect(summarizePortalTimings({ mainInfo: "x" })).toBeUndefined();
    expect(summarizePortalTimings("SSV:utf-8")).toBeUndefined();
    expect(summarizePortalTimings(null)).toBeUndefined();
  });
});
