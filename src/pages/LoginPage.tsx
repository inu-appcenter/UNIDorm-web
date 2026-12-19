import React, { useState } from "react";
import { useTranslation } from "react-i18next";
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
import { useSetHeader } from "@/hooks/useSetHeader";
import { useFeatureFlag } from "@/hooks/useFeatureFlags";
import useUserStore from "@/stores/useUserStore";
import { appBridge, supportsMultiWebView } from "@/utils/appBridgeAdapter";
import { mixpanelTrack } from "@/utils/mixpanel";
import { sanitizeReturnTo } from "@/utils/portalSyncErrors";
import {
  AuthButtonWrapper,
  AuthDescription,
  AuthErrorMessage,
  AuthFormWrapper,
  AuthInputGroup,
  AuthLinkRow,
} from "@/styles/auth";
import styled from "styled-components";
import { colors, typography } from "@/styles/tokens";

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
  const [idError, setIdError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;

    const loginId = studentNumber.trim();
    const loginPassword = password.trim();

    let hasEmpty = false;
    setIdError("");
    setPasswordError("");
    setSubmitError("");

    if (!loginId) {
      setIdError(t("login.errors.emptyId"));
      hasEmpty = true;
    }
    if (!loginPassword) {
      setPasswordError(t("login.errors.emptyPassword"));
      hasEmpty = true;
    }
    if (hasEmpty) return;

    setIsLoading(true);
    try {
      let portalError: unknown;

      try {
        const response = await login(loginId, loginPassword);
        setTokenInfo(response.data);
        const isAcademyAccount =
          response.data.accountType === "KOREAN_ACADEMY";

        // 한국어학당 계정은 학교 포털 계정을 저장/호출하지 않는다.
        if (!isAcademyAccount && isPortalAgentAvailable()) {
          try {
            await savePortalAccount(loginId, loginPassword);
            localStorage.setItem("portal_student_id", loginId);
          } catch (e) {
            console.error("포털 계정 자동 연동 실패", e);
          }
        }

        if (isAcademyAccount && response.data.mustChangePassword) {
          navigate(PATHS.PASSWORD_SETUP, { replace: true });
          return;
        }

        if (isPortalReauth) {
          mixpanelTrack.portalReauthCompleted();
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
      navigate(PATHS.HOME, { replace: true });
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const status = error.response.status;
        if (status === 401) {
          setSubmitError(t("login.errors.wrongPassword"));
        } else if (status === 404) {
          setSubmitError(
            isFreshmanLoginEnabled
              ? t("login.errors.notFoundWithFreshman")
              : t("login.errors.invalidCredentials"),
          );
        } else if (status === 400) {
          setSubmitError(t("login.errors.invalidCredentials"));
        } else {
          setSubmitError(t("login.errors.networkRetry"));
        }
      } else {
        setSubmitError(t("login.errors.networkRetry"));
      }

      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  useSetHeader({ title: t("login.title") });

  return (
    <AuthFormWrapper onSubmit={handleLogin} noValidate>
      {isLoading && <LoadingSpinner overlay message={t("login.loading")} />}

      <div>
        <AuthDescription>
          {isPortalReauth ? t("login.reauthDescription") : t("login.description")}
          <br />
          {isFreshmanLoginEnabled ? t("login.freshmanHint") : null}
        </AuthDescription>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("login.idLabel")}</h3>
          <StyledInput
            value={studentNumber}
            onChange={(e) => {
              setStudentNumber(e.target.value);
              if (idError) setIdError("");
            }}
            autoComplete="username"
          />
          {idError && <AuthErrorMessage role="alert">{idError}</AuthErrorMessage>}
        </AuthInputGroup>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("login.passwordLabel")}</h3>
          <StyledInput
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (passwordError) setPasswordError("");
            }}
            autoComplete="current-password"
          />
          {passwordError && (
            <AuthErrorMessage role="alert">{passwordError}</AuthErrorMessage>
          )}
        </AuthInputGroup>

        {submitError && (
          <LoginErrorBanner role="alert">{submitError}</LoginErrorBanner>
        )}
      </div>

      <AuthButtonWrapper>
        <SquareButton
          text={t("login.submit")}
          type="submit"
          disabled={isLoading}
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

const LoginErrorBanner = styled.div`
  margin-top: 8px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fff2f0;
  border: 1px solid #ffccc7;
  color: ${colors.status.destructive};
  ${typography.label2};
  word-break: keep-all;
`;
