import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import i18n from "@/i18n";
import useUserStore from "../stores/useUserStore";
import { getMemberInfo } from "@/apis/members";
import tokenInstance from "../apis/tokenInstance";
// import { getMobilePlatform } from "@/utils/getMobilePlatform";
import { PATHS } from "@/constants/paths";
import {
  LEGACY_ONBOARDING_STORAGE_KEYS,
  ONBOARDING_STORAGE_KEY,
} from "@/constants/onboarding";
import { getRoommateChatRooms, getGroupOrderChatRooms } from "@/apis/chat";
import { getOpenChatRooms } from "@/apis/openchat";
import { appBridge } from "@/utils/appBridgeAdapter";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

export const useAppInit = () => {
  const { tokenInfo, setUserInfo, setLoading } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);
  const navigate = useNavigate();
  const location = useLocation();
  const [fcmToken, setFcmToken] = useState("");
  // const platform = getMobilePlatform();

  // 프로덕션 로그 제거
  useEffect(() => {
    if (import.meta.env.VITE_API_SUBDOMAIN === "unidorm-server") {
      console.log =
        console.debug =
        console.info =
        console.warn =
        console.error =
          () => {};
    }
  }, []);

  // 유저 초기화 및 온보딩 체크
  useEffect(() => {
    const initializeUser = async () => {
      try {
        const memberResponse = await getMemberInfo();
        const isNotificationPath = window.location.pathname.startsWith(PATHS.NOTIFICATION);
        const resolvedData = isNotificationPath
          ? { ...memberResponse.data, hasUnreadNotifications: false }
          : memberResponse.data;
        setUserInfo(resolvedData);

        // 첫 방문 유도 (현재 해당 페이지면 중복 알림·리다이렉트 생략)
        const currentPath = window.location.pathname;
        const isOnboardingExempt =
          currentPath === PATHS.MYINFO_EDIT ||
          currentPath === PATHS.AGREEMENT ||
          currentPath === PATHS.LOGOUT;

        if (!isOnboardingExempt) {
          if (tokenInfo.accessToken && memberResponse.data.name === "") {
            await dialog.alert(i18n.t("common:hooks.firstLoginAlert"));
            navigate(`${PATHS.MYINFO_EDIT}?firstvisit=true`, { replace: true });
            return;
          }
          // 약관 동의 체크
          if (
            !memberResponse.data.termsAgreed ||
            !memberResponse.data.privacyAgreed
          ) {
            navigate(PATHS.AGREEMENT, { replace: true });
          }
        }
      } catch {
        // 회원 정보 로드 실패
        setLoading(false);
      }
    };

    if (tokenInfo?.accessToken) initializeUser();
    else setLoading(false);
  }, [tokenInfo.accessToken, location.pathname, setUserInfo, setLoading, navigate]);

  // 온보딩 방문 이력 체크 (루트 또는 홈 진입 시에만 체크하여 서브 웹뷰 튕김 방지)
  useEffect(() => {
    try {
      LEGACY_ONBOARDING_STORAGE_KEYS.forEach((legacyKey) => {
        localStorage.removeItem(legacyKey);
      });
      const currentPath = location.pathname;
      const isRootOrHome = currentPath === PATHS.ROOT || currentPath === PATHS.HOME;

      // 서브 웹뷰나 상세 페이지에서는 온보딩 체크 및 리다이렉트를 수행하지 않음
      if (!isRootOrHome) return;

      const firstVisit = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (firstVisit === null) {
        navigate(PATHS.ONBOARDING, { replace: true });
      }
    } catch (e) {
      console.error("Onboarding check error:", e);
    }
  }, [location.pathname, navigate]);

  // 웹뷰 FCM 토큰 수신 설정
  useEffect(() => {
    const handleToken = (token: string) => {
      if (token && token.trim() !== "") {
        localStorage.setItem("fcmToken", token);
        setFcmToken(token);
      }
    };

    // React가 마운트된 이후에도 호출될 수 있으므로 전역 함수 등록 유지
    window.onReceiveFcmToken = async function (token: string) {
      handleToken(token);
    };

    // 커스텀 이벤트 리스너 등록 (index.html에서 조기 수신한 경우 대응)
    const onTokenReceived = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setFcmToken(customEvent.detail);
      }
    };

    window.addEventListener("fcmTokenReceived", onTokenReceived);

    // 마운트 시점에 이미 localStorage에 토큰이 있다면 상태 동기화
    const storedToken = localStorage.getItem("fcmToken");
    if (storedToken) {
      setFcmToken(storedToken);
    }

    return () => {
      window.onReceiveFcmToken = null;
      window.removeEventListener("fcmTokenReceived", onTokenReceived);
    };
  }, []);

  // 알림 클릭 시 라우팅 핸들러 설정
  useEffect(() => {
    const resolveChatPath = async (id: string): Promise<string> => {
      try {
        const numericId = Number(id);
        const [roommateRes, groupRes, openRes] = await Promise.allSettled([
          getRoommateChatRooms(),
          getGroupOrderChatRooms(),
          getOpenChatRooms("MY", 0, 100)
        ]);
        
        if (roommateRes.status === "fulfilled") {
          const exists = roommateRes.value.data.some(r => r.chatRoomId === numericId);
          if (exists) return `/chat/roommate/${id}`;
        }
        
        if (groupRes.status === "fulfilled") {
          const exists = groupRes.value.data.some(r => r.chatRoomId === numericId);
          if (exists) return `/chat/groupPurchase/${id}`;
        }

        if (openRes.status === "fulfilled") {
          const exists = openRes.value.data.content.some(r => r.roomId === numericId);
          if (exists) return `/chat/open/${id}`;
        }
      } catch (e) {
        console.error("Resolve chat path error:", e);
        mixpanelTrack.notificationDeepLinkFailed({
          sourcePattern: "/chat/:id",
          errorMessage: e instanceof Error ? e.message : String(e),
        });
      }
      return `/chat/roommate/${id}`;
    };

    window.navigateToPath = async function (path: string) {
      if (!path) return;
      
      let targetPath = path;
      let sourcePattern = path.split("?")[0];
      let resolvedPattern = sourcePattern;
      let chatType: string | undefined;
      
      // 1. 공지사항 경로 변환 (/notice/5678 -> /announcements/5678)
      if (path.startsWith("/notice/")) {
        const id = path.split("/")[2];
        targetPath = `/announcements/${id}`;
        sourcePattern = "/notice/:id";
        resolvedPattern = "/announcements/:boardId";
      }
      
      // 2. 채팅 경로 변환 (/chat/1234 -> /chat/roommate/1234 or /chat/groupPurchase/1234)
      const chatMatch = path.match(/^\/chat\/(\d+)$/);
      if (chatMatch) {
        const id = chatMatch[1];
        sourcePattern = "/chat/:id";
        targetPath = await resolveChatPath(id);
        if (targetPath.startsWith("/chat/roommate/")) {
          resolvedPattern = "/chat/roommate/:id";
          chatType = "룸메이트채팅";
        } else if (targetPath.startsWith("/chat/groupPurchase/")) {
          resolvedPattern = "/chat/groupPurchase/:id";
          chatType = "공동구매채팅";
        } else if (targetPath.startsWith("/chat/open/")) {
          resolvedPattern = "/chat/open/:id";
          chatType = "오픈채팅";
        }
      }

      mixpanelTrack.notificationDeepLinkMoved({
        sourcePattern,
        resolvedPattern,
        chatType,
      });
      
      navigate(targetPath);
    };

    // React 마운트 및 navigateToPath 준비 완료 신호를 비동기로 네이티브(Android & iOS)에 안전하게 전송
    setTimeout(() => {
      try {
        // 이 시점엔 모듈 로드 시 설치되는 네이티브 → 웹 구독이 모두 끝나 있다.
        appBridge.bridgeReady();
        appBridge.onAppReady();
        if (window.AndroidBridge?.onAppReady) {
          window.AndroidBridge.onAppReady();
        }
        if (window.webkit?.messageHandlers?.onAppReady) {
          window.webkit.messageHandlers.onAppReady.postMessage("");
        }
      } catch (e) {
        console.error("onAppReady bridge error:", e);
        mixpanelTrack.appReadySignalFailed({
          signal: "onAppReady",
          errorMessage: e instanceof Error ? e.message : String(e),
        });
      }
    }, 50);

    return () => {
      window.navigateToPath = undefined;
    };
  }, [navigate]);

  // FCM 토큰 서버 등록 (로컬 스토리지 기반 무조건 전송)
  useEffect(() => {
    const registerFcmToken = async () => {
      // 로컬 스토리지에서 토큰 조회
      const storedToken = localStorage.getItem("fcmToken");

      // 토큰이 존재하고 로그인된 상태라면 플랫폼 구분 없이 전송
      if (storedToken && isLoggedIn) {
        try {
          await tokenInstance.post("/fcm/token", { fcmToken: storedToken });
        } catch (err) {
          const maybeAxios = err as { response?: { status?: number }; message?: string };
          mixpanelTrack.fcmTokenRegisterFailed({
            httpStatus: maybeAxios?.response?.status,
            errorMessage: maybeAxios?.message || String(err),
            tokenSource: fcmToken ? "이벤트" : "로컬스토리지",
          });
        }
      }
    };

    registerFcmToken();
    // fcmToken 상태 변경 혹은 로그인 성공 시 즉시 실행
  }, [fcmToken, isLoggedIn, tokenInfo]);

  return { isLoggedIn };
};
