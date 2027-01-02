import React, { ReactNode } from "react";
import ConfirmDialog, {
  type ConfirmDialogButtonVariant,
} from "@/components/modal/ConfirmDialog";

type PortalButtonVariant = "brand" | "danger" | "primary" | "secondary";

function mapVariant(
  variant: PortalButtonVariant | undefined,
  fallback: ConfirmDialogButtonVariant,
): ConfirmDialogButtonVariant {
  if (!variant) return fallback;
  if (variant === "brand") return "primary";
  return variant;
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode | string;
  children?: ReactNode;
  primaryButton?: {
    text: string;
    onClick: () => void;
    variant?: PortalButtonVariant;
    disabled?: boolean;
    loading?: boolean;
    style?: React.CSSProperties;
  };
  secondaryButton?: {
    text: string;
    onClick: () => void;
    variant?: PortalButtonVariant;
    disabled?: boolean;
    style?: React.CSSProperties;
  };
  closeOnOverlayClick?: boolean;
  closeOnBack?: boolean;
}

export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  primaryButton,
  secondaryButton,
  closeOnOverlayClick = true,
  closeOnBack = true,
}: ModalProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={description}
      closeOnOverlayClick={closeOnOverlayClick}
      closeOnBack={closeOnBack}
      primaryButton={
        primaryButton
          ? {
              ...primaryButton,
              variant: mapVariant(primaryButton.variant, "primary"),
            }
          : undefined
      }
      secondaryButton={
        secondaryButton
          ? {
              ...secondaryButton,
              variant: mapVariant(secondaryButton.variant, "secondary"),
            }
          : undefined
      }
    >
      {children}
    </ConfirmDialog>
  );
}
