import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATHS } from "../../../constants/paths";

const mockGoHome = vi.fn();
const mockSupportsMultiWebView = vi.fn();

vi.mock("../../../utils/appBridgeAdapter", () => ({
  appBridge: {
    goHome: (...args: unknown[]) => mockGoHome(...args),
  },
  supportsMultiWebView: () => mockSupportsMultiWebView(),
}));

import {
  formatErrorReport,
  navigateToHomeSafe,
} from "../../../utils/errorFallback";

describe("ErrorFallbackView 헬퍼 함수", () => {
  const mockAssign = vi.fn();

  beforeEach(() => {
    mockGoHome.mockReset();
    mockSupportsMultiWebView.mockReset();
    mockAssign.mockReset();
    vi.stubGlobal("window", {
      location: {
        assign: mockAssign,
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("formatErrorReport", () => {
    it("error가 null이면 기본 오류 문자열을 반환한다", () => {
      expect(formatErrorReport(null)).toBe("UnknownError: (no message)");
    });

    it("오류 이름, 메시지, 경로, 스택을 순서대로 포함한다", () => {
      const err = new TypeError("Cannot read properties of undefined");
      err.stack =
        "TypeError: Cannot read properties of undefined\n    at App.tsx:10:5";

      const report = formatErrorReport(err, "/roommate/list");

      expect(report).toContain("TypeError: Cannot read properties of undefined");
      expect(report).toContain("Path: /roommate/list");
      expect(report).toContain("at App.tsx:10:5");
    });

    it("stack이 비어 있으면 불필요한 빈 줄을 추가하지 않는다", () => {
      const err = new Error("Network timeout");
      err.stack = "";

      expect(formatErrorReport(err, "/home")).toBe(
        "Error: Network timeout\nPath: /home",
      );
    });
  });

  describe("navigateToHomeSafe", () => {
    it("멀티 웹뷰 서브 페이지에서는 appBridge.goHome을 호출한다", () => {
      mockSupportsMultiWebView.mockReturnValue(true);

      navigateToHomeSafe("/roommate/list/42");

      expect(mockGoHome).toHaveBeenCalledTimes(1);
      expect(mockGoHome).toHaveBeenCalledWith(PATHS.HOME);
      expect(mockAssign).not.toHaveBeenCalled();
    });

    it("멀티 웹뷰 메인 탭에서는 현재 창을 홈 경로로 이동시킨다", () => {
      mockSupportsMultiWebView.mockReturnValue(true);

      navigateToHomeSafe(PATHS.HOME);

      expect(mockGoHome).not.toHaveBeenCalled();
      expect(mockAssign).toHaveBeenCalledTimes(1);
      expect(mockAssign).toHaveBeenCalledWith(PATHS.HOME);
    });

    it("일반 웹 브라우저 환경에서는 현재 창을 홈 경로로 이동시킨다", () => {
      mockSupportsMultiWebView.mockReturnValue(false);

      navigateToHomeSafe("/complain/write");

      expect(mockGoHome).not.toHaveBeenCalled();
      expect(mockAssign).toHaveBeenCalledTimes(1);
      expect(mockAssign).toHaveBeenCalledWith(PATHS.HOME);
    });
  });
});
