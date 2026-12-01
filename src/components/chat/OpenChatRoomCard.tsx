import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { OpenChatRoom, OpenChatTab } from "@/types/openchat";
import { User } from "lucide-react";
import { formatChatMessagePreview } from "@/utils/chatMessagePreview";
import { isOpenChatRoomClosed } from "@/utils/openChat";
import ChatAvatar from "./ChatAvatar";

interface Props {
  room: OpenChatRoom;
  tab: OpenChatTab;
  onClick: () => void;
}

export default function OpenChatRoomCard({ room, tab, onClick }: Props) {
  const { t, i18n } = useTranslation(["chat", "common"]);
  const isMyChatRoom = tab === "MY";

  const formatActivityTime = (isoString: string) => {
    if (!isoString) return t("chat:openChatExtra.noMessages");
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    if (diffMins < 1) return t("chat:openChatExtra.justNow");
    if (diffMins < 60) return t("common:time.minutesAgo", { count: diffMins });
    if (diffHours < 24) return t("common:time.hoursAgo", { count: diffHours });
    const locale = i18n.language === "ko" ? "ko-KR" : i18n.language === "zh" ? "zh-CN" : i18n.language === "vi" ? "vi-VN" : "en-US";
    return date.toLocaleDateString(locale, {
      month: "2-digit",
      day: "2-digit",
    });
  };

  const roomTypeLabel = (type: string) => {
    switch (type) {
      case "PERSONAL":
        return t("chat:openChatExtra.oneToOne");
      default:
        return t("chat:openChatExtra.openChatType");
    }
  };

  const isClosed = isOpenChatRoomClosed(room);

  if (isMyChatRoom) {
    return (
      <Card type="button" onClick={onClick}>
        <LeftArea>
          <MainRow>
            <ChatAvatar count={room.currentParticipants} />
            <TextArea>
              <RoomName>{room.name}</RoomName>
              <LastMessage data-mp-mask="true">
                {formatChatMessagePreview(room.lastMessage, room.description)}
              </LastMessage>
            </TextArea>
          </MainRow>

          <MetaArea>
            <MetaItem>
              <User size={14} />
              <span>{room.currentParticipants}</span>
            </MetaItem>

            <Divider />

            <MetaItem>
              <span>{roomTypeLabel(room.roomType)}</span>
            </MetaItem>

            {isClosed && (
              <>
                <Divider />
                <MetaItem>
                  <span style={{ color: "#f04438" }}>{t("chat:openChatExtra.closed")}</span>
                </MetaItem>
              </>
            )}
          </MetaArea>
        </LeftArea>

        <RightArea>
          {room.unreadCount > 0 && (
            <UnreadBadge>
              {room.unreadCount > 99 ? "99+" : room.unreadCount}
            </UnreadBadge>
          )}
          <TimeText>
            {room.lastMessageAt ? formatActivityTime(room.lastMessageAt) : ""}
          </TimeText>
        </RightArea>
      </Card>
    );
  }

  return (
    <Card type="button" onClick={onClick}>
      <LeftArea>
        <TextArea>
          <RoomName>{room.name}</RoomName>
          <Description>{room.description}</Description>
        </TextArea>

        <MetaArea>
          <MetaItem>
            <User size={14} />
            <span>{room.currentParticipants}</span>
          </MetaItem>

          <Divider />

          <TimeText className="activity">
            {formatActivityTime(room.lastMessageAt)}
          </TimeText>
        </MetaArea>
      </LeftArea>

      {room.joined ? (
        <JoinedButtonText>{t("chat:openChatExtra.joined")}</JoinedButtonText>
      ) : isClosed ? (
        <ClosedButtonText>{t("chat:openChatExtra.closed")}</ClosedButtonText>
      ) : (
        <JoinButtonText>{t("chat:openChatExtra.join")}</JoinButtonText>
      )}
    </Card>
  );
}

const Card = styled.button`
  width: 100%;
  padding: 16px 0;
  border: none;
  background-color: transparent;
  text-align: left;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  box-sizing: border-box;
`;

const MainRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex: 1;
  min-width: 0;
`;

const LeftArea = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
`;

const TextArea = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;
`;

const RoomName = styled.h3`
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
  color: #3d3d3d;
  word-break: keep-all;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const LastMessage = styled.p`
  margin: 0;
  font-size: 14px;
  font-weight: 400;
  color: #8b8b8b;
  line-height: 1.5;
  word-break: keep-all;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Description = styled(LastMessage)``;

const MetaArea = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
`;

const MetaItem = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  color: #8b8b8b;
`;

const Divider = styled.span`
  width: 1px;
  height: 14px;
  background-color: #dfdfdf;
`;

const TimeText = styled.span`
  font-size: 12px;
  color: #8b8b8b;

  &.activity {
    color: #555555;
  }
`;

const RightArea = styled.div`
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  margin-left: 12px;
`;

const UnreadBadge = styled.span`
  min-width: 20px;
  height: 20px;
  padding: 0 10px;
  border-radius: 23px;
  background-color: #1677ff;
  color: #ffffff;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: fit-content;
`;

const JoinButtonText = styled.span`
  background-color: #1677ff;
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  padding: 4px 12px;
  border-radius: 23px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-left: 12px;
  align-self: center;
`;

const JoinedButtonText = styled(JoinButtonText)`
  background-color: transparent;
  color: #1677ff;
  border: 1px solid #1677ff;
`;

const ClosedButtonText = styled.span`
  background-color: #f2f4f7;
  color: #98a2b3;
  font-size: 14px;
  font-weight: 500;
  padding: 4px 12px;
  border-radius: 23px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-left: 12px;
  align-self: center;
  cursor: not-allowed;
`;
