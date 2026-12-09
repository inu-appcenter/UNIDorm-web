import React, { useState, useEffect } from "react";
import { Trans, useTranslation } from "react-i18next";
import styled from "styled-components";
import { X, Lock, User } from "lucide-react";
import { savePortalAccount, isPortalAgentAvailable } from "@/apis/mobileAgentBridge";
import CapsuleButton from "@/components/common/CapsuleButton";


interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const PortalAccountModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { t } = useTranslation(["dormitory", "common"]);
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (isOpen) {
      setStudentId("");
      setPassword("");
      setErrorMessage("");
      setLoadingMessage("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId.trim() || !password.trim()) {
      setErrorMessage(t("portalSync.missingCredentials"));
      return;
    }

    if (!isPortalAgentAvailable()) {
      setErrorMessage(t("portalSync.appOnly"));
      return;
    }

    setLoading(true);
    setLoadingMessage(t("portalSync.saving"));
    setErrorMessage("");

    try {
      const res = await savePortalAccount(studentId.trim(), password.trim());
      if (res.success) {
        localStorage.setItem("portal_student_id", studentId.trim());
        if (onSuccess) onSuccess();
        onClose();
      } else {
        setErrorMessage(res.errorMessage || t("portalSync.linkFailed"));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || t("portalSync.genericError"));
    } finally {
      setLoading(false);
      setLoadingMessage("");
    }
  };

  return (
    <Overlay onClick={onClose}>
      <ModalContainer onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>{t("portalSync.accountModalTitle")}</Title>
          <CloseButton
            onClick={onClose}
            type="button"
            aria-label={t("common:actions.close")}
          >
            <X size={20} color="var(--text-tertiary)" />
          </CloseButton>
        </Header>

        <SecurityNotice>
          <SecurityNoticeText>
            <Trans
              i18nKey="portalSync.accountModalNotice"
              ns="dormitory"
              components={{ strong: <strong /> }}
            />
          </SecurityNoticeText>
        </SecurityNotice>

        <Form onSubmit={handleSubmit}>
          <InputGroup>
            <InputLabel>{t("portalSync.studentIdLabel")}</InputLabel>
            <InputWrap>
              <User size={16} color="var(--text-tertiary)" />
              <Input
                type="text"
                placeholder={t("portalSync.studentIdPlaceholder")}
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                disabled={loading}
              />
            </InputWrap>
          </InputGroup>

          <InputGroup>
            <InputLabel>{t("portalSync.passwordLabel")}</InputLabel>
            <InputWrap>
              <Lock size={16} color="var(--text-tertiary)" />
              <Input
                type="password"
                placeholder={t("portalSync.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </InputWrap>
          </InputGroup>

          {errorMessage && <ErrorText>{errorMessage}</ErrorText>}

          <CapsuleButton
            type="submit"
            variant="primary"
            fullWidth
            loading={loading}
            disabled={loading}
            style={{ marginTop: 6 }}
          >
            {loading ? (loadingMessage || t("portalSync.saving")) : t("portalSync.accountCompleteBtn")}
          </CapsuleButton>
        </Form>
      </ModalContainer>
    </Overlay>
  );
};

const Overlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20000;
  padding: 20px;
`;

const ModalContainer = styled.div`
  background: var(--bg-base);
  border-radius: 20px;
  width: 100%;
  max-width: 360px;
  padding: 20px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.h3`
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  min-width: 44px;
  min-height: 44px;
  margin: -10px -10px -10px 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const SecurityNotice = styled.div`
  background: var(--bg-subtle);
  border: 1px solid var(--border-default);
  border-radius: 12px;
  padding: 10px 12px;
`;

const SecurityNoticeText = styled.p`
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin: 0;
  word-break: keep-all;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const InputGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const InputLabel = styled.label`
  font-size: 12px;
  font-weight: 600;
  color: var(--gray-700);
`;

const InputWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--bg-muted);
  border-radius: 10px;
  padding: 0 12px;
  height: 44px;
`;

const Input = styled.input`
  border: none;
  background: transparent;
  width: 100%;
  font-size: 14px;
  color: var(--text-primary);
  outline: none;

  &::placeholder {
    color: var(--text-disabled);
  }
`;

const ErrorText = styled.span`
  font-size: 12px;
  color: var(--text-error);
`;


