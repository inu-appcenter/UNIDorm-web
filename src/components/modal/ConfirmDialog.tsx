import React, { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as VisuallyHidden from "@radix-ui/react-visually-hidden";
import styled, { keyframes } from "styled-components";
import Button, { type ButtonVariant } from "@/components/common/Button";
import { useAppBackLayer } from "@/hooks/useAppBackLayer";
import { colors, typography } from "@/styles/tokens";

export type ConfirmDialogButtonVariant = ButtonVariant;

export interface ConfirmDialogButtonProps {
  text: string;
  onClick: () => void;
  variant?: ConfirmDialogButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  type?: "button" | "submit" | "reset";
  style?: React.CSSProperties;
}

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: ReactNode | string;
  children?: ReactNode;
  primaryButton?: ConfirmDialogButtonProps;
  secondaryButton?: ConfirmDialogButtonProps;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  closeOnBack?: boolean;
  onOpenAutoFocus?: (event: Event) => void;
  onExitComplete?: () => void;
  ariaLabel?: string;
}

export default function ConfirmDialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  primaryButton,
  secondaryButton,
  closeOnOverlayClick = true,
  closeOnEscape,
  closeOnBack = true,
  onOpenAutoFocus,
  onExitComplete,
  ariaLabel = "안내",
}: ConfirmDialogProps) {
  const isBusy = Boolean(primaryButton?.loading);
  const effectiveCloseOnEscape = closeOnEscape ?? closeOnOverlayClick;

  useAppBackLayer(isOpen && closeOnBack, () => {
    if (!isBusy) onClose();
  });

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
    >
      <Dialog.Portal>
        <Overlay />
        <Container
          onPointerDownOutside={(e) => {
            if (!closeOnOverlayClick || isBusy) {
              e.preventDefault();
            }
          }}
          onInteractOutside={(e) => {
            if (!closeOnOverlayClick || isBusy) {
              e.preventDefault();
            }
          }}
          onEscapeKeyDown={(e) => {
            if (!effectiveCloseOnEscape || isBusy) {
              e.preventDefault();
            }
          }}
          onOpenAutoFocus={onOpenAutoFocus}
          onAnimationEnd={(e) => {
            if (
              e.target === e.currentTarget &&
              e.currentTarget.dataset.state === "closed"
            ) {
              onExitComplete?.();
            }
          }}
          {...(!description ? { "aria-describedby": undefined } : {})}
        >
          {!title && (
            <VisuallyHidden.Root asChild>
              <Dialog.Title>{ariaLabel}</Dialog.Title>
            </VisuallyHidden.Root>
          )}

          {(title || description || children) && (
            <ScrollableBody>
              {(title || description) && (
                <HeaderContainer>
                  {title && (
                    <Dialog.Title asChild>
                      <DialogTitle>{title}</DialogTitle>
                    </Dialog.Title>
                  )}
                  {description && (
                    <Dialog.Description asChild>
                      <DialogDescription $standalone={!title}>
                        {description}
                      </DialogDescription>
                    </Dialog.Description>
                  )}
                </HeaderContainer>
              )}

              {children && <BodySlot>{children}</BodySlot>}
            </ScrollableBody>
          )}

          {(primaryButton || secondaryButton) && (
            <ButtonRow>
              {secondaryButton && (
                <DialogButton
                  type={secondaryButton.type ?? "button"}
                  variant={secondaryButton.variant ?? "secondary"}
                  disabled={Boolean(secondaryButton.disabled || isBusy)}
                  loading={Boolean(secondaryButton.loading)}
                  onClick={secondaryButton.onClick}
                  style={secondaryButton.style}
                >
                  <ButtonLabel>{secondaryButton.text}</ButtonLabel>
                </DialogButton>
              )}

              {primaryButton && (
                <DialogButton
                  type={primaryButton.type ?? "button"}
                  variant={primaryButton.variant ?? "primary"}
                  disabled={Boolean(primaryButton.disabled)}
                  loading={Boolean(primaryButton.loading)}
                  onClick={primaryButton.onClick}
                  style={primaryButton.style}
                >
                  <ButtonLabel>{primaryButton.text}</ButtonLabel>
                </DialogButton>
              )}
            </ButtonRow>
          )}
        </Container>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const fadeOut = keyframes`
  from { opacity: 1; }
  to { opacity: 0; }
`;

const dialogEnterMobile = keyframes`
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.975);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
`;

const dialogExitMobile = keyframes`
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateY(6px) scale(0.985);
  }
`;

const dialogEnterDesktop = keyframes`
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.97) translateY(4px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1) translateY(0);
  }
`;

const dialogExitDesktop = keyframes`
  from {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1) translateY(0);
  }
  to {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.98) translateY(3px);
  }
`;

const Overlay = styled(Dialog.Overlay)`
  position: fixed;
  inset: 0;
  background-color: rgba(18, 22, 29, 0.45);
  z-index: 19999;

  &[data-state="open"] {
    animation: ${fadeIn} 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  &[data-state="closed"] {
    animation: ${fadeOut} 160ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
  }

  @media (prefers-reduced-motion: reduce) {
    &[data-state="open"] {
      animation: ${fadeIn} 150ms ease-out forwards;
    }

    &[data-state="closed"] {
      animation: ${fadeOut} 120ms ease-out forwards;
    }
  }
`;

const Container = styled(Dialog.Content)`
  position: fixed;
  left: calc(
    16px + max(var(--safe-area-left, 0px), env(safe-area-inset-left, 0px))
  );
  right: calc(
    16px + max(var(--safe-area-right, 0px), env(safe-area-inset-right, 0px))
  );
  bottom: calc(
    16px + max(var(--safe-area-bottom, 0px), env(safe-area-inset-bottom, 0px))
  );
  top: auto;
  transform: none;
  width: auto;
  max-width: 400px;
  margin: 0 auto;
  max-height: calc(
    100dvh - 32px -
      max(var(--safe-area-top, 0px), env(safe-area-inset-top, 0px)) -
      max(var(--safe-area-bottom, 0px), env(safe-area-inset-bottom, 0px))
  );
  padding: 24px 20px 20px;
  box-sizing: border-box;
  background-color: ${colors.bg.bg1};
  border: 1px solid ${colors.gray.gray100};
  border-radius: 24px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.14);
  display: flex;
  flex-direction: column;
  gap: 20px;
  z-index: 20000;
  outline: none;
  overflow: hidden;

  &[data-state="open"] {
    animation: ${dialogEnterMobile} 240ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  &[data-state="closed"] {
    animation: ${dialogExitMobile} 160ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
  }

  @media (min-width: 768px) {
    top: 50%;
    left: 50%;
    right: auto;
    bottom: auto;
    margin: 0;
    transform: translate(-50%, -50%);
    width: calc(100% - 40px);
    max-width: 340px;
    max-height: calc(
      100dvh - 40px -
        max(var(--safe-area-top, 0px), env(safe-area-inset-top, 0px)) -
        max(var(--safe-area-bottom, 0px), env(safe-area-inset-bottom, 0px))
    );
    border-radius: 20px;

    &[data-state="open"] {
      animation: ${dialogEnterDesktop} 220ms cubic-bezier(0.22, 1, 0.36, 1)
        forwards;
    }

    &[data-state="closed"] {
      animation: ${dialogExitDesktop} 150ms cubic-bezier(0.32, 0.72, 0, 1)
        forwards;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &[data-state="open"] {
      animation: ${fadeIn} 150ms ease-out forwards;
    }

    &[data-state="closed"] {
      animation: ${fadeOut} 120ms ease-out forwards;
    }
  }
`;

const ScrollableBody = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const HeaderContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 8px;
  width: 100%;
  flex-shrink: 0;
`;

const DialogTitle = styled.h2`
  margin: 0;
  ${typography.headline1}
  line-height: 1.4;
  letter-spacing: -0.01em;
  color: ${colors.text.text1};
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
  width: 100%;
`;

const DialogDescription = styled.div<{ $standalone: boolean }>`
  ${({ $standalone }) =>
    $standalone ? typography.body1Normal : typography.label1Normal}
  line-height: ${({ $standalone }) => ($standalone ? 1.5 : 1.55)};
  color: ${({ $standalone }) =>
    $standalone ? colors.text.text1 : colors.text.text2};
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  width: 100%;
`;

const BodySlot = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  box-sizing: border-box;
  gap: 12px;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  align-items: center;
  flex-shrink: 0;
`;

const DialogButton = styled(Button)`
  flex: 1;
  min-width: 0;
  padding: 0 16px;
`;

const ButtonLabel = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;
