import { isMainTabPath, PATHS } from "../constants/paths";
import { appBridge, supportsMultiWebView } from "./appBridgeAdapter";

/**
 * 오류 이름, 메시지, 발생 경로, 스택을 전달하기 쉬운 텍스트로 정리합니다.
 */
export function formatErrorReport(
  error: Error | null,
  pathname?: string,
): string {
  const lines: string[] = [];
  const name = error?.name?.trim() || "UnknownError";
  const message = error?.message?.trim() || "(no message)";

  lines.push(`${name}: ${message}`);

  if (pathname) {
    lines.push(`Path: ${pathname}`);
  }

  const stack = error?.stack?.trim();
  if (stack) {
    lines.push("");
    lines.push(stack);
  }

  return lines.join("\n");
}

/**
 * 멀티 웹뷰 서브 페이지에서는 네이티브 홈 복귀 브릿지를 우선 호출하고,
 * 일반 웹이나 메인 탭에서는 현재 창을 홈 경로로 이동시킵니다.
 */
export function navigateToHomeSafe(currentPathname: string): void {
  if (supportsMultiWebView() && !isMainTabPath(currentPathname)) {
    appBridge.goHome(PATHS.HOME);
    return;
  }
  window.location.assign(PATHS.HOME);
}
