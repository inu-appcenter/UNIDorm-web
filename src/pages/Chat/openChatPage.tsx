import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { isAxiosError } from "axios";
import {
  joinOpenChatRoom,
} from "@/apis/openchat";
import {
  patchRoommateChatRead,
  getRoommateChatUnreadCount,
} from "@/apis/chat";
import {
  useAllRoommateChatUnreadCount,
  useOpenChatRoomsInfinite,
} from "@/queries/chat";
import { patchNotificationsRead } from "@/apis/notification";
import OpenChatRoomCard from "@/components/chat/OpenChatRoomCard";
import ChatAvatar from "@/components/chat/ChatAvatar";
import OpenChatTab from "@/components/chat/OpenChatTab";
import OpenChatEmptyState from "@/components/chat/OpenChatEmptyState";
import OpenChatJoinModal from "@/components/modal/OpenChatJoinModal";
import RecruitmentClosedModal from "@/components/modal/RecruitmentClosedModal";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { dialog } from "@/utils/dialog";
import { OpenChatRoom, OpenChatTab as OpenChatTabType } from "@/types/openchat";
import { RoommateChatRoom } from "@/types/chats";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "@/stores/useUserStore";
import { useChatListStore } from "@/stores/useChatListStore";
import { Search, Plus, MapPin, User } from "lucide-react";
import { formatChatMessagePreview } from "@/utils/chatMessagePreview";

import { isOpenChatRoomClosed } from "@/utils/openChat";
import { mixpanelTrack } from "@/utils/mixpanel";
import { colors } from "@/styles/tokens";
import {
  CONTAINER_MAX_WIDTH,
  FAB_BOTTOM_DESKTOP,
  PAGE_GUTTER,
  PC_MEDIA,
  TABLET_MEDIA,
  getDesktopFabRight,
} from "@/styles/unidormResponsive";

const formatTime = (isoString: string) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);

  if (diffMins < 1) return i18n.t("chat:common.justNow");
  if (diffMins < 60) return i18n.t("chat:common.minutesAgo", { count: diffMins });
  if (diffHours < 24) return i18n.t("chat:common.hoursAgo", { count: diffHours });
  return date.toLocaleDateString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
  });
};

function RoommateChatCard({
  room,
  hasUnreadTotal,
  onClick,
}: {
  room: RoommateChatRoom;
  hasUnreadTotal?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("chat");
  const [unreadCount, setUnreadCount] = useState(room.unreadCount ?? 0);

  useEffect(() => {
    setUnreadCount(room.unreadCount ?? 0);
    if (!hasUnreadTotal) {
      setUnreadCount(0);
      return;
    }
    getRoommateChatUnreadCount(room.chatRoomId)
      .then((res) => setUnreadCount(res.data))
      .catch((err) =>
        console.error("룸메이트 안 읽은 메시지 수 조회 실패", err),
      );
  }, [hasUnreadTotal, room.chatRoomId, room.unreadCount]);

  const isMyRoommate = Boolean(
    room.roommate ||
      room.isMyRoommate ||
      room.myRoommate ||
      room.matched ||
      room.isRoommate,
  );

  return (
    <RoommateCard type="button" onClick={onClick}>
      <CardLeft>
        {isMyRoommate && (
          <RoommateBadge>
            <MapPin size={12} color="#1677ff" style={{ marginRight: 4 }} />
            {t("openChat.myRoommateBadge")}
          </RoommateBadge>
        )}
        <MainRow>
          <ChatAvatar imageUrl={room.partnerProfileImageUrl} />
          <TextCol>
            <RoomName>
              {room.partnerName || room.opponentNickname || t("common.anonymous")}
            </RoomName>
            <LastMessage data-mp-mask="true">
              {formatChatMessagePreview(
                room.lastMessage,
                t("common.noMessages"),
              )}
            </LastMessage>
          </TextCol>
        </MainRow>
        <MetaArea>
          <MetaItem>
            <User size={14} />
            <span>2</span>
          </MetaItem>
          <Divider />
          <MetaItem>
            <span>{t("openChat.roommateChatLabel")}</span>
          </MetaItem>
        </MetaArea>
      </CardLeft>
      <CardRight>
        {unreadCount > 0 && (
          <UnreadBadge>{unreadCount > 99 ? "99+" : unreadCount}</UnreadBadge>
        )}
        <TimeText>
          {room.lastMessageTime ? formatTime(room.lastMessageTime) : ""}
        </TimeText>
      </CardRight>
    </RoommateCard>
  );
}

const VALID_TABS: OpenChatTabType[] = ["MY", "DORMITORY", "ALL"];

type MyChatRoomFilter = "ALL" | "OPEN_CHAT" | "ROOMMATE";

const MY_CHAT_ROOM_FILTERS: {
  value: MyChatRoomFilter;
  labelKey: string;
}[] = [
  { value: "ALL", labelKey: "openChatExtra.filterAll" },
  { value: "OPEN_CHAT", labelKey: "tabs.open" },
  { value: "ROOMMATE", labelKey: "openChatExtra.filterRoommate" },
];

export default function OpenChatPage() {
  const { t } = useTranslation("chat");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo?.accessToken);

  const tabParam = searchParams.get("tab") as OpenChatTabType | null;
  const selectedTab: OpenChatTabType =
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : "MY";

  const filterParam = searchParams.get("filter") as MyChatRoomFilter | null;
  const myChatRoomFilter: MyChatRoomFilter =
    filterParam && ["ALL", "OPEN_CHAT", "ROOMMATE"].includes(filterParam)
      ? filterParam
      : "ALL";

  const {
    markOpenChatRoomAsRead,
    markRoommateChatRoomAsRead,
  } = useChatListStore();

  const [selectedRoom, setSelectedRoom] = useState<OpenChatRoom | null>(null);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isRecruitmentClosedModalOpen, setIsRecruitmentClosedModalOpen] =
    useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const observerTargetRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleTabChange = useCallback(
    (tab: OpenChatTabType) => {
      mixpanelTrack.chatTabChanged(tab);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set("tab", tab);
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleFilterChange = useCallback(
    (filter: MyChatRoomFilter) => {
      mixpanelTrack.chatMyFilterChanged(filter);
      const nextParams = new URLSearchParams(searchParams);
      if (filter === "ALL") {
        nextParams.delete("filter");
      } else {
        nextParams.set("filter", filter);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const {
    data: chatPageData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useOpenChatRoomsInfinite(
    selectedTab,
    searchQuery || undefined,
    selectedTab === "MY" ? undefined : "createdAt,desc",
    {
      enabled: isLoggedIn,
      refetchInterval: selectedTab === "MY" ? 10_000 : false,
    },
  );

  const rooms: OpenChatRoom[] = useMemo(() => {
    return chatPageData?.pages.flatMap((page) => page.content) || [];
  }, [chatPageData]);

  const { data: roommateUnreadTotal = 0 } = useAllRoommateChatUnreadCount({
    enabled: isLoggedIn,
  });
  const myOpenChatUnreadTotal = chatPageData?.pages[0]?.totalUnreadCount ?? 0;

  useEffect(() => {
    const target = observerTargetRef.current;
    if (!target || !hasNextPage || isLoading || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingNextPage && hasNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "200px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, isLoading]);

  const handleRoommateClick = async (room: RoommateChatRoom) => {
    try {
      await patchRoommateChatRead(room.chatRoomId);
    } catch (err) {
      console.error("채팅 읽음 처리 실패", err);
    }

    void patchNotificationsRead("CHAT", String(room.chatRoomId)).catch(() => {});

    markRoommateChatRoomAsRead(room.chatRoomId);

    const isMyRoommate = Boolean(
      room.roommate ||
        room.isMyRoommate ||
        room.myRoommate ||
        room.matched ||
        room.isRoommate,
    );

    const opponentBoardTitle = room.opponentBoardTitle?.trim();

    navigate(`/chat/roommate/${room.chatRoomId}`, {
      state: {
        partnerName: room.partnerName,
        partnerProfileImageUrl: room.partnerProfileImageUrl,
        roommateBoardTitle: opponentBoardTitle || t("roomExtra.deletedPostTitle"),
        roommateBoardOwner: "opponent",
        isMyRoommate,
        isBlockedByPartner: room.isBlockedByPartner,
      },
    });
  };

  const handleClickRoom = (room: OpenChatRoom) => {
    if (room.joined) {
      void patchNotificationsRead("CHAT", String(room.roomId)).catch(() => {});

      markOpenChatRoomAsRead(room.roomId);

      const chatRoute = room.roomType === "PERSONAL" ? "personal" : "open";
      navigate(`/chat/${chatRoute}/${room.roomId}`, {
        state: {
          partnerName: room.roomType === "PERSONAL" ? room.name : undefined,
          roomName: room.name,
          roomDescription: room.description,
          room: { ...room, unreadCount: 0 },
        },
      });
      return;
    }

    const isClosed = isOpenChatRoomClosed(room);

    if (isClosed) {
      mixpanelTrack.chatRecruitmentClosedModalShown(room.roomId);
      setIsRecruitmentClosedModalOpen(true);
      return;
    }

    setSelectedRoom(room);
    setIsJoinModalOpen(true);
  };

  const joinSelectedRoom = async (): Promise<boolean> => {
    if (!selectedRoom || isJoining) return false;

    try {
      setIsJoining(true);
      const roomToJoin = selectedRoom;
      const response = await joinOpenChatRoom(roomToJoin.roomId);
      mixpanelTrack.chatRoomJoined({ roomId: roomToJoin.roomId, success: true });
      const targetRoomId = response.data?.roomId ?? roomToJoin.roomId;
      const targetRoomName = response.data?.name ?? roomToJoin.name;
      const joinedRoom: OpenChatRoom = {
        ...roomToJoin,
        ...response.data,
        roomId: targetRoomId,
        name: targetRoomName,
        joined: true,
      };

      setIsJoinModalOpen(false);
      setSelectedRoom(null);
      setIsJoining(false);

      navigate(`/chat/open/${targetRoomId}`, {
        state: {
          roomName: targetRoomName,
          roomDescription: joinedRoom.description,
          room: joinedRoom,
        },
      });
      return true;
    } catch (error) {
      console.error("오픈채팅방 참여 실패", error);
      mixpanelTrack.chatRoomJoined({
        roomId: selectedRoom.roomId,
        success: false,
        httpStatus: isAxiosError(error) ? error.response?.status : undefined,
      });
      if (isAxiosError(error)) {
        const status = error.response?.status;
        if (status === 400) {
          void dialog.alert(t("openChat.cannotJoin"));
        } else if (status === 401) {
          await dialog.alert(t("openChat.loginRequired"));
          navigate("/login");
        } else if (status === 404) {
          void dialog.alert(t("openChat.notFound"));
        } else if (status === 409) {
          void dialog.alert(t("openChat.full"));
        } else {
          void dialog.alert(t("openChat.joinFailed"));
        }
      } else {
        void dialog.alert(t("openChat.unknownError"));
      }
      return false;
    } finally {
      setIsJoining(false);
    }
  };

  const handleJoinRoom = () => joinSelectedRoom();

  const handleCloseModal = () => {
    if (isJoining) return;
    setIsJoinModalOpen(false);
    setSelectedRoom(null);
  };

  const totalUnreadCount = roommateUnreadTotal + myOpenChatUnreadTotal;
  const normalizedSearchQuery = searchQuery.trim().toLocaleLowerCase("ko-KR");
  const includesSearchQuery = (value: unknown) =>
    String(value ?? "")
      .toLocaleLowerCase("ko-KR")
      .includes(normalizedSearchQuery);

  const filteredRooms = rooms.filter(
    (room) =>
      includesSearchQuery(room.name) ||
      includesSearchQuery(room.description) ||
      includesSearchQuery(formatChatMessagePreview(room.lastMessage)),
  );

  // 내 채팅 탭: 서버가 정렬한 순서를 그대로 유지하며 카테고리 필터만 적용
  const displayMyRooms = filteredRooms.filter((room) => {
    if (myChatRoomFilter === "OPEN_CHAT") return room.chatCategory === "OPEN_CHAT";
    if (myChatRoomFilter === "ROOMMATE") return room.chatCategory === "ROOMMATE";
    return true;
  });

  // 공개 탭: 서버가 정렬한 순서 그대로 유지
  const displayPublicRooms = filteredRooms;

  useSetHeader({
    title: t("title"),
    showAlarm: false,
    menuItems: [
      {
        label: t("blockList.title"),
        onClick: () => navigate("/chat/blocked"),
      },
    ],
    headerRightElement: !isLoggedIn ? (
      <HeaderSearchButton
        type="button"
        aria-label={t("openChat.searchAria")}
        onClick={() => searchInputRef.current?.focus()}
      >
        <Search size={28} />
      </HeaderSearchButton>
    ) : null,
    secondHeader: (
      <OpenChatTab
        selectedTab={selectedTab}
        onChangeTab={handleTabChange}
        unreadCount={totalUnreadCount}
      />
    ),
  });

  return (
    <PageContainer>
      <Content>
        <SearchBox>
          <SearchInput
            ref={searchInputRef}
            type="text"
            placeholder={t("openChat.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Search size={20} color="#1677ff" />
        </SearchBox>

        {isLoggedIn && selectedTab === "MY" && (
          <MyChatFilterList aria-label={t("openChatExtra.filterTypeAria")}>
            {MY_CHAT_ROOM_FILTERS.map((filter) => (
              <MyChatFilterButton
                key={filter.value}
                type="button"
                aria-pressed={myChatRoomFilter === filter.value}
                $active={myChatRoomFilter === filter.value}
                onClick={() => handleFilterChange(filter.value)}
              >
                {t(filter.labelKey)}
              </MyChatFilterButton>
            ))}
          </MyChatFilterList>
        )}

        {!isLoggedIn ? (
          <LoginPromptWrapper>
            <LoginTitle>{t("openChatExtra.loginTitle")}</LoginTitle>
            <LoginDescription style={{ whiteSpace: "pre-line" }}>
              {t("openChatExtra.loginDesc")}
            </LoginDescription>
            <LoginButton type="button" onClick={() => navigate("/login")}>
              {t("openChatExtra.join")}
            </LoginButton>
          </LoginPromptWrapper>
        ) : isLoading ? (
          <LoadingSpinner message={t("openChatExtra.loadingRooms")} />
        ) : selectedTab === "MY" ? (
          displayMyRooms.length === 0 ? (
            searchQuery.trim() || myChatRoomFilter !== "ALL" ? (
              <FilteredEmptyMessage>
                {searchQuery.trim()
                  ? t("openChatExtra.noSearchResults")
                  : t("openChatExtra.noFilterResults")}
              </FilteredEmptyMessage>
            ) : (
              <OpenChatEmptyState
                tab={selectedTab}
                onClickMoveDormitory={() => handleTabChange("DORMITORY")}
              />
            )
          ) : (
            <RoomList>
              {displayMyRooms.map((room) => {
                if (room.chatCategory === "ROOMMATE") {
                  const roommateRoom: RoommateChatRoom = {
                    chatRoomId: room.roomId,
                    partnerName: room.name,
                    opponentNickname: room.name,
                    lastMessage: room.lastMessage,
                    lastMessageTime: room.lastMessageAt,
                    partnerId: 0,
                    partnerProfileImageUrl: "",
                    unreadCount: room.unreadCount,
                    isBlockedByPartner: room.isBlockedByPartner ?? false,
                    isMyRoommate: room.isMyRoommate,
                    isRoommate: room.isMyRoommate,
                  };
                  return (
                    <RoommateChatCard
                      key={`roommate-${room.roomId}`}
                      room={roommateRoom}
                      hasUnreadTotal={roommateUnreadTotal > 0}
                      onClick={() => handleRoommateClick(roommateRoom)}
                    />
                  );
                } else {
                  return (
                    <OpenChatRoomCard
                      key={`open-${room.roomId}`}
                      room={room}
                      tab={selectedTab}
                      onClick={() => handleClickRoom(room)}
                    />
                  );
                }
              })}
              <div ref={observerTargetRef} style={{ height: "1px" }} />
              {isFetchingNextPage && (
                <MoreLoadingWrapper>
                  <LoadingSpinner message={t("openChatExtra.loadingNext")} />
                </MoreLoadingWrapper>
              )}
            </RoomList>
          )
        ) : displayPublicRooms.length === 0 ? (
          <OpenChatEmptyState
            tab={selectedTab}
            onClickMoveDormitory={() => handleTabChange("DORMITORY")}
          />
        ) : (
          <RoomList>
            {displayPublicRooms.map((room) => (
              <OpenChatRoomCard
                key={room.roomId}
                room={room}
                tab={selectedTab}
                onClick={() => handleClickRoom(room)}
              />
            ))}
            <div ref={observerTargetRef} style={{ height: "1px" }} />
            {isFetchingNextPage && (
              <MoreLoadingWrapper>
                <LoadingSpinner message={t("openChatExtra.loadingNext")} />
              </MoreLoadingWrapper>
            )}
          </RoomList>
        )}
      </Content>

      {isLoggedIn && (
        <CreateButton
          type="button"
          onClick={() => {
            mixpanelTrack.chatRoomCreateClicked();
            navigate("/chat/open/create");
          }}
        >
          <Plus size={20} color="white" />
          <ButtonText>{t("openChatExtra.createFab")}</ButtonText>
        </CreateButton>
      )}

      <OpenChatJoinModal
        isOpen={isJoinModalOpen}
        room={selectedRoom}
        onClose={handleCloseModal}
        onJoin={handleJoinRoom}
        isJoining={isJoining}
      />

      <RecruitmentClosedModal
        open={isRecruitmentClosedModalOpen}
        onClose={() => setIsRecruitmentClosedModalOpen(false)}
      />
    </PageContainer>
  );
}

const PageContainer = styled.div`
  position: relative;
  width: 100%;
  flex: 1;
  color: #222222;
`;

const Content = styled.div`
  padding: 40px 20px 100px;
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.reading};
  margin: 0 auto;
  box-sizing: border-box;

  @media ${TABLET_MEDIA} {
    padding: 48px ${PAGE_GUTTER.tablet} 100px;
  }

  @media ${PC_MEDIA} {
    padding: 48px ${PAGE_GUTTER.desktop} 96px;
  }
`;

const SearchBox = styled.div`
  width: 100%;
  height: 40px;
  margin: 16px 0;
  border: 1px solid #dfdfdf;
  border-radius: 8px;
  padding: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #ffffff;
  box-sizing: border-box;
`;

const SearchInput = styled.input`
  flex: 1;
  border: none;
  outline: none;
  font-size: 14px;
  font-weight: 400;
  color: #3d3d3d;
  background-color: transparent;
  padding: 0;

  &::placeholder {
    color: #8b8b8b;
  }
`;

const HeaderSearchButton = styled.button`
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #242424;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
`;

const MyChatFilterList = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  //margin: 0 0 16px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const MyChatFilterButton = styled.button<{ $active: boolean }>`
  flex-shrink: 0;
  padding: 0;
  border: none;
  border-radius: 24px;
  background: transparent;
  color: ${({ $active }) => ($active ? "#1677ff" : "#8b8b8b")};
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  cursor: pointer;
`;

const FilteredEmptyMessage = styled.p`
  margin: 64px 0 0;
  color: #8b8b8b;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  text-align: center;
`;

const RoomList = styled.div`
  display: flex;
  flex-direction: column;

  @media ${TABLET_MEDIA} {
    margin-top: 8px;
    border: 1px solid ${colors.gray.gray100};
    border-radius: 16px;
    padding: 0 16px;
  }
`;

const CreateButton = styled.button`
  position: fixed;
  right: max(16px, var(--safe-area-right, 0px));
  bottom: calc(88px + var(--safe-area-bottom, 0px));
  z-index: 100;
  width: 62px;
  height: 62px;
  border: none;
  border-radius: 50%;
  background-color: #ffc53d;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
  padding: 8px;
  box-sizing: border-box;

  @media ${PC_MEDIA} {
    bottom: ${FAB_BOTTOM_DESKTOP};
    right: ${getDesktopFabRight(CONTAINER_MAX_WIDTH.reading)};
  }
`;

const ButtonText = styled.span`
  font-size: 11px;
  font-weight: 500;
  color: #ffffff;
  white-space: nowrap;
`;

const LoginPromptWrapper = styled.div`
  width: 100%;
  min-height: 304px;
  margin: 28px auto 0;
  padding: 44px 20px 38px;
  border: none;
  border-radius: 20px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
`;

const LoginTitle = styled.h3`
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.5;
  text-align: center;
  color: #1f2430;
  word-break: keep-all;
`;

const LoginDescription = styled.p`
  margin: 20px 0 40px;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.5;
  color: #8b8b8b;
  text-align: center;
  word-break: keep-all;
`;

const LoginButton = styled.button`
  width: min(230px, 100%);
  height: 60px;
  border: none;
  border-radius: 999px;
  background: #1677ff;
  color: #ffffff;
  font-size: 18px;
  font-weight: 400;
  cursor: pointer;
`;

const RoommateCard = styled.button`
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
  transition: background-color 0.2s ease;
`;

const CardLeft = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex: 1;
  min-width: 0;
`;

const MainRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
`;

const TextCol = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
`;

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

const RoommateBadge = styled.div`
  display: flex;
  align-items: center;
  font-size: 12px;
  font-weight: 500;
  color: #1677ff;
  margin-bottom: 8px;
`;

const CardRight = styled.div`
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  margin-left: 12px;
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
  width: 100%;
`;

const LastMessage = styled.p`
  margin: 4px 0 0;
  font-size: 14px;
  font-weight: 400;
  color: #8b8b8b;
  line-height: 1.5;
  word-break: keep-all;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  width: 100%;
`;

const TimeText = styled.span`
  font-size: 12px;
  color: #8b8b8b;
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

const MoreLoadingWrapper = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px 0;
  width: 100%;
`;
