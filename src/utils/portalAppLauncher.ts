import { mixpanelTrack } from "@/utils/mixpanel";

/**
 * 유니돔 앱 열기(딥링크) 및 스토어 이동 유틸리티
 */

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.hjunieee.inudormitory";
const APP_STORE_URL = "https://apps.apple.com/kr/app/%EC%9C%A0%EB%8B%88%EB%8F%94/id6751404748";

export function openUnidormAppOrStore(targetPath?: string) {
  const isAndroid = /android/i.test(navigator.userAgent);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const platform = isAndroid ? "Android" : isIOS ? "iOS" : "PC";

  const cleanPath = targetPath ? targetPath.replace(/^\//, "") : "";
  const deepLink = cleanPath ? `unidorm://${cleanPath}` : "unidorm://";
  const storeUrl = isAndroid ? PLAY_STORE_URL : APP_STORE_URL;

  // 1. 모바일 기기 브라우저인 경우 딥링크 시도 후 스토어로 폴백
  if (isAndroid || isIOS) {
    mixpanelTrack.externalAppLaunchAttempted({
      targetPath: cleanPath || "/",
      platform,
      mode: "딥링크 시도",
    });
    const startTime = Date.now();
    window.location.href = deepLink;

    setTimeout(() => {
      // 1.5초 이내에 화면이 전환되지 않았으면 앱이 미설치된 상태로 간주하여 스토어로 이동
      if (Date.now() - startTime < 2000) {
        mixpanelTrack.appInstallClicked(platform, "외부 앱 런처");
        mixpanelTrack.externalAppLaunchAttempted({
          targetPath: cleanPath || "/",
          platform,
          mode: "스토어 폴백 이동",
        });
        window.location.href = storeUrl;
      }
    }, 1200);
    return;
  }

  // 2. PC / 기타 환경인 경우 안내 알림 또는 스토어 링크
  mixpanelTrack.appInstallClicked("PC", "외부 앱 런처");
  mixpanelTrack.externalAppLaunchAttempted({
    targetPath: cleanPath || "/",
    platform: "PC",
    mode: "PC 스토어 새창",
  });
  window.open(storeUrl, "_blank", "noopener,noreferrer");
}
