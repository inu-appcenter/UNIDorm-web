import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { setInitialAcademyPassword } from "@/apis/koreanAcademy";
import { getMemberInfo } from "@/apis/members";
import StyledInput from "@/components/common/StyledInput";
import SquareButton from "@/components/common/SquareButton";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "@/stores/useUserStore";
import { validateAcademyPassword } from "@/utils/koreanAcademyUtils";
import { colors, typography } from "@/styles/tokens";
import {
  AuthButtonWrapper,
  AuthDescription,
  AuthErrorMessage,
  AuthFormWrapper,
  AuthInputGroup,
} from "@/styles/auth";

export default function FirstPasswordSetupPage() {
  const { t } = useTranslation("mypage");
  const navigate = useNavigate();
  const { setMustChangePassword, setUserInfo } = useUserStore();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newPasswordError, setNewPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useSetHeader({
    title: t("academyPassword.firstTitle"),
  });

  const validateFields = () => {
    let valid = true;
    setNewPasswordError("");
    setConfirmPasswordError("");
    setSubmitError("");

    const pwCheck = validateAcademyPassword(newPassword);
    if (!pwCheck.valid) {
      setNewPasswordError(
        pwCheck.reason === "empty"
          ? t("academyPassword.errors.newPasswordRequired")
          : t("academyPassword.errors.passwordLength"),
      );
      valid = false;
    }

    if (!confirmPassword) {
      setConfirmPasswordError(t("academyPassword.errors.confirmRequired"));
      valid = false;
    } else if (newPassword !== confirmPassword) {
      setConfirmPasswordError(t("academyPassword.errors.mismatch"));
      valid = false;
    }

    return valid;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateFields()) return;

    setIsSubmitting(true);
    setSubmitError("");
    try {
      await setInitialAcademyPassword(newPassword, confirmPassword);
      setMustChangePassword(false);
      try {
        const res = await getMemberInfo();
        setUserInfo({ ...res.data, mustChangePassword: false });
      } catch {
        // 스토어 상태는 이미 갱신됨
      }
      navigate(PATHS.HOME, { replace: true });
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const data = error.response.data as {
          message?: string;
          fieldErrors?: Record<string, string>;
        };
        if (data?.fieldErrors?.newPassword) {
          setNewPasswordError(data.fieldErrors.newPassword);
        }
        if (data?.fieldErrors?.confirmPassword) {
          setConfirmPasswordError(data.fieldErrors.confirmPassword);
        }
        setSubmitError(
          data?.message || t("academyPassword.errors.saveFailed"),
        );
      } else {
        setSubmitError(t("academyPassword.errors.networkFailed"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthFormWrapper onSubmit={handleSubmit} noValidate>
      {isSubmitting && (
        <LoadingSpinner overlay message={t("academyPassword.saving")} />
      )}

      <div>
        <TitleText>{t("academyPassword.firstHeading")}</TitleText>
        <AuthDescription>{t("academyPassword.firstDesc")}</AuthDescription>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("academyPassword.newPasswordLabel")}</h3>
          <StyledInput
            type="password"
            value={newPassword}
            placeholder={t("academyPassword.newPasswordPlaceholder")}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (newPasswordError) setNewPasswordError("");
            }}
            autoComplete="new-password"
            disabled={isSubmitting}
          />
          {newPasswordError && (
            <AuthErrorMessage role="alert">{newPasswordError}</AuthErrorMessage>
          )}
        </AuthInputGroup>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("academyPassword.confirmPasswordLabel")}</h3>
          <StyledInput
            type="password"
            value={confirmPassword}
            placeholder={t("academyPassword.confirmPasswordPlaceholder")}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (confirmPasswordError) setConfirmPasswordError("");
            }}
            autoComplete="new-password"
            disabled={isSubmitting}
          />
          {confirmPasswordError && (
            <AuthErrorMessage role="alert">
              {confirmPasswordError}
            </AuthErrorMessage>
          )}
        </AuthInputGroup>

        {submitError && (
          <SubmitErrorBanner role="alert">{submitError}</SubmitErrorBanner>
        )}
      </div>

      <AuthButtonWrapper>
        <SquareButton
          text={
            isSubmitting
              ? t("academyPassword.savingButton")
              : t("academyPassword.firstSubmit")
          }
          type="submit"
          disabled={isSubmitting}
        />
      </AuthButtonWrapper>
    </AuthFormWrapper>
  );
}

const TitleText = styled.h2`
  margin: 0 0 8px;
  ${typography.heading1};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const SubmitErrorBanner = styled.div`
  margin-top: 8px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fff2f0;
  border: 1px solid #ffccc7;
  color: ${colors.status.destructive};
  ${typography.label2};
  word-break: keep-all;
`;
