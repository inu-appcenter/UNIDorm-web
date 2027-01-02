// src/pages/LogoutPage.tsx
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { dialog } from "@/utils/dialog";
import { useTranslation } from "react-i18next";
import useUserStore from "../stores/useUserStore.ts";
import { TokenInfo } from "@/types/members";
import { mixpanelTrack, resetMixpanel } from "@/utils/mixpanel";
import { unlinkFcmToken } from "@/apis/fcm";
import { deletePortalAccount, isPortalAgentAvailable } from "@/apis/mobileAgentBridge";
import { secureStorage } from "@/utils/secureStorage";
import { safeLocalStorage } from "@/utils/safeStorage";
import { queryClient } from "@/queryClient";
import { clearAllDormitoryAdminData } from "@/utils/dormitoryAdminDb";

const LogoutPage = () => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const { setTokenInfo, setUserInfo } = useUserStore();
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    const performLogout = async () => {
      // 1. 서버에 FCM 토큰 연결 해제 요청 (인증 토큰이 남아있을 때 먼저 호출)
      const currentAccessToken =
        safeLocalStorage.getItem("accessToken") ||
        (typeof window !== "undefined"
          ? window.localStorage?.getItem("accessToken")
          : null);
      if (currentAccessToken) {
        try {
          await unlinkFcmToken();
        } catch (error) {
          console.warn("FCM 토큰 연결 해제 실패 (세션 만료 등):", error);
          mixpanelTrack.featureClicked("로그아웃 중 FCM 해제 실패", "로그아웃");
        }
      }

      // 2. 로컬 포털 에이전트(모바일 앱 또는 크롬 확장) 환경인 경우 저장된 포털 계정 연동 해제
      if (isPortalAgentAvailable()) {
        try {
          await deletePortalAccount();
        } catch (e) {
          console.error("[Logout] 포털 계정 연동 해제 실패:", e);
          mixpanelTrack.featureClicked("로그아웃 중 포털 계정 해제 실패", "로그아웃");
        }
      }

      // 3. 포털 사생정보, 학적정보, 연동 학번 등 온디바이스 암호화 캐시 및 로컬스토리지 일괄 소거
      secureStorage.clearAllPortalCaches();
      queryClient.clear();
      try {
        await clearAllDormitoryAdminData();
      } catch {
        // IndexedDB 미지원 또는 접근 제한 환경 예외 무시
      }

      // 4. 일반 인증 토큰 및 유저 정보 로컬스토리지 삭제
      const authKeys = [
        "accessToken",
        "refreshToken",
        "role",
        "userInfo",
        "portal_student_id",
        "unidorm_dorm_card_issued_once",
        "unidorm_dorm_card_issue_status",
      ];
      authKeys.forEach((key) => {
        safeLocalStorage.removeItem(key);
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.removeItem(key);
          }
        } catch {
          // 로컬스토리지 접근 제한 환경 예외 무시
        }
      });

      // 5. Zustand 스토어 초기화 (동시에 브로드캐스트 미들웨어 및 네이티브 브릿지로 빈 토큰 전파)
      const emptyTokenInfo: TokenInfo = {
        accessToken: "",
        refreshToken: "",
        role: "",
      };
      setTokenInfo(emptyTokenInfo);

      const emptyUserInfo = {
        id: 0,
        name: "",
        studentNumber: "",
        dormType: "",
        college: "",
        reportedCount: 0,
        hasTimeTableImage: false,
        hasUnreadNotifications: false,
        termsAgreed: false,
        privacyAgreed: false,
        roommateCheckList: false,
      };
      setUserInfo(emptyUserInfo);

      mixpanelTrack.logout();
      resetMixpanel();

      console.log("로그아웃 성공: 모든 계정 및 캐시가 초기화되었습니다.");

      const alertKey = "unidorm_logout_alert_shown";
      const isAlreadyAlerted =
        typeof sessionStorage !== "undefined" &&
        sessionStorage.getItem(alertKey) === "true";

      if (!isAlreadyAlerted) {
        try {
          sessionStorage.setItem(alertKey, "true");
          // 나중에 다시 정상 로그아웃할 수 있도록 5초 후 세션 플래그 해제
          setTimeout(() => {
            try {
              sessionStorage.removeItem(alertKey);
            } catch {
              // 스토리지 예외 무시
            }
          }, 5000);
        } catch {
          // 세션스토리지 접근 제한 예외 방어
        }
        await dialog.alert(t("logout.alert"));
      }

      // 6. 홈으로 이동
      navigate("/home", { replace: true });
    };

    void performLogout();
  }, [navigate, setTokenInfo, setUserInfo, t]);

  return (
    <div className="flex justify-center items-center h-screen">
      <p>{t("logout.processing")}</p>
    </div>
  );
};

export default LogoutPage;
