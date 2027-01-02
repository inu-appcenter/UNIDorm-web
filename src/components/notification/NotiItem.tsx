import styled from "styled-components";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Notification } from "@/types/notifications";
import { ReceivedMatchingRequest } from "@/types/roommates";
import { useCouponStore } from "@/stores/useCouponStore";
import { formatTimeAgo } from "@/utils/dateUtils";
import {
  getNotificationTypeLabel,
  normalizeNotificationType,
} from "@/utils/notificationType";
import announce from "../../assets/notification/announce.svg";
import chat from "../../assets/notification/chat.svg";
import purchase from "../../assets/notification/purchase.svg";
import roommate from "../../assets/notification/roommate.svg";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

interface NotiItemProps {
  notidata?: Notification;
  receivedRoommateRequest?: ReceivedMatchingRequest;
  handleRoommateRequest?: (matchingId: number, senderName: string) => void;
  onMatchRequestClick?: (matchingId: number, message: string) => void;
}

const selectNotificationIcon = (notificationType?: string) => {
  const normalizedType = normalizeNotificationType(notificationType);

  if (normalizedType === "ROOMMATE") return roommate;
  if (normalizedType === "GROUP_ORDER") return purchase;
  if (normalizedType === "CHAT") return chat;
  return announce;
};

const NotiItem = ({
  notidata,
  receivedRoommateRequest,
  handleRoommateRequest,
  onMatchRequestClick,
}: NotiItemProps) => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const setIsCouponWinOpen = useCouponStore(
    (state) => state.setIsCouponWinOpen,
  );

  const handleNotificationClick = (notification: Notification) => {
    mixpanelTrack.notificationClicked(
      getNotificationTypeLabel(notification.notificationType) || notification.apiType || "기타",
      notification.title,
    );
    switch (notification.apiType) {
      case "ANNOUNCEMENT":
        navigate(`/announcements/${notification.boardId}`);
        break;
      case "COMPLAINT":
        navigate(`/complain/${notification.boardId}`);
        break;
      case "GROUP_ORDER":
        navigate(`/groupPurchase/${notification.boardId}`);
        break;
      case "ROOMMATE":
        if (notification.boardId) {
          navigate(`/roommate/list/${notification.boardId}`);
        } else {
          void dialog.alert({
            title: notification.title,
            description: notification.body,
          });
        }
        break;
      case "COUPON":
        setIsCouponWinOpen(true);
        break;
      case "ROOMMATE_MATCHING":
        if (notification.boardId && onMatchRequestClick) {
          onMatchRequestClick(notification.boardId, notification.body);
        } else if (!notification.boardId) {
          console.error("매칭 ID가 없습니다.");
        }
        break;
      case "CHAT":
        if (notification.boardId) {
          navigate(`/chat/roommate/${notification.boardId}`);
        } else {
          void dialog.alert({
            title: notification.title,
            description: notification.body,
          });
        }
        return;
      default:
        console.warn("Unhandled apiType:", notification.apiType);
        break;
    }
  };

  return (
    <NotiItemWrapper
      $isRead={notidata ? notidata.read : false}
      onClick={() => {
        if (notidata) {
          handleNotificationClick(notidata);
        }

        if (receivedRoommateRequest && handleRoommateRequest) {
          handleRoommateRequest(
            receivedRoommateRequest.matchingId,
            receivedRoommateRequest.senderName,
          );
        }
      }}
    >
      <IconWrapper>
        <img
          src={!notidata ? roommate : selectNotificationIcon(notidata.notificationType)}
          alt={t("notiItem.noticeIconAlt")}
        />
      </IconWrapper>

      {notidata && (
        <ContentWrapper>
          <TopRow>
            <div className="notificationType">
              {getNotificationTypeLabel(notidata.notificationType)}
            </div>
            <div className="createdDate">
              {formatTimeAgo(notidata.createdDate)}
            </div>
          </TopRow>
          <div className="title">{notidata.title}</div>
          <div className="body">{notidata.body}</div>
        </ContentWrapper>
      )}

      {receivedRoommateRequest && (
        <ContentWrapper>
          <TopRow>
            <div className="notificationType">{t("notiItem.roommateType")}</div>
          </TopRow>
          <div className="title">{t("notiItem.roommateRequestTitle")}</div>
          <div className="body">
            {t("notiItem.roommateRequestDesc", { name: receivedRoommateRequest.senderName })}
          </div>
        </ContentWrapper>
      )}
    </NotiItemWrapper>
  );
};

export default NotiItem;

const NotiItemWrapper = styled.div<{ $isRead: boolean }>`
  width: 100%;
  height: fit-content;
  display: flex;
  flex-direction: row;
  gap: 10px;
  box-sizing: border-box;
  position: relative;
  padding: 16px;
  border-bottom: 1px solid #e6e6e6;
  cursor: pointer;

  &::after {
    content: "";
    display: block;
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(255, 255, 255, 0.5);
    opacity: ${(props) => (props.$isRead ? 1 : 0)};
    pointer-events: none;
    transition: opacity 0.1s ease-in-out;
  }
`;

const IconWrapper = styled.div``;

const TopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
`;

const ContentWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;

  .notificationType {
    color: #1c1c1e;
    font-size: 14px;
    font-weight: 600;
    line-height: 24px;
  }

  .createdDate {
    font-size: 12px;
    color: #919191;
  }

  .title {
    color: #1c1c1e;
    font-size: 16px;
    font-weight: 500;
    line-height: 24px;
  }

  .body {
    color: #919191;
    font-size: 14px;
    line-height: 24px;
  }
`;
