import { useTranslation } from "react-i18next";
import PortalConfirmModal from "@/components/portal/PortalConfirmModal";
import { getPortalReauthCopy, type PortalReauthReason } from "@/utils/portalSyncErrors";

interface PortalReauthModalProps {
  /** 열려 있을 때의 이유. null이면 닫힌다. */
  reason: PortalReauthReason | null;
  isFreshmanAccount: boolean;
  onClose: () => void;
  onConfirm: (reason: PortalReauthReason) => void;
}

/** 포털 계정이 없거나 비밀번호가 거부됐을 때 유니돔 다시 로그인을 안내하는 확인 모달. */
export default function PortalReauthModal({
  reason,
  isFreshmanAccount,
  onClose,
  onConfirm,
}: PortalReauthModalProps) {
  const { t } = useTranslation("dormitory");
  const copy = getPortalReauthCopy(reason ?? "missing", isFreshmanAccount);

  return (
    <PortalConfirmModal
      isOpen={reason !== null}
      onClose={onClose}
      title={t(copy.titleKey)}
      description={t(copy.descKey)}
      primaryButton={{
        text: t(copy.buttonKey),
        onClick: () => onConfirm(reason ?? "missing"),
      }}
      secondaryButton={{ text: t("portalReauth.closeBtn"), onClick: onClose, variant: "secondary" }}
    />
  );
}
