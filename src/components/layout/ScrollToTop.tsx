import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "@/utils/mixpanel";
import { resolvePageTrackingInfo } from "@/utils/mixpanel/pageMap";

export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // 경로 변경 시 스크롤 초기화
    window.scrollTo(0, 0);
    // 경로 변경 시 페이지 뷰 추적 (홈은 HomePage의 "홈 진입" 이벤트 기준으로 집계)
    if (pathname !== "/" && pathname !== "/home") {
      const info = resolvePageTrackingInfo(pathname);
      trackPageView(info.pageName, {
        경로_패턴: info.routePattern,
        도메인: info.domain,
        ...(info.itemId ? { 항목_ID: info.itemId } : {}),
        ...(info.chatType ? { 채팅_유형: info.chatType } : {}),
      });
    }
  }, [pathname]);

  return null;
}
