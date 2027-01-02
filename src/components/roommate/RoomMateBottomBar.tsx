import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { createRoommateChatRoom } from "@/apis/chat";
import useUserStore from "../../stores/useUserStore.ts";
import {
  likeRoommateBoard,
  unlikeRoommateBoard,
} from "@/apis/roommate";
import { isAxiosError } from "axios";
import { colors, typography } from "@/styles/tokens";
import HeartToggleButton from "@/components/common/HeartToggleButton";
import { useBlockedUsers } from "@/queries/chat";
import { useRoommateLiked } from "@/queries/roommates";
import { useRoommateMatchingStatus } from "@/hooks/useRoommateMatchingStatus";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

const RoomMateBottomBar = ({
  partnerName,
  userProfileImageUrl,
  postDormType,
  postTitle,
  currentPeriod,
  isBlockedByAuthor,
  partnerId,
  postYear,
  postSemester,
}: {
  partnerName: string;
  userProfileImageUrl: string;
  postDormType?: string;
  postTitle?: string;
  currentPeriod?: boolean;
  isBlockedByAuthor?: boolean;
  partnerId: number;
  postYear?: number;
  postSemester?: string | number;
}) => {
  const { boardId } = useParams<{ boardId: string }>();
  const { t } = useTranslation("roommate");
  const { tokenInfo, userInfo } = useUserStore();
  const { data: matchingStatus } = useRoommateMatchingStatus();
  const isLoggedIn = Boolean(tokenInfo.accessToken);
  const [isCreatingChat, setIsCreatingChat] = useState(false);

  const isCurrentMatchingPeriod =
    !matchingStatus ||
    !postYear ||
    !postSemester ||
    (matchingStatus.year === postYear &&
      String(matchingStatus.semester) === String(postSemester));

  const isSameDorm =
    !isLoggedIn ||
    !userInfo.dormType ||
    !postDormType ||
    userInfo.dormType === postDormType;
  const isCurrentPeriod = currentPeriod !== false;

  const shouldFetchBlock = Boolean(
    isLoggedIn && partnerId && partnerId !== userInfo.id,
  );
  const { data: blockedList, isLoading: isBlockStatusLoading } = useBlockedUsers({
    enabled: shouldFetchBlock,
  });
  const isBlockedPartner = Boolean(
    blockedList?.some(
      (blockedUser) => Number(blockedUser.blockedUserId) === partnerId,
    ),
  );
  const isChatBlocked = isBlockedPartner || Boolean(isBlockedByAuthor);

  const numericBoardId = boardId ? Number(boardId) : undefined;
  const { data: serverLiked } = useRoommateLiked(numericBoardId);
  const [liked, setLiked] = useState<boolean>(false);
  const [isLikeSubmitting, setIsLikeSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof serverLiked === "boolean") {
      setLiked(serverLiked);
    }
  }, [serverLiked]);

  const handleLikeClick = async () => {
    if (isLikeSubmitting) return;

    if (!isLoggedIn) {
      await dialog.alert(t("bottomBar.loginRequired"));
      navigate("/login");
      return;
    }

    if (!isCurrentMatchingPeriod) {
      void dialog.alert(t("bottomBar.notCurrentSemester"));
      return;
    }

    if (!isSameDorm) {
      void dialog.alert(t("bottomBar.differentDorm"));
      return;
    }

    if (!boardId) return;

    try {
      setIsLikeSubmitting(true);

      if (!liked) {
        // 좋아요 추가
        const res = await likeRoommateBoard(Number(boardId));
        console.log(res);
        setLiked(true);
        mixpanelTrack.roommateBoardLikeChanged({
          boardId: Number(boardId),
          likedAfter: true,
          success: true,
        });
      } else {
        // 좋아요 취소
        const res = await unlikeRoommateBoard(Number(boardId));
        console.log(res);
        setLiked(false);
        mixpanelTrack.roommateBoardLikeChanged({
          boardId: Number(boardId),
          likedAfter: false,
          success: true,
        });
      }
    } catch (error) {
      mixpanelTrack.roommateBoardLikeChanged({
        boardId: Number(boardId),
        likedAfter: !liked,
        success: false,
        httpStatus: isAxiosError(error) ? error.response?.status : undefined,
      });
      if (isAxiosError(error) && error.response) {
        const code = error.response.status;
        if (code === 401) {
          void dialog.alert(t("bottomBar.loginRequired"));
        } else if (code === 404) {
          void dialog.alert(t("bottomBar.notFound"));
        } else {
          void dialog.alert(t("bottomBar.error"));
        }
      } else {
        void dialog.alert(t("bottomBar.networkError"));
      }
      console.error(error);
    } finally {
      setIsLikeSubmitting(false);
    }
  };

  const handleChatClick = async () => {
    if (isBlockStatusLoading) return;

    if (isBlockedByAuthor || isBlockedPartner) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "차단됨",
      });
      void dialog.alert(isBlockedByAuthor ? t("bottomBar.blockedByOther") : t("bottomBar.blockedByMe"));
      return;
    }

    if (!isCurrentPeriod) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "지난 학기",
      });
      void dialog.alert(t("bottomBar.pastSemester"));
      return;
    }

    if (!isLoggedIn) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "비로그인",
      });
      await dialog.alert(t("bottomBar.loginRequired"));
      navigate("/login");
      return;
    }

    if (!isCurrentMatchingPeriod) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "지난 학기",
      });
      void dialog.alert(t("bottomBar.notCurrentSemester"));
      return;
    }

    if (!isSameDorm) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "기숙사 불일치",
      });
      void dialog.alert(t("bottomBar.differentDorm"));
      return;
    }

    if (!userInfo.roommateCheckList) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: boardId ? Number(boardId) : undefined,
        result: "체크리스트 미작성",
      });
      await dialog.alert(t("bottomBar.writeChecklistFirst"));
      navigate("/roommate/checklist");
      return;
    }

    if (!boardId || isCreatingChat) return;

    try {
      setIsCreatingChat(true);
      const res = await createRoommateChatRoom(Number(boardId));
      const chatRoomId = res.data;
      mixpanelTrack.roommateChatStartAttempted({
        boardId: Number(boardId),
        result: "성공",
      });
      navigate(`/chat/roommate/${chatRoomId}`, {
        state: {
          partnerName,
          partnerProfileImageUrl: userProfileImageUrl,
          roommateBoardTitle: postTitle,
          roommateBoardOwner: "opponent",
          roommateBoardId: Number(boardId),
        },
      });
    } catch (error) {
      mixpanelTrack.roommateChatStartAttempted({
        boardId: Number(boardId),
        result: "실패",
      });
      console.error("채팅방 생성 실패", error);
      void dialog.alert(t("bottomBar.chatCreateFailed"));
    } finally {
      setIsCreatingChat(false);
    }
  };

  return (
    <RoomMateBottomBarWrapper>
      <MessageButton
        type="button"
        onClick={handleChatClick}
        disabled={
          !isCurrentPeriod || isChatBlocked || isBlockStatusLoading || isCreatingChat
        }
      >
        {isBlockedByAuthor
          ? t("bottomBar.blockedByOther")
          : isBlockedPartner
          ? t("bottomBar.blockedByMe")
          : isBlockStatusLoading
          ? t("bottomBarExtra.checkingBlock")
          : !isCurrentPeriod
          ? t("bottomBarExtra.pastSemesterBtn")
          : isSameDorm
          ? t("bottomBarExtra.sendMessage")
          : t("bottomBar.differentDorm")}
      </MessageButton>

      <HeartToggleButton
        onClick={handleLikeClick}
        aria-label={
          liked ? t("bottomBarExtra.unlikeAria") : t("bottomBarExtra.likeAria")
        }
        liked={liked}
        disabled={isLikeSubmitting}
      />
    </RoomMateBottomBarWrapper>
  );
};

export default RoomMateBottomBar;

const RoomMateBottomBarWrapper = styled.div`
  width: 100%;
  max-width: 800px;
  height: calc(64px + var(--safe-area-bottom, 0px));
  padding: 8px 16px calc(24px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;

  z-index: 100;
`;

const MessageButton = styled.button`
  ${typography.label1Normal}
  height: 40px;
  min-width: 0;
  padding: 8px 16px;
  border: 0;
  border-radius: 32px;
  background: ${colors.gray.gray0};
  box-shadow: 0 2px 5px ${colors.gray.gray200};
  color: ${colors.gray.gray400};
  display: flex;
  align-items: center;
  //justify-content: center;
  flex: 1 1 auto;
  cursor: pointer;

  color: var(--Text-Text3, #a5a5a5);

  &:hover {
    opacity: 0.9;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }
`;
