import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import {
  translateCollege,
  translateDay,
  translateDormitory,
  translateRoommateOption,
} from "@/utils/i18nMappings";

import { deleteRoommatePost } from "@/apis/roommate";
import {
  roommateKeys,
  useOpponentChecklist,
  useRoommateBoardDetail,
} from "@/queries/roommates";
import { flushServerDataSync } from "@/utils/serverDataSync";
import { memberKeys } from "@/queries/members";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import RoomMateBottomBar from "@/components/roommate/RoomMateBottomBar";
import UserInfo from "@/components/common/UserInfo";
import { PATHS } from "@/constants/paths";
import { CATEGORY_LIST } from "@/constants/roommate";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useCountUp } from "@/hooks/useCountUp";
import useUserStore from "@/stores/useUserStore";
import { colors, typography } from "@/styles/tokens";
import type { RoommatePost } from "@/types/roommates";
import { getMemberInfo } from "@/apis/members";
import { formatSemesterName } from "@/utils/semester";

interface DetailRow {
  label: string;
  value: string;
  fieldKey?: string | string[];
}

interface DetailSection {
  title: string;
  color: string;
  rows: DetailRow[];
}

export default function RoomMateBoardDetailPage() {
  const { t } = useTranslation(["roommate", "common"]);
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const queryClient = useQueryClient();
  const roomId = location.state?.roomId as number | undefined;

  const partnerName = location.state?.partnerName as string | undefined;
  const routeMatchedFilterFields = location.state?.matchedFilterFields as
    | string[]
    | undefined;
  const { userInfo, setUserInfo } = useUserStore();

  const isOpponent = Boolean(roomId);
  const numericBoardId =
    boardId && boardId !== "opponent" ? Number(boardId) : undefined;

  const {
    data: opponentData,
    isLoading: isOpponentLoading,
    isError: isOpponentError,
  } = useOpponentChecklist(roomId);

  const {
    data: detailData,
    isLoading: isDetailLoading,
    isError: isDetailError,
  } = useRoommateBoardDetail(isOpponent ? undefined : numericBoardId);

  const boardData = (isOpponent ? opponentData : detailData) as
    | RoommatePost
    | null
    | undefined;
  const isLoading = isOpponent ? isOpponentLoading : isDetailLoading;
  const isError = isOpponent ? isOpponentError : isDetailError;

  const handleDelete = async () => {
    const targetBoardId = boardData?.boardId || Number(boardId);

    if (
      !targetBoardId ||
      Number.isNaN(targetBoardId) ||
      boardId === "opponent" ||
      !window.confirm("정말로 이 게시글을 삭제하시겠습니까?")
    ) {
      return;
    }

    try {
      await deleteRoommatePost(targetBoardId);

      await queryClient.invalidateQueries({
        queryKey: roommateKeys.all,
        refetchType: "all",
      });
      queryClient.removeQueries({
        queryKey: roommateKeys.detail(targetBoardId),
      });
      flushServerDataSync();

      try {
        const memberData = await queryClient.fetchQuery({
          queryKey: memberKeys.info(),
          queryFn: async () => (await getMemberInfo()).data,
        });
        setUserInfo(memberData);
      } catch (memberError) {
        console.error("체크리스트 삭제 후 사용자 정보 갱신 실패:", memberError);
      }
      alert("게시글이 삭제되었습니다.");
      navigate(
        `${PATHS.ROOMMATE.ROOT}?tab=${encodeURIComponent(CATEGORY_LIST[0])}`,
        { replace: true },
      );
    } catch (error) {
      console.error("삭제 실패:", error);
      alert("삭제 중 오류가 발생했습니다.");
    }
  };

  const handleEdit = () => {
    const editUrl = boardData?.boardId
      ? `${PATHS.ROOMMATE.CHECKLIST}?mode=edit&boardId=${boardData.boardId}`
      : `${PATHS.ROOMMATE.CHECKLIST}?mode=edit`;
    navigate(editUrl, {
      state: { mode: "edit", boardId: boardData?.boardId },
    });
  };

  const isMyPost = Boolean(boardData && userInfo.id === boardData.userId);

  useSetHeader({
    title: "",
    menuItems: isMyPost
      ? [
          { label: t("common:actions.edit"), onClick: handleEdit },
          { label: t("common:actions.delete"), onClick: handleDelete },
        ]
      : null,
  });

  const isMatchedRow = (row: DetailRow) => {
    const matchedFilterFields =
      boardData?.matchedFilterFields ?? routeMatchedFilterFields;

    if (
      !matchedFilterFields ||
      matchedFilterFields.length === 0 ||
      !row.fieldKey
    )
      return false;
    if (Array.isArray(row.fieldKey)) {
      return row.fieldKey.some((k) => matchedFilterFields.includes(k));
    }
    return matchedFilterFields.includes(row.fieldKey);
  };

  const sections = useMemo<DetailSection[]>(() => {
    if (!boardData) return [];

    const noInfo = t("roommate:detailPage.noInfo");

    return [
      {
        title: t("roommate:detailPage.sections.basicInfo"),
        color: colors.main.main1,
        rows: [
          ...(boardData.year && boardData.semester
            ? [
                {
                  label: t("roommate:detailPage.labels.semester"),
                  value: t("roommate:page.semesterLabel", {
                    year: boardData.year,
                    semester: formatSemesterName(boardData.semester),
                  }),
                },
              ]
            : []),
          {
            label: t("roommate:detailPage.labels.dormType"),
            value: boardData.dormType
              ? translateDormitory(boardData.dormType)
              : noInfo,
            fieldKey: "dormType",
          },
          {
            label: t("roommate:detailPage.labels.stayPeriod"),
            value:
              boardData.dormPeriod?.map((d) => translateDay(d)).join(", ") ||
              noInfo,
            fieldKey: "dormPeriodDays",
          },
          {
            label: t("roommate:detailPage.labels.college"),
            value: boardData.college
              ? translateCollege(boardData.college)
              : noInfo,
            fieldKey: "colleges",
          },
          {
            label: t("roommate:detailPage.labels.mbti"),
            value: boardData.mbti || noInfo,
            fieldKey: "mbti",
          },
        ],
      },
      {
        title: t("roommate:detailPage.sections.lifestyle"),
        color: colors.main.main4,
        rows: [
          {
            label: t("roommate:detailPage.labels.bedTime"),
            value: boardData.bedTime
              ? translateRoommateOption(boardData.bedTime)
              : noInfo,
            fieldKey: "bedTime",
          },
          {
            label: t("roommate:detailPage.labels.shower"),
            value:
              [boardData.showerHour, boardData.showerTime]
                .filter(Boolean)
                .map((v) => translateRoommateOption(v))
                .join(" · ") || noInfo,
            fieldKey: ["showerHour", "showerTime"],
          },
          {
            label: t("roommate:detailPage.labels.sleeper"),
            value: boardData.sleeper
              ? translateRoommateOption(boardData.sleeper)
              : noInfo,
            fieldKey: "sleeper",
          },
        ],
      },
      {
        title: t("roommate:detailPage.sections.sensitive"),
        color: "#f5222d",
        rows: [
          {
            label: t("roommate:detailPage.labels.smoking"),
            value: boardData.smoking
              ? translateRoommateOption(boardData.smoking)
              : noInfo,
            fieldKey: "smoking",
          },
          {
            label: t("roommate:detailPage.labels.snoring"),
            value: boardData.snoring
              ? translateRoommateOption(boardData.snoring)
              : noInfo,
            fieldKey: "snoring",
          },
          {
            label: t("roommate:detailPage.labels.toothGrind"),
            value: boardData.toothGrind
              ? translateRoommateOption(boardData.toothGrind)
              : noInfo,
            fieldKey: "toothGrind",
          },
          {
            label: t("roommate:detailPage.labels.arrangement"),
            value: boardData.arrangement
              ? translateRoommateOption(boardData.arrangement)
              : noInfo,
            fieldKey: "arrangement",
          },
          {
            label: t("roommate:detailPage.labels.religion"),
            value: boardData.religion
              ? translateRoommateOption(boardData.religion)
              : noInfo,
            fieldKey: "religions",
          },
        ],
      },
    ];
  }, [boardData, t]);

  // Apple & Toss 스타일 일치 항목 수 0.5초 카운트업
  const animatedMatchedCount = useCountUp(
    typeof boardData?.matchedFilterCount === "number" ? boardData.matchedFilterCount : 0,
    { duration: 500, enabled: typeof boardData?.matchedFilterCount === "number" },
  );

  if (isLoading) {
    return <LoadingSpinner message={t("roommate:detailPage.loadingPost")} />;
  }

  if (isError || !boardData) {
    return <ErrorMessage>{t("roommate:detailPage.loadError")}</ErrorMessage>;
  }

  const shouldShowBottomBar = !roomId && !isMyPost;


  const displayUserName =
    boardData.userName ||
    (roomId && partnerName ? partnerName : t("roommate:detailPage.anonymous"));

  return (
    <RoomMateDetailPageWrapper>
      <DetailContent>
        <UserSummaryRow>
          <UserInfo
            username={displayUserName}
            createDate={boardData.createDate}
            authorImagePath={boardData.userProfileImageUrl}
          />
          {typeof boardData.matchedFilterCount === "number" && (
            <MatchedFilterBadge>
              {t("roommate:detailPage.matchedCount", {
                count: animatedMatchedCount,
              })}
            </MatchedFilterBadge>
          )}
        </UserSummaryRow>

        {boardData.title && <PostTitle>{boardData.title}</PostTitle>}

        {boardData.comment && (
          <PostDescription>{boardData.comment}</PostDescription>
        )}

        <SectionList>
          {sections.map((section) => (
            <InfoSection key={section.title}>
              <SectionTitle>
                <SectionDot $color={section.color} />
                {section.title}
              </SectionTitle>

              <InfoRows>
                {section.rows.map((row) => (
                  <InfoRow key={row.label} $isMatched={isMatchedRow(row)}>
                    <span>{row.label}</span>
                    <strong>{row.value}</strong>
                  </InfoRow>
                ))}
              </InfoRows>
            </InfoSection>
          ))}
        </SectionList>
      </DetailContent>

      {shouldShowBottomBar && (
        <RoomMateBottomBar
          partnerId={boardData.userId}
          partnerName={boardData.userName}
          userProfileImageUrl={boardData.userProfileImageUrl}
          postDormType={boardData.dormType}
          postTitle={boardData.title}
          currentPeriod={boardData.currentPeriod}
          isBlockedByAuthor={boardData.isBlockedByAuthor}
          postYear={boardData.year}
          postSemester={boardData.semester}
        />
      )}
    </RoomMateDetailPageWrapper>
  );
}

const RoomMateDetailPageWrapper = styled.div`
  min-height: calc(100vh - 70px);
  padding-bottom: 104px;
  box-sizing: border-box;
  overflow-y: auto;
`;

const DetailContent = styled.div`
  padding: 16px 20px;
  box-sizing: border-box;
  display: flex;
  gap: 20px;
  flex-direction: column;
`;

const UserSummaryRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const MatchedFilterBadge = styled.span`
  ${typography.label1Normal}
  flex: 0 0 auto;
  padding: 8px 12px;

  border-radius: 20px;
  background: var(--Gray-Gray50, #f7f7f7);

  color: var(--Gray-Gray700, #555);
  text-align: center;

  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%;
`;

const PostTitle = styled.h1`
  ${typography.body1Normal}
  font-size: 16px;
  font-weight: 600;
  color: ${colors.gray.gray800};
  margin: 0;
`;

const PostDescription = styled.p`
  ${typography.label1Normal}
  margin: 0;
  color: ${colors.gray.gray800};
  white-space: pre-line;
`;

const SectionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const InfoSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const SectionTitle = styled.h2`
  ${typography.body1Normal}
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: ${colors.gray.gray800};
`;

const SectionDot = styled.span<{ $color: string }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex: 0 0 auto;
`;

const InfoRows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const InfoRow = styled.div<{ $isMatched?: boolean }>`
  ${typography.label1Normal}
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  color: ${({ $isMatched }) =>
    $isMatched ? colors.main.main1 : colors.gray.gray500};
  font-weight: ${({ $isMatched }) => ($isMatched ? "600" : "400")};

  strong {
    color: ${({ $isMatched }) =>
      $isMatched ? colors.main.main1 : colors.gray.gray800};
    font: inherit;
    font-weight: ${({ $isMatched }) => ($isMatched ? "700" : "600")};
    text-align: right;
  }
`;

const ErrorMessage = styled.div`
  ${typography.label1Normal}
  padding: 48px 20px;
  color: ${colors.gray.gray500};
  text-align: center;
`;
