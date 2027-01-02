import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import styled from "styled-components";
import { useSetHeader } from "@/hooks/useSetHeader";
import {
  updateOpenChatNotificationMode,
  NotificationMode,
} from "@/apis/chat";
import { useOpenChatNotificationMode } from "@/queries/chat";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

interface NotificationOption {
  titleKey: string;
  descKey: string;
  mode: NotificationMode;
}

const NOTIFICATION_OPTIONS: NotificationOption[] = [
  {
    titleKey: "notiSettings.everyMessageTitle",
    descKey: "notiSettings.everyMessageDesc",
    mode: "EVERY",
  },
  {
    titleKey: "notiSettings.hourlyTitle",
    descKey: "notiSettings.hourlyDesc",
    mode: "BUNDLED",
  },
  {
    titleKey: "notiSettings.offTitle",
    descKey: "notiSettings.offDesc",
    mode: "OFF",
  },
];

export default function ChatNotificationSettingsPage() {
  const { t } = useTranslation("chat");
  const { id } = useParams();
  const roomId = Number(id);

  const { data: modeResponse, isLoading } = useOpenChatNotificationMode(roomId);
  const [selectedMode, setSelectedMode] = useState<NotificationMode | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useInitFromQuery(modeResponse?.mode, (mode) => {
    setSelectedMode(mode);
  }, roomId);

  /* 공용 헤더 설정 */
  useSetHeader({
    title: t("notiSettings.title"),
  });

  const handleSelectOption = async (option: NotificationOption) => {
    if (isSubmitting || isLoading || selectedMode === option.mode) return;

    setIsSubmitting(true);
    try {
      await updateOpenChatNotificationMode(roomId, option.mode);
      mixpanelTrack.chatNotificationModeChanged({ roomId, mode: option.mode, success: true });
      setSelectedMode(option.mode);
    } catch (error) {
      mixpanelTrack.chatNotificationModeChanged({ roomId, mode: option.mode, success: false });
      console.error("알림 설정 변경 실패:", error);
      void dialog.alert(t("notiSettings.updateFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageContainer>
      <ContentContainer>
        <Heading>{t("notiSettings.roomScopeNotice")}</Heading>
        {isLoading ? (
          <LoadingText>{t("notiSettings.loading")}</LoadingText>
        ) : (
          <OptionList>
            {NOTIFICATION_OPTIONS.map((opt) => {
              const isActive = selectedMode === opt.mode;
              return (
                <OptionCard
                  key={opt.mode}
                  $active={isActive}
                  onClick={() => handleSelectOption(opt)}
                >
                  <RadioCircle $active={isActive}>
                    {isActive && <RadioDot />}
                  </RadioCircle>
                  <TextGroup>
                    <OptionTitle>{t(opt.titleKey)}</OptionTitle>
                    <OptionDesc>{t(opt.descKey)}</OptionDesc>
                  </TextGroup>
                </OptionCard>
              );
            })}
          </OptionList>
        )}
      </ContentContainer>
    </PageContainer>
  );
}

/* Styled Components */
const PageContainer = styled.div`
  width: 100%;
  height: calc(100vh - 70px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const ContentContainer = styled.div`
  flex: 1;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  box-sizing: border-box;
`;

const Heading = styled.h3`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 16px;
  font-weight: 600;
  color: #3d3d3d;
  text-align: left;
`;

const LoadingText = styled.p`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  color: #8b8b8b;
`;

const OptionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const OptionCard = styled.div<{ $active: boolean }>`
  background-color: #ffffff;
  border: 1px solid ${({ $active }) => ($active ? "#1677ff" : "#dfdfdf")};
  border-radius: 16px;
  padding: 16px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background-color: #fcfcfc;
  }
`;

const RadioCircle = styled.div<{ $active: boolean }>`
  width: 20px;
  height: 20px;
  border: 2px solid ${({ $active }) => ($active ? "#1677ff" : "#dfdfdf")};
  border-radius: 50%;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #ffffff;
`;

const RadioDot = styled.div`
  width: 10px;
  height: 10px;
  background-color: #1677ff;
  border-radius: 50%;
`;

const TextGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
`;

const OptionTitle = styled.span`
  font-family: "Pretendard", sans-serif;
  font-size: 16px;
  font-weight: 600;
  color: #3d3d3d;
`;

const OptionDesc = styled.span`
  font-family: "Pretendard", sans-serif;
  font-size: 12px;
  color: #8b8b8b;
`;
