import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { CheckCircle2 } from "lucide-react";
import { changeAcademyPassword } from "@/apis/koreanAcademy";
import StyledInput from "@/components/common/StyledInput";
import SquareButton from "@/components/common/SquareButton";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import Box from "@/components/common/Box";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { validateAcademyPassword } from "@/utils/koreanAcademyUtils";
import { colors, typography } from "@/styles/tokens";
import {
  AuthButtonWrapper,
  AuthDescription,
  AuthErrorMessage,
  AuthFormWrapper,
  AuthInputGroup,
} from "@/styles/auth";

export default function PasswordChangePage() {
  const { t } = useTranslation("mypage");
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentError, setCurrentError] = useState("");
  const [newError, setNewError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  useSetHeader({ title: t("academyPassword.changeTitle") });

  const validateFields = () => {
    let valid = true;
    setCurrentError("");
    setNewError("");
    setConfirmError("");
    setSubmitError("");

    if (!currentPassword) {
      setCurrentError(t("academyPassword.errors.currentRequired"));
      valid = false;
    }

    const pwCheck = validateAcademyPassword(newPassword);
    if (!pwCheck.valid) {
      setNewError(
        pwCheck.reason === "empty"
          ? t("academyPassword.errors.newPasswordRequired")
          : t("academyPassword.errors.passwordLength"),
      );
      valid = false;
    }

    if (!confirmPassword) {
      setConfirmError(t("academyPassword.errors.confirmRequired"));
      valid = false;
    } else if (newPassword !== confirmPassword) {
      setConfirmError(t("academyPassword.errors.mismatch"));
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
      await changeAcademyPassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setIsCompleted(true);
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const status = error.response.status;
        const data = error.response.data as {
          code?: string;
          message?: string;
          fieldErrors?: Record<string, string>;
        };
        if (
          status === 401 ||
          data?.code === "INVALID_CURRENT_PASSWORD" ||
          data?.fieldErrors?.currentPassword
        ) {
          setCurrentError(
            data?.fieldErrors?.currentPassword ||
              t("academyPassword.errors.wrongCurrent"),
          );
        } else {
          setSubmitError(
            data?.message || t("academyPassword.errors.saveFailed"),
          );
        }
      } else {
        setSubmitError(t("academyPassword.errors.networkFailed"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCompleted) {
    return (
      <CompletedWrapper>
        <CompletedBox>
          <IconBadge aria-hidden="true">
            <CheckCircle2 size={32} color={colors.main.main1} />
          </IconBadge>
          <CompletedTitle>{t("academyPassword.changedTitle")}</CompletedTitle>
          <CompletedDesc>{t("academyPassword.changedDesc")}</CompletedDesc>
        </CompletedBox>

        <AuthButtonWrapper>
          <SquareButton
            text={t("academyPassword.goMypage")}
            onClick={() => navigate(PATHS.MYPAGE, { replace: true })}
          />
        </AuthButtonWrapper>
      </CompletedWrapper>
    );
  }

  return (
    <AuthFormWrapper onSubmit={handleSubmit} noValidate>
      {isSubmitting && (
        <LoadingSpinner overlay message={t("academyPassword.saving")} />
      )}

      <div>
        <AuthDescription>{t("academyPassword.changeDesc")}</AuthDescription>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("academyPassword.currentPasswordLabel")}</h3>
          <StyledInput
            type="password"
            value={currentPassword}
            placeholder={t("academyPassword.currentPasswordPlaceholder")}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (currentError) setCurrentError("");
            }}
            autoComplete="current-password"
            disabled={isSubmitting}
          />
          {currentError && (
            <AuthErrorMessage role="alert">{currentError}</AuthErrorMessage>
          )}
        </AuthInputGroup>

        <AuthInputGroup data-mp-mask="true">
          <h3>{t("academyPassword.newPasswordLabel")}</h3>
          <StyledInput
            type="password"
            value={newPassword}
            placeholder={t("academyPassword.newPasswordPlaceholder")}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (newError) setNewError("");
            }}
            autoComplete="new-password"
            disabled={isSubmitting}
          />
          {newError && (
            <AuthErrorMessage role="alert">{newError}</AuthErrorMessage>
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
              if (confirmError) setConfirmError("");
            }}
            autoComplete="new-password"
            disabled={isSubmitting}
          />
          {confirmError && (
            <AuthErrorMessage role="alert">{confirmError}</AuthErrorMessage>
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
              : t("academyPassword.changeSubmit")
          }
          type="submit"
          disabled={isSubmitting}
        />
      </AuthButtonWrapper>
    </AuthFormWrapper>
  );
}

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

const CompletedWrapper = styled.div`
  padding: 24px 16px calc(120px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  width: 100%;
  box-sizing: border-box;
`;

const CompletedBox = styled(Box)`
  align-items: center;
  text-align: center;
  padding: 36px 20px;
  gap: 10px;
  border: 1px solid ${colors.gray.gray100};
`;

const IconBadge = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
`;

const CompletedTitle = styled.h2`
  margin: 0;
  ${typography.heading1};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const CompletedDesc = styled.p`
  margin: 0;
  ${typography.body2Normal};
  color: ${colors.text.text2};
  word-break: keep-all;
`;
