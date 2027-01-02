type TrackFn = (eventName: string, properties?: Record<string, unknown>) => void;

export function createGroupPurchaseTrackers(track: TrackFn) {
  return {
    gpCategoryChanged: (category: string) => {
      track("공동구매 카테고리 변경", { 카테고리: category });
    },
    gpSortChanged: (sortOption: string) => {
      track("공동구매 정렬 변경", { 정렬_기준: sortOption });
    },
    gpSearchSubmitted: (resultCount: number) => {
      track("공동구매 검색 수행", { 결과_수: resultCount });
    },
    gpWriteEntryClicked: (isLoggedIn: boolean) => {
      track("공동구매 글쓰기 진입 클릭", { 로그인_여부: isLoggedIn });
    },
    gpKeywordSettingClicked: (blockedReason?: "브라우저" | "비로그인") => {
      track("공동구매 키워드 알림 설정 클릭", {
        ...(blockedReason ? { 차단_사유: blockedReason } : { 이동_성공: true }),
      });
    },
    gpDailyPopupDismissed: () => {
      track("공동구매 일일 팝업 닫기");
    },
    gpPostDetailLoaded: (params: {
      postId: number;
      category: string;
      isCompleted: boolean;
      hasOpenChatLink: boolean;
      isMyPost: boolean;
    }) => {
      track("공동구매 상세 조회", {
        게시글_ID: params.postId,
        카테고리: params.category,
        모집_완료_여부: params.isCompleted,
        오픈채팅_개설_여부: params.hasOpenChatLink,
        내_게시글_여부: params.isMyPost,
      });
    },
    gpLikeToggled: (postId: number, likedAfter: boolean) => {
      track("공동구매 좋아요 변경", {
        게시글_ID: postId,
        좋아요_상태: likedAfter ? "추가" : "취소",
      });
    },
    gpCompletionToggled: (postId: number, completedAfter: boolean) => {
      track("공동구매 모집 상태 변경", {
        게시글_ID: postId,
        모집_상태: completedAfter ? "완료" : "진행중",
      });
    },
    gpPostDeleted: (postId: number) => {
      track("공동구매 게시글 삭제", { 게시글_ID: postId });
    },
    gpOpenChatJoinClicked: (params: {
      postId: number;
      result: "참여 모달 노출" | "비로그인" | "미개설" | "마감";
    }) => {
      track("공동구매 오픈채팅 참여 클릭", {
        게시글_ID: params.postId,
        처리_결과: params.result,
      });
    },
    gpOpenChatExternalOpened: (postId: number) => {
      track("공동구매 오픈채팅 이동", { 게시글_ID: postId });
    },
    gpPurchaseLinkOpened: (postId: number) => {
      track("공동구매 제품 링크 클릭", { 게시글_ID: postId });
    },
    gpCommentSubmitted: (postId: number, isReply: boolean) => {
      track("공동구매 댓글 작성 완료", {
        게시글_ID: postId,
        댓글_유형: isReply ? "대댓글" : "댓글",
      });
    },
    gpCommentDeleted: (postId: number) => {
      track("공동구매 댓글 삭제", { 게시글_ID: postId });
    },
    gpPostSubmitted: (params: {
      isEdit: boolean;
      category: string;
      imageCount: number;
      hasOpenChatLink: boolean;
      hasPurchaseLink: boolean;
    }) => {
      track("공동구매 게시글 저장 완료", {
        작성_모드: params.isEdit ? "수정" : "등록",
        카테고리: params.category,
        이미지_수: params.imageCount,
        오픈채팅_링크_여부: params.hasOpenChatLink,
        구매_링크_여부: params.hasPurchaseLink,
      });
    },
    gpPostSubmitFailed: (params: { isEdit: boolean; category: string; errorCount: number }) => {
      track("공동구매 게시글 저장 실패", {
        작성_모드: params.isEdit ? "수정" : "등록",
        카테고리: params.category,
        오류_수: params.errorCount,
      });
    },
    gpOpenChatGuideOpened: () => {
      track("공동구매 오픈채팅 생성 안내 열기");
    },
    gpKeywordAlertChanged: (action: "추가" | "삭제", success: boolean, httpStatus?: number) => {
      track("공동구매 키워드 알림 변경", {
        변경_유형: action,
        성공_여부: success,
        ...(httpStatus !== undefined && { HTTP_상태코드: httpStatus }),
      });
    },
    gpCategoryAlertChanged: (params: {
      addedCount: number;
      removedCount: number;
      success: boolean;
    }) => {
      track("공동구매 카테고리 알림 변경", {
        추가_수: params.addedCount,
        삭제_수: params.removedCount,
        성공_여부: params.success,
      });
    },
    gpItemClicked: (params: { postId: number; category: string }) => {
      track("공동구매 항목 클릭", {
        게시글_ID: params.postId,
        카테고리: params.category,
      });
    },
  };
}
