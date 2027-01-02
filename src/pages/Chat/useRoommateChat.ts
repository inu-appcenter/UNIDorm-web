import {
  Client,
  type IMessage,
  type StompHeaders,
  type StompSubscription,
} from "@stomp/stompjs";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RoommateChat } from "@/types/chats";
import { mixpanelTrack } from "@/utils/mixpanel";

interface ChatMessage {
  roommateChattingRoomId: number;
  content: string;
  replyToMessageId?: number | null;
}

type MessageId = string | number;

interface RoommateReadEvent {
  messageId?: MessageId;
  readMessageId?: MessageId;
  lastReadMessageId?: MessageId;
  roommateChatId?: MessageId;
  messageIds?: MessageId[];
  readMessageIds?: MessageId[];
  roommateChatIds?: MessageId[];
  unreadCount?: number;
  read?: boolean;
  isRead?: boolean;
  data?: unknown;
}

interface RoommateReadUpdate {
  messageIds: MessageId[];
  lastReadMessageId?: MessageId;
}

interface UseRoommateChatProps {
  roomId: number;
  userId: number;
  token?: string;
  enabled?: boolean;
  onMessage: (msg: RoommateChat) => void;
  onRead?: (update: RoommateReadUpdate) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

const parseFrameBody = (frame: IMessage): unknown => {
  try {
    return JSON.parse(frame.body);
  } catch (error) {
    console.error("룸메이트 WebSocket 메시지 파싱 실패:", error);
    return null;
  }
};

const isMessageId = (value: unknown): value is MessageId =>
  typeof value === "string" || typeof value === "number";

const normalizeReadEvent = (payload: unknown): RoommateReadUpdate => {
  if (Array.isArray(payload)) {
    const messageIds = payload.filter(isMessageId);
    return {
      messageIds,
    };
  }

  if (isMessageId(payload)) {
    return {
      messageIds: [payload],
    };
  }

  if (!payload || typeof payload !== "object") {
    return { messageIds: [] };
  }

  const event = payload as RoommateReadEvent;
  if (event.data !== undefined) {
    return normalizeReadEvent(event.data);
  }

  const ids = event.readMessageIds ?? event.messageIds ?? event.roommateChatIds;

  if (Array.isArray(ids)) {
    const messageIds = ids.filter(isMessageId);
    return {
      messageIds,
      lastReadMessageId: event.lastReadMessageId,
    };
  }

  // 일부 서버 버전은 오픈채팅과 같은 단일 메시지 읽음 이벤트를 보낸다.
  // 1:1 룸메이트 채팅에서는 unreadCount가 0일 때 상대방이 읽은 상태다.
  const lastReadMessageId =
    event.lastReadMessageId ??
    event.readMessageId ??
    event.messageId ??
    event.roommateChatId;

  if (
    isMessageId(lastReadMessageId) &&
    (event.unreadCount === undefined || event.unreadCount === 0)
  ) {
    return {
      messageIds: [lastReadMessageId],
      lastReadMessageId: event.lastReadMessageId,
    };
  }

  // 메시지 ID가 없는 이벤트만으로는 상대방이 실제로 읽었다고 판단하지 않는다.
  return { messageIds: [] };
};

export const useRoommateChat = ({
  roomId,
  userId,
  token,
  enabled = true,
  onMessage,
  onRead,
  onConnect,
  onDisconnect,
}: UseRoommateChatProps) => {
  const clientRef = useRef<Client | null>(null);
  const messageSubscriptionRef = useRef<StompSubscription | null>(null);
  const readSubscriptionRefs = useRef<StompSubscription[]>([]);
  const [connected, setConnected] = useState(false);

  const onMessageRef = useRef(onMessage);
  const onReadRef = useRef(onRead);
  const onConnectRef = useRef(onConnect);
  const onDisconnectRef = useRef(onDisconnect);

  useEffect(() => {
    onMessageRef.current = onMessage;
    onReadRef.current = onRead;
    onConnectRef.current = onConnect;
    onDisconnectRef.current = onDisconnect;
  }, [onConnect, onDisconnect, onMessage, onRead]);

  const disconnect = useCallback(() => {
    const client = clientRef.current;
    const messageSubscription = messageSubscriptionRef.current;
    const readSubscriptions = [...readSubscriptionRefs.current];

    clientRef.current = null;
    messageSubscriptionRef.current = null;
    readSubscriptionRefs.current = [];
    setConnected(false);

    if (!client) return;

    if (client.connected) {
      try {
        messageSubscription?.unsubscribe();
        readSubscriptions.forEach((subscription) => {
          subscription.unsubscribe();
        });
      } catch (error) {
        console.error("룸메이트 채팅 구독 해제 실패:", error);
      }
    }

    void client.deactivate().finally(() => {
      onDisconnectRef.current?.();
    });
  }, []);

  const connect = useCallback(() => {
    if (clientRef.current?.active) return;
    if (
      !enabled ||
      !token ||
      !Number.isFinite(roomId) ||
      roomId <= 0 ||
      userId <= 0
    ) {
      return;
    }

    const authorizationHeaders: StompHeaders = token
      ? { Authorization: `Bearer ${token}` }
      : {};
    const client = new Client({
      brokerURL: `wss://${import.meta.env.VITE_API_SUBDOMAIN}.inuappcenter.kr/ws-stomp`,
      connectHeaders: authorizationHeaders,
      reconnectDelay: 5_000,
      heartbeatIncoming: 10_000,
      heartbeatOutgoing: 10_000,
      onConnect: () => {
        setConnected(true);
        mixpanelTrack.chatSocketStatusChanged({
          status: "연결 성공",
          roomType: "룸메이트채팅",
          roomId,
        });

        messageSubscriptionRef.current = client.subscribe(
          `/sub/roommate/chat/${roomId}`,
          (frame) => {
            const payload = parseFrameBody(frame) as (Record<string, unknown> & { eventType?: string; messageIds?: number[] }) | null;
            if (!payload) return;

            if (payload.eventType === "MESSAGE_READ") {
              const ids = payload.messageIds;
              if (Array.isArray(ids)) {
                onReadRef.current?.({ messageIds: ids });
              }
              return;
            }

            onMessageRef.current(payload as unknown as RoommateChat);
          },
          authorizationHeaders,
        );

        if (onReadRef.current) {
          const handleReadFrame = (frame: IMessage) => {
            const update = normalizeReadEvent(parseFrameBody(frame));
            if (
              update.messageIds.length > 0 ||
              update.lastReadMessageId !== undefined
            ) {
              onReadRef.current?.(update);
            }
          };

          // 이 채널은 상대방이 현재 사용자가 보낸 메시지를 읽었을 때
          // 해당 메시지 ID를 전달하는 룸메이트 전용 사용자 채널이다.
          readSubscriptionRefs.current = [
            `/sub/roommate/chat/read/${roomId}/user/${userId}`,
          ].map((destination) =>
            client.subscribe(
              destination,
              handleReadFrame,
              authorizationHeaders,
            ),
          );
        }

        onConnectRef.current?.();
      },
      onStompError: (frame) => {
        console.error(
          "룸메이트 STOMP 오류:",
          frame.headers.message || frame.body,
        );
        mixpanelTrack.chatSocketStatusChanged({
          status: "연결 실패",
          roomType: "룸메이트채팅",
          roomId,
          errorMessage: String(frame.headers.message || frame.body || "STOMP 오류"),
        });
      },
      onWebSocketError: (error) => {
        console.error("룸메이트 WebSocket 오류:", error);
        mixpanelTrack.chatSocketStatusChanged({
          status: "연결 실패",
          roomType: "룸메이트채팅",
          roomId,
          errorMessage: error instanceof Error ? error.message : "룸메이트 WebSocket 오류",
        });
      },
      onWebSocketClose: (event) => {
        setConnected(false);
        mixpanelTrack.chatSocketStatusChanged({
          status: "연결 끊김",
          roomType: "룸메이트채팅",
          roomId,
          closeCode: event?.code,
          closeReason: event?.reason || undefined,
        });
        // reconnectDelay가 설정되어 있어 예기치 않은 종료 시 자동 재연결된다.
      },
    });

    clientRef.current = client;
    client.activate();
  }, [enabled, roomId, token, userId]);

  const waitForConnection = useCallback((timeoutMs = 3000): Promise<boolean> => {
    if (clientRef.current?.connected) return Promise.resolve(true);

    connect();

    return new Promise((resolve) => {
      const startTime = Date.now();
      const interval = setInterval(() => {
        if (clientRef.current?.connected) {
          clearInterval(interval);
          resolve(true);
        } else if (Date.now() - startTime >= timeoutMs) {
          clearInterval(interval);
          resolve(false);
        }
      }, 100);
    });
  }, [connect]);

  const sendMessage = useCallback(
    async (
      content: string,
      replyToMessageId?: number | null,
    ): Promise<boolean> => {
      const isReady = await waitForConnection(8000);
      if (!isReady || !clientRef.current?.connected) {
        console.warn("❌ Roommate WebSocket is not connected after retry.");
        mixpanelTrack.chatMessageSendFailed({
          roomType: "룸메이트채팅",
          roomId,
          messageType: "텍스트",
          socketConnected: false,
          errorMessage: "재시도 후에도 룸메이트 소켓이 연결되지 않았습니다.",
        });
        return false;
      }

      const message: ChatMessage = {
        roommateChattingRoomId: roomId,
        content,
        ...(replyToMessageId ? { replyToMessageId } : {}),
      };

      try {
        clientRef.current.publish({
          destination: "/pub/roommate/socketchat",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: JSON.stringify(message),
        });
        return true;
      } catch (err) {
        console.error("Roommate message publish error:", err);
        mixpanelTrack.chatMessageSendFailed({
          roomType: "룸메이트채팅",
          roomId,
          messageType: "텍스트",
          socketConnected: Boolean(clientRef.current?.connected),
          errorMessage: err instanceof Error ? err.message : String(err),
        });
        return false;
      }
    },
    [roomId, token, waitForConnection],
  );

  useEffect(() => {
    connect();

    return () => {
      disconnect();
    };
  }, [connect, disconnect, enabled, roomId, token, userId]);

  return {
    connect,
    disconnect,
    sendMessage,
    isConnected: connected,
  };
};
