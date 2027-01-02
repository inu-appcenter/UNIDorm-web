import i18n from "@/i18n";
import { PATHS } from "@/constants/paths";
import { isPortalAgentAvailable } from "@/apis/mobileAgentBridge";
import {
  getMobilePlatform,
  getStoreUrl,
  isLatestUnidormApp,
  isLegacyUnidormApp,
} from "@/utils/getMobilePlatform";
import { dialog } from "@/utils/dialog";

export const guardLogin = async (
  isLoggedIn: boolean,
  navigate: (path: string) => void,
): Promise<boolean> => {
  if (!isLoggedIn) {
    const ok = await dialog.confirm({
      description: i18n.t("common:guard.loginRequiredConfirm"),
      confirmText: "로그인하기",
    });
    if (ok) navigate(PATHS.LOGIN);
    return false;
  }
  return true;
};

export interface GuardAppOnlyOptions {
  /** 취소 시 이전 페이지로 이동할지 여부 */
  onCancelNavigateBack?: boolean;
  navigate?: {
    (to: string): void | Promise<void>;
    (delta: number): void | Promise<void>;
  };
  /** 사용자 정의 알림 메시지 */
  customMessage?: string;
}

/**
 * 최신 유니돔 앱 전용 기능 가드.
 * - 최신 앱(ReactNativeWebView 지원)인 경우 통과
 * - 구버전 앱(레거시 브릿지)인 경우 확인 모달로 스토어 업데이트 유도
 * - 모바일 브라우저 또는 PC 환경인 경우 확인 모달로 스토어 설치 화면 이동 유도
 */
export const guardAppOnly = async (
  options?: GuardAppOnlyOptions,
): Promise<boolean> => {
  if (typeof window === "undefined") return false;

  if (isLatestUnidormApp()) {
    return true;
  }

  const storeUrl = getStoreUrl();

  if (isLegacyUnidormApp()) {
    const message =
      options?.customMessage || i18n.t("common:guard.appUpdateConfirm");

    const shouldUpdate = await dialog.confirm({
      description: message,
      confirmText: "업데이트하기",
    });
    if (shouldUpdate) {
      window.open(storeUrl, "_blank");
    } else if (options?.onCancelNavigateBack && options?.navigate) {
      options.navigate(-1);
    }
    return false;
  }

  const platform = getMobilePlatform();
  if (platform === "ios_browser" || platform === "android_browser") {
    const message =
      options?.customMessage || i18n.t("common:guard.appInstallConfirm");

    const shouldInstall = await dialog.confirm({
      description: message,
      confirmText: "설치하러 가기",
    });
    if (shouldInstall) {
      window.open(storeUrl, "_blank");
    } else if (options?.onCancelNavigateBack && options?.navigate) {
      options.navigate(-1);
    }
    return false;
  }

  const pcMessage =
    options?.customMessage || i18n.t("common:guard.pcAppOnlyConfirm");

  const shouldOpenStore = await dialog.confirm({
    description: pcMessage,
    confirmText: "스토어 열기",
  });
  if (shouldOpenStore) {
    window.open(storeUrl, "_blank");
  } else if (options?.onCancelNavigateBack && options?.navigate) {
    options.navigate(-1);
  }
  return false;
};

/**
 * 로컬 포털 에이전트(모바일 앱 웹뷰 또는 PC Chrome 확장) 전용 기능 가드.
 * - 최신 유니돔 앱 또는 UNIDorm 크롬 확장이 활성화되어 있으면 통과
 * - 미설치 환경에서는 기존 guardAppOnly 안내로 폴백
 */
export const guardPortalAgent = async (
  options?: GuardAppOnlyOptions,
): Promise<boolean> => {
  if (typeof window === "undefined") return false;
  if (isPortalAgentAvailable()) {
    return true;
  }
  if (isLegacyUnidormApp()) {
    return guardAppOnly(options);
  }
  return guardAppOnly({
    ...options,
    customMessage:
      options?.customMessage || i18n.t("common:guard.portalAgentConfirm"),
  });
};
