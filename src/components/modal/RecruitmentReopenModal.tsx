import { useTranslation } from "react-i18next";
import ConfirmDialog from "@/components/modal/ConfirmDialog";

interface RecruitmentReopenModalProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function RecruitmentReopenModal({
  open,
  onConfirm,
  onCancel,
}: RecruitmentReopenModalProps) {
  const { t } = useTranslation(["chat", "common"]);

  return (
    <ConfirmDialog
      isOpen={open}
      onClose={onCancel}
      title={t("chat:openChatExtra.reopenModalTitle")}
      description={t("chat:openChatExtra.reopenModalDesc")}
      secondaryButton={{
        text: t("common:actions.cancel"),
        variant: "secondary",
        onClick: onCancel,
      }}
      primaryButton={{
        text: t("chat:openChatExtra.reopenModalBtn"),
        variant: "primary",
        onClick: onConfirm,
      }}
    />
  );
}
