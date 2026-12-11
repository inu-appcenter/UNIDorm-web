import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "@/constants/paths";
import useUserStore from "@/stores/useUserStore";
import { appBridge } from "@/utils/appBridgeAdapter";
import { mixpanelTrack } from "@/utils/mixpanel";
import {
  buildPortalReauthPath,
  isFreshmanStudentNumber,
  type PortalReauthReason,
} from "@/utils/portalSyncErrors";

/**
 * 포털 계정이 없거나 포털이 비밀번호를 거부했을 때 유니돔 다시 로그인 화면으로 보낸다.
 * 다시 로그인이 성공하면 포털 계정이 기기에 새로 저장되고 지금 화면으로 돌아온다.
 */
export function usePortalReauth(source: string) {
  const navigate = useNavigate();
  const location = useLocation();
  const studentNumber = useUserStore((state) => state.userInfo?.studentNumber);

  const goToReauth = useCallback(
    (reason: PortalReauthReason) => {
      mixpanelTrack.portalReauthStarted({ reason, source });
      navigate(buildPortalReauthPath(PATHS.LOGIN, `${location.pathname}${location.search}`));
    },
    [location.pathname, location.search, navigate, source]
  );

  return {
    goToReauth,
    /** 신입생 임시 계정은 포털 계정이 없어 다시 로그인해도 사생증을 받을 수 없다. */
    isFreshmanAccount: isFreshmanStudentNumber(studentNumber),
  };
}

/**
 * 다시 로그인 화면(새 웹뷰)이 닫혀 이 화면이 다시 보일 때 callback을 부른다.
 * 앱의 멀티 웹뷰에서는 아래 웹뷰가 브라우저 focus를 받지 못해 pageFocus 신호를 함께 듣는다.
 */
export function useRecheckOnPageFocus(callback: () => void) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    const run = () => callbackRef.current();
    const onVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    const unsubscribe = appBridge.onPageFocus(run);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}
