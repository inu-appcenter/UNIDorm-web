import styled from "styled-components";
import { useTranslation } from "react-i18next";
import ConfirmDialog from "@/components/modal/ConfirmDialog";
import { colors, typography } from "@/styles/tokens";
import { OpenChatRoom } from "@/types/openchat";

interface Props {
  isOpen: boolean;
  room: OpenChatRoom | null;
  onClose: () => void;
  onJoin: () => Promise<boolean>;
  isJoining?: boolean;
}

export default function OpenChatJoinModal({
  isOpen,
  room,
  onClose,
  onJoin,
  isJoining = false,
}: Props) {
  const { t } = useTranslation(["chat", "common"]);

  return (
    <ConfirmDialog
      isOpen={Boolean(isOpen && room)}
      onClose={() => {
        if (!isJoining) onClose();
      }}
      closeOnOverlayClick={!isJoining}
      title={t("chat:openChatExtra.joinModalTitle")}
      secondaryButton={{
        text: t("common:actions.cancel"),
        variant: "secondary",
        disabled: isJoining,
        onClick: onClose,
      }}
      primaryButton={{
        text: isJoining
          ? t("chat:openChatExtra.joining")
          : t("chat:openChatExtra.join"),
        variant: "primary",
        loading: isJoining,
        disabled: isJoining,
        onClick: () => {
          void onJoin();
        },
      }}
    >
      {room && (
        <InfoGroup>
          <InfoItem>
            <Label>{t("chat:openChatExtra.roomName")}</Label>
            <Value>{room.name}</Value>
          </InfoItem>
          <InfoItem>
            <Label>{t("chat:openChatExtra.roomDesc")}</Label>
            <Value>{room.description}</Value>
          </InfoItem>
        </InfoGroup>
      )}
    </ConfirmDialog>
  );
}

const InfoGroup = styled.div`
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background-color: ${colors.bg.bg2};
  box-sizing: border-box;
`;

const InfoItem = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Label = styled.p`
  margin: 0;
  ${typography.caption1}
  font-weight: 600;
  color: ${colors.text.text2};
`;

const Value = styled.p`
  margin: 0;
  display: -webkit-box;
  max-width: 100%;
  ${typography.label1Normal}
  font-weight: 600;
  color: ${colors.text.text1};
  line-height: 1.45;
  overflow: hidden;
  overflow-wrap: anywhere;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
`;
