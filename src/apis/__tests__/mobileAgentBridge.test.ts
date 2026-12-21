import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkPortalAccountLinked,
  extractBaseYearTermFromSsv,
  fetchDormitoryPassResultFromApp,
  fetchDormitoryStudentInfoFromApp,
  fetchDormitoryTabSpecificFromApp,
  isExtensionAgentEnvironment,
  isMobileAppEnvironment,
  isPortalAgentAvailable,
  normalizeDormitoryTermCode,
  resolveDefaultDormitoryTerm,
  resolveDefaultDormitoryYearTerm,
  submitDormitoryPledgeFromApp,
} from "../mobileAgentBridge";

// 실패 응답은 Mixpanel에 브리지 오류를 기록한다. 테스트에서는 전송하지 않는다.
vi.mock("../../utils/mixpanel", () => ({
  mixpanelTrack: { nativeBridgeError: vi.fn() },
}));

type Listener = (event: unknown) => void;

interface MockExtensionRequest {
  channel?: string;
  direction?: string;
  type?: string;
  requestId?: string;
}

interface MockWindowWithWebView {
  ReactNativeWebView?: {
    postMessage: (message: string) => void;
  };
}

describe("mobileAgentBridge transport routing", () => {
  const listeners = new Map<string, Set<Listener>>();
  let postMessageSpy: ReturnType<typeof vi.fn>;
  let dataset: Record<string, string>;

  beforeEach(() => {
    listeners.clear();
    dataset = {};
    postMessageSpy = vi.fn();

    vi.stubGlobal("document", {
      documentElement: { dataset },
    });

    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });

    vi.stubGlobal("window", {
      location: { origin: "https://unidorm.inuappcenter.kr" },
      addEventListener: (type: string, fn: Listener) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: Listener) => {
        listeners.get(type)?.delete(fn);
      },
      postMessage: postMessageSpy,
      ReactNativeWebView: undefined,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false for all agent checks in plain browser", async () => {
    expect(isMobileAppEnvironment()).toBe(false);
    expect(isExtensionAgentEnvironment()).toBe(false);
    expect(isPortalAgentAvailable()).toBe(false);

    const status = await checkPortalAccountLinked();
    expect(status.linked).toBe(false);
  });

  it("routes requests via window.postMessage when Chrome Extension is present", async () => {
    dataset.unidormExtension = "1";

    expect(isMobileAppEnvironment()).toBe(false);
    expect(isExtensionAgentEnvironment()).toBe(true);
    expect(isPortalAgentAvailable()).toBe(true);

    postMessageSpy.mockImplementation((msg: MockExtensionRequest, targetOrigin: string) => {
      expect(targetOrigin).toBe("https://unidorm.inuappcenter.kr");
      expect(msg.channel).toBe("unidorm-portal-agent");
      expect(msg.direction).toBe("web-to-ext");
      expect(msg.type).toBe("checkPortalAccount");

      const msgListeners = listeners.get("message") || new Set();
      for (const fn of msgListeners) {
        fn({
          source: globalThis.window,
          origin: "https://unidorm.inuappcenter.kr",
          data: {
            channel: "unidorm-portal-agent",
            direction: "ext-to-web",
            type: "checkPortalAccountResult",
            requestId: msg.requestId,
            success: true,
            data: { linked: true, studentId: "202301234" },
          },
        });
      }
    });

    const status = await checkPortalAccountLinked();
    expect(status).toEqual({ linked: true, studentId: "202301234" });
  });

  it("prefers ReactNativeWebView over extension when running inside mobile app", async () => {
    dataset.unidormExtension = "1";
    const rnPostMessage = vi.fn((raw: string) => {
      const parsed = JSON.parse(raw);
      const customListeners = listeners.get("unidormAgentResult") || new Set();
      for (const fn of customListeners) {
        fn({
          detail: {
            type: "checkPortalAccountResult",
            requestId: parsed.requestId,
            success: true,
            data: { linked: true, studentId: "202499999" },
          },
        });
      }
    });
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: rnPostMessage,
    };

    expect(isMobileAppEnvironment()).toBe(true);
    const status = await checkPortalAccountLinked();
    expect(status).toEqual({ linked: true, studentId: "202499999" });
    expect(rnPostMessage).toHaveBeenCalledTimes(1);
    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it("submits dormitory pledge and verifies updated ERP consent status", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;
    const sentMenuIds: string[] = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                params?: { menuId?: string; pgmId?: string };
                batchRequests?: Array<{ key: string; menuId?: string; pgmId?: string }>;
              };
            };
          };
        };
        callCount += 1;
        const batchItem = parsed.payload?.instruction?.request?.batchRequests?.[0];
        const batchKey = batchItem?.key;
        if (batchKey === "savePledge") {
          sentMenuIds.push(batchItem?.menuId || "");
          expect(parsed.payload?.instruction?.request?.params?.menuId).toBe("M001069");
          expect(parsed.payload?.instruction?.request?.params?.pgmId).toBe("P000886");
          expect(batchItem?.pgmId).toBe("P000886");
        }
        const listenersSet = listeners.get("unidormAgentResult") || new Set();

        const responseData =
          batchKey === "savePledge"
            ? {
                savePledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}ErrorMsg:string=처리되었습니다.${RS}`,
              }
            : {
                tab07Pledge: [
                  "ErrorCode:int=0",
                  "Dataset:DS_DATA",
                  `_RowType_${US}stuInfo${US}consntYn${US}consntDt${US}docCtnt`,
                  `N${US}202001518 홍길동${US}1${US}2026-11-30${US}서약서 전문`,
                ].join(RS),
              };

        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: responseData,
            },
          });
        }
      }),
    };

    const res = await submitDormitoryPledgeFromApp({
      yy: "2026",
      tmGbn: "20",
      stuno: "202001518",
    });

    expect(callCount).toBe(2);
    expect(sentMenuIds).toEqual(["M001069"]);
    expect(res.success).toBe(true);
    expect(res.data?.consentStatus).toBe("1");
    expect(res.data?.consentDate).toBe("2026-11-30");
    expect(res.diagnostics?.menuId).toBe("M001069");
    expect(res.diagnostics?.responseFormat).toBe("ssv");
  });

  it("handles JSON string save payload and XML ErrorCode=-3 permission error diagnostics", async () => {
    const xmlError =
      `<?xml version="1.0" encoding="utf-8"?>` +
      `<Root><Parameters><Parameter id="ErrorCode" type="int">-3</Parameter></Parameters></Root>`;

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: JSON.stringify({ savePledge: xmlError }),
            },
          });
        }
      }),
    };

    const res = await submitDormitoryPledgeFromApp({
      yy: "2026",
      tmGbn: "20",
      stuno: "202001518",
    });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PLEDGE_SAVE_FAILED");
    expect(res.errorMessage).toContain("권한");
    expect(res.diagnostics).toMatchObject({
      menuId: "M001069",
      pgmId: "P000886",
      payloadType: "string",
      responseFormat: "xml",
      erpErrorCode: -3,
    });
  });

  it("returns PLEDGE_SAVE_FAILED when Nexacro SSV returns non-zero ErrorCode", async () => {
    const RS = String.fromCharCode(30);
    const postMessageSpyRn = vi.fn((raw: string) => {
      const parsed = JSON.parse(raw) as { requestId?: string };
      const listenersSet = listeners.get("unidormAgentResult") || new Set();
      for (const fn of listenersSet) {
        fn({
          detail: {
            type: "executeAgentActionResult",
            requestId: parsed.requestId,
            success: true,
            data: {
              savePledge: `SSV:utf-8${RS}ErrorCode:int=-1${RS}ErrorMsg:string=제출 기간이 아닙니다.${RS}`,
            },
          },
        });
      }
    });

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: postMessageSpyRn,
    };

    const res = await submitDormitoryPledgeFromApp({
      yy: "2026",
      tmGbn: "20",
      stuno: "202001518",
    });

    expect(postMessageSpyRn).toHaveBeenCalledTimes(1);
    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PLEDGE_SAVE_FAILED");
    expect(res.errorMessage).toBe("제출 기간이 아닙니다.");
  });

  it("returns PLEDGE_VERIFY_FAILED when re-fetch still shows unconsented", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: { instruction?: { request?: { batchRequests?: Array<{ key: string }> } } };
        };
        const batchKey = parsed.payload?.instruction?.request?.batchRequests?.[0]?.key;
        const listenersSet = listeners.get("unidormAgentResult") || new Set();

        const responseData =
          batchKey === "savePledge"
            ? {
                savePledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}ErrorMsg:string=처리되었습니다.${RS}`,
              }
            : {
                tab07Pledge: [
                  "ErrorCode:int=0",
                  "Dataset:DS_DATA",
                  `_RowType_${US}stuInfo${US}consntYn${US}consntDt${US}docCtnt`,
                  `N${US}202001518 홍길동${US}0${US}${US}서약서 전문`,
                ].join(RS),
              };

        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: responseData,
            },
          });
        }
      }),
    };

    const res = await submitDormitoryPledgeFromApp({
      yy: "2026",
      tmGbn: "20",
      stuno: "202001518",
    });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PLEDGE_VERIFY_FAILED");
  });

  it("omits heavy utility and pledge tabs by default in fetchDormitoryStudentInfoFromApp", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const calls: string[][] = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: { instruction?: { request?: { batchRequests?: Array<{ key: string }> } } };
        };
        const keys = (parsed.payload?.instruction?.request?.batchRequests || []).map((b) => b.key);
        calls.push(keys);
        const isStage1 = keys.includes("mainInfo");
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    mainInfo: [
                      "SSV:utf-8",
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209",
                      `_RowType_${US}yy${US}tmGbn${US}stuno${US}korNm${US}dormGbn`,
                      `N${US}2026${US}20${US}202301234${US}김유니${US}02`,
                    ].join(RS),
                  }
                : { tab02Reward: "" },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(["mainInfo", "academicInfo"]);
    expect(calls[1]).toHaveLength(5);
    expect(calls[1]).not.toContain("tab07Utility");
    expect(calls[1]).not.toContain("tab07Pledge");
  });

  it("includes heavy utility and pledge tabs when includeHeavyTabs is true", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const calls: string[][] = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: { instruction?: { request?: { batchRequests?: Array<{ key: string }> } } };
        };
        const keys = (parsed.payload?.instruction?.request?.batchRequests || []).map((b) => b.key);
        calls.push(keys);
        const isStage1 = keys.includes("mainInfo");
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    mainInfo: [
                      "SSV:utf-8",
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209",
                      `_RowType_${US}yy${US}tmGbn${US}stuno${US}korNm${US}dormGbn`,
                      `N${US}2026${US}20${US}202301234${US}김유니${US}02`,
                    ].join(RS),
                  }
                : { tab07Utility: "", tab07Pledge: "" },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({
      stuno: "202301234",
      includeHeavyTabs: true,
    });

    expect(res.success).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(["mainInfo", "academicInfo"]);
    expect(calls[1]).toHaveLength(7);
    expect(calls[1]).toContain("tab07Utility");
    expect(calls[1]).toContain("tab07Pledge");
  });

  it("returns EMPTY_ERP_RESPONSE instead of success when all batch responses are empty", async () => {
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                mainInfo: "",
                academicInfo: "",
                tab01Addr: "",
                tab02Reward: "",
                tab03InOut: "",
                tab04Apply: "",
                tab05Pay: "",
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("EMPTY_ERP_RESPONSE");
    expect(res.errorMessage).toContain("사생 정보를 불러오지 못했습니다");
  });

  it("extracts ERP ErrorMsg when batch returns ErrorCode != 0 without datasets", async () => {
    const RS = String.fromCharCode(30);
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                mainInfo: `SSV:utf-8${RS}ErrorCode:int=-1${RS}ErrorMsg:string=세션이 만료되었습니다.${RS}`,
                academicInfo: "",
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("EMPTY_ERP_RESPONSE");
    expect(res.errorMessage).toBe("세션이 만료되었습니다.");
  });

  it("allows valid non-resident students whose mainInfo is empty but academicInfo has student profile", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                mainInfo: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DMTY209${RS}_RowType_${US}stuno${US}korNm${RS}`,
                academicInfo: [
                  "SSV:utf-8",
                  "ErrorCode:int=0",
                  "Dataset:DS_BASE_SCHREG_INFO",
                  `_RowType_${US}stuno${US}korNm${US}deptNm`,
                  `N${US}202309999${US}비사생${US}컴퓨터공학부`,
                ].join(RS),
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202309999" });

    expect(res.success).toBe(true);
    expect(res.data?.hasData).toBe(true);
    expect(res.data?.studentId).toBe("202309999");
    expect(res.data?.studentDormNo).toBe("");
  });
  it("passes the app's cooldown wait through on failure", async () => {
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: false,
              errorCode: "PORTAL_COOLDOWN",
              errorMessage: "잠시 후 다시 시도해 주세요 (42초).",
              data: { success: false, errorCode: "PORTAL_COOLDOWN", retryAfterSec: 42 },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PORTAL_COOLDOWN");
    expect(res.retryAfterSec).toBe(42);
  });

  it("attaches and merges the app's ERP timings across sequential dormitory stages", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data:
                callCount === 1
                  ? JSON.stringify({
                      mainInfo: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DMTY209${RS}_RowType_${US}yy${US}tmGbn${US}stuno${US}korNm${RS}N${US}2026${US}20${US}202301234${US}홍길동${RS}`,
                      timings: {
                        loginSsoMs: 3000,
                        erpTotalMs: 700,
                        requests: [{ key: "mainInfo", ms: 700, status: 200 }],
                      },
                    })
                  : JSON.stringify({
                      tab02Reward: "",
                      timings: {
                        loginSsoMs: 0,
                        erpTotalMs: 800,
                        requests: [{ key: "tab02Reward", ms: 800, status: 200 }],
                      },
                    }),
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(callCount).toBe(2);
    expect(res.timings).toMatchObject({
      loginSsoMs: 3000,
      erpTotalMs: 1500,
      erpRequestCount: 2,
      slowestRequestKey: "tab02Reward",
      slowestRequestMs: 800,
    });
  });

  it("attaches ERP timings on fetchDormitoryTabSpecificFromApp success", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                tab07Pledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DATA${RS}_RowType_${US}stuInfo${US}consntYn${US}consntDt${US}docCtnt${RS}N${US}202301234 홍길동${US}0${US}${US}서약서 전문${RS}`,
                timings: {
                  loginSsoMs: 420,
                  erpTotalMs: 310,
                  requests: [{ key: "tab07Pledge", ms: 310, status: 200 }],
                },
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryTabSpecificFromApp("pledge", { stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(res.timings).toMatchObject({
      loginSsoMs: 420,
      erpTotalMs: 310,
      slowestRequestKey: "tab07Pledge",
    });
  });

  it("returns PLEDGE_VERIFY_FETCH_FAILED when verify fetch fails after save succeeds", async () => {
    const RS = String.fromCharCode(30);
    let callCount = 0;
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          if (callCount === 1) {
            fn({
              detail: {
                type: "executeAgentActionResult",
                requestId: parsed.requestId,
                success: true,
                data: {
                  savePledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}`,
                  timings: {
                    loginSsoMs: 300,
                    erpTotalMs: 250,
                    requests: [{ key: "savePledge", ms: 250, status: 200 }],
                  },
                },
              },
            });
          } else {
            fn({
              detail: {
                type: "executeAgentActionResult",
                requestId: parsed.requestId,
                success: false,
                errorCode: "PORTAL_COOLDOWN",
                errorMessage: "잠시 후 다시 시도해 주세요 (15초).",
                data: { success: false, errorCode: "PORTAL_COOLDOWN", retryAfterSec: 15 },
              },
            });
          }
        }
      }),
    };

    const res = await submitDormitoryPledgeFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PORTAL_COOLDOWN");
    expect(res.retryAfterSec).toBe(15);
    expect(res.timings).toMatchObject({
      loginSsoMs: 300,
      erpTotalMs: 250,
      slowestRequestKey: "savePledge",
    });
  });

  it("returns PLEDGE_VERIFY_FAILED when verify fetch succeeds without consent", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;
    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          if (callCount === 1) {
            fn({
              detail: {
                type: "executeAgentActionResult",
                requestId: parsed.requestId,
                success: true,
                data: {
                  savePledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}`,
                },
              },
            });
          } else {
            fn({
              detail: {
                type: "executeAgentActionResult",
                requestId: parsed.requestId,
                success: true,
                data: {
                  tab07Pledge: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DATA${RS}_RowType_${US}stuInfo${US}consntYn${US}consntDt${US}docCtnt${RS}N${US}202301234 홍길동${US}0${US}${US}서약서 전문${RS}`,
                },
              },
            });
          }
        }
      }),
    };

    const res = await submitDormitoryPledgeFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("PLEDGE_VERIFY_FAILED");
  });

  it("returns background interruption guidance when TIMEOUT happens after document becomes hidden", async () => {
    const originalDocument = (globalThis as { document?: unknown }).document;
    const docListeners = new Map<string, Set<() => void>>();
    const mockDocument = {
      visibilityState: "visible",
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        docListeners.get(type)?.delete(fn);
      }),
    };
    Object.defineProperty(globalThis, "document", {
      value: mockDocument,
      configurable: true,
      writable: true,
    });

    try {
      (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
        postMessage: vi.fn((raw: string) => {
          mockDocument.visibilityState = "hidden";
          docListeners.get("visibilitychange")?.forEach((fn) => fn());

          const parsed = JSON.parse(raw) as { requestId?: string };
          const listenersSet = listeners.get("unidormAgentResult") || new Set();
          for (const fn of listenersSet) {
            fn({
              detail: {
                type: "executeAgentActionResult",
                requestId: parsed.requestId,
                success: false,
                errorCode: "TIMEOUT",
                errorMessage: "모바일 앱 응답 시간이 초과되었습니다.",
              },
            });
          }
        }),
      };

      const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

      expect(res.success).toBe(false);
      expect(res.errorCode).toBe("TIMEOUT");
      expect(res.errorMessage).toBe(
        "화면을 벗어나 조회가 중단되었습니다. 화면을 유지한 채 다시 시도해 주세요.",
      );
      expect(mockDocument.removeEventListener).toHaveBeenCalledWith(
        "visibilitychange",
        expect.any(Function),
      );
    } finally {
      Object.defineProperty(globalThis, "document", {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  it("resolveDefaultDormitoryTerm returns seasonal terms symmetrically (Jun-Jul=30, Dec-Jan=40)", () => {
    expect(resolveDefaultDormitoryTerm(new Date("2026-01-15T12:00:00Z"))).toBe("40");
    expect(resolveDefaultDormitoryTerm(new Date("2026-03-10T12:00:00Z"))).toBe("10");
    expect(resolveDefaultDormitoryTerm(new Date("2026-05-15T12:00:00Z"))).toBe("10");
    expect(resolveDefaultDormitoryTerm(new Date("2026-06-15T12:00:00Z"))).toBe("30");
    expect(resolveDefaultDormitoryTerm(new Date("2026-07-10T12:00:00Z"))).toBe("30");
    expect(resolveDefaultDormitoryTerm(new Date("2026-09-10T12:00:00Z"))).toBe("20");
    expect(resolveDefaultDormitoryTerm(new Date("2026-11-10T12:00:00Z"))).toBe("20");
    expect(resolveDefaultDormitoryTerm(new Date("2026-12-21T12:00:00Z"))).toBe("40");
  });

  it("resolveDefaultDormitoryYearTerm uses previous year for winter term in January", () => {
    expect(resolveDefaultDormitoryYearTerm(new Date("2027-01-15T12:00:00Z"))).toEqual({
      yy: "2026",
      tmGbn: "40",
    });
    expect(resolveDefaultDormitoryYearTerm(new Date("2027-02-01T12:00:00Z"))).toEqual({
      yy: "2027",
      tmGbn: "10",
    });
    expect(resolveDefaultDormitoryYearTerm(new Date("2026-12-21T12:00:00Z"))).toEqual({
      yy: "2026",
      tmGbn: "40",
    });
  });

  it("requests latest resident row with yy=9999 and empty tmGbn in stage 1, then passes resolved term to stage 2", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let capturedMainBody = "";
    let capturedTabBody = "";

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string; body?: string }>;
              };
            };
          };
        };
        const batch = parsed.payload?.instruction?.request?.batchRequests || [];
        const mainReq = batch.find((item) => item.key === "mainInfo");
        const tabReq = batch.find((item) => item.key === "tab02Reward");
        if (mainReq) capturedMainBody = mainReq.body || "";
        if (tabReq) capturedTabBody = tabReq.body || "";

        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: mainReq
                ? {
                    mainInfo: [
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209",
                      `_RowType_${US}yy${US}tmGbn${US}persNo${US}nm${US}domstuNo`,
                      `N${US}2026${US}40${US}202301234${US}홍길동${US}03402222`,
                    ].join(RS),
                  }
                : { tab02Reward: "" },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(capturedMainBody).toBe(
      `Dataset:DS_COND${RS}_RowType_${US}stuno${US}persNo${US}yy${US}tmGbn${RS}N${US}202301234${US}202301234${US}9999${US}${RS}`,
    );
    expect(capturedTabBody).toBe(
      `Dataset:DS_COND${RS}_RowType_${US}stuno${US}persNo${US}yy${US}tmGbn${RS}N${US}202301234${US}202301234${US}2026${US}40${RS}`,
    );
    expect(res.data?.profile?.term).toBe("40");
  });

  it("uses stage 1 resident year/term (2026/20) for stage 2 tabs even in December and merges tab data", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const tabBodies: string[] = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string; body?: string }>;
              };
            };
          };
        };
        const batch = parsed.payload?.instruction?.request?.batchRequests || [];
        const isStage1 = batch.some((b) => b.key === "mainInfo");
        if (!isStage1) {
          tabBodies.push(...batch.map((b) => b.body || ""));
        }

        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    mainInfo: [
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209",
                      `_RowType_${US}yy${US}tmGbn${US}persNo${US}nm${US}domstuNo`,
                      `N${US}2026${US}20${US}202301234${US}홍길동${US}03401111`,
                    ].join(RS),
                  }
                : {
                    tab02Reward: [
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209_TAB02",
                      `_RowType_${US}dormArdGbn${US}ardNm${US}ardScr${US}impsDttm`,
                      `N${US}01${US}환경미화${US}2${US}2026-10-12`,
                    ].join(RS),
                  },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(tabBodies).toHaveLength(5);
    for (const body of tabBodies) {
      expect(body).toContain(`${US}2026${US}20${RS}`);
    }
    expect(res.data?.rewardList).toHaveLength(1);
    expect(res.data?.rewardList?.[0]?.name).toBe("환경미화");
    expect(res.diagnostics?.requestedYear).toBe("2026");
    expect(res.diagnostics?.requestedTerm).toBe("20");
  });

  it("normalizes Korean term name (tmGbnNm=겨울학기) to code 40 for stage 2 requests", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let capturedTabBody = "";

    expect(normalizeDormitoryTermCode("겨울학기")).toBe("40");
    expect(normalizeDormitoryTermCode("1학기")).toBe("10");
    expect(normalizeDormitoryTermCode("2학기")).toBe("20");
    expect(normalizeDormitoryTermCode("여름학기")).toBe("30");

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string; body?: string }>;
              };
            };
          };
        };
        const batch = parsed.payload?.instruction?.request?.batchRequests || [];
        const isStage1 = batch.some((b) => b.key === "mainInfo");
        if (!isStage1) {
          capturedTabBody = batch[0]?.body || "";
        }

        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    mainInfo: [
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY209",
                      `_RowType_${US}yy${US}tmGbnNm${US}persNo${US}nm`,
                      `N${US}2026${US}겨울학기${US}202301234${US}홍길동`,
                    ].join(RS),
                  }
                : { tab01Addr: "" },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(capturedTabBody).toContain(`${US}2026${US}40${RS}`);
  });

  it("skips stage 2 tab fetch for non-resident students with only academicInfo", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                mainInfo: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DMTY209${RS}_RowType_${US}stuno${US}korNm${RS}`,
                academicInfo: [
                  "SSV:utf-8",
                  "ErrorCode:int=0",
                  "Dataset:DS_BASE_SCHREG_INFO",
                  `_RowType_${US}stuno${US}korNm${US}deptNm`,
                  `N${US}202309999${US}비사생${US}컴퓨터공학부`,
                ].join(RS),
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202309999" });

    expect(res.success).toBe(true);
    expect(callCount).toBe(1);
    expect(res.data?.studentId).toBe("202309999");
  });

  it("preserves stage 1 profile data when stage 2 tab fetch fails", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: callCount === 1,
              errorCode: callCount === 1 ? undefined : "TIMEOUT",
              errorMessage: callCount === 1 ? undefined : "보조 탭 조회 시간 초과",
              data:
                callCount === 1
                  ? {
                      mainInfo: [
                        "ErrorCode:int=0",
                        "Dataset:DS_DMTY209",
                        `_RowType_${US}yy${US}tmGbn${US}persNo${US}nm${US}domstuNo`,
                        `N${US}2026${US}20${US}202301234${US}홍길동${US}03401111`,
                      ].join(RS),
                    }
                  : undefined,
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryStudentInfoFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(callCount).toBe(2);
    expect(res.data?.profile?.name).toBe("홍길동");
    expect(res.data?.profile?.year).toBe("2026");
    expect(res.data?.profile?.term).toBe("20");
    expect(res.diagnostics?.responsePreview).toBe("tab_fetch_failed:TIMEOUT");
  });

  it("extracts base year/term from DS_YY_TMGBN and ignores sentinel yy=9999", () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const validSsv = [
      "SSV:utf-8",
      "ErrorCode:int=0",
      "Dataset:DS_YY_TMGBN",
      `_RowType_${US}yy${US}tmGbn`,
      `N${US}2027${US}10`,
    ].join(RS);
    const sentinelSsv = [
      "SSV:utf-8",
      "ErrorCode:int=0",
      "Dataset:DS_YY_TMGBN",
      `_RowType_${US}yy${US}tmGbn`,
      `N${US}9999${US}`,
    ].join(RS);

    expect(extractBaseYearTermFromSsv(validSsv)).toEqual({ yy: "2027", tmGbn: "10" });
    expect(extractBaseYearTermFromSsv(sentinelSsv)).toEqual({ yy: "", tmGbn: "" });
  });

  it("fetchDormitoryPassResultFromApp uses portal base year/term from stage 1 for stage 2", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const calls: Array<{ keys: string[]; passBody?: string; termAuthBody?: string }> = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string; body?: string }>;
              };
            };
          };
        };
        const batch = parsed.payload?.instruction?.request?.batchRequests || [];
        const keys = batch.map((b) => b.key);
        const passReq = batch.find((b) => b.key === "passResult");
        const termAuthReq = batch.find((b) => b.key === "termAuth");
        calls.push({ keys, passBody: passReq?.body, termAuthBody: termAuthReq?.body });

        const isStage1 = keys.includes("basiYyTm");
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    basiYyTm: [
                      "SSV:utf-8",
                      "ErrorCode:int=0",
                      "Dataset:DS_YY_TMGBN",
                      `_RowType_${US}yy${US}tmGbn`,
                      `N${US}2027${US}10`,
                    ].join(RS),
                    commonCodes: "",
                  }
                : {
                    termAuth: `SSV:utf-8${RS}ErrorCode:int=0${RS}yn=1${RS}`,
                    passResult: [
                      "SSV:utf-8",
                      "ErrorCode:int=0",
                      "Dataset:DS_DMTY101",
                      `_RowType_${US}yy${US}tmGbn${US}dormPassGbn${US}nm${US}persNo`,
                      `N${US}2027${US}10${US}01${US}홍길동${US}202301234`,
                    ].join(RS),
                  },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryPassResultFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0].keys).toEqual(["basiYyTm", "commonCodes"]);
    expect(calls[1].keys).toEqual(["termAuth", "passResult"]);
    expect(calls[1].termAuthBody).toContain(`yy=2027${RS}tmGbn=10`);
    expect(calls[1].passBody).toContain(`${US}2027${US}10${US}01`);
    expect(res.data?.baseYear).toBe("2027");
    expect(res.data?.baseTerm).toBe("10");
    expect(res.data?.status).toBe("PASSED");
  });

  it("fetchDormitoryPassResultFromApp falls back to resolveDefaultDormitoryYearTerm when stage 1 returns 9999", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    const expectedFallback = resolveDefaultDormitoryYearTerm();
    let capturedTermAuthBody = "";
    let capturedPassBody = "";

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string; body?: string }>;
              };
            };
          };
        };
        const batch = parsed.payload?.instruction?.request?.batchRequests || [];
        const isStage1 = batch.some((b) => b.key === "basiYyTm");
        if (!isStage1) {
          capturedTermAuthBody = batch.find((b) => b.key === "termAuth")?.body || "";
          capturedPassBody = batch.find((b) => b.key === "passResult")?.body || "";
        }

        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: isStage1
                ? {
                    basiYyTm: [
                      "SSV:utf-8",
                      "ErrorCode:int=0",
                      "Dataset:DS_YY_TMGBN",
                      `_RowType_${US}yy${US}tmGbn`,
                      `N${US}9999${US}`,
                    ].join(RS),
                    commonCodes: "",
                  }
                : {
                    termAuth: `SSV:utf-8${RS}ErrorCode:int=0${RS}yn=1${RS}`,
                    passResult: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DMTY101${RS}_RowType_${US}yy${US}tmGbn${RS}`,
                  },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryPassResultFromApp({ stuno: "202301234" });

    expect(res.success).toBe(true);
    expect(capturedTermAuthBody).toContain(
      `yy=${expectedFallback.yy}${RS}tmGbn=${expectedFallback.tmGbn}`,
    );
    expect(capturedPassBody).toContain(`${US}${expectedFallback.yy}${US}${expectedFallback.tmGbn}${US}01`);
    expect(res.diagnostics?.requestedYear).toBe(expectedFallback.yy);
    expect(res.diagnostics?.requestedTerm).toBe(expectedFallback.tmGbn);
  });

  it("fetchDormitoryPassResultFromApp runs single batch when yy and tmGbn are explicitly provided", async () => {
    const RS = String.fromCharCode(30);
    const US = String.fromCharCode(31);
    let callCount = 0;
    let capturedKeys: string[] = [];

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as {
          requestId?: string;
          payload?: {
            instruction?: {
              request?: {
                batchRequests?: Array<{ key: string }>;
              };
            };
          };
        };
        capturedKeys = (parsed.payload?.instruction?.request?.batchRequests || []).map((b) => b.key);

        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: true,
              data: {
                basiYyTm: "",
                termAuth: `SSV:utf-8${RS}ErrorCode:int=0${RS}yn=1${RS}`,
                passResult: `SSV:utf-8${RS}ErrorCode:int=0${RS}Dataset:DS_DMTY101${RS}_RowType_${US}yy${US}tmGbn${RS}`,
                commonCodes: "",
              },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryPassResultFromApp({
      stuno: "202301234",
      yy: "2026",
      tmGbn: "40",
    });

    expect(res.success).toBe(true);
    expect(callCount).toBe(1);
    expect(capturedKeys).toEqual(["basiYyTm", "termAuth", "passResult", "commonCodes"]);
  });

  it("fetchDormitoryPassResultFromApp stops immediately when stage 1 fails with PORTAL_COOLDOWN", async () => {
    let callCount = 0;

    (globalThis.window as unknown as MockWindowWithWebView).ReactNativeWebView = {
      postMessage: vi.fn((raw: string) => {
        callCount += 1;
        const parsed = JSON.parse(raw) as { requestId?: string };
        const listenersSet = listeners.get("unidormAgentResult") || new Set();
        for (const fn of listenersSet) {
          fn({
            detail: {
              type: "executeAgentActionResult",
              requestId: parsed.requestId,
              success: false,
              errorCode: "PORTAL_COOLDOWN",
              errorMessage: "잠시 후 다시 시도해 주세요 (30초).",
              data: { success: false, errorCode: "PORTAL_COOLDOWN", retryAfterSec: 30 },
            },
          });
        }
      }),
    };

    const res = await fetchDormitoryPassResultFromApp({ stuno: "202301234" });

    expect(res.success).toBe(false);
    expect(callCount).toBe(1);
    expect(res.errorCode).toBe("PORTAL_COOLDOWN");
    expect(res.retryAfterSec).toBe(30);
  });
});
