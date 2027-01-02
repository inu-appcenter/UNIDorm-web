import { useTranslation } from "react-i18next";
import ConfirmDialog from "@/components/modal/ConfirmDialog";

interface RecruitmentClosedModalProps {
  open: boolean;
  onClose: () => void;
}

export default function RecruitmentClosedModal({
  open,
  onClose,
}: RecruitmentClosedModalProps) {
  const { t } = useTranslation("chat");

  return (
    <ConfirmDialog
      isOpen={open}
      onClose={onClose}
      title={t("openChatExtra.closedModalTitle")}
      description={t("openChatExtra.closedModalDesc")}
      primaryButton={{
        text: t("openChatExtra.closedModalBtn"),
        variant: "primary",
        onClick: onClose,
      }}
    />
  );
}
