import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import { isAxiosError } from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
import { login, loginFreshman } from "@/apis/members";
import { savePortalAccount, isPortalAgentAvailable } from "@/apis/mobileAgentBridge";
import StyledInput from "@/components/common/StyledInput.tsx";
import SquareButton from "@/components/common/SquareButton.tsx";
import LoadingSpinner from "@/components/common/LoadingSpinner.tsx";
import {
  FRESHMAN_LOGIN_FEATURE_FLAG_KEY,
  FRESHMAN_SIGNUP_FEATURE_FLAG_KEY,
} from "@/constants/featureFlags";
import { PATHS } from "@/constants/paths";
import { clearPortalCooldown } from "@/hooks/usePortalCooldown";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useFeatureFlag } from "@/hooks/useFeatureFlags";
import useUserStore from "@/stores/useUserStore";
import { appBridge, supportsMultiWebView } from "@/utils/appBridgeAdapter";
import { mixpanelTrack } from "@/utils/mixpanel";
import { sanitizeReturnTo } from "@/utils/portalSyncErrors";
import {
  AuthButtonWrapper,
  AuthDescription,
  AuthFormWrapper,
  AuthInputGroup,
  AuthLinkRow,
} from "@/styles/auth";

export default function LoginPage() {
  const { t } = useTranslation("mypage");
  const navigate = useNavigate();
  const { setTokenInfo } = useUserStore();
  const { flag: isFreshmanLoginEnabled } = useFeatureFlag(
    FRESHMAN_LOGIN_FEATURE_FLAG_KEY,
  );
  const { flag: isFreshmanSignupEnabled } = useFeatureFlag(
    FRESHMAN_SIGNUP_FEATURE_FLAG_KEY,
  );

  const [searchParams] = useSearchParams();
  // 포털이 저장된 비밀번호를 거부했거나 기기에 포털 계정이 없을 때 사생증 화면 등에서 보낸다.
  // 로그아웃하지 않고(사생증 캐시 유지) 로그인만 다시 해서 포털 계정을 새로 저장한다.
  const isPortalReauth = searchParams.get("reauth") === "portal";
  const reauthReturnTo = sanitizeReturnTo(searchParams.get("returnTo"));
  const { userInfo } = useUserStore();

  const [studentNumber, setStudentNumber] = useState(() => {
    if (!isPortalReauth) return "";
    try {
      return localStorage.getItem("portal_student_id") || userInfo?.studentNumber || "";
    } catch {
      return userInfo?.studentNumber || "";
    }
  });
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const isFilled = studentNumber.trim() !== "" && password.trim() !== "";

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isFilled) return;

    setIsLoading(true);
    try {
      let portalError: unknown;
      // 서버 로그인(포털 검증)과 기기 저장에 같은 값을 쓴다. 앱은 저장할 때 앞뒤 공백을 지운다.
      const loginId = studentNumber.trim();
      const loginPassword = password.trim();

      try {
        const response = await login(loginId, loginPassword);
        setTokenInfo(response.data);
        // 포털 계정은 여기서만 저장한다. 서버가 포털로 확인한 비밀번호만 기기에 남는다.
        if (isPortalAgentAvailable()) {
          try {
            await savePortalAccount(loginId, loginPassword);
            clearPortalCooldown();
            localStorage.setItem("portal_student_id", loginId);
          } catch (e) {
            console.error("포털 계정 자동 연동 실패", e);
          }
        }
        mixpanelTrack.loginCompleted({
          loginType: "포털 계정",
          isPortalReauth,
        });
        if (isPortalReauth) {
          mixpanelTrack.portalReauthCompleted();
          // 앱에서는 이 로그인 화면이 사생증 화면 위에 새 웹뷰로 열려 있으므로 닫아서 돌아간다.
          if (supportsMultiWebView()) {
            appBridge.goBack();
          } else {
            navigate(reauthReturnTo || PATHS.HOME, { replace: true });
          }
          return;
        }
        navigate(PATHS.HOME, { replace: true });
        return;
      } catch (error) {
        portalError = error;
        console.error(error);
      }

      if (!isFreshmanLoginEnabled) {
        throw portalError;
      }

      const freshmanResponse = await loginFreshman(loginId, loginPassword);
      setTokenInfo(freshmanResponse.data);
      mixpanelTrack.loginCompleted({
        loginType: "신입생 임시 계정",
        isPortalReauth: false,
      });
      navigate(PATHS.HOME, { replace: true });
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      mixpanelTrack.loginFailed({
        loginType: isFreshmanLoginEnabled ? "신입생 임시 계정" : "포털 계정",
        httpStatus: status,
        isPortalReauth,
      });

      if (status === 401) {
        void dialog.alert(t("login.errors.wrongPassword"));
      } else if (status === 404) {
        void dialog.alert(
          isFreshmanLoginEnabled
            ? t("login.errors.notFoundWithFreshman")
            : t("login.errors.invalidCredentials"),
        );
      } else if (status === 400) {
        void dialog.alert(t("login.errors.invalidCredentials"));
      } else {
        void dialog.alert(t("login.errors.failed"));
      }

      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  useSetHeader({ title: t("login.title") });

  return (
    <AuthFormWrapper onSubmit={handleLogin}>
      {isLoading && <LoadingSpinner overlay message={t("login.loading")} />}

      <div>
        <AuthDescription>
          {isPortalReauth ? t("login.reauthDescription") : t("login.description")}
          <br />
          {isFreshmanLoginEnabled ? t("login.freshmanHint") : null}
        </AuthDescription>

        <AuthInputGroup data-mp-mask="true">
          <label htmlFor="login-student-number">{t("login.idLabel")}</label>
          <StyledInput
            id="login-student-number"
            name="studentNumber"
            value={studentNumber}
            onChange={(e) => setStudentNumber(e.target.value)}
            autoComplete="username"
          />
        </AuthInputGroup>

        <AuthInputGroup data-mp-mask="true">
          <label htmlFor="login-password">{t("login.passwordLabel")}</label>
          <StyledInput
            id="login-password"
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </AuthInputGroup>
      </div>

      <AuthButtonWrapper>
        <SquareButton
          text={t("login.submit")}
          type="submit"
          disabled={!isFilled || isLoading}
        />

        {/*{isFreshmanLoginEnabled && (*/}
        {/*  <AuthLinkRow>*/}
        {/*    <span>신입생 임시 계정이 이미 있으신가요?</span>*/}
        {/*    <button*/}
        {/*      type="button"*/}
        {/*      onClick={() => navigate(PATHS.FRESHMAN_LOGIN)}*/}
        {/*    >*/}
        {/*      신입생 로그인*/}
        {/*    </button>*/}
        {/*  </AuthLinkRow>*/}
        {/*)}*/}

        {isFreshmanSignupEnabled && (
          <AuthLinkRow>
            <span>{t("login.noPortalAccount")}</span>
            <button
              type="button"
              onClick={() => navigate(PATHS.FRESHMAN_SIGNUP)}
            >
              {t("login.goFreshmanSignup")}
            </button>
          </AuthLinkRow>
        )}
      </AuthButtonWrapper>
    </AuthFormWrapper>
  );
}
