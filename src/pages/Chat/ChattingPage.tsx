import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import React from "react";
import { useTranslation } from "react-i18next";
import ChatInfo from "../../components/chat/ChatInfo.tsx";
import ChatItemOtherPerson from "../../components/chat/ChatItemOtherPerson.tsx";
import ChatItemMy from "../../components/chat/ChatItemMy.tsx";
import ChatItemBot from "@/components/chat/ChatItemBot";
import { useRoommateChat } from "./useRoommateChat.ts";
import { useOpenChat } from "./useOpenChat";
import useUserStore from "../../stores/useUserStore.ts";
import {
  getRoommateChatHistory,
  getRoommateChatRoom,
  patchRoommateChatRead,
  deleteRoommateChatMessage,
} from "@/apis/chat";
import { patchNotificationsRead } from "@/apis/notification";
import { appBridge } from "@/utils/appBridgeAdapter";
import {
  getOpenChatMessages,
  getOpenChatRooms,
  joinOpenChatRoom,
  createPersonalOpenChatRoom,
  transferOpenChatHost,
  deleteOpenChatMessage,
  updateOpenChatMessage,
  updateOpenChatRecruitmentStatus,
  getOpenChatParticipants,
  kickOpenChatParticipant,
  sendOpenChatImages,
} from "@/apis/openchat";
import { OpenChatReportReason, reportOpenChatMessage } from "@/apis/report";
import {
  OpenChatMessage,
  OpenChatParticipant,
  OpenChatRoom,
  ReplySourceDto,
} from "@/types/openchat";
import PhotoAttachmentBottomSheet from "@/components/chat/PhotoAttachmentBottomSheet";
import { dialog } from "@/utils/dialog";
import ChatReplyPreviewBar, {
  ReplyTargetInfo,
} from "@/components/chat/ChatReplyPreviewBar";
import ChatEditPreviewBar from "@/components/chat/ChatEditPreviewBar";
import { useChatListStore } from "@/stores/useChatListStore";

import { useLongPress } from "@/hooks/useLongPress";
import ChatMessageActionSheet from "@/components/chat/ChatMessageActionSheet";
import ChatMessageMenuModal from "@/components/chat/ChatMessageMenuModal";
import MessageDeleteConfirmModal from "@/components/chat/MessageDeleteConfirmModal";
import RecruitmentClosedModal from "@/components/modal/RecruitmentClosedModal";
import RecruitmentReopenModal from "@/components/modal/RecruitmentReopenModal";
import ChatMemberActionSheet from "@/components/chat/ChatMemberActionSheet";
import ImageViewerModal from "@/components/chat/ImageViewerModal";
import TooltipMessage from "@/components/common/TooltipMessage";
import { useSetHeader } from "@/hooks/useSetHeader";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import {
  Plus,
  ChevronDown,
  Info,
  ArrowRight,
  CheckCircle2,
  XCircle,
  X,
} from "lucide-react";
import * as S from "./ChattingPage.styles";
import ChatBuliLogo from "@/assets/ai-chat/챗불이로고.svg";
import { streamUnidormChat } from "@/apis/unidormChat";
import {
  getStudentIdDisclosureStatus,
  requestStudentIdDisclosure,
  cancelStudentIdDisclosure,
  rejectStudentIdDisclosure,
  acceptStudentIdDisclosure,
} from "@/apis/studentIdDisclosure";
import { getMyRoommateInfo } from "@/apis/roommate";
import type { StudentIdDisclosureStatus } from "@/apis/studentIdDisclosure";
import { isAxiosError } from "axios";
import { blockUser, getBlockedUsers } from "@/apis/block";
import { getMobilePlatform } from "@/utils/getMobilePlatform";
import { mixpanelTrack } from "@/utils/mixpanel";

type MessageType = {
  id: number;
  sender: "me" | "other";
  content: string;
  time: string; // 화면 표시용 시간 (예: 오후 2:30)
  createdAt: string; // 날짜 비교용 원본 날짜 문자열 (ISO 등)
  userImageUrl?: string | null; // 프로필 이미지 URL NULL 구분
  nickname?: string;
  isSystem?: boolean; // 시스템 메시지 플래그 추가
  isBot?: boolean;
  isBotQuestion?: boolean;
  senderId?: number | null;
  type?: OpenChatMessage["type"] | string;
  imageUrls?: string[];
  disclosureRequestId?: number | null;
  linkedRoomId?: number | null;
  linkedRoomName?: string | null;
  linkedRoomDescription?: string | null;
  linkedRoomMaxParticipants?: number | null;
  linkedRoomRecruitmentStatus?: "OPEN" | "CLOSED";
  linkedRoomRecruitmentClosed?: boolean;
  unreadCount?: number;
  isRead?: boolean;
  isDeleted?: boolean;
  isEdited?: boolean;
  replySource?: ReplySourceDto | null;
};

interface LegacyRoommateShareMessage {
  type: "REQUEST" | "CANCEL" | "DECLINE" | "ACCEPT" | null;
  requestId: number | null;
  requesterStudentNumber?: string;
  acceptorStudentNumber?: string;
}

type RoommateBoardOwner = "opponent" | "me";

interface RoommateBoardLink {
  title: string;
  owner: RoommateBoardOwner;
  boardId?: number;
}

interface StudentIdRequestPayload {
  requestId: number;
  requesterId?: number;
  requesterNickname?: string;
}

const parseStudentIdRequestPayload = (
  content?: string | null,
): StudentIdRequestPayload | null => {
  if (!content?.trim().startsWith("{")) return null;

  try {
    const payload = JSON.parse(content) as Record<string, unknown>;
    const requestId = Number(payload.requestId ?? payload.disclosureRequestId);
    const requesterId = Number(payload.requesterId);
    const requesterNickname =
      typeof payload.requesterNickname === "string"
        ? payload.requesterNickname.trim()
        : "";

    if (
      !Number.isFinite(requestId) ||
      requestId <= 0 ||
      (!Number.isFinite(requesterId) && !requesterNickname)
    ) {
      return null;
    }

    return {
      requestId,
      requesterId: Number.isFinite(requesterId) ? requesterId : undefined,
      requesterNickname: requesterNickname || undefined,
    };
  } catch {
    return null;
  }
};

const isOpenChatLeaveMessage = (content?: string | null) => {
  if (!content) return false;
  const trimmed = content.trim();
  return (
    trimmed.includes("님이 퇴장했습니다") ||
    trimmed.includes("님이 퇴장하셨습니다") ||
    trimmed.includes("님이 나갔습니다") ||
    trimmed.includes("님이 채팅방을 나갔습니다") ||
    trimmed.includes("님이 채팅방을 퇴장했습니다")
  );
};

const dedupeStudentIdDisclosureMessages = (messages: MessageType[]) => {
  const seenRequestIds = new Set<number>();

  return messages.filter((message) => {
    if (message.type === "STUDENT_ID_REQUEST" && message.disclosureRequestId) {
      if (seenRequestIds.has(message.disclosureRequestId)) return false;
      seenRequestIds.add(message.disclosureRequestId);
    }

    return true;
  });
};

const dedupeDerivedRoomCards = (messages: MessageType[]): MessageType[] => {
  const seenDerivedRooms = new Map<number, number>();
  const result: MessageType[] = [];

  for (const m of messages) {
    const rawId = m.linkedRoomId;
    if (
      (m.type === "ROOM_LINK" ||
        m.type === "REOPEN_CARD" ||
        rawId != null) &&
      rawId != null
    ) {
      const numId = Number(rawId);
      const existingIdx = seenDerivedRooms.get(numId);
      if (existingIdx !== undefined) {
        const prevCard = result[existingIdx];
        const isReopen = m.type === "REOPEN_CARD";

        if (isReopen) {
          // 재모집: 이전 위치의 카드를 제거하고 최신 위치(현재)에 재모집 카드를 배치
          result.splice(existingIdx, 1);

          seenDerivedRooms.forEach((idx, rId) => {
            if (idx > existingIdx) {
              seenDerivedRooms.set(rId, idx - 1);
            }
          });

          const isClosed =
            m.linkedRoomRecruitmentStatus === "CLOSED" ||
            m.linkedRoomRecruitmentClosed === true;

          const mergedCard: MessageType = {
            ...m,
            linkedRoomId: numId,
            type: "REOPEN_CARD",
            linkedRoomRecruitmentStatus: isClosed ? "CLOSED" : "OPEN",
            linkedRoomRecruitmentClosed: isClosed,
            linkedRoomName: m.linkedRoomName || prevCard.linkedRoomName,
            linkedRoomDescription:
              m.linkedRoomDescription || prevCard.linkedRoomDescription,
            linkedRoomMaxParticipants:
              m.linkedRoomMaxParticipants ?? prevCard.linkedRoomMaxParticipants,
          };

          seenDerivedRooms.set(numId, result.length);
          result.push(mergedCard);
        } else {
          // 모집 마감 또는 일반 상태 갱신: 원래 위치에서 상태만 갱신 (in-place)
          const isClosed =
            m.linkedRoomRecruitmentStatus === "CLOSED" ||
            m.linkedRoomRecruitmentClosed === true ||
            (Boolean(prevCard.linkedRoomRecruitmentClosed) &&
              m.linkedRoomRecruitmentStatus !== "OPEN");
          const newStatus: "OPEN" | "CLOSED" = isClosed ? "CLOSED" : "OPEN";

          result[existingIdx] = {
            ...prevCard,
            linkedRoomId: numId,
            linkedRoomRecruitmentStatus: newStatus,
            linkedRoomRecruitmentClosed: isClosed,
            linkedRoomName: m.linkedRoomName || prevCard.linkedRoomName,
            linkedRoomDescription:
              m.linkedRoomDescription || prevCard.linkedRoomDescription,
            linkedRoomMaxParticipants:
              m.linkedRoomMaxParticipants ?? prevCard.linkedRoomMaxParticipants,
          };
        }
      } else {
        seenDerivedRooms.set(numId, result.length);
        result.push({
          ...m,
          linkedRoomId: numId,
        });
      }
    } else {
      result.push(m);
    }
  }

  return result;
};

const parseChatBuliPayload = (rawContent: string) => {
  if (typeof rawContent !== "string") {
    return {
      content: rawContent,
      isBotQuestion: false,
      isBot: false,
      nickname: undefined,
    };
  }

  // 1. 질문 감지 (오직 시스템 고유 태그 [CHATBULI_QUESTION]가 있을 때만 유효 판정)
  if (rawContent.includes("[CHATBULI_QUESTION]")) {
    const content = rawContent
      .replace(/\n?\[CHATBULI_QUESTION\]$/, "")
      .replace(/^\[CHATBULI_QUESTION\](\n|\s)?/, "")
      .replace(/^\[(챗불이에게\s*질문|챗불이\s*질문)\]\s*/, "")
      .trim();
    return {
      content,
      isBotQuestion: true,
      isBot: false,
      nickname: undefined,
    };
  }

  // 2. 답변 감지 (오직 시스템 고유 태그 [CHATBULI_ANSWER]가 있을 때만 유효 판정)
  if (rawContent.includes("[CHATBULI_ANSWER]")) {
    const content = rawContent
      .replace(/\n?\[CHATBULI_ANSWER\]$/, "")
      .replace(/^\[CHATBULI_ANSWER\](\n|\s)?/, "")
      .replace(/^\[(챗불이에게\s*답변|챗불이\s*답변)\](\n|\s)?/, "")
      .trim();
    return {
      content,
      isBotQuestion: false,
      isBot: true,
      nickname: "챗불이",
    };
  }

  return {
    content: rawContent,
    isBotQuestion: false,
    isBot: false,
    nickname: undefined,
  };
};

const mapOpenChatMessageToMessageType = (
  chat: OpenChatMessage,
  userId: number,
): MessageType => {
  const studentIdRequestPayload = parseStudentIdRequestPayload(chat.content);
  const normalizedType = studentIdRequestPayload
    ? "STUDENT_ID_REQUEST"
    : chat.type;
  const normalizedSenderId =
    studentIdRequestPayload?.requesterId ?? chat.senderId ?? null;

  const isDeleted =
    Boolean(chat.isDeleted) ||
    chat.content === "삭제된 메시지입니다." ||
    chat.eventType === "MESSAGE_DELETED";

  const rawContent = studentIdRequestPayload ? "학번 공유 요청" : chat.content;
  const { content, isBot, isBotQuestion, nickname } =
    parseChatBuliPayload(rawContent);

  return {
    id: chat.messageId,
    sender: normalizedSenderId === userId ? "me" : "other",
    content: isDeleted ? "삭제된 메시지입니다." : content,
    nickname:
      nickname ||
      chat.senderNickname ||
      studentIdRequestPayload?.requesterNickname ||
      undefined,
    userImageUrl: null,
    isSystem: normalizedType === "SYSTEM",
    isBot:
      isBot ||
      Boolean(chat.bot) ||
      Boolean(chat.isBot) ||
      normalizedType === "BOT",
    isBotQuestion,
    senderId: normalizedSenderId,
    type: normalizedType,
    isDeleted,
    isEdited: Boolean(chat.isEdited),
    replySource: chat.replySource ?? null,
    imageUrls: isDeleted ? [] : (chat.imageUrls ?? []),
    disclosureRequestId:
      chat.disclosureRequestId ??
      studentIdRequestPayload?.requestId ??
      null,
    linkedRoomId: chat.linkedRoomId,
    linkedRoomName: chat.linkedRoomName,
    linkedRoomDescription: chat.linkedRoomDescription,
    linkedRoomMaxParticipants: chat.linkedRoomMaxParticipants,
    linkedRoomRecruitmentStatus:
      chat.linkedRoomRecruitmentStatus ??
      (chat as { recruitmentStatus?: "OPEN" | "CLOSED" }).recruitmentStatus ??
      (chat as { status?: "OPEN" | "CLOSED" }).status,
    linkedRoomRecruitmentClosed:
      chat.linkedRoomRecruitmentClosed !== undefined
        ? chat.linkedRoomRecruitmentClosed
        : (chat as { recruitmentClosed?: boolean }).recruitmentClosed !== undefined
          ? (chat as { recruitmentClosed?: boolean }).recruitmentClosed
          : chat.linkedRoomRecruitmentStatus === "CLOSED" ||
            (chat as { recruitmentStatus?: string }).recruitmentStatus === "CLOSED" ||
            (chat as { status?: string }).status === "CLOSED",
    unreadCount: chat.unreadCount,
    time: new Date(chat.createdAt).toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }),
    createdAt: chat.createdAt,
  };
};

const parseLegacyRoommateShareMessage = (
  content: string,
): LegacyRoommateShareMessage => {
  if (!content || typeof content !== "string") {
    return { type: null, requestId: null };
  }

  if (content.startsWith("[STUDENT_ID_SHARE_REQUEST:")) {
    const parts = content
      .replace("[STUDENT_ID_SHARE_REQUEST:", "")
      .replace("]", "")
      .split(":");
    return {
      type: "REQUEST",
      requestId: Number(parts[0]),
      requesterStudentNumber: parts[1] || undefined,
    };
  }

  if (content.startsWith("[STUDENT_ID_SHARE_CANCEL:")) {
    const requestId = Number(
      content.replace("[STUDENT_ID_SHARE_CANCEL:", "").replace("]", ""),
    );
    return { type: "CANCEL", requestId };
  }

  if (content.startsWith("[STUDENT_ID_SHARE_DECLINE:")) {
    const requestId = Number(
      content.replace("[STUDENT_ID_SHARE_DECLINE:", "").replace("]", ""),
    );
    return { type: "DECLINE", requestId };
  }

  if (content.startsWith("[STUDENT_ID_SHARE_ACCEPT:")) {
    const parts = content
      .replace("[STUDENT_ID_SHARE_ACCEPT:", "")
      .replace("]", "")
      .split(":");
    return {
      type: "ACCEPT",
      requestId: Number(parts[0]),
      acceptorStudentNumber: parts[1] || undefined,
      requesterStudentNumber: parts[2] || undefined,
    };
  }

  return { type: null, requestId: null };
};

const ACCEPTED_DISCLOSURE_STATUSES = new Set([
  "DISCLOSED",
  "ACCEPTED",
  "APPROVED",
]);
const REJECTED_DISCLOSURE_STATUSES = new Set(["REJECTED", "DECLINED"]);
const CANCELED_DISCLOSURE_STATUSES = new Set(["NONE", "CANCELED", "CANCELLED"]);
const RECEIVED_DISCLOSURE_STATUSES = new Set(["PENDING_RECEIVED", "RECEIVED"]);

const normalizeDisclosureStatus = (status?: string | null) =>
  status?.trim().toUpperCase() ?? "";

const isReceivedDisclosureStatus = (status?: string | null) =>
  RECEIVED_DISCLOSURE_STATUSES.has(normalizeDisclosureStatus(status));

const isPendingDisclosureStatus = (status?: string | null) => {
  const normalizedStatus = normalizeDisclosureStatus(status);

  return (
    normalizedStatus.length > 0 &&
    !ACCEPTED_DISCLOSURE_STATUSES.has(normalizedStatus) &&
    !REJECTED_DISCLOSURE_STATUSES.has(normalizedStatus) &&
    !CANCELED_DISCLOSURE_STATUSES.has(normalizedStatus)
  );
};

function DerivedRoomCardItem({
  msg,
  isJoining,
  onJoin,
  onOpenMenu,
}: {
  msg: MessageType;
  isJoining: boolean;
  onJoin: () => void;
  onOpenMenu: (rect?: DOMRect) => void;
}) {
  const { t } = useTranslation("chat");
  const cardRef = useRef<HTMLButtonElement>(null);
  const isLongPressRef = useRef(false);
  const isClosed =
    msg.linkedRoomRecruitmentStatus === "CLOSED" ||
    Boolean(msg.linkedRoomRecruitmentClosed);

  const longPressHandlers = useLongPress({
    onLongPress: () => {
      isLongPressRef.current = true;
      const rect = cardRef.current?.getBoundingClientRect();
      onOpenMenu(rect);
    },
    delay: 400,
  });

  return (
    <S.RoomLinkCard
      ref={cardRef}
      type="button"
      $isClosed={isClosed}
      disabled={isJoining}
      {...longPressHandlers}
      onClick={() => {
        if (isLongPressRef.current) {
          isLongPressRef.current = false;
          return;
        }
        onJoin();
      }}
    >
      <S.RoomLinkTextArea>
        <S.RoomLinkLabel $isClosed={isClosed}>
          {msg.type === "REOPEN_CARD" ? t("roomExtra.reopenCard") : t("roomExtra.newGroupCard")}
        </S.RoomLinkLabel>
        <S.RoomLinkName>{msg.linkedRoomName || t("message.derivedRoomFallback")}</S.RoomLinkName>
        {msg.linkedRoomDescription && (
          <S.RoomLinkDescription>
            {msg.linkedRoomDescription}
          </S.RoomLinkDescription>
        )}
      </S.RoomLinkTextArea>
      {isClosed ? (
        <S.RoomLinkClosedAction>
          {isJoining ? t("roomExtra.joining") : t("openChatExtra.closed")}
        </S.RoomLinkClosedAction>
      ) : (
        <S.RoomLinkAction>
          {isJoining ? t("roomExtra.joining") : t("openChatExtra.join")}
          {!isJoining && <ArrowRight size={18} />}
        </S.RoomLinkAction>
      )}
    </S.RoomLinkCard>
  );
}

export default function ChattingPage() {
  const { t } = useTranslation("chat");
  const isLeavingRef = useRef(false);
  const viewedChatRoomRef = useRef<string | null>(null);
  const { chatType, id } = useParams();
  const [typeString, setTypeString] = useState<string>("");
  const [messageList, setMessageList] = useState<MessageType[]>([]);
  const [inputValue, setInputValue] = useState<string>("");
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [isBlockedPartner, setIsBlockedPartner] = useState(false);
  const [isBlockedByPartner, setIsBlockedByPartner] = useState(false);
  const isChatBlocked = isBlockedPartner || isBlockedByPartner;
  const blockedChatMessage = isBlockedByPartner
    ? t("roomExtra.blockedByPartner")
    : t("roomExtra.blockedPartner");
  const { tokenInfo, userInfo } = useUserStore();
  const navigate = useNavigate();

  const [showStudentIdTooltip, setShowStudentIdTooltip] = useState(() => {
    return localStorage.getItem("hasClosedStudentIdTooltip") !== "true";
  });

  const handleCloseStudentIdTooltip = () => {
    setShowStudentIdTooltip(false);
    localStorage.setItem("hasClosedStudentIdTooltip", "true");
  };

  // 학번 공유 관련 상태 및 Ref
  const opponentIdRef = useRef<number | null>(null);
  const [opponentStudentNumber, setOpponentStudentNumber] =
    useState<string>("");
  const [roommateDisclosureStatus, setRoommateDisclosureStatus] =
    useState<StudentIdDisclosureStatus | null>(null);

  const location = useLocation();
  const [partnerName, setPartnerName] = useState<string | undefined>(
    location.state?.partnerName ?? undefined,
  );
  const routeRoom = location.state?.room as OpenChatRoom | undefined;
  const routeRoomName = location.state?.roomName as string | undefined;
  const routeRoomDescription = location.state?.roomDescription as
    | string
    | undefined;
  const routeRoommateBoardTitle = location.state?.roommateBoardTitle as
    | string
    | undefined;
  const routeRoommateBoardOwner = location.state?.roommateBoardOwner as
    | RoommateBoardOwner
    | undefined;
  const routeRoommateBoardId =
    Number(location.state?.roommateBoardId) || undefined;
  const [roommateBoardLink, setRoommateBoardLink] =
    useState<RoommateBoardLink | null>(
      routeRoommateBoardTitle && routeRoommateBoardOwner
        ? {
            title: routeRoommateBoardTitle,
            owner: routeRoommateBoardOwner,
            boardId: routeRoommateBoardId,
          }
        : null,
    );
  const [openChatRoomName, setOpenChatRoomName] = useState<string | undefined>(
    routeRoomName,
  );

  useEffect(() => {
    if (routeRoomName) {
      setOpenChatRoomName(routeRoomName);
    }
  }, [routeRoomName]);

  const [currentRoomRecruitmentStatus, setCurrentRoomRecruitmentStatus] =
    useState<"OPEN" | "CLOSED">(() => {
      if (routeRoom) {
        const isClosed =
          routeRoom.recruitmentStatus === "CLOSED" ||
          routeRoom.isJoinable === false ||
          (routeRoom as { recruitmentClosed?: boolean }).recruitmentClosed === true;
        return isClosed ? "CLOSED" : "OPEN";
      }
      return "OPEN";
    });

  const [isDerivedRoom, setIsDerivedRoom] = useState<boolean>(() => {
    return (
      routeRoom?.roomType === "DERIVED" ||
      Boolean((routeRoom as { originRoomId?: unknown } | undefined)?.originRoomId) ||
      Boolean(location.state?.isDerived)
    );
  });

  useEffect(() => {
    if (routeRoom) {
      const isClosed =
        routeRoom.recruitmentStatus === "CLOSED" ||
        routeRoom.isJoinable === false ||
        (routeRoom as { recruitmentClosed?: boolean }).recruitmentClosed === true;
      setCurrentRoomRecruitmentStatus(isClosed ? "CLOSED" : "OPEN");
      if (
        routeRoom.roomType === "DERIVED" ||
        Boolean((routeRoom as { originRoomId?: unknown } | undefined)?.originRoomId)
      ) {
        setIsDerivedRoom(true);
      }
    }
  }, [routeRoom]);
  const [partnerProfileImageUrl, setPartnerProfileImageUrl] = useState<
    string | undefined
  >(location.state?.partnerProfileImageUrl ?? undefined);
  const pendingDisclosureRequestId = Number(
    location.state?.disclosureRequestId,
  );
  const openChatOpponentIdRef = useRef<number | null>(
    location.state?.partnerId ?? null,
  );
  const [openChatDisclosureStatus, setOpenChatDisclosureStatus] =
    useState<StudentIdDisclosureStatus | null>(null);
  const [openChatOpponentStudentNumber, setOpenChatOpponentStudentNumber] =
    useState("");
  const [processingDisclosureId, setProcessingDisclosureId] = useState<
    number | null
  >(null);
  const [isMyRoommateState, setIsMyRoommateState] = useState<boolean>(() => {
    const routeIsMyRoommate = location.state?.isMyRoommate;
    const room = location.state?.room;
    return Boolean(
      routeIsMyRoommate ||
        room?.isMyRoommate ||
        room?.roommate ||
        room?.myRoommate ||
        room?.matched ||
        room?.isRoommate,
    );
  });

  useEffect(() => {
    if (chatType === "roommate") {
      getMyRoommateInfo()
        .then((res) => {
          if (res.data) {
            setIsMyRoommateState(true);
          }
        })
        .catch(() => {});
    }
  }, [chatType]);

  const [joiningLinkedRoomId, setJoiningLinkedRoomId] = useState<number | null>(
    null,
  );

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<number | null>(null);
  const isInitialLoadedRef = useRef(false);
  const isInitialScrollReadyRef = useRef(false);
  const allRoommateMessagesRef = useRef<MessageType[]>([]);
  const roommateLoadedCountRef = useRef(30);
  const wasNearBottomRef = useRef(true);
  const lastMessageContentRef = useRef<string | null>(null);

  const [hasNextMessages, setHasNextMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [isFetchingOlderMessages, setIsFetchingOlderMessages] = useState(false);
  const [isInitialScrollReady, setIsInitialScrollReady] = useState(false);

  const roomId = Number(id);
  const userId = userInfo.id;
  const token = tokenInfo.accessToken;

  const [isChatBuliActive, setIsChatBuliActive] = useState(false);
  const [isSlashMenuOpen, setIsSlashMenuOpen] = useState(false);
  const slashMenuContainerRef = useRef<HTMLDivElement>(null);

  const refreshBlockedPartnerStatus = async (targetUserId?: number | null) => {
    if (!targetUserId || (chatType !== "roommate" && chatType !== "personal")) {
      setIsBlockedPartner(false);
      return;
    }

    try {
      const response = await getBlockedUsers();
      setIsBlockedPartner(
        response.data.some(
          (blockedUser) => blockedUser.blockedUserId === targetUserId,
        ),
      );
    } catch (error) {
      console.error("차단 상태 조회 실패:", error);
      setIsBlockedPartner(false);
    }
  };

  useEffect(() => {
    if (isChatBlocked) {
      setMenuOpen(false);
      setIsSlashMenuOpen(false);
      setIsChatBuliActive(false);
      setInputValue("");
    }
  }, [isChatBlocked]);

  const refreshRoomStatus = useCallback(async () => {
    if (chatType !== "open" || !roomId) return;
    try {
      const roomsResponse = await getOpenChatRooms("MY", 0, 50);
      if (roomsResponse.data?.content) {
        useChatListStore.getState().setTabRooms("MY", roomsResponse.data.content);
      }
      const currentRoom = roomsResponse.data.content.find(
        (room) => room.roomId === roomId,
      );
      if (currentRoom) {
        if (
          currentRoom.roomType === "DERIVED" ||
          Boolean((currentRoom as { originRoomId?: unknown }).originRoomId)
        ) {
          setIsDerivedRoom(true);
        }
        const isClosed =
          currentRoom.recruitmentStatus === "CLOSED" ||
          currentRoom.isJoinable === false ||
          (currentRoom as { recruitmentClosed?: boolean }).recruitmentClosed === true;
        setCurrentRoomRecruitmentStatus(isClosed ? "CLOSED" : "OPEN");
      }
    } catch {
      // ignore
    }
  }, [chatType, roomId]);

  useEffect(() => {
    window.addEventListener("focus", refreshRoomStatus);
    return () => {
      window.removeEventListener("focus", refreshRoomStatus);
    };
  }, [refreshRoomStatus]);

  const clearPendingDisclosureRouteState = () => {
    if (!pendingDisclosureRequestId) return;

    const nextState = {
      ...((location.state ?? {}) as Record<string, unknown>),
    };
    delete nextState.disclosureRequestId;
    navigate(location.pathname, { replace: true, state: nextState });
  };

  // 알림 읽음 처리 및 iOS 네이티브 브릿지 호출
  useEffect(() => {
    if (!id) return;

    const markReadAndNotifyNative = async () => {
      try {
        await patchNotificationsRead("CHAT", id);
      } catch (err) {
        console.error("채팅방 알림 읽음 처리 실패:", err);
      }

      try {
        appBridge.enterDetailView({
          type: "CHAT",
          id: id,
        });
      } catch (err) {
        console.error("enterDetailView 브릿지 호출 실패:", err);
      }
    };

    markReadAndNotifyNative();
  }, [id]);

  // 오픈채팅방 공지 확장 여부
  const [isNoticeExpanded, setIsNoticeExpanded] = useState(false);
  // 플로팅 입력바의 + 버튼 메뉴 열림 여부
  const [menuOpen, setMenuOpen] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [messageSheetOpen, setMessageSheetOpen] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<MessageType | null>(
    null,
  );
  const [messageMenuOpen, setMessageMenuOpen] = useState(false);
  const [messageMenuAnchorRect, setMessageMenuAnchorRect] = useState<{
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);
  const [recruitmentClosedModalOpen, setRecruitmentClosedModalOpen] =
    useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const selectedImageMessageIdRef = useRef<number | null>(null);
  const [reopenConfirmModalOpen, setReopenConfirmModalOpen] = useState(false);
  const [isUpdatingRecruitmentStatus, setIsUpdatingRecruitmentStatus] =
    useState(false);

  const handleToggleRecruitmentStatus = async (
    targetStatus: "OPEN" | "CLOSED",
  ) => {
    if (
      isUpdatingRecruitmentStatus ||
      targetStatus === currentRoomRecruitmentStatus
    )
      return;

    if (targetStatus === "OPEN") {
      setReopenConfirmModalOpen(true);
      return;
    }

    await executeRecruitmentStatusChange("CLOSED");
  };

  const executeRecruitmentStatusChange = async (
    targetStatus: "OPEN" | "CLOSED",
  ) => {
    const prevStatus = currentRoomRecruitmentStatus;
    setCurrentRoomRecruitmentStatus(targetStatus);
    setIsUpdatingRecruitmentStatus(true);
    try {
      await updateOpenChatRecruitmentStatus(roomId, targetStatus);
    } catch (error) {
      console.error("모집 상태 변경 실패:", error);
      setCurrentRoomRecruitmentStatus(prevStatus);
      void dialog.alert(t("members.statusChangeFailed"));
    } finally {
      setIsUpdatingRecruitmentStatus(false);
    }
  };

  const [isOpenChatHost, setIsOpenChatHost] = useState(false);
  const [participants, setParticipants] = useState<OpenChatParticipant[]>([]);
  const [selectedMember, setSelectedMember] =
    useState<OpenChatParticipant | null>(null);
  const [memberActionSheetOpen, setMemberActionSheetOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ReplyTargetInfo | null>(null);
  const [editingMessage, setEditingMessage] = useState<MessageType | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    number | null
  >(null);
  const pendingReadCountsRef = useRef<Map<number, number>>(new Map());
  const thumbnailCacheRef = useRef<Map<number, string>>(new Map());
  const isNavigatingToMessageRef = useRef(false);

  const messageThumbnailMap = useMemo(() => {
    const map = new Map<number, string>();
    thumbnailCacheRef.current.forEach((val, key) => map.set(key, val));
    messageList.forEach((m) => {
      if (m.imageUrls && m.imageUrls.length > 0) {
        map.set(m.id, m.imageUrls[0]);
      } else if (
        m.type === "IMAGE" &&
        m.content &&
        (m.content.startsWith("http") ||
          /\.(jpeg|jpg|gif|png|webp)($|\?)/i.test(m.content))
      ) {
        map.set(m.id, m.content);
      }
    });
    return map;
  }, [messageList]);

  const toMessageType = useCallback(
    (message: OpenChatMessage): MessageType => {
      const { content, isBot, isBotQuestion, nickname } =
        parseChatBuliPayload(message.content);

      const imageUrls = message.imageUrls ?? [];
      if (imageUrls.length > 0 && message.messageId) {
        thumbnailCacheRef.current.set(message.messageId, imageUrls[0]);
      }
      const replyThumbnail =
        message.replySource?.imageUrl || message.replySource?.thumbnailUrl;
      if (replyThumbnail && message.replySource?.replyToMessageId) {
        thumbnailCacheRef.current.set(
          message.replySource.replyToMessageId,
          replyThumbnail,
        );
      }

      return {
        id: message.messageId,
        sender: message.senderId === userId ? "me" : "other",
        senderId: message.senderId,
        content,
        nickname: nickname || message.senderNickname || undefined,
        isSystem: message.type === "SYSTEM",
        isBot: isBot || message.isBot || message.type === "BOT",
        isBotQuestion,
        type: message.type,
        imageUrls,
        disclosureRequestId: message.disclosureRequestId,
        linkedRoomId: message.linkedRoomId,
        linkedRoomName: message.linkedRoomName,
        linkedRoomDescription: message.linkedRoomDescription,
        linkedRoomMaxParticipants: message.linkedRoomMaxParticipants,
        unreadCount:
          typeof message.unreadCount === "number"
            ? message.unreadCount
            : (chatType === "open" || chatType === "personal") && participants.length > 1
              ? Math.max(0, participants.length - 1)
              : undefined,
        isDeleted: Boolean(message.isDeleted),
        isEdited: Boolean(message.isEdited),
        replySource: message.replySource ?? null,
        time: new Date(message.createdAt).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        createdAt: message.createdAt,
      };
    },
    [userId, chatType, participants.length],
  );

  const handleStartEdit = useCallback((message: MessageType) => {
    setReplyTarget(null);
    setEditingMessage(message);
    setInputValue(message.content);
    setMessageMenuOpen(false);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.value = message.content;
        inputRef.current.style.height = "auto";
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 96)}px`;
        inputRef.current.focus();
      }
    }, 50);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMessage(null);
    setInputValue("");
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.style.height = "auto";
    }
  }, []);

  const handleScrollToMessage = useCallback(
    async (targetMessageId: number) => {
      // 0. 이미 삭제된 메시지인지 메모리에서 확인
      const inMemoryMsg = messageList.find((m) => m.id === targetMessageId);
      if (
        inMemoryMsg &&
        (inMemoryMsg.isDeleted ||
          inMemoryMsg.content === "삭제된 메시지입니다.")
      ) {
        void dialog.alert(t("message.originalDeletedAlert"));
        return;
      }

      // 1. 이미 화면에 메시지 DOM 요소가 존재하는 경우 즉시 스크롤
      const existingEl = document.getElementById(`chat-msg-${targetMessageId}`);
      if (existingEl) {
        if (
          inMemoryMsg &&
          (inMemoryMsg.isDeleted ||
            inMemoryMsg.content === "삭제된 메시지입니다.")
        ) {
          void dialog.alert(t("message.originalDeletedAlert"));
          return;
        }
        existingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedMessageId(targetMessageId);
        setTimeout(() => {
          setHighlightedMessageId((curr) =>
            curr === targetMessageId ? null : curr,
          );
        }, 1500);
        return;
      }

      if (isNavigatingToMessageRef.current) return;

      // 2. 과거 메시지 페칭이 불가능한 경우 (더 가져올 메시지가 없거나 룸메 채팅 등)
      if (
        (chatType !== "open" && chatType !== "personal") ||
        !hasNextMessages ||
        nextCursor == null
      ) {
        void dialog.alert(t("message.originalDeletedAlert"));
        return;
      }

      isNavigatingToMessageRef.current = true;
      try {
        let currentCursor: number | null = nextCursor;
        let found = false;
        let iterations = 0;
        const MAX_ITERATIONS = 10; // 최대 300개 과거 메시지까지 자동 탐색

        while (currentCursor != null && !found && iterations < MAX_ITERATIONS) {
          iterations++;
          const response = await getOpenChatMessages(roomId, currentCursor, 30);
          const { messages: olderChats, hasNext, nextCursor: newCursor } =
            response.data;

          if (olderChats.length === 0) break;

          currentCursor = newCursor;
          setHasNextMessages(hasNext);
          setNextCursor(newCursor);

          const visibleOlderChats = olderChats.filter(
            (m) =>
              !(
                chatType === "open" &&
                (m.type === "STUDENT_ID_REQUEST" ||
                  (m.type === "SYSTEM" && isOpenChatLeaveMessage(m.content)))
              ),
          );

          setMessageList((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const newToAdd = visibleOlderChats
              .filter((m) => !existingIds.has(m.messageId))
              .map(toMessageType);
            return dedupeDerivedRoomCards([...newToAdd, ...prev]);
          });

          const matchedOlder = visibleOlderChats.find(
            (m) => m.messageId === targetMessageId,
          );
          if (matchedOlder) {
            if (
              matchedOlder.isDeleted ||
              matchedOlder.content === "삭제된 메시지입니다."
            ) {
              void dialog.alert(t("message.originalDeletedAlert"));
              return;
            }
            found = true;
            break;
          }

          if (!hasNext || newCursor == null) break;
        }

        if (found) {
          setTimeout(() => {
            const el = document.getElementById(`chat-msg-${targetMessageId}`);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              setHighlightedMessageId(targetMessageId);
              setTimeout(() => {
                setHighlightedMessageId((curr) =>
                  curr === targetMessageId ? null : curr,
                );
              }, 1500);
            }
          }, 150);
        } else {
          void dialog.alert(t("message.originalDeletedAlert"));
        }
      } catch (err) {
        console.error("과거 메시지 탐색 실패:", err);
        void dialog.alert(t("roomExtra.loadHistoryFailed"));
      } finally {
        isNavigatingToMessageRef.current = false;
      }
    },
    [chatType, hasNextMessages, messageList, nextCursor, roomId, t, toMessageType],
  );

  const handleStartReply = useCallback(
    (message: MessageType) => {
      setEditingMessage(null);
      const isImage =
        Boolean(message.imageUrls?.length) ||
        message.type === "IMAGE" ||
        /\.(jpeg|jpg|gif|png|webp)($|\?)/i.test(message.content);

      let senderName = message.nickname || t("common.anonymous");
      if (message.sender === "me") {
        senderName = userInfo.name || t("common.me");
      }

      let thumbnailUrl: string | undefined = undefined;
      if (message.imageUrls && message.imageUrls.length > 0) {
        thumbnailUrl = message.imageUrls[0];
      } else if (
        message.content &&
        (message.content.startsWith("http") ||
          /\.(jpeg|jpg|gif|png|webp)($|\?)/i.test(message.content))
      ) {
        thumbnailUrl = message.content;
      }

      if (thumbnailUrl && message.id) {
        thumbnailCacheRef.current.set(message.id, thumbnailUrl);
      }

      setReplyTarget({
        messageId: message.id,
        senderName,
        type: message.type || (isImage ? "IMAGE" : "TEXT"),
        content: message.content,
        thumbnailUrl,
        roomName: message.linkedRoomName || undefined,
        roomDescription: message.linkedRoomDescription || undefined,
      });

      setMessageMenuOpen(false);

      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    },
    [userInfo.name, t],
  );

  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
      if (
        slashMenuContainerRef.current &&
        !slashMenuContainerRef.current.contains(event.target as Node)
      ) {
        setIsSlashMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // 오픈채팅 공지 확장 시 외부 터치/드래그 시 닫기 핸들러
  useEffect(() => {
    if (!isNoticeExpanded) return;

    const collapseNotice = () => {
      setIsNoticeExpanded(false);
    };

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        noticeRef.current &&
        !noticeRef.current.contains(event.target as Node)
      ) {
        collapseNotice();
      }
    };

    const chatContainer = scrollRef.current;

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);

    if (chatContainer) {
      chatContainer.addEventListener("scroll", collapseNotice, {
        passive: true,
      });
      chatContainer.addEventListener("touchmove", collapseNotice, {
        passive: true,
      });
    }

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      if (chatContainer) {
        chatContainer.removeEventListener("scroll", collapseNotice);
        chatContainer.removeEventListener("touchmove", collapseNotice);
      }
    };
  }, [isNoticeExpanded]);

  // 방이 바뀌었을 때 초기화
  useEffect(() => {
    isInitialLoadedRef.current = false;
    isInitialScrollReadyRef.current = false;
    setIsInitialScrollReady(false);
    lastMessageIdRef.current = null;
    setHasNextMessages(false);
    setNextCursor(null);
    allRoommateMessagesRef.current = [];
    roommateLoadedCountRef.current = 30;
  }, [id, chatType]);

  // 내부 스크롤 이동
  const scrollToBottom = (smooth = false) => {
    if (scrollRef.current) {
      if (smooth) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
      wasNearBottomRef.current = true;
    }
  };

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    wasNearBottomRef.current = distanceFromBottom <= 120;
  }, []);

  // 메시지 리스트 변경 시 스크롤 위치 제어
  useEffect(() => {
    if (messageList.length === 0) return;

    const latestMessage = messageList[messageList.length - 1];
    const isNewMessageAtBottom =
      latestMessage.id !== lastMessageIdRef.current;
    const isContentChanged =
      latestMessage.content !== lastMessageContentRef.current;

    lastMessageIdRef.current = latestMessage.id;
    lastMessageContentRef.current = latestMessage.content;

    // 1. 첫 로딩 시 맨 아래로 이동하고 안착된 후에만 무한스크롤 옵저버 활성화
    if (!isInitialLoadedRef.current) {
      isInitialLoadedRef.current = true;
      wasNearBottomRef.current = true;
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
      const timer = setTimeout(() => {
        scrollToBottom();
        requestAnimationFrame(() => {
          isInitialScrollReadyRef.current = true;
          setIsInitialScrollReady(true);
        });
      }, 100);
      return () => clearTimeout(timer);
    }

    if (selectedImageUrl) return;

    const container = scrollRef.current;
    const distanceFromBottom = container
      ? container.scrollHeight - container.scrollTop - container.clientHeight
      : 9999;

    // 2. 새로운 메시지 아이템이 하단에 추가되었을 때
    if (isNewMessageAtBottom) {
      // 본인이 보낸 메시지이거나 메시지 수신 직전 스크롤이 바닥 근처였으면 아래로 스크롤
      if (
        latestMessage.sender === "me" ||
        wasNearBottomRef.current ||
        distanceFromBottom <= 150
      ) {
        scrollToBottom();
        requestAnimationFrame(() => {
          scrollToBottom();
        });
      }
      return;
    }

    // 3. 기존 최하단 메시지 내용(챗불이 스트리밍 등)이 갱신되었을 때
    if (isContentChanged) {
      // 사용자가 현재 바닥 근처(100px 이내)에 머물러 있는 경우에만 자연스럽게 바닥 유지
      // 사용자가 스크롤을 위로 올려서 보고 있는 상태라면 스크롤을 아래로 잡아끌지 않음
      if (distanceFromBottom <= 100 && container) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messageList, selectedImageUrl]);

  // 오픈채팅 / 1:1 개인 오픈채팅 과거 메시지 페칭 (서버 커서 기반)
  const fetchOlderOpenChatMessages = useCallback(async () => {
    if (
      !hasNextMessages ||
      isFetchingOlderMessages ||
      nextCursor == null ||
      (chatType !== "open" && chatType !== "personal") ||
      !isInitialScrollReadyRef.current
    ) {
      return;
    }

    const container = scrollRef.current;
    if (!container) return;

    const prevScrollHeight = container.scrollHeight;
    const prevScrollTop = container.scrollTop;

    setIsFetchingOlderMessages(true);

    try {
      const response = await getOpenChatMessages(roomId, nextCursor, 30);
      const { messages: olderChats, hasNext, nextCursor: newCursor } =
        response.data;

      setHasNextMessages(hasNext);
      setNextCursor(newCursor);

      if (olderChats.length === 0) return;

      const sortedOlderChats = [...olderChats].sort((a, b) => {
        const createdAtDifference =
          Date.parse(a.createdAt) - Date.parse(b.createdAt);

        if (Number.isFinite(createdAtDifference)) {
          return createdAtDifference || a.messageId - b.messageId;
        }

        return a.messageId - b.messageId;
      });

      const visibleChats =
        chatType === "open"
          ? sortedOlderChats
              .filter((m) => m.type !== "STUDENT_ID_REQUEST")
              .filter(
                (m) =>
                  !(
                    m.type === "SYSTEM" &&
                    isOpenChatLeaveMessage(m.content)
                  ),
              )
          : sortedOlderChats;

      const formattedOlderMessages: MessageType[] =
        dedupeDerivedRoomCards(
          dedupeStudentIdDisclosureMessages(
            visibleChats.map((chat) =>
              mapOpenChatMessageToMessageType(chat, userId),
            ),
          ),
        );

      setMessageList((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = formattedOlderMessages.filter(
          (m) => !existingIds.has(m.id),
        );
        if (uniqueOlder.length === 0) return prev;
        return dedupeDerivedRoomCards([...uniqueOlder, ...prev]);
      });

      // 스크롤 위치 복원 (사용자가 보고 있던 위치 유지)
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          const newScrollHeight = scrollRef.current.scrollHeight;
          scrollRef.current.scrollTop =
            newScrollHeight - prevScrollHeight + prevScrollTop;
        }
      });
    } catch (error) {
      console.error("이전 오픈채팅 메시지 불러오기 실패:", error);
    } finally {
      setIsFetchingOlderMessages(false);
    }
  }, [
    hasNextMessages,
    isFetchingOlderMessages,
    nextCursor,
    chatType,
    roomId,
    userId,
  ]);

  // 룸메이트 1:1 채팅 과거 메시지 페칭 (클라이언트 무한 스크롤)
  const fetchOlderRoommateMessages = useCallback(() => {
    if (
      !hasNextMessages ||
      isFetchingOlderMessages ||
      chatType !== "roommate" ||
      !isInitialScrollReadyRef.current
    ) {
      return;
    }

    const container = scrollRef.current;
    if (!container) return;

    const prevScrollHeight = container.scrollHeight;
    const prevScrollTop = container.scrollTop;

    setIsFetchingOlderMessages(true);

    const all = allRoommateMessagesRef.current;
    const currentCount = roommateLoadedCountRef.current;
    const nextCount = currentCount + 30;
    const startIndex = Math.max(0, all.length - nextCount);
    const endIndex = all.length - currentCount;
    const olderSlice = all.slice(startIndex, endIndex);

    roommateLoadedCountRef.current = nextCount;
    if (startIndex <= 0) {
      setHasNextMessages(false);
    }

    setMessageList((prev) => [...olderSlice, ...prev]);

    requestAnimationFrame(() => {
      if (scrollRef.current) {
        const newScrollHeight = scrollRef.current.scrollHeight;
        scrollRef.current.scrollTop =
          newScrollHeight - prevScrollHeight + prevScrollTop;
      }
      setIsFetchingOlderMessages(false);
    });
  }, [hasNextMessages, isFetchingOlderMessages, chatType]);

  // 통합 과거 메시지 페칭
  const fetchOlderMessages = useCallback(() => {
    if (!isInitialScrollReadyRef.current) return;
    if (chatType === "roommate") {
      fetchOlderRoommateMessages();
    } else if (chatType === "open" || chatType === "personal") {
      fetchOlderOpenChatMessages();
    }
  }, [chatType, fetchOlderRoommateMessages, fetchOlderOpenChatMessages]);

  // 상단 스크롤 감지 (IntersectionObserver)
  useEffect(() => {
    if (!isInitialScrollReady || !hasNextMessages || isFetchingOlderMessages)
      return;

    const sentinel = topSentinelRef.current;
    const container = scrollRef.current;
    if (!sentinel || !container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          isInitialScrollReadyRef.current &&
          hasNextMessages &&
          !isFetchingOlderMessages
        ) {
          fetchOlderMessages();
        }
      },
      {
        root: container,
        rootMargin: "80px 0px 0px 0px",
        threshold: 0.01,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    isInitialScrollReady,
    hasNextMessages,
    isFetchingOlderMessages,
    fetchOlderMessages,
  ]);

  // 로컬 메시지 리스트에 커스텀 메시지를 직접 추가하는 헬퍼 함수
  const appendCustomMessageLocal = (content: string) => {
    const nowObj = new Date();
    const nowTime = nowObj.toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    setMessageList((prev) => {
      // 이미 동일한 트리거 메시지가 있으면 무시 (중복 추가 방지)
      if (prev.some((m) => m.content === content)) return prev;
      return [
        ...prev,
        {
          id: Date.now(),
          sender: "me",
          content: content,
          time: nowTime,
          createdAt: nowObj.toISOString(),
        },
      ];
    });
  };

  const refreshOpenChatDisclosureStatus = async () => {
    const opponentId = openChatOpponentIdRef.current;
    if (!opponentId) return;

    try {
      const response = await getStudentIdDisclosureStatus(roomId, opponentId);
      setOpenChatDisclosureStatus(response.data);
      setOpenChatOpponentStudentNumber(response.data.targetStudentNumber ?? "");
    } catch (error) {
      console.error("오픈채팅 학번 공개 상태 조회 실패:", error);
    }
  };

  const refreshRoommateDisclosureStatus = async () => {
    const opponentId = opponentIdRef.current;
    if (!opponentId) return;

    try {
      const response = await getStudentIdDisclosureStatus(roomId, opponentId);
      setRoommateDisclosureStatus(response.data);
      setOpponentStudentNumber(response.data.targetStudentNumber ?? "");
    } catch (error) {
      console.error("룸메이트 학번 공개 상태 조회 실패:", error);
    }
  };

  const handleCancelShare = async (requestId: number) => {
    if (processingDisclosureId !== null) return;
    setProcessingDisclosureId(requestId);

    try {
      await cancelStudentIdDisclosure(requestId);
      if (chatType === "roommate") {
        setRoommateDisclosureStatus((current) => ({
          status: "NONE",
          requestId,
          targetStudentNumber: current?.targetStudentNumber ?? null,
        }));
        appendCustomMessageLocal(`[STUDENT_ID_SHARE_CANCEL:${requestId}]`);
        await refreshRoommateDisclosureStatus();
      } else {
        setOpenChatDisclosureStatus((current) => ({
          status: "NONE",
          requestId,
          targetStudentNumber: current?.targetStudentNumber ?? null,
        }));
        await refreshOpenChatDisclosureStatus();
      }
    } catch (error) {
      console.error("학번 공유 취소 실패:", error);
      void dialog.alert(t("roomExtra.studentIdCancelFailed"));
    } finally {
      setProcessingDisclosureId(null);
    }
  };

  const handleDeclineShare = async (requestId: number) => {
    if (processingDisclosureId !== null) return;
    setProcessingDisclosureId(requestId);

    try {
      await rejectStudentIdDisclosure(requestId);
      if (chatType === "roommate") {
        setRoommateDisclosureStatus({
          status: "REJECTED",
          requestId,
          targetStudentNumber: null,
        });
        appendCustomMessageLocal(`[STUDENT_ID_SHARE_DECLINE:${requestId}]`);
        await refreshRoommateDisclosureStatus();
      } else {
        setOpenChatDisclosureStatus({
          status: "REJECTED",
          requestId,
          targetStudentNumber: null,
        });
        await refreshOpenChatDisclosureStatus();
      }
    } catch (error) {
      console.error("학번 공유 거절 실패:", error);
      void dialog.alert(t("roomExtra.studentIdDeclineFailed"));
    } finally {
      setProcessingDisclosureId(null);
    }
  };

  const handleAcceptShare = async (requestId: number) => {
    if (processingDisclosureId !== null) return;
    setProcessingDisclosureId(requestId);

    try {
      const res = await acceptStudentIdDisclosure(requestId);
      const { requesterStudentNumber } = res.data;
      if (chatType === "roommate") {
        setOpponentStudentNumber(requesterStudentNumber);
        setRoommateDisclosureStatus({
          status: "DISCLOSED",
          requestId,
          targetStudentNumber: requesterStudentNumber,
        });
        appendCustomMessageLocal(
          `[STUDENT_ID_SHARE_ACCEPT:${requestId}:${userInfo.studentNumber}:${requesterStudentNumber}]`,
        );
        await refreshRoommateDisclosureStatus();
      } else {
        setOpenChatOpponentStudentNumber(requesterStudentNumber);
        setOpenChatDisclosureStatus({
          status: "DISCLOSED",
          requestId,
          targetStudentNumber: requesterStudentNumber,
        });
        await refreshOpenChatDisclosureStatus();
      }
    } catch (error) {
      console.error("학번 공유 수락 실패:", error);
      void dialog.alert(t("roomExtra.studentIdAcceptFailed"));
    } finally {
      setProcessingDisclosureId(null);
    }
  };

  const {
    connect: connectRoommate,
    disconnect: disconnectRoommate,
    sendMessage: sendRoommateMessage,
  } = useRoommateChat({
    roomId,
    userId,
    token,
    enabled: chatType === "roommate",
    onMessage: (msg) => {
      const now = new Date();

      const studentIdRequestPayload = parseStudentIdRequestPayload(msg.content);
      if (studentIdRequestPayload) {
        setRoommateDisclosureStatus({
          status:
            studentIdRequestPayload.requesterId === userId
              ? "PENDING_SENT"
              : "PENDING_RECEIVED",
          requestId: studentIdRequestPayload.requestId,
          targetStudentNumber: null,
        });
        void refreshRoommateDisclosureStatus();
        return;
      }

      // 학번 공유 관련 특수 메시지 실시간 감지
      const parsed = parseLegacyRoommateShareMessage(msg.content);
      if (msg.system) {
        void refreshRoommateDisclosureStatus();
      }
      if (parsed.type) {
        if (parsed.type === "REQUEST" && parsed.requestId) {
          setRoommateDisclosureStatus({
            status: "PENDING_RECEIVED",
            requestId: parsed.requestId,
            targetStudentNumber: null,
          });
        } else if (parsed.type === "CANCEL" && parsed.requestId) {
          setRoommateDisclosureStatus({
            status: "NONE",
            requestId: parsed.requestId,
            targetStudentNumber: null,
          });
        } else if (parsed.type === "DECLINE" && parsed.requestId) {
          setRoommateDisclosureStatus({
            status: "REJECTED",
            requestId: parsed.requestId,
            targetStudentNumber: null,
          });
        } else if (parsed.type === "ACCEPT" && parsed.requestId) {
          const receivedOpponentStudentNumber =
            parsed.acceptorStudentNumber ?? "";
          setRoommateDisclosureStatus({
            status: "DISCLOSED",
            requestId: parsed.requestId,
            targetStudentNumber: receivedOpponentStudentNumber || null,
          });
          if (receivedOpponentStudentNumber) {
            setOpponentStudentNumber(receivedOpponentStudentNumber);
          }

          // 수락 메시지 수신 시 상대방 학번 정보 조회
          const oppId = opponentIdRef.current;
          if (oppId) {
            getStudentIdDisclosureStatus(roomId, oppId)
              .then((res) => {
                setRoommateDisclosureStatus(res.data);
                if (res.data.targetStudentNumber) {
                  setOpponentStudentNumber(res.data.targetStudentNumber);
                }
              })
              .catch((err) => console.error("학번 조회 실패:", err));
          }
        }
      }

      if (
        msg.isDeleted ||
        (msg as { eventType?: string }).eventType === "MESSAGE_DELETED" ||
        msg.content === "삭제된 메시지입니다."
      ) {
        const deleteTargetId = msg.roommateChatId || msg.messageId;
        if (deleteTargetId) {
          if (selectedImageMessageIdRef.current === deleteTargetId) {
            setSelectedImageUrl(null);
            selectedImageMessageIdRef.current = null;
            void dialog.alert(t("message.deletedPhoto"));
          }
          setMessageList((prev) =>
            prev.map((m) =>
              m.id === deleteTargetId
                ? {
                    ...m,
                    isDeleted: true,
                    content: "삭제된 메시지입니다.",
                    imageUrls: [],
                  }
                : m,
            ),
          );
        }
        return;
      }

      setMessageList((prev) => {
        const messageId = msg.roommateChatId || msg.messageId || Date.now();
        const isMyMessage = msg.userId === userId;

        if (prev.some((message) => message.id === messageId)) {
          return prev;
        }

        // 이미 렌더링된 학번 공유 관련 동일 내용 메시지가 있다면 무시
        if (
          msg.content.startsWith("[STUDENT_ID_SHARE_") &&
          prev.some((m) => m.content === msg.content)
        ) {
          return prev;
        }

        const { content, isBot, isBotQuestion, nickname } =
          parseChatBuliPayload(msg.content);

        const msgExt = msg as { imageUrls?: string[]; type?: MessageType["type"] };
        const imageUrls = msgExt.imageUrls ?? (
          msgExt.type === "IMAGE" && msg.content?.startsWith("http")
            ? [msg.content]
            : []
        );
        if (imageUrls.length > 0) {
          thumbnailCacheRef.current.set(messageId, imageUrls[0]);
        }
        const replyThumbnail =
          msg.replySource?.imageUrl || msg.replySource?.thumbnailUrl;
        if (replyThumbnail && msg.replySource?.replyToMessageId) {
          thumbnailCacheRef.current.set(
            msg.replySource.replyToMessageId,
            replyThumbnail,
          );
        }

        const nextMessage: MessageType = {
          id: messageId,
          sender: isMyMessage ? "me" : "other",
          senderId: msg.userId,
          nickname: nickname || undefined,
          content: msg.isDeleted ? "삭제된 메시지입니다." : content,
          isDeleted: Boolean(msg.isDeleted),
          replySource: msg.replySource ?? null,
          isSystem: Boolean(msg.system),
          isBot: isBot || Boolean(msg.system),
          isBotQuestion,
          userImageUrl: msg.userImageUrl,
          // 실시간 발신 메시지는 상대방의 읽음 이벤트를 받기 전까지 미확인이다.
          // 서버의 최초 WebSocket 메시지는 read가 누락되거나 발신자 기준 true일 수 있다.
          isRead: isMyMessage ? false : msg.read,
          time: new Date(msg.createdDate || now).toLocaleTimeString("ko-KR", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }),
          createdAt: msg.createdDate || now.toISOString(),
          imageUrls,
          type: (msg as { type?: MessageType["type"] }).type,
        };

        // 1. 내 질문 메시지가 소켓으로 돌아왔을 때, 이미 로컬에 추가된 질문 메시지를 찾아 in-place로 ID/정보 업데이트 (순서 역전 방지)
        if (isBotQuestion && isMyMessage) {
          const localQuestionIdx = prev.findIndex(
            (m) =>
              m.sender === "me" &&
              m.isBotQuestion &&
              (m.content === content ||
                m.content === `[챗불이에게 질문] ${content}` ||
                content === `[챗불이에게 질문] ${m.content}`),
          );
          if (localQuestionIdx !== -1) {
            const copy = [...prev];
            copy[localQuestionIdx] = {
              ...copy[localQuestionIdx],
              id: messageId,
              isRead: msg.read,
              createdAt: msg.createdDate || copy[localQuestionIdx].createdAt,
            };
            return copy;
          }
        }

        // 2. 챗불이 답변 메시지가 소켓으로 돌아왔을 때, 스트리밍 중이던 임시 봇 메시지를 찾아 in-place로 교체 (순서 역전 방지)
        if (isBot && nickname === "챗불이") {
          const tempIdx = prev.findIndex(
            (m) =>
              m.isBot &&
              m.nickname === "챗불이" &&
              (m.content === content ||
                m.content === "답변을 준비하고 있어요..." ||
                content.includes(m.content) ||
                m.content.includes(content)),
          );
          if (tempIdx !== -1) {
            const copy = [...prev];
            copy[tempIdx] = nextMessage;
            return copy;
          }
        }

        return [...prev, nextMessage];
      });
    },
    onRead: ({ messageIds, lastReadMessageId }) => {
      const readIds = new Set(messageIds.map(String));
      const numericLastReadMessageId = Number(lastReadMessageId);
      const hasLastReadMessageId = Number.isFinite(numericLastReadMessageId);

      setMessageList((current) =>
        current.map((message) => {
          if (message.sender !== "me" || message.isRead !== false) {
            return message;
          }

          const messageId = Number(message.id);
          const wasRead =
            readIds.has(String(message.id)) ||
            (hasLastReadMessageId &&
              Number.isFinite(messageId) &&
              messageId <= numericLastReadMessageId);

          return wasRead ? { ...message, isRead: true } : message;
        }),
      );
    },
    onConnect: () => {
      console.log("✅ WebSocket 연결됨");
    },
    onDisconnect: () => {
      console.log("🛑 WebSocket 연결 해제됨");
    },
  });

  const {
    connect: connectOpen,
    disconnect: disconnectOpen,
    sendMessage: sendOpenMessage,
    sendRead: sendOpenRead,
  } = useOpenChat({
    roomId,
    userId,
    token,
    onMessage: (msg) => {
      const now = new Date();

      // 실시간 삭제 이벤트 수신 처리
      if (
        msg.eventType === "MESSAGE_DELETED" ||
        msg.isDeleted ||
        msg.content === "삭제된 메시지입니다."
      ) {
        if (msg.messageId) {
          if (selectedImageMessageIdRef.current === msg.messageId) {
            setSelectedImageUrl(null);
            selectedImageMessageIdRef.current = null;
            void dialog.alert(t("message.deletedPhoto"));
          }
          setMessageList((prev) =>
            prev.map((m) =>
              m.id === msg.messageId
                ? {
                    ...m,
                    isDeleted: true,
                    content: "삭제된 메시지입니다.",
                    imageUrls: [],
                  }
                : m,
            ),
          );
        }
        return;
      }

      // 실시간 메시지 수정 이벤트 수신 처리
      if (
        msg.eventType === "MESSAGE_UPDATED" ||
        (msg.isEdited && !msg.isDeleted && msg.messageId)
      ) {
        if (msg.messageId) {
          setMessageList((prev) =>
            prev.map((m) =>
              m.id === msg.messageId
                ? {
                    ...m,
                    content: msg.content,
                    isEdited: true,
                  }
                : m,
            ),
          );
        }
        return;
      }

      // 실시간 파생 톡방 모집 상태 변경 이벤트 수신 처리
      const msgRecruitExt = msg as {
        recruitmentStatusChanged?: boolean;
        derivedRoomId?: number | string;
        roomId?: number | string;
        recruitmentStatus?: string;
        status?: string;
        recruitmentClosed?: boolean;
      };
      const isRecruitmentEvent =
        msg.eventType === "RECRUITMENT_STATUS_UPDATED" ||
        msg.eventType === "RECRUITMENT_STATUS_CHANGED" ||
        Boolean(msg.eventType?.includes("RECRUITMENT")) ||
        Boolean(msgRecruitExt.recruitmentStatusChanged) ||
        (msg.type as string) === "RECRUITMENT_CLOSED" ||
        msg.type === "REOPEN_CARD" ||
        (msg.linkedRoomRecruitmentStatus !== undefined && !msg.type);

      if (isRecruitmentEvent) {
        const rawTargetId =
          msg.linkedRoomId ??
          msgRecruitExt.derivedRoomId ??
          msgRecruitExt.roomId;
        const targetDerivedRoomId =
          rawTargetId != null ? Number(rawTargetId) : null;

        const isClosed =
          msg.linkedRoomRecruitmentStatus === "CLOSED" ||
          msgRecruitExt.recruitmentStatus === "CLOSED" ||
          msgRecruitExt.status === "CLOSED" ||
          msg.linkedRoomRecruitmentClosed === true ||
          msgRecruitExt.recruitmentClosed === true ||
          (msg.type as string) === "RECRUITMENT_CLOSED" ||
          msg.eventType === "RECRUITMENT_CLOSED";

        if (targetDerivedRoomId === roomId || rawTargetId == null) {
          setCurrentRoomRecruitmentStatus(isClosed ? "CLOSED" : "OPEN");
        }

        if (targetDerivedRoomId != null) {
          setMessageList((prev) => {
            const hasMatchingCard = prev.some(
              (m) =>
                (m.type === "ROOM_LINK" ||
                  m.type === "REOPEN_CARD" ||
                  m.linkedRoomId != null) &&
                Number(m.linkedRoomId) === targetDerivedRoomId,
            );
            if (!hasMatchingCard) return prev;

            if (isClosed) {
              // 모집 마감: 원래 있던 위치에서 상태만 "CLOSED"로 변경 (in-place)
              return prev.map((m) =>
                (m.type === "ROOM_LINK" ||
                  m.type === "REOPEN_CARD" ||
                  m.linkedRoomId != null) &&
                Number(m.linkedRoomId) === targetDerivedRoomId
                  ? {
                      ...m,
                      linkedRoomRecruitmentStatus: "CLOSED",
                      linkedRoomRecruitmentClosed: true,
                    }
                  : m,
              );
            } else {
              // 재모집: 이전 위치의 카드를 제거하고 맨 아래(새 메시지 위치)로 이동
              const currentCard = prev.find(
                (m) =>
                  (m.type === "ROOM_LINK" ||
                    m.type === "REOPEN_CARD" ||
                    m.linkedRoomId != null) &&
                  Number(m.linkedRoomId) === targetDerivedRoomId,
              );
              if (!currentCard) return prev;

              const filtered = prev.filter(
                (m) =>
                  !(
                    (m.type === "ROOM_LINK" ||
                      m.type === "REOPEN_CARD" ||
                      m.linkedRoomId != null) &&
                    Number(m.linkedRoomId) === targetDerivedRoomId
                  ),
              );
              const updatedCard: MessageType = {
                ...currentCard,
                id: Date.now(),
                linkedRoomId: targetDerivedRoomId,
                type: "REOPEN_CARD",
                linkedRoomRecruitmentStatus: "OPEN",
                linkedRoomRecruitmentClosed: false,
                time: now.toLocaleTimeString("ko-KR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                }),
                createdAt: now.toISOString(),
              };
              return [...filtered, updatedCard];
            }
          });
        }
        return;
      }

      const studentIdRequestPayload = parseStudentIdRequestPayload(msg.content);
      const normalizedType = studentIdRequestPayload
        ? "STUDENT_ID_REQUEST"
        : msg.type;
      const normalizedRequestId =
        msg.disclosureRequestId ?? studentIdRequestPayload?.requestId ?? null;
      const normalizedSenderId =
        studentIdRequestPayload?.requesterId ?? msg.senderId ?? null;
      const normalizedNickname =
        msg.senderNickname || studentIdRequestPayload?.requesterNickname;

      if (normalizedSenderId !== userId && msg.messageId) {
        sendOpenRead(msg.messageId);
      }

      if (
        chatType === "open" &&
        (normalizedType === "STUDENT_ID_REQUEST" ||
          (normalizedType === "SYSTEM" && isOpenChatLeaveMessage(msg.content)))
      ) {
        return;
      }

      if (
        chatType === "personal" &&
        normalizedType === "STUDENT_ID_REQUEST" &&
        normalizedRequestId
      ) {
        if (normalizedSenderId && normalizedSenderId !== userId) {
          openChatOpponentIdRef.current = normalizedSenderId;
        }
        setOpenChatDisclosureStatus({
          status:
            normalizedSenderId === userId ? "PENDING_SENT" : "PENDING_RECEIVED",
          requestId: normalizedRequestId,
          targetStudentNumber: null,
        });
      } else if (chatType === "personal" && normalizedType === "SYSTEM") {
        void refreshOpenChatDisclosureStatus();
      }

      setMessageList((prev) => {
        const rawContent = studentIdRequestPayload
          ? "학번 공유 요청"
          : msg.content;
        const { content, isBot, isBotQuestion, nickname } =
          parseChatBuliPayload(rawContent);

        let initialUnreadCount = msg.unreadCount;
        if (msg.messageId && pendingReadCountsRef.current.has(msg.messageId)) {
          const pendingCount = pendingReadCountsRef.current.get(msg.messageId);
          if (typeof pendingCount === "number") {
            initialUnreadCount = pendingCount;
          }
          pendingReadCountsRef.current.delete(msg.messageId);
        }

        // 백엔드 명세: 생성 이벤트(MESSAGE_CREATED)에는 unreadCount가 없음.
        // MESSAGE_READ 수신 전이라도 참가자 수 기반으로 즉각 표시하여 깜빡임 및 카운트 누락 방지
        if (
          typeof initialUnreadCount !== "number" &&
          (chatType === "open" || chatType === "personal")
        ) {
          if (participants.length > 1) {
            initialUnreadCount = Math.max(0, participants.length - 1);
          } else {
            const lastMsg = [...prev]
              .reverse()
              .find((m) => typeof m.unreadCount === "number");
            if (lastMsg && typeof lastMsg.unreadCount === "number") {
              initialUnreadCount = lastMsg.unreadCount;
            }
          }
        }

        const nextMessage: MessageType = {
          id: msg.messageId || Date.now(),
          sender: normalizedSenderId === userId ? "me" : "other",
          content: msg.isDeleted ? "삭제된 메시지입니다." : content,
          nickname:
            nickname ||
            normalizedNickname ||
            undefined,
          userImageUrl: null,
          isSystem: normalizedType === "SYSTEM",
          isBot: isBot || msg.isBot || normalizedType === "BOT",
          isBotQuestion,
          senderId: normalizedSenderId,
          type: normalizedType,
          isDeleted: Boolean(msg.isDeleted),
          isEdited: Boolean(msg.isEdited),
          replySource: msg.replySource ?? null,
          imageUrls: msg.isDeleted ? [] : (msg.imageUrls ?? []),
          disclosureRequestId: normalizedRequestId,
          linkedRoomId: msg.linkedRoomId,
          linkedRoomName: msg.linkedRoomName,
          linkedRoomDescription: msg.linkedRoomDescription,
          linkedRoomMaxParticipants: msg.linkedRoomMaxParticipants,
          linkedRoomRecruitmentStatus:
            msg.linkedRoomRecruitmentStatus ??
            (msg.type === "REOPEN_CARD" ? "OPEN" : undefined),
          linkedRoomRecruitmentClosed:
            msg.linkedRoomRecruitmentClosed ??
            (msg.type === "REOPEN_CARD" ? false : undefined),
          unreadCount: initialUnreadCount,
          time: now.toLocaleTimeString("ko-KR", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }),
          createdAt: msg.createdAt || now.toISOString(),
        };

        if (nextMessage.imageUrls && nextMessage.imageUrls.length > 0 && nextMessage.id) {
          thumbnailCacheRef.current.set(nextMessage.id, nextMessage.imageUrls[0]);
        }

        // 1. 내 질문 메시지가 소켓으로 돌아왔을 때, 이미 로컬에 추가된 질문 메시지를 찾아 in-place로 ID/정보 업데이트 (순서 역전 방지)
        if (isBotQuestion && normalizedSenderId === userId) {
          const localQuestionIdx = prev.findIndex(
            (m) =>
              m.sender === "me" &&
              m.isBotQuestion &&
              (m.content === content ||
                m.content === `[챗불이에게 질문] ${content}` ||
                content === `[챗불이에게 질문] ${m.content}`),
          );
          if (localQuestionIdx !== -1) {
            const copy = [...prev];
            copy[localQuestionIdx] = {
              ...copy[localQuestionIdx],
              id: msg.messageId || copy[localQuestionIdx].id,
              unreadCount: initialUnreadCount,
              createdAt: msg.createdAt || copy[localQuestionIdx].createdAt,
            };
            return copy;
          }
        }

        // 2. 챗불이 답변 메시지가 소켓으로 돌아왔을 때, 스트리밍 중이던 임시 봇 메시지를 찾아 in-place로 교체 (순서 역전 방지)
        if (isBot && nickname === "챗불이") {
          const tempIdx = prev.findIndex(
            (m) =>
              m.isBot &&
              m.nickname === "챗불이" &&
              (m.content === content ||
                m.content === "답변을 준비하고 있어요..." ||
                content.includes(m.content) ||
                m.content.includes(content)),
          );
          if (tempIdx !== -1) {
            const copy = [...prev];
            copy[tempIdx] = nextMessage;
            return copy;
          }
        }

        // 3. 파생 톡방 카드(ROOM_LINK, REOPEN_CARD 등)인 경우
        const cardMsgExt = msg as {
          derivedRoomId?: number | string;
          roomId?: number | string;
          recruitmentStatus?: string;
          status?: string;
          recruitmentClosed?: boolean;
        };
        const rawLinkedId =
          nextMessage.linkedRoomId ??
          cardMsgExt.derivedRoomId ??
          cardMsgExt.roomId;
        const targetLinkedRoomId =
          rawLinkedId != null ? Number(rawLinkedId) : null;
        if (
          targetLinkedRoomId != null &&
          (nextMessage.type === "REOPEN_CARD" ||
            nextMessage.type === "ROOM_LINK" ||
            Boolean(nextMessage.linkedRoomRecruitmentStatus) ||
            nextMessage.linkedRoomRecruitmentClosed !== undefined ||
            cardMsgExt.recruitmentStatus !== undefined)
        ) {
          const hasMatchingCard = prev.some(
            (m) =>
              (m.type === "ROOM_LINK" ||
                m.type === "REOPEN_CARD" ||
                m.linkedRoomId != null) &&
              Number(m.linkedRoomId) === targetLinkedRoomId,
          );
          if (hasMatchingCard) {
            const isMsgClosed =
              nextMessage.linkedRoomRecruitmentStatus === "CLOSED" ||
              cardMsgExt.recruitmentStatus === "CLOSED" ||
              cardMsgExt.status === "CLOSED" ||
              nextMessage.linkedRoomRecruitmentClosed === true ||
              cardMsgExt.recruitmentClosed === true ||
              (nextMessage.type as string) === "RECRUITMENT_CLOSED";

            if (targetLinkedRoomId === roomId) {
              setCurrentRoomRecruitmentStatus(isMsgClosed ? "CLOSED" : "OPEN");
            }

            if (isMsgClosed) {
              // 모집 마감: 원래 있던 위치에서 상태만 "CLOSED"로 변경 (in-place)
              return prev.map((m) =>
                (m.type === "ROOM_LINK" ||
                  m.type === "REOPEN_CARD" ||
                  m.linkedRoomId != null) &&
                Number(m.linkedRoomId) === targetLinkedRoomId
                  ? {
                      ...m,
                      linkedRoomRecruitmentStatus: "CLOSED",
                      linkedRoomRecruitmentClosed: true,
                      linkedRoomName:
                        nextMessage.linkedRoomName || m.linkedRoomName,
                      linkedRoomDescription:
                        nextMessage.linkedRoomDescription ||
                        m.linkedRoomDescription,
                      linkedRoomMaxParticipants:
                        nextMessage.linkedRoomMaxParticipants ??
                        m.linkedRoomMaxParticipants,
                    }
                  : m,
              );
            } else {
              // 재모집: 이전 위치의 카드를 제거하고 맨 아래(새 메시지 위치)에 추가
              const currentCard = prev.find(
                (m) =>
                  (m.type === "ROOM_LINK" ||
                    m.type === "REOPEN_CARD" ||
                    m.linkedRoomId != null) &&
                  Number(m.linkedRoomId) === targetLinkedRoomId,
              );
              const filtered = prev.filter(
                (m) =>
                  !(
                    (m.type === "ROOM_LINK" ||
                      m.type === "REOPEN_CARD" ||
                      m.linkedRoomId != null) &&
                    Number(m.linkedRoomId) === targetLinkedRoomId
                  ),
              );
              const updatedCard: MessageType = {
                ...nextMessage,
                id: nextMessage.id || Date.now(),
                type: "REOPEN_CARD",
                linkedRoomId: targetLinkedRoomId,
                linkedRoomRecruitmentStatus: "OPEN",
                linkedRoomRecruitmentClosed: false,
                linkedRoomName:
                  nextMessage.linkedRoomName || currentCard?.linkedRoomName,
                linkedRoomDescription:
                  nextMessage.linkedRoomDescription ||
                  currentCard?.linkedRoomDescription,
                linkedRoomMaxParticipants:
                  nextMessage.linkedRoomMaxParticipants ??
                  currentCard?.linkedRoomMaxParticipants,
              };
              return [...filtered, updatedCard];
            }
          }
        }

        const isDuplicate = prev.some(
          (message) =>
            message.id === nextMessage.id ||
            (normalizedType === "STUDENT_ID_REQUEST" &&
              message.type === "STUDENT_ID_REQUEST" &&
              message.disclosureRequestId === normalizedRequestId) ||
            (normalizedType === "REOPEN_CARD" &&
              message.type === "REOPEN_CARD" &&
              message.linkedRoomId === nextMessage.linkedRoomId &&
              (message.id === nextMessage.id ||
                message.createdAt === nextMessage.createdAt)),
        );
        if (isDuplicate) return prev;

        return [...prev, nextMessage];
      });
    },
    onRead: ({ messageId, unreadCount }) => {
      if (messageId) {
        pendingReadCountsRef.current.set(messageId, unreadCount);
      }
      setMessageList((current) =>
        current.map((message) => {
          if (message.id > messageId) {
            return message;
          }

          // 최신 메시지를 읽었다면 그보다 앞선 메시지도 읽은 상태다.
          // 기존 값보다 커지지 않도록 줄어드는 방향으로만 소급 반영하며,
          // 아직 unreadCount가 설정되지 않은 경우 서버의 unreadCount로 즉시 설정한다.
          const nextUnreadCount =
            typeof message.unreadCount === "number"
              ? Math.min(message.unreadCount, unreadCount)
              : unreadCount;

          return nextUnreadCount === message.unreadCount
            ? message
            : { ...message, unreadCount: nextUnreadCount };
        }),
      );
    },
    onConnect: () => {
      console.log("✅ Open WebSocket 연결됨");
      sendOpenRead();
    },
    onDisconnect: () => {
      console.log("🛑 Open WebSocket 연결 해제됨");
    },
  });

  const initDepsRef = useRef({
    clearPendingDisclosureRouteState,
    connectOpen,
    connectRoommate,
    disconnectOpen,
    disconnectRoommate,
    isBlockedByPartnerState: location.state?.isBlockedByPartner,
    isDerivedState: location.state?.isDerived,
    pendingDisclosureRequestId,
    refreshBlockedPartnerStatus,
    routeRoom,
    userId,
  });
  initDepsRef.current = {
    clearPendingDisclosureRouteState,
    connectOpen,
    connectRoommate,
    disconnectOpen,
    disconnectRoommate,
    isBlockedByPartnerState: location.state?.isBlockedByPartner,
    isDerivedState: location.state?.isDerived,
    pendingDisclosureRequestId,
    refreshBlockedPartnerStatus,
    routeRoom,
    userId,
  };

  useEffect(() => {
    isLeavingRef.current = false;

    const init = async () => {
      const {
        clearPendingDisclosureRouteState: clearPendingState,
        connectOpen: doConnectOpen,
        connectRoommate: doConnectRoommate,
        isBlockedByPartnerState,
        isDerivedState,
        pendingDisclosureRequestId: pendingReqId,
        refreshBlockedPartnerStatus: doRefreshBlocked,
        routeRoom: currentRouteRoom,
        userId: currentUserId,
      } = initDepsRef.current;
      if (chatType === "roommate") {
        setTypeString("룸메이트");
        setIsHistoryLoading(true);
        setIsBlockedByPartner(Boolean(isBlockedByPartnerState));
        try {
          // 1. 상대방 ID 조회
          let oppId: number | null = null;
          let fetchedRoommateDisclosureStatus: StudentIdDisclosureStatus | null =
            null;
          try {
            const roomResponse = await getRoommateChatRoom(roomId);
            const currentRoom = roomResponse.data;
            if (currentRoom) {
              const resolvedPartnerName =
                currentRoom.partnerName?.trim() ||
                currentRoom.opponentNickname?.trim();
              if (resolvedPartnerName) {
                setPartnerName(resolvedPartnerName);
              }
              if (currentRoom.partnerProfileImageUrl) {
                setPartnerProfileImageUrl(currentRoom.partnerProfileImageUrl);
              }

              oppId = currentRoom.partnerId;
              opponentIdRef.current = oppId;
              setIsBlockedByPartner(
                Boolean(
                  currentRoom.isBlockedByPartner ??
                    (currentRoom as { blockedByPartner?: boolean }).blockedByPartner,
                ),
              );
              void doRefreshBlocked(oppId);

              const opponentBoardTitle = currentRoom.opponentBoardTitle?.trim();
              const myBoardTitle = currentRoom.myBoardTitle?.trim();
              const nextBoardLink = opponentBoardTitle
                ? {
                    title: opponentBoardTitle,
                    owner: "opponent" as const,
                  }
                : myBoardTitle
                  ? {
                      title: myBoardTitle,
                      owner: "me" as const,
                    }
                  : {
                      title: "삭제된 게시물입니다",
                      owner: "opponent" as const,
                    };

              setRoommateBoardLink((current) => ({
                ...nextBoardLink,
                boardId:
                  current?.title === nextBoardLink.title &&
                  current.owner === nextBoardLink.owner
                    ? current.boardId
                    : undefined,
              }));
            }
          } catch (e) {
            console.error("채팅방 목록 조회 실패:", e);
          }

          // 2. 학번 공유 상태 조회
          if (oppId) {
            try {
              const statusResponse = await getStudentIdDisclosureStatus(
                roomId,
                oppId,
              );
              fetchedRoommateDisclosureStatus = statusResponse.data;
              setRoommateDisclosureStatus(statusResponse.data);
              const { targetStudentNumber } = statusResponse.data;
              if (targetStudentNumber) {
                setOpponentStudentNumber(targetStudentNumber);
              }
            } catch (e) {
              console.error("학번 공유 상태 조회 실패:", e);
            }
          }

          try {
            await patchRoommateChatRead(roomId);
          } catch (error) {
            console.error("룸메이트 채팅 읽음 처리 실패:", error);
          }

          const response = await getRoommateChatHistory(roomId);
          const chats = response.data;
          if (!oppId) {
            const opponentMessage = chats.find(
              (chat) => !chat.system && chat.userId !== currentUserId,
            );
            if (opponentMessage) {
              oppId = opponentMessage.userId;
              opponentIdRef.current = opponentMessage.userId;
              void doRefreshBlocked(opponentMessage.userId);

              try {
                const statusResponse = await getStudentIdDisclosureStatus(
                  roomId,
                  opponentMessage.userId,
                );
                fetchedRoommateDisclosureStatus = statusResponse.data;
                setRoommateDisclosureStatus(statusResponse.data);
                setOpponentStudentNumber(
                  statusResponse.data.targetStudentNumber ?? "",
                );
              } catch (error) {
                console.error("룸메이트 학번 공유 상태 조회 실패:", error);
              }
            }
          }

          // 기존 API 데이터
          const formattedMessages: MessageType[] = chats
            .filter((chat) => !parseStudentIdRequestPayload(chat.content))
            .map((chat) => {
              const isDeleted =
                Boolean(chat.isDeleted) ||
                chat.content === "삭제된 메시지입니다." ||
                (chat as { eventType?: string }).eventType === "MESSAGE_DELETED";
              const { content, isBot, isBotQuestion, nickname } =
                parseChatBuliPayload(chat.content);
              const imageUrls =
                chat.imageUrls ??
                (chat.type === "IMAGE" && chat.content?.startsWith("http")
                  ? [chat.content]
                  : []);
              if (imageUrls.length > 0) {
                thumbnailCacheRef.current.set(chat.roommateChatId, imageUrls[0]);
              }
              const replyThumbnail =
                chat.replySource?.imageUrl || chat.replySource?.thumbnailUrl;
              if (replyThumbnail && chat.replySource?.replyToMessageId) {
                thumbnailCacheRef.current.set(
                  chat.replySource.replyToMessageId,
                  replyThumbnail,
                );
              }

              return {
                id: chat.roommateChatId,
                sender: chat.userId === currentUserId ? "me" : "other",
                senderId: chat.userId,
                nickname: nickname || undefined,
                content: isDeleted ? "삭제된 메시지입니다." : content,
                isDeleted,
                replySource: chat.replySource ?? null,
                isBotQuestion,
                isBot: isBot || Boolean(chat.system),
                userImageUrl: chat.userImageUrl, // 프로필 이미지 URL 추가
                isSystem: Boolean(chat.system),
                time: new Date(chat.createdDate).toLocaleTimeString("ko-KR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                }),
                createdAt: chat.createdDate, // API에서 받은 날짜 저장
                isRead: chat.read,
                imageUrls,
                type: chat.type,
              };
            });

          const currentStatusRequestId =
            fetchedRoommateDisclosureStatus?.requestId;
          const normalizedRoommateStatus = normalizeDisclosureStatus(
            fetchedRoommateDisclosureStatus?.status,
          );
          if (
            currentStatusRequestId &&
            !CANCELED_DISCLOSURE_STATUSES.has(normalizedRoommateStatus) &&
            !formattedMessages.some(
              (message) =>
                parseLegacyRoommateShareMessage(message.content).requestId ===
                currentStatusRequestId,
            )
          ) {
            const now = new Date();
            formattedMessages.push({
              id: Date.now(),
              sender: isReceivedDisclosureStatus(normalizedRoommateStatus)
                ? "other"
                : "me",
              senderId: isReceivedDisclosureStatus(normalizedRoommateStatus)
                ? oppId
                : initDepsRef.current.userId,
              content: `[STUDENT_ID_SHARE_REQUEST:${currentStatusRequestId}]`,
              time: now.toLocaleTimeString("ko-KR", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              }),
              createdAt: now.toISOString(),
            });
          }

          if (
            pendingReqId &&
            !formattedMessages.some(
              (message) =>
                parseLegacyRoommateShareMessage(message.content).requestId ===
                pendingReqId,
            )
          ) {
            const now = new Date();
            formattedMessages.push({
              id: Date.now(),
              sender: "me",
              senderId: currentUserId,
              content: `[STUDENT_ID_SHARE_REQUEST:${pendingReqId}]`,
              time: now.toLocaleTimeString("ko-KR", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              }),
              createdAt: now.toISOString(),
            });
            setRoommateDisclosureStatus({
              status: "PENDING_SENT",
              requestId: pendingReqId,
              targetStudentNumber: null,
            });
          }

          allRoommateMessagesRef.current = formattedMessages;
          roommateLoadedCountRef.current = 30;

          if (formattedMessages.length > 30) {
            setHasNextMessages(true);
            setMessageList(
              formattedMessages.slice(formattedMessages.length - 30),
            );
          } else {
            setHasNextMessages(false);
            setMessageList(formattedMessages);
          }
          clearPendingState();
        } catch (error) {
          console.error("채팅 내역 불러오기 실패:", error);
        } finally {
          setIsHistoryLoading(false);
        }
        doConnectRoommate();
      } else if (chatType === "open" || chatType === "personal") {
        setTypeString(chatType === "open" ? "오픈채팅" : "1대1 채팅");
        setIsHistoryLoading(true);
        setIsBlockedByPartner(Boolean(currentRouteRoom?.isBlockedByPartner));

        let resolvedRoomType: "OPEN" | "DERIVED" | "PERSONAL" =
          chatType === "personal"
            ? "PERSONAL"
            : currentRouteRoom?.roomType === "DERIVED" ||
                Boolean((currentRouteRoom as { originRoomId?: unknown } | undefined)?.originRoomId) ||
                Boolean(isDerivedState)
              ? "DERIVED"
              : "OPEN";

        if (chatType === "open" || chatType === "personal") {
          try {
            const roomsResponse = await getOpenChatRooms("MY", 0, 50);
            if (roomsResponse.data?.content) {
              useChatListStore.getState().setTabRooms("MY", roomsResponse.data.content);
            }
            const currentRoom = roomsResponse.data.content.find(
              (room) => room.roomId === roomId,
            );

            if (currentRoom) {
              setOpenChatRoomName(currentRoom.name);
              setIsBlockedByPartner(Boolean(currentRoom.isBlockedByPartner));
              if (currentRoom.roomType === "PERSONAL" || chatType === "personal") {
                resolvedRoomType = "PERSONAL";
              } else if (
                currentRoom.roomType === "DERIVED" ||
                Boolean((currentRoom as { originRoomId?: unknown }).originRoomId)
              ) {
                setIsDerivedRoom(true);
                resolvedRoomType = "DERIVED";
              } else if (currentRoom.roomType === "OPEN") {
                resolvedRoomType = "OPEN";
              }
              if (currentRoom.recruitmentStatus) {
                const isClosed =
                  currentRoom.recruitmentStatus === "CLOSED" ||
                  currentRoom.isJoinable === false ||
                  (currentRoom as { recruitmentClosed?: boolean }).recruitmentClosed === true;
                setCurrentRoomRecruitmentStatus(isClosed ? "CLOSED" : "OPEN");
              }
            }
          } catch (error) {
            console.error("오픈채팅방 정보 조회 실패:", error);
          }
        }

        const viewKey = `${resolvedRoomType}:${roomId}`;
        if (roomId && viewedChatRoomRef.current !== viewKey) {
          viewedChatRoomRef.current = viewKey;
          mixpanelTrack.chatRoomViewed({
            roomId,
            roomType: resolvedRoomType,
          });
        }

        try {
          const [response, participantsResponse] = await Promise.all([
            getOpenChatMessages(roomId, null, 30),
            getOpenChatParticipants(roomId),
          ]);
          setHasNextMessages(response.data.hasNext);
          setNextCursor(response.data.nextCursor);

          const participantsData = participantsResponse.data.participants;
          setParticipants(participantsData);
          setIsOpenChatHost(
            participantsData.some(
              (participant) =>
                participant.userId === currentUserId && participant.isHost,
            ),
          );

          // 응답 순서와 관계없이 화면에는 과거 메시지부터 최신 메시지 순으로 표시한다.
          const chats = [...response.data.messages].sort((a, b) => {
            const createdAtDifference =
              Date.parse(a.createdAt) - Date.parse(b.createdAt);

            if (Number.isFinite(createdAtDifference)) {
              return createdAtDifference || a.messageId - b.messageId;
            }

            return a.messageId - b.messageId;
          });
          const visibleChats =
            chatType === "open"
              ? chats
                  .filter((message) => message.type !== "STUDENT_ID_REQUEST")
                  .filter(
                    (message) =>
                      !(
                        message.type === "SYSTEM" &&
                        isOpenChatLeaveMessage(message.content)
                      ),
                  )
              : chats;
          let disclosureOpponentId =
            chatType === "personal" ? openChatOpponentIdRef.current : null;
          let fetchedOpenChatDisclosureStatus: StudentIdDisclosureStatus | null =
            null;

          if (chatType === "personal") {
            const opponent = participantsData.find(
              (participant) => participant.userId !== currentUserId,
            );
            if (opponent) {
              disclosureOpponentId = opponent.userId;
            }
          }

          if (chatType === "personal" && !disclosureOpponentId) {
            const receivedRequest = visibleChats.find(
              (message) =>
                message.type === "STUDENT_ID_REQUEST" &&
                message.senderId !== null &&
                message.senderId !== currentUserId,
            );
            disclosureOpponentId = receivedRequest?.senderId ?? null;
          }

          if (chatType === "personal" && disclosureOpponentId) {
            openChatOpponentIdRef.current = disclosureOpponentId;
            void doRefreshBlocked(disclosureOpponentId);
            try {
              const statusResponse = await getStudentIdDisclosureStatus(
                roomId,
                disclosureOpponentId,
              );
              fetchedOpenChatDisclosureStatus = statusResponse.data;
              setOpenChatDisclosureStatus(statusResponse.data);
              setOpenChatOpponentStudentNumber(
                statusResponse.data.targetStudentNumber ?? "",
              );
            } catch (error) {
              console.error("오픈채팅 학번 공개 상태 조회 실패:", error);
            }
          }

          const formattedMessages: MessageType[] =
            dedupeDerivedRoomCards(
              dedupeStudentIdDisclosureMessages(
                visibleChats.map((chat) =>
                  mapOpenChatMessageToMessageType(chat, currentUserId),
                ),
              ),
            );

          const currentOpenChatRequestId =
            fetchedOpenChatDisclosureStatus?.requestId;
          const normalizedOpenChatStatus = normalizeDisclosureStatus(
            fetchedOpenChatDisclosureStatus?.status,
          );
          if (
            chatType === "personal" &&
            currentOpenChatRequestId &&
            !CANCELED_DISCLOSURE_STATUSES.has(normalizedOpenChatStatus) &&
            !formattedMessages.some(
              (message) =>
                message.type === "STUDENT_ID_REQUEST" &&
                message.disclosureRequestId === currentOpenChatRequestId,
            )
          ) {
            const now = new Date();
            formattedMessages.push({
              id: Date.now(),
              sender: isReceivedDisclosureStatus(normalizedOpenChatStatus)
                ? "other"
                : "me",
              senderId: isReceivedDisclosureStatus(normalizedOpenChatStatus)
                ? disclosureOpponentId
                : initDepsRef.current.userId,
              content: isReceivedDisclosureStatus(normalizedOpenChatStatus)
                ? "학번 공유 요청이 도착했어요."
                : "학번 공유를 요청했어요.",
              type: "STUDENT_ID_REQUEST",
              disclosureRequestId: currentOpenChatRequestId,
              time: now.toLocaleTimeString("ko-KR", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              }),
              createdAt: now.toISOString(),
            });
          }

          if (
            chatType === "personal" &&
            pendingReqId &&
            !formattedMessages.some(
              (message) =>
                message.type === "STUDENT_ID_REQUEST" &&
                message.disclosureRequestId === pendingReqId,
            )
          ) {
            const now = new Date();
            formattedMessages.push({
              id: Date.now(),
              sender: "me",
              senderId: currentUserId,
              content: "학번 공유를 요청했어요.",
              type: "STUDENT_ID_REQUEST",
              disclosureRequestId: pendingReqId,
              time: now.toLocaleTimeString("ko-KR", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              }),
              createdAt: now.toISOString(),
            });
            setOpenChatDisclosureStatus({
              status: "PENDING_SENT",
              requestId: pendingReqId,
              targetStudentNumber: null,
            });
          }

          setMessageList(dedupeDerivedRoomCards(formattedMessages));
          clearPendingState();
        } catch (error) {
          console.error("오픈채팅방 메시지 조회 실패:", error);
        } finally {
          setIsHistoryLoading(false);
        }
        doConnectOpen();
      } else {
        setTypeString("개인대화");
        setMessageList([
          {
            id: 1,
            sender: "other",
            content:
              "안녕하세요! 아까 오픈채팅방에서 얘기 나누던 사람입니다. 기숙사 신관 3동이 맞으시죠?",
            time: "오후 1:15",
            createdAt: "2026-07-01T13:15:00Z",
            userImageUrl: null,
          },
          {
            id: 2,
            sender: "me",
            content: "안녕하세요! 네 맞아요. 신관 3동 402호에 살고 있어요.",
            time: "오후 1:17",
            createdAt: "2026-07-01T13:17:00Z",
          },
          {
            id: 3,
            sender: "other",
            content: "[STUDENT_ID_SHARE_REQUEST:999:202012345]",
            time: "오후 1:18",
            createdAt: "2026-07-01T13:18:00Z",
          },
          {
            id: 4,
            sender: "me",
            content: "[STUDENT_ID_SHARE_REQUEST:888:202154321]",
            time: "오후 1:19",
            createdAt: "2026-07-01T13:19:00Z",
          },
          {
            id: 5,
            sender: "other",
            content: "[STUDENT_ID_SHARE_ACCEPT:777:202209876:202154321]",
            time: "오후 1:20",
            createdAt: "2026-07-01T13:20:00Z",
          },
          {
            id: 6,
            sender: "other",
            content: "[STUDENT_ID_SHARE_CANCEL:666]",
            time: "오후 1:21",
            createdAt: "2026-07-01T13:21:00Z",
          },
          {
            id: 7,
            sender: "other",
            content: "[STUDENT_ID_SHARE_DECLINE:555]",
            time: "오후 1:22",
            createdAt: "2026-07-01T13:22:00Z",
          },
        ]);
      }
    };
    init();
    return () => {
      isLeavingRef.current = true;
      // 연결 여부 state는 effect가 실행될 때의 값을 캡처하므로 cleanup 시점에는
      // 실제 연결 상태와 다를 수 있다. 채팅 종류에 맞는 소켓을 항상 정리해야
      // 같은 종류의 다른 방으로 이동할 때 이전 방 연결이 남지 않는다.
      const { disconnectRoommate: doDisconnectRoommate, disconnectOpen: doDisconnectOpen } = initDepsRef.current;
      if (chatType === "roommate") doDisconnectRoommate();
      if (chatType === "open" || chatType === "personal") doDisconnectOpen();
    };
  }, [chatType, roomId]);

  const handleInput = () => {
    const el = inputRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
    }
  };

  const CHATBULI_PREFIX_REGEX =
    /^\/(?:ㅊ|채|챗|챗ㅂ|챗부|챗불|챗불ㅇ|챗불이)?(\s|\n)/;
  const CHATBULI_TYPING_REGEX =
    /^\/(?:ㅊ|채|챗|챗ㅂ|챗부|챗불|챗불ㅇ|챗불이)?$/;

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;

    if (!isChatBuliActive) {
      if (CHATBULI_PREFIX_REGEX.test(val)) {
        setIsChatBuliActive(true);
        setIsSlashMenuOpen(false);
        const remaining = val.replace(CHATBULI_PREFIX_REGEX, "");
        setInputValue(remaining);
        if (inputRef.current) {
          inputRef.current.value = remaining;
          inputRef.current.style.height = "auto";
        }
        return;
      }

      if (CHATBULI_TYPING_REGEX.test(val)) {
        setIsSlashMenuOpen(true);
      } else {
        setIsSlashMenuOpen(false);
      }
    }

    setInputValue(val);
  };

  const handleSelectCommand = () => {
    setIsChatBuliActive(true);
    setIsSlashMenuOpen(false);
    setInputValue("");
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.style.height = "auto";
      inputRef.current.focus();
    }
  };

  const isMobileDevice = () => {
    if (typeof window === "undefined") return false;
    const platform = getMobilePlatform();
    if (platform !== "other") return true;
    return (
      /Mobi|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent || "",
      ) || (navigator.maxTouchPoints > 0 && window.innerWidth <= 768)
    );
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Backspace" && inputValue === "" && isChatBuliActive) {
      e.preventDefault();
      setIsChatBuliActive(false);
      return;
    }
    if (e.key === "Escape") {
      if (isSlashMenuOpen) {
        e.preventDefault();
        setIsSlashMenuOpen(false);
        return;
      }
      if (editingMessage) {
        e.preventDefault();
        handleCancelEdit();
        return;
      }
      if (replyTarget) {
        e.preventDefault();
        setReplyTarget(null);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing) {
        return;
      }
      if (isSlashMenuOpen && !isChatBuliActive) {
        if (CHATBULI_TYPING_REGEX.test(inputValue.trim())) {
          e.preventDefault();
          handleSelectCommand();
          return;
        }
      }

      // 모바일 환경(앱 및 모바일 웹)에서는 엔터 입력 시 전송 대신 줄바꿈 실행
      if (isMobileDevice()) {
        return;
      }

      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleSendMessage = async () => {
    if (isChatBlocked) {
      void dialog.alert(blockedChatMessage);
      return;
    }
    const trimmedInput = inputValue.trim();

    // 0. 메시지 수정 처리
    if (editingMessage) {
      if (!trimmedInput) {
        void dialog.alert(t("roomExtra.editEmptyAlert"));
        return;
      }

      if (trimmedInput === editingMessage.content) {
        handleCancelEdit();
        return;
      }

      const targetMsgId = editingMessage.id;
      if (chatType === "roommate") {
        void dialog.alert("룸메이트 채팅에서는 메시지 수정을 아직 지원하지 않아요.");
        handleCancelEdit();
        return;
      }
      try {
        await updateOpenChatMessage(roomId, targetMsgId, trimmedInput);

        setMessageList((prev) =>
          prev.map((msg) =>
            msg.id === targetMsgId
              ? {
                  ...msg,
                  content: trimmedInput,
                  isEdited: true,
                }
              : msg,
          ),
        );
      } catch (error) {
        console.error("메시지 수정 실패:", error);
        void dialog.alert(t("roomExtra.editFailAlert"));
      } finally {
        handleCancelEdit();
      }
      return;
    }

    if (!trimmedInput && !isChatBuliActive) return;

    if (
      trimmedInput.startsWith("[STUDENT_ID_SHARE_") ||
      trimmedInput.includes("[CHATBULI_ANSWER]")
    ) {
      void dialog.alert(t("roomExtra.invalidFormatAlert"));
      return;
    }

    // 1. 챗불이 AI 슬래시 명령어 처리
    const isChatBuliCommand =
      isChatBuliActive ||
      trimmedInput === "/챗불이" ||
      trimmedInput.startsWith("/챗불이");

    if (isChatBuliCommand) {
      let question = trimmedInput;
      if (question.startsWith("/챗불이")) {
        question = question.replace(/^\/챗불이\s*/, "").trim();
      }

      if (!question) {
        void dialog.alert(t("roomExtra.chatbuliEmptyAlert"));
        return;
      }

      const questionPayload = `[챗불이에게 질문] ${question}\n[CHATBULI_QUESTION]`;

      const userMsgId = Date.now();
      const tempBotMsgId = userMsgId + 1;
      const now = new Date();
      const nowTime = now.toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });

      const userQuestionMessage: MessageType = {
        id: userMsgId,
        sender: "me",
        senderId: userId,
        content: question,
        isBotQuestion: true,
        time: nowTime,
        createdAt: now.toISOString(),
      };

      const tempBotMessage: MessageType = {
        id: tempBotMsgId,
        sender: "other",
        senderId: null,
        nickname: "챗불이",
        content: "답변을 준비하고 있어요...",
        isBot: true,
        time: nowTime,
        createdAt: new Date(now.getTime() + 100).toISOString(),
      };

      // 질문과 답변을 반드시 [질문, 답변] 순서로 동시에 로컬 상태에 먼저 배치 (순서 역전 방지)
      setMessageList((prev) => [...prev, userQuestionMessage, tempBotMessage]);

      setIsChatBuliActive(false);
      setIsSlashMenuOpen(false);
      setInputValue("");
      if (inputRef.current) {
        inputRef.current.value = "";
        inputRef.current.style.height = "auto";
        inputRef.current.focus();
      }
      wasNearBottomRef.current = true;
      scrollToBottom();
      requestAnimationFrame(() => {
        scrollToBottom();
        setTimeout(() => scrollToBottom(), 80);
      });

      // 소켓으로 질문 전송 (끊김 시 자동 재연결 시도 후 전송)
      const sendQuestion = async () => {
        let success = false;
        if (chatType === "roommate") {
          success = await sendRoommateMessage(questionPayload);
        } else if (chatType === "open" || chatType === "personal") {
          success = await sendOpenMessage(questionPayload);
        }
        if (!success) {
          console.warn("챗불이 질문 소켓 전송 실패 (재연결 실패)");
        }
      };
      void sendQuestion();

      let accumulated = "";
      const sessionId = `${chatType || "chat"}-${roomId}`;
      const aiRequestId = `ai_chat_${roomId}_${Date.now()}`;
      const aiEntrySource =
        chatType === "roommate"
          ? "채팅_룸메이트"
          : chatType === "personal"
            ? "채팅_개인"
            : "채팅_오픈";
      const aiStartTime = performance.now();
      let aiFirstResponseMs: number | undefined;

      mixpanelTrack.chatBuliQuestionSubmitted({
        requestId: aiRequestId,
        entrySource: aiEntrySource,
      });

      streamUnidormChat({
        question,
        history: [],
        userId: userInfo.id,
        sessionId,
        onChunk: (chunk) => {
          if (aiFirstResponseMs === undefined) {
            aiFirstResponseMs = Math.round(performance.now() - aiStartTime);
          }
          accumulated += chunk;
          setMessageList((prev) =>
            prev.map((msg) =>
              msg.id === tempBotMsgId
                ? { ...msg, content: accumulated }
                : msg,
            ),
          );
        },
      })
        .then(async () => {
          // 3. 스트리밍 완료 시 소켓을 통해 방 전체에 완성된 챗불이 답변 전송
          const finalAnswer = accumulated.trim();
          mixpanelTrack.chatBuliResponseCompleted({
            requestId: aiRequestId,
            entrySource: aiEntrySource,
            status: finalAnswer ? "success" : "error",
            firstResponseMs: aiFirstResponseMs,
            totalMs: Math.round(performance.now() - aiStartTime),
            ...(!finalAnswer && { errorType: "empty_response" }),
          });
          if (finalAnswer) {
            const answerPayload = `[챗불이 답변]\n${finalAnswer}\n[CHATBULI_ANSWER]`;
            let success = false;
            if (chatType === "roommate") {
              success = await sendRoommateMessage(answerPayload);
            } else if (chatType === "open" || chatType === "personal") {
              success = await sendOpenMessage(answerPayload);
            }

            if (!success) {
              console.error("챗불이 답변 소켓 전송 실패");
              setMessageList((prev) =>
                prev.map((msg) =>
                  msg.id === tempBotMsgId
                    ? {
                        ...msg,
                        content:
                          accumulated +
                          t("roomExtra.chatbuliNetworkErrorNote"),
                      }
                    : msg,
                ),
              );
            }
          }
        })
        .catch((err) => {
          console.error("챗불이 스트리밍 응답 오류:", err);
          mixpanelTrack.chatBuliResponseCompleted({
            requestId: aiRequestId,
            entrySource: aiEntrySource,
            status: "error",
            firstResponseMs: aiFirstResponseMs,
            totalMs: Math.round(performance.now() - aiStartTime),
            errorType: err instanceof Error ? err.name : "stream_error",
          });
          setMessageList((prev) =>
            prev.map((msg) =>
              msg.id === tempBotMsgId
                ? {
                    ...msg,
                    content:
                      accumulated ||
                      t("roomExtra.chatbuliFetchError"),
                  }
                : msg,
            ),
          );
        });

      return;
    }

    // 일반 메시지 전송
    setInputValue("");
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.style.height = "auto";
      inputRef.current.focus();
    }
    wasNearBottomRef.current = true;
    scrollToBottom();
    requestAnimationFrame(() => {
      scrollToBottom();
      setTimeout(() => scrollToBottom(), 80);
    });

    const replyMessageId = replyTarget?.messageId;

    let sent = false;
    if (chatType === "roommate") {
      sent = await sendRoommateMessage(trimmedInput, replyMessageId);
    } else if (chatType === "open" || chatType === "personal") {
      sent = await sendOpenMessage(trimmedInput, replyMessageId);
    }

    const chatRoomTypeKorean =
      chatType === "roommate" ? "룸메이트채팅" : chatType === "groupPurchase" ? "공동구매채팅" : "오픈채팅";

    mixpanelTrack.chatMessageSent({
      roomType: chatRoomTypeKorean,
      roomId,
      messageType: "텍스트",
      success: sent,
    });

    if (sent) {
      setReplyTarget(null);
    } else {
      void dialog.alert(t("roomExtra.sendFailAlert"));
      setInputValue(trimmedInput);
      if (inputRef.current) {
        inputRef.current.value = trimmedInput;
        inputRef.current.focus();
      }
    }
  };

  const handleSendImages = async (files: File[]) => {
    if (isChatBlocked) {
      void dialog.alert(blockedChatMessage);
      return;
    }

    try {
      if (chatType === "roommate") {
        void dialog.alert("룸메이트 채팅에서는 이미지 전송을 아직 지원하지 않아요.");
        return;
      } else {
        const response = await sendOpenChatImages(roomId, files);
        mixpanelTrack.chatMessageSent({
          roomType: "오픈채팅",
          roomId,
          messageType: "이미지",
          success: true,
        });
        setMessageList((current) => {
          const currentIds = new Set(current.map((message) => message.id));
          const newMessages = response.data
            .map(toMessageType)
            .filter((message) => !currentIds.has(message.id));
          return [...current, ...newMessages];
        });
      }
    } catch (error) {
      mixpanelTrack.chatMessageSendFailed({
        roomType: "오픈채팅",
        roomId,
        messageType: "이미지",
        socketConnected: true,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      console.error("사진 전송 실패:", error);
      void dialog.alert(
        t("roomExtra.photoFailAlert"),
      );
      throw error;
    }
  };

  const handleOpenMessageMenu = (message: MessageType, rect?: DOMRect) => {
    if (message.isSystem || message.isDeleted) return;
    setSelectedMessage(message);
    if (rect) {
      setMessageMenuAnchorRect({
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      });
    } else {
      setMessageMenuAnchorRect(null);
    }
    setMessageMenuOpen(true);
  };

  const handleConfirmDeleteMessage = async () => {
    if (!selectedMessage) return;
    setIsDeletingMessage(true);
    try {
      if (chatType === "roommate") {
        await deleteRoommateChatMessage(roomId, selectedMessage.id);
      } else {
        await deleteOpenChatMessage(roomId, selectedMessage.id);
      }
      setMessageList((prev) =>
        prev.map((m) =>
          m.id === selectedMessage.id
            ? {
                ...m,
                isDeleted: true,
                content: "삭제된 메시지입니다.",
                imageUrls: [],
              }
            : m,
        ),
      );
      if (editingMessage?.id === selectedMessage.id) {
        handleCancelEdit();
      }
      if (replyTarget?.messageId === selectedMessage.id) {
        setReplyTarget(null);
      }
      if (selectedImageMessageIdRef.current === selectedMessage.id) {
        setSelectedImageUrl(null);
        selectedImageMessageIdRef.current = null;
      }
      setDeleteConfirmOpen(false);
      setMessageMenuOpen(false);
    } catch (error) {
      console.error("메시지 삭제 실패:", error);
      void dialog.alert(t("roomExtra.deleteFailAlert"));
    } finally {
      setIsDeletingMessage(false);
    }
  };

  const handleReportMessage = async (reason: OpenChatReportReason) => {
    if (!selectedMessage) return;
    await reportOpenChatMessage(selectedMessage.id, reason);
    mixpanelTrack.chatMessageActionSubmitted({
      action: "신고",
      reason,
      success: true,
    });
    void dialog.alert(t("roomExtra.reportSuccessAlert"));
  };

  const handleKickSender = async () => {
    if (!selectedMessage?.senderId) return;
    await kickOpenChatParticipant(roomId, selectedMessage.senderId, "OTHER");
    mixpanelTrack.chatMessageActionSubmitted({
      action: "강퇴",
      success: true,
    });
    void dialog.alert(t("roomExtra.kickSuccessAlert"));
  };

  const handleAvatarClick = (msg: MessageType) => {
    if (
      msg.isBot ||
      msg.isSystem ||
      !msg.senderId ||
      msg.senderId === userId
    ) {
      return;
    }

    if (chatType === "open") {
      const found = participants.find((p) => p.userId === msg.senderId);
      const target: OpenChatParticipant = found ?? {
        userId: msg.senderId,
        nickname: msg.nickname || t("roomExtra.anonymous"),
        joinedAt: "",
        isHost: false,
        isAdmin: false,
      };
      setSelectedMember(target);
      setMemberActionSheetOpen(true);
    } else if (chatType === "personal" || chatType === "roommate") {
      const target: OpenChatParticipant = {
        userId: msg.senderId,
        nickname: msg.nickname || partnerName || t("roomExtra.partner"),
        joinedAt: "",
        isHost: false,
        isAdmin: false,
      };
      setSelectedMember(target);
      setMemberActionSheetOpen(true);
    }
  };

  const handleCreatePersonalChatFromSheet = async () => {
    if (!selectedMember) return;
    try {
      const response = await createPersonalOpenChatRoom({
        name: selectedMember.nickname.trim() || t("roomExtra.oneToOneDefault"),
        targetUserId: selectedMember.userId,
      });
      navigate(`/chat/personal/${response.data.roomId}`, {
        state: {
          partnerName: selectedMember.nickname,
          partnerId: selectedMember.userId,
        },
      });
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        const responseData = error.response.data as
          | { roomId?: number; data?: { roomId?: number } }
          | undefined;
        const conflictRoomId = Number(
          responseData?.roomId ?? responseData?.data?.roomId,
        );
        if (Number.isInteger(conflictRoomId) && conflictRoomId > 0) {
          navigate(`/chat/personal/${conflictRoomId}`, {
            state: {
              partnerName: selectedMember.nickname,
              partnerId: selectedMember.userId,
            },
          });
          return;
        }
      }
      console.error("1:1 채팅방 생성 실패:", error);
      void dialog.alert(t("roomExtra.createOneToOneFailAlert"));
    }
  };

  const handleTransferHostFromSheet = async () => {
    if (!selectedMember) return;
    const confirmed = await dialog.confirm({
      description: t("roomExtra.delegateConfirm", {
        nickname: selectedMember.nickname,
      }),
      confirmText: "위임하기",
    });
    if (!confirmed) {
      return;
    }
    try {
      await transferOpenChatHost(roomId, selectedMember.userId);
      setIsOpenChatHost(false);
      const res = await getOpenChatParticipants(roomId);
      setParticipants(res.data.participants);
      void dialog.alert(t("roomExtra.delegateSuccessAlert"));
    } catch (error) {
      console.error("방장 위임 실패:", error);
      void dialog.alert(t("roomExtra.delegateFailAlert"));
    }
  };

  const handleKickUserFromSheet = async () => {
    if (!selectedMember) return;
    const confirmed = await dialog.confirm({
      description: t("roomExtra.kickConfirm", {
        nickname: selectedMember.nickname,
      }),
      confirmText: "내보내기",
      confirmVariant: "danger",
    });
    if (!confirmed) return;
    try {
      await kickOpenChatParticipant(roomId, selectedMember.userId, "OTHER");
      const res = await getOpenChatParticipants(roomId);
      setParticipants(res.data.participants);
      void dialog.alert(t("roomExtra.kickSuccessAlert"));
    } catch (error) {
      console.error("참여자 강퇴 실패:", error);
      void dialog.alert(t("roomExtra.kickFailAlert"));
    }
  };

  const handleBlockUserFromSheet = async () => {
    if (!selectedMember) return;
    const confirmed = await dialog.confirm({
      description: t("roomExtra.blockConfirm", {
        nickname: selectedMember.nickname,
      }),
      confirmText: "차단하기",
      confirmVariant: "danger",
    });
    if (!confirmed) {
      return;
    }
    try {
      await blockUser(selectedMember.userId);
      mixpanelTrack.chatMemberAction({ roomId, action: "사용자 차단", success: true });
      setIsBlockedPartner(true);
      void dialog.alert(t("roomExtra.blockSuccessAlert", { nickname: selectedMember.nickname }));
    } catch (error) {
      mixpanelTrack.chatMemberAction({ roomId, action: "사용자 차단", success: false });
      console.error("사용자 차단 실패:", error);
      void dialog.alert(t("roomExtra.blockFailAlert"));
    }
  };

  const basePartnerName =
    chatType === "roommate" ? t("roomExtra.roommateChatType") : t("roomExtra.oneToOneType");
  const headerTitle =
    chatType === "open" ? openChatRoomName || t("roomExtra.openChatDefault") : basePartnerName;

  useSetHeader({
    title: headerTitle,
    titleBadge: chatType === "open" && isOpenChatHost ? t("roomExtra.hostBadge") : null,
    hamburgerOnClick: () => {
      navigate(`/chat/${chatType}/${roomId}/members`, {
        state: {
          partnerName,
          partnerId:
            chatType === "roommate"
              ? opponentIdRef.current
              : openChatOpponentIdRef.current,
          partnerProfileImageUrl,
          roomId,
          roomName: openChatRoomName,
          roomDescription: routeRoomDescription,
          room: routeRoom
            ? {
                ...routeRoom,
                recruitmentStatus: currentRoomRecruitmentStatus,
                isJoinable: currentRoomRecruitmentStatus !== "CLOSED",
              }
            : undefined,
        },
      });
    },
  });

  // 날짜 포맷 함수 (YYYY년 M월 D일)
  const formatDateLine = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
  };

  // 날짜 비교 함수
  const isSameDate = (date1: string, date2: string) => {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const isSameMinute = (date1: string, date2: string) => {
    const firstTime = new Date(date1).getTime();
    const secondTime = new Date(date2).getTime();

    if (Number.isNaN(firstTime) || Number.isNaN(secondTime)) return false;

    return Math.floor(firstTime / 60_000) === Math.floor(secondTime / 60_000);
  };

  const isRegularBubbleMessage = (message: MessageType) => {
    if (
      message.isSystem ||
      message.isBot ||
      message.type === "ROOM_LINK" ||
      message.type === "STUDENT_ID_REQUEST"
    ) {
      return false;
    }

    return !(
      chatType === "roommate" &&
      parseLegacyRoommateShareMessage(message.content).type
    );
  };

  const isSameMessageSender = (
    firstMessage: MessageType,
    secondMessage: MessageType,
  ) => {
    if (firstMessage.sender !== secondMessage.sender) return false;
    if (firstMessage.sender === "me") return true;

    if (
      typeof firstMessage.senderId === "number" &&
      typeof secondMessage.senderId === "number"
    ) {
      return firstMessage.senderId === secondMessage.senderId;
    }

    if (firstMessage.nickname && secondMessage.nickname) {
      return firstMessage.nickname === secondMessage.nickname;
    }

    return chatType === "roommate" || chatType === "personal";
  };

  const handleRequestShareClick = async () => {
    setMenuOpen(false);
    if (chatType !== "roommate" && chatType !== "personal") return;
    if (isChatBlocked) {
      void dialog.alert(blockedChatMessage);
      return;
    }

    const targetId =
      chatType === "roommate"
        ? opponentIdRef.current
        : openChatOpponentIdRef.current;

    if (!targetId) {
      void dialog.alert(t("roomExtra.loadingPartnerAlert"));
      return;
    }
    const confirmedShare = await dialog.confirm({
      description: t("roomExtra.shareIdConfirm"),
      confirmText: "요청하기",
    });
    if (!confirmedShare) return;

    try {
      const res = await requestStudentIdDisclosure(roomId, targetId);
      const { requestId } = res.data;

      if (chatType === "roommate") {
        setRoommateDisclosureStatus({
          status: "PENDING_SENT",
          requestId,
          targetStudentNumber: null,
        });
        appendCustomMessageLocal(`[STUDENT_ID_SHARE_REQUEST:${requestId}]`);
      } else {
        const now = new Date();
        setOpenChatDisclosureStatus({
          status: "PENDING_SENT",
          requestId,
          targetStudentNumber: null,
        });
        setMessageList((current) => [
          ...current,
          {
            id: Date.now(),
            sender: "me",
            senderId: userId,
            content: "학번 공개를 요청했어요.",
            type: "STUDENT_ID_REQUEST",
            disclosureRequestId: requestId,
            time: now.toLocaleTimeString("ko-KR", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            }),
            createdAt: now.toISOString(),
          },
        ]);
      }
    } catch (error) {
      console.error("학번 공유 요청 실패:", error);
      void dialog.alert(
        t("roomExtra.shareIdFailAlert"),
      );
    }
  };

  const handleJoinLinkedRoom = async (message: MessageType) => {
    const linkedRoomId = message.linkedRoomId;
    if (!linkedRoomId || joiningLinkedRoomId) return;

    setJoiningLinkedRoomId(linkedRoomId);
    const targetRoomName = message.linkedRoomName ?? t("roomExtra.groupRoomDefault");
    const isClosed =
      message.linkedRoomRecruitmentStatus === "CLOSED" ||
      Boolean(message.linkedRoomRecruitmentClosed);

    try {
      // 1. 이미 참여 중인 방인지 로컬 스토어 캐시에서 1차 확인
      let myRooms = useChatListStore.getState().roomsByTab.MY ?? [];
      let isAlreadyJoined = myRooms.some((r) => r.roomId === linkedRoomId);

      // 2. 스토어에 없다면 서버의 최신 참여 목록(MY)을 조회하여 2차 확인
      if (!isAlreadyJoined) {
        try {
          const myRoomsRes = await getOpenChatRooms("MY", 0, 100);
          myRooms = myRoomsRes.data.content || [];
          useChatListStore.getState().setTabRooms("MY", myRooms);
          isAlreadyJoined = myRooms.some((r) => r.roomId === linkedRoomId);
        } catch (err) {
          console.warn("내 채팅방 목록 확인 실패:", err);
        }
      }

      // 3. 기존 참여자라면 모집 마감 여부와 무관하게 바로 방으로 이동하여 대화 가능
      if (isAlreadyJoined) {
        navigate(`/chat/open/${linkedRoomId}`, {
          state: {
            roomName: targetRoomName,
            roomDescription: message.linkedRoomDescription,
          },
        });
        return;
      }

      // 4. 미참여자인데 모집 마감 상태인 경우: 신규 참여자 진입 차단 안내 모달 노출
      if (isClosed) {
        setRecruitmentClosedModalOpen(true);
        return;
      }

      // 5. 미참여자이고 모집 중인 경우: 신규 참여 API 호출 후 입장
      const response = await joinOpenChatRoom(linkedRoomId);
      const targetRoomId = response.data.roomId ?? linkedRoomId;
      const resolvedName = response.data.name ?? targetRoomName;

      navigate(`/chat/open/${targetRoomId}`, {
        state: {
          roomName: resolvedName,
          roomDescription: message.linkedRoomDescription,
        },
      });
    } catch (error) {
      console.error("파생 톡방 입장 실패:", error);
      if (isAxiosError(error)) {
        const errorMsg = String(error.response?.data?.message || "");

        // 서버에서 이미 참여한 방이라는 응답을 반환한 경우 기존 참여자로 처리하여 바로 입장
        if (
          errorMsg.includes("이미") ||
          errorMsg.includes("참여") ||
          (error.response?.status === 409 && errorMsg.includes("참여"))
        ) {
          navigate(`/chat/open/${linkedRoomId}`, {
            state: {
              roomName: targetRoomName,
              roomDescription: message.linkedRoomDescription,
            },
          });
          return;
        }

        if (
          error.response?.status === 400 ||
          error.response?.status === 403 ||
          errorMsg.includes("마감") ||
          errorMsg.includes("모집") ||
          isClosed
        ) {
          setRecruitmentClosedModalOpen(true);
          return;
        }
        if (error.response?.status === 409) {
          void dialog.alert(t("roomExtra.fullGroupAlert"));
        } else {
          void dialog.alert(t("roomExtra.cannotEnterGroupAlert"));
        }
      } else {
        void dialog.alert(t("roomExtra.cannotEnterGroupAlert"));
      }
    } finally {
      setJoiningLinkedRoomId(null);
    }
  };

  const handleRoommateBoardClick = async () => {
    if (!roommateBoardLink) return;

    if (roommateBoardLink.title === "삭제된 게시물입니다") {
      void dialog.alert(t("room.deletedPost"));
      return;
    }

    if (roommateBoardLink.boardId) {
      navigate(`/roommate/list/${roommateBoardLink.boardId}`);
      return;
    }

    navigate("/roommate/list/opponent", {
      state: {
        roomId,
        partnerName,
      },
    });
  };

  return (
    <S.ChatPageWrapper>
      {/* 배경 그라데이션 SVG */}
      <S.BackgroundImage />

      {/* 상단 고정 영역 (Flex Item) */}
      <S.FixedHeaderContainer>
        {chatType === "roommate" && (
          <ChatInfo
            selectedTab={typeString}
            partnerName={partnerName}
            roomId={roomId}
            isChatted={messageList.length > 0}
            boardTitle={roommateBoardLink?.title}
            onBoardTitleClick={handleRoommateBoardClick}
            isMyRoommate={isMyRoommateState}
            isBlocked={isChatBlocked}
          />
        )}
        {chatType === "open" && isDerivedRoom && (
          <S.RecruitmentStatusBar>
            <S.RecruitmentStatusLeft>
              <S.RecruitmentStatusBadge
                $isClosed={currentRoomRecruitmentStatus === "CLOSED"}
              >
                {currentRoomRecruitmentStatus === "CLOSED"
                  ? t("openChatExtra.closed")
                  : t("membersExtra.recruiting")}
              </S.RecruitmentStatusBadge>
              <S.RecruitmentStatusText>
                {currentRoomRecruitmentStatus === "CLOSED"
                  ? t("roomExtra.notRecruitingDesc")
                  : t("roomExtra.recruitingDesc")}
              </S.RecruitmentStatusText>
            </S.RecruitmentStatusLeft>
            {isOpenChatHost && (
              <S.RecruitmentStatusToggleButton
                type="button"
                $isClosed={currentRoomRecruitmentStatus === "CLOSED"}
                disabled={isUpdatingRecruitmentStatus}
                onClick={() =>
                  handleToggleRecruitmentStatus(
                    currentRoomRecruitmentStatus === "OPEN" ? "CLOSED" : "OPEN",
                  )
                }
              >
                {currentRoomRecruitmentStatus === "OPEN"
                  ? t("roomExtra.closeRecruitment")
                  : t("roomExtra.reopenRecruitment")}
              </S.RecruitmentStatusToggleButton>
            )}
          </S.RecruitmentStatusBar>
        )}
        {chatType === "open" && (
          <S.NoticeContainer
            ref={noticeRef}
            $hasStatusBar={isDerivedRoom}
          >
            <S.NoticeHeader
              onClick={() => setIsNoticeExpanded((prev) => !prev)}
            >
              <S.NoticeTitleArea>
                <S.InfoIconWrapper>
                  <Info size={20} color="#0958d9" />
                </S.InfoIconWrapper>
                <S.NoticeTitle>{t("roomExtra.roomDescTitle")}</S.NoticeTitle>
              </S.NoticeTitleArea>
              <S.ChevronWrapper $expanded={isNoticeExpanded}>
                <ChevronDown size={20} color="#8b8b8b" />
              </S.ChevronWrapper>
            </S.NoticeHeader>

            <S.NoticeBody $expanded={isNoticeExpanded}>
              <S.NoticeParagraph>
                {routeRoomDescription?.trim()
                  ? routeRoomDescription.replace(/\\n/g, "\n").trim()
                  : t("roomExtra.roomDescFallback")}
              </S.NoticeParagraph>
              {!routeRoomDescription?.trim() && (
                <>
                  <S.NoticeParagraph>
                    {t("roomExtra.roomDescExample")}
                  </S.NoticeParagraph>
                  <S.NoticeParagraph style={{ color: "#8b8b8b" }}>
                    {t("roomExtra.roomDescRule")}
                  </S.NoticeParagraph>
                </>
              )}
            </S.NoticeBody>
          </S.NoticeContainer>
        )}
      </S.FixedHeaderContainer>

      {/* 내부 스크롤 채팅 영역 (Flex Item, grow) */}
      <S.ChattingWrapper
        ref={scrollRef}
        onScroll={handleScroll}
        $chatType={chatType}
        $hasStatusBar={chatType === "open" && isDerivedRoom}
        data-mp-mask="true"
      >
        {isHistoryLoading ? (
          <LoadingSpinner message={t("roomExtra.loadingHistory")} />
        ) : (
          <>
            {isInitialScrollReady && hasNextMessages && (
              <div
                ref={topSentinelRef}
                style={{ height: "1px", width: "100%", pointerEvents: "none" }}
              />
            )}
            {isFetchingOlderMessages && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  padding: "10px 0",
                  gap: "8px",
                }}
              >
                <LoadingSpinner />
              </div>
            )}
            {messageList.map((msg, index) => {
              if (
                chatType === "roommate" &&
                parseStudentIdRequestPayload(msg.content)
              ) {
                return null;
              }

              // 날짜 구분선 표시 여부 확인
              let showDateLine = false;
              if (index === 0) {
                showDateLine = true;
              } else {
                const prevMsg = messageList[index - 1];
                if (!isSameDate(prevMsg.createdAt, msg.createdAt)) {
                  showDateLine = true;
                }
              }

              if (
                (msg.type === "ROOM_LINK" || msg.type === "REOPEN_CARD") &&
                msg.linkedRoomId
              ) {
                const isJoining = joiningLinkedRoomId === msg.linkedRoomId;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateLine && (
                      <S.DateDivider>
                        {formatDateLine(msg.createdAt)}
                      </S.DateDivider>
                    )}
                    <S.RoomLinkRow
                      id={`chat-msg-${msg.id}`}
                      $isHighlighted={highlightedMessageId === msg.id}
                    >
                      <DerivedRoomCardItem
                        msg={msg}
                        isJoining={isJoining}
                        onJoin={() => handleJoinLinkedRoom(msg)}
                        onOpenMenu={(rect) => handleOpenMessageMenu(msg, rect)}
                      />
                    </S.RoomLinkRow>
                  </React.Fragment>
                );
              }

              if (msg.isSystem) {
                if (
                  chatType === "open" &&
                  isOpenChatLeaveMessage(msg.content)
                ) {
                  return null;
                }

                return (
                  <React.Fragment key={msg.id}>
                    {showDateLine && (
                      <S.DateDivider>
                        {formatDateLine(msg.createdAt)}
                      </S.DateDivider>
                    )}
                    <S.ShareSystemMessage>{msg.content}</S.ShareSystemMessage>
                  </React.Fragment>
                );
              }

              if (msg.isBot) {
                const nextMessage = messageList[index + 1];
                const showMessageTime =
                  !nextMessage ||
                  !isRegularBubbleMessage(nextMessage) ||
                  !isSameMessageSender(msg, nextMessage) ||
                  !isSameMinute(msg.createdAt, nextMessage.createdAt);

                const isChatBuli = msg.nickname === "챗불이";

                return (
                  <React.Fragment key={msg.id}>
                    {showDateLine && (
                      <S.DateDivider>{formatDateLine(msg.createdAt)}</S.DateDivider>
                    )}
                    <ChatItemBot
                      content={msg.content}
                      time={msg.time}
                      showTime={showMessageTime}
                      isChatBuli={isChatBuli}
                      title={isChatBuli ? t("message.chatbuliName") : t("message.noticeBotName")}
                      subtitle={
                        isChatBuli
                          ? t("message.chatbuliDesc")
                          : t("message.noticeBotDesc")
                      }
                      onAskHere={
                        isChatBuli
                          ? () => handleSelectCommand()
                          : undefined
                      }
                      unreadCount={
                        chatType === "open" || chatType === "personal"
                          ? msg.unreadCount
                          : undefined
                      }
                    />
                  </React.Fragment>
                );
              }

              if (
                chatType === "personal" &&
                msg.type === "STUDENT_ID_REQUEST" &&
                msg.disclosureRequestId
              ) {
                const requestId = msg.disclosureRequestId;
                const isMe = msg.sender === "me";
                const isCurrentRequest =
                  openChatDisclosureStatus?.requestId === requestId;
                const normalizedStatus = isCurrentRequest
                  ? normalizeDisclosureStatus(openChatDisclosureStatus?.status)
                  : "";
                const isLatestRequest = !messageList
                  .slice(index + 1)
                  .some(
                    (message) =>
                      message.type === "STUDENT_ID_REQUEST" &&
                      message.disclosureRequestId,
                  );
                const isPending =
                  isLatestRequest &&
                  (!openChatDisclosureStatus ||
                    (isCurrentRequest &&
                      isPendingDisclosureStatus(normalizedStatus)));
                const isAccepted =
                  isCurrentRequest &&
                  ACCEPTED_DISCLOSURE_STATUSES.has(normalizedStatus);
                const isRejected =
                  isCurrentRequest &&
                  REJECTED_DISCLOSURE_STATUSES.has(normalizedStatus);
                const isCanceled =
                  isCurrentRequest &&
                  CANCELED_DISCLOSURE_STATUSES.has(normalizedStatus);

                const requestCardTitle = isMe
                  ? t("roomExtra.studentIdRequested")
                  : t("roomExtra.studentIdPrompt");

                const requestCardSubtitle = (
                  <>
                    <p>{t("roomExtra.studentIdShareDesc1")}</p>
                    <p>{t("roomExtra.studentIdShareDesc2")}</p>
                  </>
                );

                if (isAccepted) {
                  const successCard = (
                    <S.ShareSuccessCard>
                      <S.ShareSuccessTitle>
                        <CheckCircle2 size={20} color="#3B7CF6" />
                        {t("roomExtra.studentIdShared")}
                      </S.ShareSuccessTitle>
                      <S.ShareSuccessInfo>
                        <S.ShareSuccessInfoRow>
                          <span className="label">{t("common.me")}</span>
                          <span className="value">
                            {userInfo.studentNumber || t("common.unknown")}
                          </span>
                        </S.ShareSuccessInfoRow>
                        <S.ShareSuccessInfoRow>
                          <span className="label-other">{t("common.partner")}</span>
                          <span className="value">
                            {openChatOpponentStudentNumber || t("common.unknown")}
                          </span>
                        </S.ShareSuccessInfoRow>
                      </S.ShareSuccessInfo>
                    </S.ShareSuccessCard>
                  );

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>{successCard}</S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                if (isRejected) {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>
                        <S.ShareRejectedCard>
                          <XCircle size={20} aria-hidden="true" />
                          {t("roomExtra.studentIdDeclined")}
                        </S.ShareRejectedCard>
                      </S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                if (isCanceled) {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>
                        <S.ShareRejectedCard>
                          <XCircle size={20} aria-hidden="true" />
                          {t("roomExtra.studentIdCancelled")}
                        </S.ShareRejectedCard>
                      </S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                if (!isPending) {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>
                        <S.ShareRejectedCard>
                          <XCircle size={20} aria-hidden="true" />
                          {t("roomExtra.studentIdPrevRequest")}
                        </S.ShareRejectedCard>
                      </S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                return (
                  <React.Fragment key={msg.id}>
                    {showDateLine && (
                      <S.DateDivider>
                        {formatDateLine(msg.createdAt)}
                      </S.DateDivider>
                    )}
                    {isMe ? (
                      <S.ShareCardRowMy>
                        <S.ShareCardWrapper>
                          <S.ShareCardTextSection>
                            <S.ShareCardTitle>
                              {requestCardTitle}
                            </S.ShareCardTitle>
                            <S.ShareCardSubtitle>
                              {requestCardSubtitle}
                            </S.ShareCardSubtitle>
                          </S.ShareCardTextSection>
                          <S.ShareCardButtonGroup>
                            <S.ShareCardButton
                              $variant="secondary"
                              disabled={processingDisclosureId === requestId}
                              onClick={() => handleCancelShare(requestId)}
                            >
                              {processingDisclosureId === requestId
                                ? t("common.processingShort")
                                : t("common.cancel")}
                            </S.ShareCardButton>
                          </S.ShareCardButtonGroup>
                        </S.ShareCardWrapper>
                      </S.ShareCardRowMy>
                    ) : (
                      <S.ShareCardRowOther>
                        <S.ShareCardWrapper>
                          <S.ShareCardTextSection>
                            <S.ShareCardTitle>
                              {requestCardTitle}
                            </S.ShareCardTitle>
                            <S.ShareCardSubtitle>
                              {requestCardSubtitle}
                            </S.ShareCardSubtitle>
                          </S.ShareCardTextSection>
                          <S.ShareCardButtonGroup>
                            <S.ShareCardButton
                              $variant="secondary"
                              disabled={processingDisclosureId === requestId}
                              onClick={() => handleDeclineShare(requestId)}
                            >
                              {processingDisclosureId === requestId
                                ? t("common.processingShort")
                                : t("roomExtra.decline")}
                            </S.ShareCardButton>
                            <S.ShareCardButton
                              $variant="primary"
                              disabled={processingDisclosureId === requestId}
                              onClick={() => handleAcceptShare(requestId)}
                            >
                              {processingDisclosureId === requestId
                                ? t("common.processingShort")
                                : t("roomExtra.accept")}
                            </S.ShareCardButton>
                          </S.ShareCardButtonGroup>
                        </S.ShareCardWrapper>
                      </S.ShareCardRowOther>
                    )}
                  </React.Fragment>
                );
              }

              const parsed =
                chatType === "roommate"
                  ? parseLegacyRoommateShareMessage(msg.content)
                  : { type: null, requestId: null };

              if (parsed.type) {
                const isMe = msg.sender === "me";

                if (parsed.type === "REQUEST") {
                  const isResolved = messageList.slice(index + 1).some((m) => {
                    const p = parseLegacyRoommateShareMessage(m.content);
                    return (
                      p.requestId === parsed.requestId &&
                      (p.type === "CANCEL" ||
                        p.type === "DECLINE" ||
                        p.type === "ACCEPT")
                    );
                  });
                  const isCurrentRequest =
                    roommateDisclosureStatus?.requestId === parsed.requestId;
                  const normalizedRoommateStatus = isCurrentRequest
                    ? normalizeDisclosureStatus(
                        roommateDisclosureStatus?.status,
                      )
                    : "";
                  const isAccepted =
                    isCurrentRequest &&
                    ACCEPTED_DISCLOSURE_STATUSES.has(normalizedRoommateStatus);
                  const isRejected =
                    isCurrentRequest &&
                    REJECTED_DISCLOSURE_STATUSES.has(normalizedRoommateStatus);
                  const isCanceled =
                    isCurrentRequest &&
                    CANCELED_DISCLOSURE_STATUSES.has(normalizedRoommateStatus);
                  const isPending = roommateDisclosureStatus
                    ? isCurrentRequest &&
                      isPendingDisclosureStatus(normalizedRoommateStatus)
                    : !isResolved;

                  if (isResolved) {
                    return null;
                  }

                  if (isAccepted) {
                    return (
                      <React.Fragment key={msg.id}>
                        {showDateLine && (
                          <S.DateDivider>
                            {formatDateLine(msg.createdAt)}
                          </S.DateDivider>
                        )}
                        <S.ShareCardRowOther>
                          <S.ShareSuccessCard>
                            <S.ShareSuccessTitle>
                              <CheckCircle2 size={20} color="#3B7CF6" />
                              {t("roomExtra.studentIdShared")}
                            </S.ShareSuccessTitle>
                            <S.ShareSuccessInfo>
                              <S.ShareSuccessInfoRow>
                                <span className="label">{t("common.me")}</span>
                                <span className="value">
                                  {userInfo.studentNumber || t("common.unknown")}
                                </span>
                              </S.ShareSuccessInfoRow>
                              <S.ShareSuccessInfoRow>
                                <span className="label-other">{t("common.partner")}</span>
                                <span className="value">
                                  {roommateDisclosureStatus?.targetStudentNumber ||
                                    opponentStudentNumber ||
                                    t("common.unknown")}
                                </span>
                              </S.ShareSuccessInfoRow>
                            </S.ShareSuccessInfo>
                          </S.ShareSuccessCard>
                        </S.ShareCardRowOther>
                      </React.Fragment>
                    );
                  }

                  if (isRejected) {
                    return (
                      <React.Fragment key={msg.id}>
                        {showDateLine && (
                          <S.DateDivider>
                            {formatDateLine(msg.createdAt)}
                          </S.DateDivider>
                        )}
                        <S.ShareCardRowOther>
                          <S.ShareRejectedCard>
                            <XCircle size={20} aria-hidden="true" />
                            {t("roomExtra.studentIdDeclinedSimple")}
                          </S.ShareRejectedCard>
                        </S.ShareCardRowOther>
                      </React.Fragment>
                    );
                  }

                  if (isCanceled || !isPending) {
                    return null;
                  }

                  if (isMe) {
                    return (
                      <React.Fragment key={msg.id}>
                        {showDateLine && (
                          <S.DateDivider>
                            {formatDateLine(msg.createdAt)}
                          </S.DateDivider>
                        )}
                        <S.ShareCardRowMy>
                          <S.ShareCardWrapper>
                            <S.ShareCardTextSection>
                              <S.ShareCardTitle>
                                {t("roomExtra.studentIdRequested")}
                              </S.ShareCardTitle>
                              <S.ShareCardSubtitle>
                                <p>{t("roomExtra.studentIdShareDesc1")}</p>
                                <p>{t("roomExtra.studentIdShareDesc2")}</p>
                              </S.ShareCardSubtitle>
                            </S.ShareCardTextSection>
                            <S.ShareCardButtonGroup>
                              <S.ShareCardButton
                                $variant="secondary"
                                disabled={
                                  processingDisclosureId === parsed.requestId
                                }
                                onClick={() =>
                                  handleCancelShare(parsed.requestId!)
                                }
                              >
                                {processingDisclosureId === parsed.requestId
                                  ? t("common.processingShort")
                                  : t("common.cancel")}
                              </S.ShareCardButton>
                            </S.ShareCardButtonGroup>
                          </S.ShareCardWrapper>
                        </S.ShareCardRowMy>
                      </React.Fragment>
                    );
                  } else {
                    return (
                      <React.Fragment key={msg.id}>
                        {showDateLine && (
                          <S.DateDivider>
                            {formatDateLine(msg.createdAt)}
                          </S.DateDivider>
                        )}
                        <S.ShareCardRowOther>
                          <S.ShareCardWrapper>
                            <S.ShareCardTextSection>
                              <S.ShareCardTitle>
                                {t("roomExtra.studentIdPrompt")}
                              </S.ShareCardTitle>
                              <S.ShareCardSubtitle>
                                <p>{t("roomExtra.studentIdShareDesc1")}</p>
                                <p>{t("roomExtra.studentIdShareDesc2")}</p>
                              </S.ShareCardSubtitle>
                            </S.ShareCardTextSection>
                            <S.ShareCardButtonGroup>
                              <S.ShareCardButton
                                $variant="secondary"
                                disabled={
                                  processingDisclosureId === parsed.requestId
                                }
                                onClick={() =>
                                  handleDeclineShare(parsed.requestId!)
                                }
                              >
                                {processingDisclosureId === parsed.requestId
                                  ? t("common.processingShort")
                                  : t("roomExtra.decline")}
                              </S.ShareCardButton>
                              <S.ShareCardButton
                                $variant="primary"
                                disabled={
                                  processingDisclosureId === parsed.requestId
                                }
                                onClick={() =>
                                  handleAcceptShare(parsed.requestId!)
                                }
                              >
                                {processingDisclosureId === parsed.requestId
                                  ? t("common.processingShort")
                                  : t("roomExtra.accept")}
                              </S.ShareCardButton>
                            </S.ShareCardButtonGroup>
                          </S.ShareCardWrapper>
                        </S.ShareCardRowOther>
                      </React.Fragment>
                    );
                  }
                }

                if (parsed.type === "ACCEPT") {
                  let myNum = "";
                  let partnerNum = "";
                  if (
                    parsed.acceptorStudentNumber &&
                    parsed.requesterStudentNumber
                  ) {
                    if (isMe) {
                      myNum = parsed.acceptorStudentNumber;
                      partnerNum = parsed.requesterStudentNumber;
                    } else {
                      myNum = parsed.requesterStudentNumber;
                      partnerNum = parsed.acceptorStudentNumber;
                    }
                  } else {
                    myNum = userInfo.studentNumber;
                    partnerNum = opponentStudentNumber;
                  }

                  const cardContent = (
                    <S.ShareSuccessCard>
                      <S.ShareSuccessTitle>
                        <CheckCircle2 size={20} color="#3B7CF6" />
                        {t("roomExtra.studentIdShared")}
                      </S.ShareSuccessTitle>
                      <S.ShareSuccessInfo>
                        <S.ShareSuccessInfoRow>
                          <span className="label">{t("common.me")}</span>
                          <span className="value">{myNum || t("common.unknown")}</span>
                        </S.ShareSuccessInfoRow>
                        <S.ShareSuccessInfoRow>
                          <span className="label-other">{t("common.partner")}</span>
                          <span className="value">
                            {partnerNum || t("common.unknown")}
                          </span>
                        </S.ShareSuccessInfoRow>
                      </S.ShareSuccessInfo>
                    </S.ShareSuccessCard>
                  );

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>{cardContent}</S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                if (parsed.type === "DECLINE") {
                  return (
                    <React.Fragment key={msg.id}>
                      {showDateLine && (
                        <S.DateDivider>
                          {formatDateLine(msg.createdAt)}
                        </S.DateDivider>
                      )}
                      <S.ShareCardRowOther>
                        <S.ShareRejectedCard>
                          <XCircle size={20} aria-hidden="true" />
                          {t("roomExtra.studentIdDeclinedSimple")}
                        </S.ShareRejectedCard>
                      </S.ShareCardRowOther>
                    </React.Fragment>
                  );
                }

                if (parsed.type === "CANCEL") {
                  return null;
                }
              }

              const nextMessage = messageList[index + 1];
              const previousMessage = messageList[index - 1];
              const showMessageTime =
                !nextMessage ||
                !isRegularBubbleMessage(nextMessage) ||
                !isSameMessageSender(msg, nextMessage) ||
                !isSameMinute(msg.createdAt, nextMessage.createdAt);
              const showSenderInfo =
                !previousMessage ||
                !isRegularBubbleMessage(previousMessage) ||
                !isSameMessageSender(previousMessage, msg) ||
                !isSameMinute(previousMessage.createdAt, msg.createdAt);

              const replyThumbnailUrl = msg.replySource
                ? msg.replySource.imageUrl ??
                  msg.replySource.thumbnailUrl ??
                  messageThumbnailMap.get(msg.replySource.replyToMessageId) ??
                  thumbnailCacheRef.current.get(
                    msg.replySource.replyToMessageId,
                  ) ??
                  (msg.replySource.contentPreview?.startsWith("http")
                    ? msg.replySource.contentPreview
                    : undefined)
                : undefined;

              return (
                <React.Fragment key={msg.id}>
                  {showDateLine && (
                    <S.DateDivider>
                      {formatDateLine(msg.createdAt)}
                    </S.DateDivider>
                  )}
                  <S.MessageItemContainer
                    id={`chat-msg-${msg.id}`}
                    $isHighlighted={highlightedMessageId === msg.id}
                  >
                    {msg.sender === "me" ? (
                      <ChatItemMy
                        content={msg.content}
                        time={msg.time}
                        showTime={showMessageTime}
                        imageUrls={msg.imageUrls}
                        isBotQuestion={msg.isBotQuestion}
                        isDeleted={msg.isDeleted}
                        isEdited={msg.isEdited}
                        replySource={msg.replySource}
                        replyThumbnailUrl={replyThumbnailUrl}
                        onQuoteClick={handleScrollToMessage}
                        unreadCount={
                          chatType === "open" || chatType === "personal"
                            ? msg.unreadCount
                            : chatType === "roommate" && msg.isRead === false
                              ? 1
                              : undefined
                        }
                        onMessageClick={(rect) => handleOpenMessageMenu(msg, rect)}
                        onImageClick={(url) => {
                          selectedImageMessageIdRef.current = msg.id;
                          setSelectedImageUrl(url);
                        }}
                        onSwipeReply={() => handleStartReply(msg)}
                      />
                    ) : (
                      <ChatItemOtherPerson
                        content={msg.content}
                        time={msg.time}
                        showTime={showMessageTime}
                        showSenderInfo={showSenderInfo}
                        userImageUrl={msg.userImageUrl}
                        senderName={
                          chatType === "open" || chatType === "personal"
                            ? msg.nickname || t("common.anonymousZeroOne")
                            : msg.nickname || partnerName || t("common.partner")
                        }
                        imageUrls={msg.imageUrls}
                        isBotQuestion={msg.isBotQuestion}
                        isDeleted={msg.isDeleted}
                        isEdited={msg.isEdited}
                        replySource={msg.replySource}
                        replyThumbnailUrl={replyThumbnailUrl}
                        onQuoteClick={handleScrollToMessage}
                        unreadCount={
                          chatType === "open" || chatType === "personal"
                            ? msg.unreadCount
                            : undefined
                        }
                        onMessageClick={(rect) => handleOpenMessageMenu(msg, rect)}
                        onImageClick={(url) => {
                          selectedImageMessageIdRef.current = msg.id;
                          setSelectedImageUrl(url);
                        }}
                        onAvatarClick={() => handleAvatarClick(msg)}
                        onSwipeReply={() => handleStartReply(msg)}
                      />
                    )}
                  </S.MessageItemContainer>
                </React.Fragment>
              );
            })}
          </>
        )}
      </S.ChattingWrapper>

      {/* 하단 플로팅 입력 바 */}
      <S.FloatingInputContainer ref={menuContainerRef}>
        {editingMessage ? (
          <ChatEditPreviewBar
            message={editingMessage}
            onCancel={handleCancelEdit}
          />
        ) : replyTarget ? (
          <ChatReplyPreviewBar
            replyTarget={replyTarget}
            onCancel={() => setReplyTarget(null)}
          />
        ) : null}
        <S.FloatingInputArea>
        <div style={{ position: "relative", display: "inline-flex" }}>
          {chatType === "roommate" &&
            !isChatBlocked &&
            showStudentIdTooltip && (
              <TooltipMessage
                message={t("roomExtra.emptyShareHint")}
                onClose={handleCloseStudentIdTooltip}
                position={"top"}
                align={"left"}
                width={"max-content"}
              />
            )}
          <S.PlusButton
            type="button"
            disabled={isChatBlocked}
            aria-label={
              isChatBlocked
                ? blockedChatMessage
                : t("roomExtra.extraFeaturesAria")
            }
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <Plus size={24} />
          </S.PlusButton>
        </div>

        {menuOpen && (
          <S.FloatingMenu>
            <S.FloatingMenuItem
              onClick={() => {
                setMenuOpen(false);
                handleSelectCommand();
              }}
            >
              <S.FloatingMenuIcon src={ChatBuliLogo} alt="" />
              {t("message.askChatbuli")}
            </S.FloatingMenuItem>
            <S.FloatingMenuItem
              onClick={() => {
                setMenuOpen(false);
                setPhotoSheetOpen(true);
              }}
            >
              {t("roomExtra.attachPhoto")}
            </S.FloatingMenuItem>
            {chatType === "open" ? (
              <S.FloatingMenuItem
                onClick={() => {
                  setMenuOpen(false);
                  navigate(`/chat/open/create?originRoomId=${roomId}`);
                }}
              >
                {t("roomExtra.createDerivedRoom")}
              </S.FloatingMenuItem>
            ) : chatType === "roommate" || chatType === "personal" ? (
              <S.FloatingMenuItem onClick={handleRequestShareClick}>
                {t("membersExtra.shareStudentId")}
              </S.FloatingMenuItem>
            ) : null}
          </S.FloatingMenu>
        )}

        {isSlashMenuOpen && !isChatBuliActive && (
          <S.SlashMenuContainer ref={slashMenuContainerRef}>
            <S.SlashMenuHeader>{t("roomExtra.slashHeader")}</S.SlashMenuHeader>
            <S.SlashMenuItem
              type="button"
              onClick={() => handleSelectCommand()}
            >
              <S.SlashIconWrapper>
                <img src={ChatBuliLogo} alt={t("message.chatbuliName")} />
              </S.SlashIconWrapper>
              <S.SlashMeta>
                <S.SlashName>{t("roomExtra.slashChatbuli")}</S.SlashName>
                <S.SlashDescription>
                  {t("roomExtra.slashChatbuliDesc")}
                </S.SlashDescription>
              </S.SlashMeta>
            </S.SlashMenuItem>
          </S.SlashMenuContainer>
        )}

        <S.InputWrapper>
          {isChatBuliActive && (
            <S.InputBadge>
              <img src={ChatBuliLogo} alt="" />
              <span>{t("roomExtra.slashChatbuli")}</span>
              <button
                type="button"
                onClick={() => {
                  setIsChatBuliActive(false);
                  inputRef.current?.focus();
                }}
                aria-label={t("roomExtra.cancelCommandAria")}
              >
                <X size={12} />
              </button>
            </S.InputBadge>
          )}

          <S.FloatingInput
            $hasBadge={isChatBuliActive}
            data-mp-mask="true"
            placeholder={
              isChatBlocked
                ? blockedChatMessage
                : isChatBuliActive
                  ? t("roomExtra.inputAskPlaceholder")
                  : editingMessage
                    ? t("roomExtra.inputEditPlaceholder")
                    : t("roomExtra.inputDefaultPlaceholder")
            }
            disabled={isChatBlocked}
            ref={inputRef}
            onInput={handleInput}
            rows={1}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleInputKeyDown}
          />
        </S.InputWrapper>
        <S.SendCircleButton
          type="button"
          disabled={isChatBlocked}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSendMessage}
        >
          <ArrowRight size={20} color="white" />
        </S.SendCircleButton>
      </S.FloatingInputArea>
    </S.FloatingInputContainer>

      <PhotoAttachmentBottomSheet
        open={photoSheetOpen}
        onOpenChange={setPhotoSheetOpen}
        onSend={handleSendImages}
      />

      <ChatMessageMenuModal
        open={messageMenuOpen}
        onClose={() => setMessageMenuOpen(false)}
        isMyMessage={selectedMessage?.sender === "me"}
        isImageMessage={Boolean(selectedMessage?.imageUrls?.length)}
        isDerivedRoomCard={
          selectedMessage?.type === "ROOM_LINK" ||
          selectedMessage?.type === "REOPEN_CARD" ||
          Boolean(selectedMessage?.linkedRoomId)
        }
        anchorRect={messageMenuAnchorRect}
        onReply={() => {
          if (selectedMessage) {
            handleStartReply(selectedMessage);
          }
        }}
        onDelete={() => {
          setMessageMenuOpen(false);
          setDeleteConfirmOpen(true);
        }}
        onEdit={() => {
          if (selectedMessage) {
            handleStartEdit(selectedMessage);
          }
        }}
        onReport={() => {
          setMessageMenuOpen(false);
          setMessageSheetOpen(true);
        }}
      />

      <MessageDeleteConfirmModal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDeleteMessage}
        isDeleting={isDeletingMessage}
      />

      <RecruitmentClosedModal
        open={recruitmentClosedModalOpen}
        onClose={() => setRecruitmentClosedModalOpen(false)}
      />

      <ChatMessageActionSheet
        open={messageSheetOpen}
        onOpenChange={setMessageSheetOpen}
        senderName={selectedMessage?.nickname || t("common.anonymous")}
        content={selectedMessage?.content || t("common.photo")}
        canKick={isOpenChatHost}
        onReport={handleReportMessage}
        onKick={handleKickSender}
      />

      <ChatMemberActionSheet
        open={memberActionSheetOpen}
        onOpenChange={setMemberActionSheetOpen}
        selectedUser={selectedMember}
        chatType={chatType || "open"}
        isHost={isOpenChatHost}
        isBlocked={isBlockedPartner}
        onBlockUser={handleBlockUserFromSheet}
        onCreatePersonalChat={handleCreatePersonalChatFromSheet}
        onTransferHost={handleTransferHostFromSheet}
        onKickUser={handleKickUserFromSheet}
        onRequestStudentIdDisclosure={handleRequestShareClick}
      />

      <ImageViewerModal
        imageUrl={selectedImageUrl}
        onClose={() => {
          setSelectedImageUrl(null);
          selectedImageMessageIdRef.current = null;
        }}
      />

      <RecruitmentReopenModal
        open={reopenConfirmModalOpen}
        onCancel={() => setReopenConfirmModalOpen(false)}
        onConfirm={async () => {
          setReopenConfirmModalOpen(false);
          await executeRecruitmentStatusChange("OPEN");
        }}
      />
    </S.ChatPageWrapper>
  );
}
