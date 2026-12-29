// 룸메이트 게시글 최신순 목록 조회
import { AxiosResponse } from "axios";
import tokenInstance from "./tokenInstance.ts";
import {
  FilteredRoommatePost,
  MyRoommateBoardIdResponse,
  MyRoommateInfoResponse,
  ReceivedMatchingRequest,
  RoommateMatchingByChatRoomRequest,
  RoommateMatchingRequest,
  RoommateMatchingResponse,
  RoommateMatchingStatus,
  RoommateNotificationFilter,
  RoommatePost,
  RoommatePostRequest,
  RoommatePostResponse,
  RoommateRulesResponse,
  RoommateRulesUpdateRequest,
  SimilarRoommatePost,
} from "@/types/roommates";

export const getRoomMateList = async (
  semester?: number,
): Promise<AxiosResponse<RoommatePost[]>> => {
  const response = await tokenInstance.get<RoommatePost[]>(`/roommates/list`, {
    params: { semester },
  });
  console.log(response);
  return response;
};

export const getRoomMateScrollList = async (
  lastId?: number,
  size: number = 10,
  filters?: {
    keyword?: string;
    year?: number;
    semester?: number;
  },
): Promise<RoommatePost[]> => {
  const response = await tokenInstance.get<RoommatePost[]>(
    `/roommates/list/scroll`,
    {
      params: { lastId, size, ...filters },
    },
  );

  // 데이터 본문 반환
  return response.data;
};

export const getSimilarRoomMateList = async (): Promise<
  AxiosResponse<SimilarRoommatePost[]>
> => {
  const response =
    await tokenInstance.get<SimilarRoommatePost[]>(`/roommates/similar`);
  console.log(response);
  return response;
};

export const createRoommatePost = async (
  data: RoommatePostRequest,
): Promise<AxiosResponse<RoommatePostResponse>> => {
  console.log(data);
  const response = await tokenInstance.post<RoommatePostResponse>(
    "/roommates",
    data,
  );
  return response;
};

export const putRoommatePost = async (
  boardId: number,
  data: RoommatePostRequest,
): Promise<AxiosResponse<RoommatePostResponse>> => {
  // 게시글 수정 요청
  console.log(boardId, data);
  const response = await tokenInstance.put<RoommatePostResponse>(
    `/roommates/${boardId}`,
    data,
  );
  return response;
};

/**
 * 룸메이트 게시글 단일 조회 API
 * @param boardId 조회할 게시글 ID
 * @returns 게시글 상세 정보
 */
export const getRoomMateDetail = async (
  boardId: number,
): Promise<AxiosResponse<RoommatePost>> => {
  const response = await tokenInstance.get<RoommatePost>(
    `/roommates/${boardId}`,
  );
  console.log(response);
  return response;
};

export const getRoommateLiked = async (
  boardId: number,
): Promise<AxiosResponse<boolean>> => {
  const response = await tokenInstance.get<boolean>(
    `/roommates/${boardId}/liked`,
  );
  console.log(response);
  return response;
};

export const requestRoommateMatching = async (
  data: RoommateMatchingRequest,
): Promise<AxiosResponse<RoommateMatchingResponse>> => {
  const response = await tokenInstance.post<RoommateMatchingResponse>(
    "/roommate-matching/request",
    data,
  );
  return response;
};

// 매칭 요청 함수
export const requestRoommateMatchingByChatRoom = async (
  data: RoommateMatchingByChatRoomRequest,
): Promise<AxiosResponse<RoommateMatchingResponse>> => {
  const response = await tokenInstance.post<RoommateMatchingResponse>(
    "/roommate-matching/request-by-chatroom",
    data,
  );
  return response;
};

export const getMyRoommateInfo = async (): Promise<
  AxiosResponse<MyRoommateInfoResponse>
> => {
  const response = await tokenInstance.get<MyRoommateInfoResponse>(
    "/my-roommate/informations",
  );
  return response;
};

export const getMyRoommateRules = async (): Promise<
  AxiosResponse<RoommateRulesResponse>
> => {
  return await tokenInstance.get<RoommateRulesResponse>("/my-roommate/rules");
};

export const updateMyRoommateRules = async (
  data: RoommateRulesUpdateRequest,
): Promise<AxiosResponse<void>> => {
  return await tokenInstance.post("/my-roommate", data);
};

export const deleteMyRoommateRules = async (): Promise<AxiosResponse<void>> => {
  return await tokenInstance.delete("/my-roommate");
};

export const getOpponentChecklist = async (
  chatRoomId: number,
): Promise<AxiosResponse<RoommatePost>> => {
  const response = await tokenInstance.get<RoommatePost>(
    `/roommate-chatting-room/roommate-chatrooms/${chatRoomId}/opponent-checklist`,
  );
  return response;
};

export const getMyChecklist = async (): Promise<
  AxiosResponse<RoommatePost>
> => {
  const response = await tokenInstance.get<RoommatePost>(
    `/roommates/my-checklist`,
  );
  return response;
};

/**
 * 로그인한 사용자의 이전 학기 룸메이트 체크리스트 조회
 */
export const getPreviousRoommateChecklist = async (): Promise<
  AxiosResponse<RoommatePost>
> => {
  const response = await tokenInstance.get<RoommatePost>(
    `/roommates/my-checklist/previous`,
  );
  return response;
};

/**
 * 로그인한 사용자의 현재 학기 룸메이트 게시물 ID 조회
 */
export const getMyRoommateBoardId = async (): Promise<
  AxiosResponse<MyRoommateBoardIdResponse>
> => {
  return await tokenInstance.get<MyRoommateBoardIdResponse>(
    `/roommates/my-checklist/board-id`,
  );
};

export const deleteRoommateChatRoom = async (
  chatRoomId: number,
): Promise<AxiosResponse<void>> => {
  return await tokenInstance.delete(`/roommate-chatting-room/${chatRoomId}`);
};

export const likeRoommateBoard = async (
  boardId: number,
): Promise<AxiosResponse<number>> => {
  return await tokenInstance.post(`/roommates/${boardId}/like`);
};
export const unlikeRoommateBoard = async (
  boardId: number,
): Promise<AxiosResponse<number>> => {
  return await tokenInstance.delete(`/roommates/${boardId}/like`);
};

export const getReceivedRoommateRequests = async (): Promise<
  AxiosResponse<ReceivedMatchingRequest[]>
> => {
  const response = await tokenInstance.get<ReceivedMatchingRequest[]>(
    "/roommate-matching/received",
  );
  console.log(response);
  return response;
};

export const rejectRoommateMatching = async (
  matchingId: number,
): Promise<AxiosResponse<void>> => {
  const response = await tokenInstance.patch<void>(
    `/roommate-matching/${matchingId}/reject`,
  );
  return response;
};

export const acceptRoommateMatching = async (
  matchingId: number,
): Promise<AxiosResponse<void>> => {
  const response = await tokenInstance.patch<void>(
    `/roommate-matching/${matchingId}/accept`,
  );
  return response;
};

export const cancelRoommateMatching = async (
  matchingId: number,
): Promise<AxiosResponse<void>> => {
  const response = await tokenInstance.patch<void>(
    `/roommate-matching/${matchingId}/cancel`,
  );
  return response;
};

export const sendQuickMessage = async (
  message: string,
): Promise<AxiosResponse<string>> => {
  const response = await tokenInstance.post<string>(
    "/api/quick-message",
    {}, // 본문은 비워두고
    { params: { message } }, // 쿼리스트링으로 전달
  );
  return response;
};

// 룸메이트 알림 필터 삭제
export const deleteNotificationFilter = async (): Promise<
  AxiosResponse<void>
> => {
  const response = await tokenInstance.delete<void>(
    `/roommates/notification-filter`,
  );
  console.log(response);
  return response;
};

// 룸메이트 알림 필터 조회
export const getNotificationFilter = async (): Promise<
  AxiosResponse<RoommateNotificationFilter>
> => {
  const response = await tokenInstance.get<RoommateNotificationFilter>(
    `/roommates/notification-filter`,
  );
  console.log(response);
  return response;
};

// 필터 조건에 맞는 게시글 목록 조회
export const getMatchingPostList = async (): Promise<
  AxiosResponse<FilteredRoommatePost[]>
> => {
  const response = await tokenInstance.get<FilteredRoommatePost[]>(
    `/roommates/notification-filter/matching-posts`,
  );
  console.log(response);
  return response;
};

// 룸메이트 알림 필터 설정 및 수정
export const updateNotificationFilter = async (
  filterData: RoommateNotificationFilter,
): Promise<AxiosResponse<void>> => {
  const response = await tokenInstance.post<void>(
    `/roommates/notification-filter`,
    filterData,
  );
  console.log(response);
  return response;
};

export const deleteRoommatePost = async (
  boardId: number,
): Promise<AxiosResponse<void>> => {
  // 게시글 삭제 요청
  return await tokenInstance.delete(`/roommates/${boardId}`);
};

/**
 * 룸메이트 매칭 기간/상태 조회 API
 */
export const getRoommateMatchingStatus = async (): Promise<
  AxiosResponse<RoommateMatchingStatus>
> => {
  const response = await tokenInstance.get<RoommateMatchingStatus>(
    "/roommates/matching-status",
  );
  return response;
};
