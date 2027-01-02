type TrackFn = (eventName: string, properties?: Record<string, unknown>) => void;

export function createRoommateTrackers(track: TrackFn) {
  return {
    roommateTabChanged: (tab: string) => {
      track("룸메이트 탭 전환", { 탭: tab });
    },
    roommateChecklistStepChanged: (params: {
      mode: "신규" | "수정";
      fromStep: number;
      toStep: number;
    }) => {
      track("룸메이트 체크리스트 단계 이동", {
        작성_모드: params.mode,
        이전_단계: params.fromStep,
        이동_단계: params.toStep,
      });
    },
    roommatePreviousChecklistLoaded: (found: boolean) => {
      track("룸메이트 이전 체크리스트 불러오기", { 불러오기_성공_여부: found });
    },
    roommateChecklistSaved: (params: { mode: "신규" | "수정"; success: boolean }) => {
      track("룸메이트 체크리스트 저장", {
        작성_모드: params.mode,
        성공_여부: params.success,
      });
    },
    roommateFilterApplied: (filterCount: number, isReset = false) => {
      track(isReset ? "룸메이트 필터 초기화" : "룸메이트 필터 적용", {
        적용_필터_수: filterCount,
      });
    },
    roommateBoardViewed: (params: {
      boardId?: number;
      isOpponent: boolean;
      isMyPost: boolean;
      matchedFilterCount?: number;
    }) => {
      track("룸메이트 게시글 조회", {
        ...(params.boardId !== undefined && { 게시글_ID: params.boardId }),
        상대방_조회_여부: params.isOpponent,
        내_게시글_여부: params.isMyPost,
        ...(params.matchedFilterCount !== undefined && {
          일치_필터_수: params.matchedFilterCount,
        }),
      });
    },
    roommateBoardDeleted: (boardId: number) => {
      track("룸메이트 게시글 삭제", { 게시글_ID: boardId });
    },
    roommateDirectRequestSubmitted: (success: boolean, httpStatus?: number) => {
      track("룸메이트 직접 등록 요청", {
        성공_여부: success,
        ...(httpStatus !== undefined && { HTTP_상태코드: httpStatus }),
      });
    },
    roommateMatchingCancelled: (success: boolean) => {
      track("내 룸메이트 매칭 해제", { 성공_여부: success });
    },
    roommateRulesChanged: (action: "저장" | "삭제", success: boolean) => {
      track("내 룸메이트 규칙 변경", {
        변경_유형: action,
        성공_여부: success,
      });
    },
    roommateQuickMessageSent: (success: boolean) => {
      track("내 룸메이트 빠른 메시지 전송", { 성공_여부: success });
    },
    roommateTimetableUploaded: (success: boolean) => {
      track("내 룸메이트 시간표 업로드", { 성공_여부: success });
    },
    roommateFindSettingChanged: (params: {
      action: "저장" | "초기화" | "토글";
      isActive?: boolean;
      success: boolean;
    }) => {
      track("룸메이트 매칭 설정 변경", {
        변경_유형: params.action,
        ...(params.isActive !== undefined && { 활성화_여부: params.isActive }),
        성공_여부: params.success,
      });
    },
    roommateBoardLikeChanged: (params: {
      boardId: number;
      likedAfter: boolean;
      success: boolean;
      httpStatus?: number;
    }) => {
      track("룸메이트 좋아요 변경", {
        게시글_ID: params.boardId,
        좋아요_상태: params.likedAfter ? "추가" : "취소",
        성공_여부: params.success,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
      });
    },
    roommateChatStartAttempted: (params: {
      boardId?: number;
      result: "성공" | "실패" | "차단됨" | "기숙사 불일치" | "비로그인" | "체크리스트 미작성" | "지난 학기";
    }) => {
      track("룸메이트 채팅 시작 시도", {
        ...(params.boardId !== undefined && { 게시글_ID: params.boardId }),
        처리_결과: params.result,
      });
    },
  };
}
