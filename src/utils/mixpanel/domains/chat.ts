type TrackFn = (eventName: string, properties?: Record<string, unknown>) => void;

const CHAT_TAB_LABEL: Record<string, string> = {
  MY: "내 채팅",
  DORMITORY: "기숙사 오픈채팅",
  ALL: "전체 오픈채팅",
};

const CHAT_FILTER_LABEL: Record<string, string> = {
  ALL: "전체",
  OPEN_CHAT: "오픈채팅",
  ROOMMATE: "룸메이트채팅",
};

const NOTI_MODE_LABEL: Record<string, string> = {
  EVERY: "매 메시지",
  BUNDLED: "모아받기",
  OFF: "끄기",
};

export function createChatTrackers(track: TrackFn) {
  return {
    chatTabChanged: (tab: string) => {
      track("채팅 탭 전환", { 탭: CHAT_TAB_LABEL[tab] ?? tab });
    },
    chatMyFilterChanged: (filter: string) => {
      track("내 채팅 필터 변경", { 필터: CHAT_FILTER_LABEL[filter] ?? filter });
    },
    chatRoomJoined: (params: {
      roomId: number;
      success: boolean;
      httpStatus?: number;
    }) => {
      track("오픈채팅방 참여", {
        채팅방_ID: params.roomId,
        성공_여부: params.success,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
      });
    },
    chatRecruitmentClosedModalShown: (roomId: number) => {
      track("오픈채팅 모집 마감 모달 노출", { 채팅방_ID: roomId });
    },
    chatRoomCreateClicked: () => {
      track("오픈채팅방 만들기 진입 클릭");
    },
    chatRoomCreated: (params: {
      roomType: "일반" | "파생";
      scope?: string;
      isPublic: boolean;
      success: boolean;
    }) => {
      track("오픈채팅방 생성", {
        방_유형: params.roomType,
        ...(params.scope && { 공개_범위: params.scope === "DORMITORY" ? "내 기숙사" : "전체" }),
        공개_여부: params.isPublic,
        성공_여부: params.success,
      });
    },
    chatRoomUpdated: (params: { roomId: number; success: boolean; httpStatus?: number }) => {
      track("오픈채팅방 수정", {
        채팅방_ID: params.roomId,
        성공_여부: params.success,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
      });
    },
    chatRecruitmentStatusChanged: (params: {
      roomId: number;
      status: "OPEN" | "CLOSED";
      success: boolean;
    }) => {
      track("오픈채팅 모집 상태 변경", {
        채팅방_ID: params.roomId,
        모집_상태: params.status === "OPEN" ? "모집중" : "모집 마감",
        성공_여부: params.success,
      });
    },
    chatMemberAction: (params: {
      roomId: number;
      action: "1:1 채팅 생성" | "사용자 차단" | "학번 공유 요청" | "방장 위임" | "참여자 강퇴" | "방 나가기" | "차단 해제";
      success: boolean;
      httpStatus?: number;
    }) => {
      track("채팅 멤버 액션", {
        채팅방_ID: params.roomId,
        액션_유형: params.action,
        성공_여부: params.success,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
      });
    },
    chatNotificationModeChanged: (params: {
      roomId: number;
      mode: string;
      success: boolean;
    }) => {
      track("채팅방 알림 설정 변경", {
        채팅방_ID: params.roomId,
        알림_모드: NOTI_MODE_LABEL[params.mode] ?? params.mode,
        성공_여부: params.success,
      });
    },
    chatRoommateMatchRequested: (params: {
      roomId: number;
      success: boolean;
      httpStatus?: number;
    }) => {
      track("채팅방 룸메이트 매칭 요청", {
        채팅방_ID: params.roomId,
        성공_여부: params.success,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
      });
    },
    chatMessageActionSubmitted: (params: {
      action: "신고" | "강퇴";
      reason?: string;
      success: boolean;
    }) => {
      track("채팅 메시지 관리 액션", {
        액션_유형: params.action,
        ...(params.reason && { 신고_사유: params.reason }),
        성공_여부: params.success,
      });
    },
    chatMessageSent: (params: {
      roomType: "오픈채팅" | "룸메이트채팅" | "공동구매채팅";
      roomId: number;
      messageType: "텍스트" | "이미지";
      success: boolean;
    }) => {
      track("채팅 메시지 전송", {
        채팅_유형: params.roomType,
        채팅방_ID: params.roomId,
        메시지_유형: params.messageType,
        성공_여부: params.success,
      });
    },
  };
}
