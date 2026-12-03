import styled from "styled-components";
import { X, Image as ImageIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface ReplyTargetInfo {
  messageId: number;
  senderName: string;
  type?: string;
  content: string;
  thumbnailUrl?: string;
  roomName?: string;
  roomDescription?: string;
}

interface ChatReplyPreviewBarProps {
  replyTarget: ReplyTargetInfo | null;
  onCancel: () => void;
}

export default function ChatReplyPreviewBar({
  replyTarget,
  onCancel,
}: ChatReplyPreviewBarProps) {
  const { t } = useTranslation("chat");
  if (!replyTarget) return null;

  const isRoomLink =
    replyTarget.type === "ROOM_LINK" || replyTarget.type === "REOPEN_CARD";
  const isImage =
    replyTarget.type === "IMAGE" || Boolean(replyTarget.thumbnailUrl);

  const titleText = isRoomLink
    ? t("message.derivedRoomPrefix", {
        name:
          replyTarget.roomName ||
          replyTarget.content ||
          t("message.derivedRoomFallback"),
      })
    : t("message.replyTo", { name: replyTarget.senderName });

  const previewText = isRoomLink
    ? replyTarget.roomDescription || t("message.newDerivedRoomDesc")
    : isImage
      ? t("common.photo")
      : replyTarget.content;

  return (
    <Container>
      <ContentArea>
        <TitleRow>
          <TargetName>{titleText}</TargetName>
        </TitleRow>
        <PreviewRow>
          {isImage && (
            <ThumbnailWrapper>
              {replyTarget.thumbnailUrl ? (
                <ThumbnailImg
                  src={replyTarget.thumbnailUrl}
                  alt={t("message.replyImagePreviewAlt")}
                />
              ) : (
                <ImageIcon size={14} color="#667085" />
              )}
            </ThumbnailWrapper>
          )}
          <PreviewText>{previewText}</PreviewText>
        </PreviewRow>
      </ContentArea>
      <CloseButton
        type="button"
        aria-label={t("message.cancelReplyAria")}
        onClick={onCancel}
      >
        <X size={18} color="#98a2b3" />
      </CloseButton>
    </Container>
  );
}

const Container = styled.div`
  width: 100%;
  box-sizing: border-box;
  padding: 8px 14px;
  background-color: #ffffff;
  border-radius: 16px;
  border: 1px solid #eaecf0;
  box-shadow: 0px 2px 8px rgba(0, 0, 0, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  animation: slideUp 0.15s ease-out;

  @keyframes slideUp {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

const ContentArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const TargetName = styled.span`
  font-family: "Pretendard", sans-serif;
  font-size: 13px;
  font-weight: 600;
  color: #1677ff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PreviewRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;

const ThumbnailWrapper = styled.div`
  width: 24px;
  height: 24px;
  border-radius: 4px;
  background-color: #f2f4f7;
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const ThumbnailImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

const PreviewText = styled.span`
  font-family: "Pretendard", sans-serif;
  font-size: 12px;
  font-weight: 400;
  color: #667085;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  border-radius: 50%;
  transition: background-color 0.15s;

  &:hover {
    background-color: #f2f4f7;
  }
`;
