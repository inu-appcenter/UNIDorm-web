import styled, { keyframes } from "styled-components";
import { useTranslation } from "react-i18next";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import CapsuleButton from "@/components/common/CapsuleButton";

export interface HomeDormitoryPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  mode?: "issue" | "renew";
}

export default function HomeDormitoryPromptModal({
  isOpen,
  onClose,
  onConfirm,
  mode = "issue",
}: HomeDormitoryPromptModalProps) {
  const { t } = useTranslation(["home", "common"]);
  const isRenew = mode === "renew";

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Overlay />
        <Container onPointerDownOutside={onClose}>
          <CloseButton onClick={onClose} aria-label={t("common:actions.close")}>
            <X size={20} color="var(--text-tertiary)" />
          </CloseButton>

          <Dialog.Title asChild>
            <Title>
              {isRenew
                ? t("home:dormPrompt.renewTitle")
                : t("home:dormPrompt.issueTitle")}
            </Title>
          </Dialog.Title>

          <Dialog.Description asChild>
            <Description>
              {isRenew
                ? t("home:dormPrompt.renewDescription")
                : t("home:dormPrompt.issueDescription")}
            </Description>
          </Dialog.Description>

          <ButtonGroup>
            <CapsuleButton
              variant="secondary"
              fullWidth
              onClick={onClose}
            >
              {t("home:dormPrompt.later")}
            </CapsuleButton>
            <CapsuleButton
              variant="primary"
              fullWidth
              onClick={onConfirm}
            >
              {isRenew
                ? t("home:dormPrompt.renewConfirm")
                : t("home:dormPrompt.issueConfirm")}
            </CapsuleButton>
          </ButtonGroup>
        </Container>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const slideUp = keyframes`
  from {
    opacity: 0;
    transform: translate(-50%, -46%) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
`;

const Overlay = styled(Dialog.Overlay)`
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(4px);
  z-index: 11000;
  animation: ${fadeIn} 0.2s cubic-bezier(0.16, 1, 0.3, 1);
`;

const Container = styled(Dialog.Content)`
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(calc(100% - 40px), 360px);
  background: var(--bg-base, #ffffff);
  border-radius: 24px;
  padding: 28px 24px 24px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.12);
  z-index: 11001;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  box-sizing: border-box;
  animation: ${slideUp} 0.25s cubic-bezier(0.16, 1, 0.3, 1);

  &:focus {
    outline: none;
  }
`;

const CloseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: var(--bg-muted, #f1f3f5);
  }

  &:active {
    background-color: var(--border-default, #e5e8eb);
  }
`;

const Title = styled.h2`
  font-size: 20px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text-primary, #191f28);
  margin: 8px 0 10px;
  letter-spacing: -0.02em;
  word-break: keep-all;
`;

const Description = styled.p`
  font-size: 15px;
  font-weight: 400;
  line-height: 1.5;
  color: var(--text-secondary, #333d4b);
  margin: 0 0 24px;
  word-break: keep-all;
`;

const ButtonGroup = styled.div`
  width: 100%;
  display: flex;
  gap: 10px;
`;
