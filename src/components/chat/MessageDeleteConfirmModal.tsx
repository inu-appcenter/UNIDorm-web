import { useTranslation } from "react-i18next";
import ConfirmDialog from "@/components/modal/ConfirmDialog";

interface MessageDeleteConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting?: boolean;
}

export default function MessageDeleteConfirmModal({
  open,
  onClose,
  onConfirm,
  isDeleting = false,
}: MessageDeleteConfirmModalProps) {
  const { t } = useTranslation("chat");

  return (
    <ConfirmDialog
      isOpen={open}
      onClose={() => {
        if (!isDeleting) onClose();
      }}
      closeOnOverlayClick={!isDeleting}
      title={t("message.deleteConfirmTitle")}
      description={`${t("message.deleteConfirmDesc1")}\n${t("message.deleteConfirmDesc2")}`}
      secondaryButton={{
        text: t("common.cancel"),
        variant: "secondary",
        disabled: isDeleting,
        onClick: onClose,
      }}
      primaryButton={{
        text: isDeleting ? t("common.deleting") : t("common.delete"),
        variant: "danger",
        loading: isDeleting,
        disabled: isDeleting,
        onClick: onConfirm,
      }}
    />
  );
}
