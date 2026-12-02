import { useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { RoommateChatRoom } from "@/types/chats";
import { patchRoommateChatRead } from "@/apis/chat";
import ChatListItem from "../../components/chat/ChatListItem.tsx";
import useUserStore from "../../stores/useUserStore.ts";
import BottomBar from "../../components/common/BottomBar/BottomBar.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import {
  useGroupOrderChatRooms,
  useRoommateChatRooms,
} from "@/queries/chat";
import { motion, AnimatePresence } from "framer-motion";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { formatChatMessagePreview } from "@/utils/chatMessagePreview";

export default function ChatListPage() {
  const { t } = useTranslation(["chat", "common"]);
  const navigate = useNavigate();
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo?.accessToken ?? "");

  const [selectedTab] = useState("룸메이트");

  const {
    data: groupOrderChatRooms = [],
    isLoading: isGroupLoading,
  } = useGroupOrderChatRooms({
    enabled: isLoggedIn && selectedTab === "공동구매",
  });

  const {
    data: roommateChatRooms = [],
    isLoading: isRoommateLoading,
  } = useRoommateChatRooms({
    enabled: isLoggedIn && selectedTab === "룸메이트",
  });

  const isLoading = selectedTab === "공동구매" ? isGroupLoading : isRoommateLoading;

  const handleChatClick = async (room: RoommateChatRoom) => {
    if (selectedTab === "룸메이트") {
      try {
        // 채팅방 진입 시 읽음 처리 API 호출
        await patchRoommateChatRead(room.chatRoomId);
      } catch (err) {
        console.error("채팅 읽음 처리 실패", err);
        // 에러가 나더라도 채팅방 입장은 가능하게 할지 여부에 따라 처리
      }

      const opponentBoardTitle = room.opponentBoardTitle?.trim();
      const myBoardTitle = room.myBoardTitle?.trim();

      navigate(`/chat/roommate/${room.chatRoomId}`, {
        state: {
          partnerName: room.partnerName,
          partnerProfileImageUrl: room.partnerProfileImageUrl,
          roommateBoardTitle: opponentBoardTitle || myBoardTitle,
          roommateBoardOwner: opponentBoardTitle
            ? "opponent"
            : myBoardTitle
              ? "me"
              : undefined,
          isBlockedByPartner: room.isBlockedByPartner,
        },
      });
    }
  };

  useSetHeader({
    title: t("chat:title"),
    showAlarm: true,
  });

  const fadeInUp = {
    initial: { opacity: 0, y: 15 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.3 },
  };

  return (
    <ChatListPageWrapper
      as={motion.div}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <ContentWrapper>
        {isLoading ? (
          <LoadingSpinner message={t("common:states.loading")} />
        ) : (
          <AnimatePresence>
            {selectedTab === "공동구매" ? (
              groupOrderChatRooms.length > 0 ? (
                groupOrderChatRooms.map((room, index) => (
                  <motion.div
                    key={room.chatRoomId}
                    variants={fadeInUp}
                    initial="initial"
                    animate="animate"
                    transition={{ delay: index * 0.03 }}
                  >
                    <ChatListItem
                      chatRoomId={room.chatRoomId}
                      selectedTab={selectedTab}
                      onClick={() =>
                        navigate(`/chat/groupPurchase/${room.chatRoomId}`)
                      }
                      title={room.chatRoomTitle}
                      message={room.recentChatContent}
                      time={room.recentChatTime}
                      currentPeople={room.currentPeople}
                      maxPeople={room.maxPeople}
                      deadline={room.deadline}
                    />
                  </motion.div>
                ))
              ) : (
                <EmptyMessage
                  as={motion.div}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  {isLoggedIn ? (
                    <>
                      {t("chatList.emptyGroup")} <br />
                      <br /> {t("chatList.emptyGroupAction")}
                    </>
                  ) : (
                    <>
                      {t("chatList.loginRequiredGroup")}
                      <br />
                      <br />
                      <span className="login">{t("chatList.goToLogin")}</span>
                    </>
                  )}
                </EmptyMessage>
              )
            ) : roommateChatRooms.length > 0 ? (
              roommateChatRooms.map((room, index) => (
                <motion.div
                  key={room.chatRoomId}
                  variants={fadeInUp}
                  initial="initial"
                  animate="animate"
                  transition={{ delay: index * 0.03 }}
                >
                  <ChatListItem
                    chatRoomId={room.chatRoomId}
                    selectedTab={selectedTab}
                    onClick={() => handleChatClick(room)}
                    title={room.partnerName}
                    message={formatChatMessagePreview(room.lastMessage)}
                    time={room.lastMessageTime}
                    partnerProfileImageUrl={room.partnerProfileImageUrl}
                    isRoommate={room.isRoommate}
                    boardTitle={room.opponentBoardTitle || room.myBoardTitle}
                  />
                </motion.div>
              ))
            ) : (
              <EmptyMessage
                as={motion.div}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {isLoggedIn ? (
                  <>
                    {t("chatList.emptyRoommate")}
                    <br />
                    <br />
                    {t("chatList.emptyRoommateAction")}
                  </>
                ) : (
                  <>
                    {t("chatList.loginRequiredRoommate")}
                    <br />
                    <br />
                    <span
                      className="login"
                      onClick={() => {
                        navigate("/login");
                      }}
                    >
                      {t("chatList.goToLogin")}
                    </span>
                  </>
                )}
              </EmptyMessage>
            )}
          </AnimatePresence>
        )}
      </ContentWrapper>
      <BottomBar />
    </ChatListPageWrapper>
  );
}

const ChatListPageWrapper = styled.div`
  padding: 16px 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  width: 100%;
  flex: 1;
  overflow-y: auto;

  @media (min-width: 1024px) {
    max-width: 1200px;
    margin: 0 auto;
  }
`;

const ContentWrapper = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  box-sizing: border-box;
`;

const EmptyMessage = styled.div`
  padding: 24px;
  text-align: center;
  color: #777;
  font-size: 15px;
  line-height: 1.6;

  .login {
    color: #0070f3;
    cursor: pointer;
    text-decoration: underline;
  }
`;
