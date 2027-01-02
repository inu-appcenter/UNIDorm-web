import { useTranslation } from "react-i18next";
import ConfirmDialog from "@/components/modal/ConfirmDialog";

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
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      title={
        isRenew
          ? t("home:dormPrompt.renewTitle")
          : t("home:dormPrompt.issueTitle")
      }
      description={
        isRenew
          ? t("home:dormPrompt.renewDescription")
          : t("home:dormPrompt.issueDescription")
      }
      secondaryButton={{
        text: t("home:dormPrompt.later"),
        variant: "secondary",
        onClick: onClose,
      }}
      primaryButton={{
        text: isRenew
          ? t("home:dormPrompt.renewConfirm")
          : t("home:dormPrompt.issueConfirm"),
        variant: "primary",
        onClick: onConfirm,
      }}
    />
  );
}
