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
      alert(t("bottomBar.loginRequired"));
      navigate("/login");
      return;
    }

    if (!isCurrentMatchingPeriod) {
      alert(t("bottomBar.notCurrentSemester"));
      return;
    }

    if (!isSameDorm) {
      alert(t("bottomBar.differentDorm"));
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
        // 현재 좋아요 개수(res.data)를 필요하면 활용 가능
      } else {
        // 좋아요 취소
        const res = await unlikeRoommateBoard(Number(boardId));
        console.log(res);

        setLiked(false);
        // 현재 좋아요 개수(res.data)를 필요하면 활용 가능
      }


    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const code = error.response.status;
        if (code === 401) {
          alert(t("bottomBar.loginRequired"));
        } else if (code === 404) {
          alert(t("bottomBar.notFound"));
        } else {
          alert(t("bottomBar.error"));
        }
      } else {
        alert(t("bottomBar.networkError"));
      }
      console.error(error);
    } finally {
      setIsLikeSubmitting(false);
    }
  };

  const handleChatClick = async () => {
    if (isBlockStatusLoading) return;

    if (isBlockedByAuthor) {
      alert(t("bottomBar.blockedByOther"));
      return;
    }

    if (isBlockedPartner) {
      alert(t("bottomBar.blockedByMe"));
      return;
    }

    if (!isCurrentPeriod) {
      alert(t("bottomBar.pastSemester"));
      return;
    }

    if (!isLoggedIn) {
      alert(t("bottomBar.loginRequired"));
      navigate("/login");
      return;
    }

    if (!isCurrentMatchingPeriod) {
      alert(t("bottomBar.notCurrentSemester"));
      return;
    }

    if (!isSameDorm) {
      alert(t("bottomBar.differentDorm"));
      return;
    }

    if (!userInfo.roommateCheckList) {
      alert(t("bottomBar.writeChecklistFirst"));
      navigate("/roommate/checklist");
      return;
    }

    if (!boardId || isCreatingChat) return;

    try {
      setIsCreatingChat(true);
      const res = await createRoommateChatRoom(Number(boardId));
      const chatRoomId = res.data;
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
      console.error("채팅방 생성 실패", error);
      alert(t("bottomBar.chatCreateFailed"));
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
  max-width: 480px;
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
