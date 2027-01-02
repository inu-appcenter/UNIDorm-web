import { useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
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
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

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
  const { t } = useTranslation("roommate");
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

    if (!targetBoardId || Number.isNaN(targetBoardId) || boardId === "opponent") {
      return;
    }

    const confirmed = await dialog.confirm({
      description: t("detailExtra.deleteConfirm"),
      confirmText: "삭제하기",
      confirmVariant: "danger",
    });
    if (!confirmed) {
      return;
    }

    try {
      await deleteRoommatePost(targetBoardId);
      mixpanelTrack.roommateBoardDeleted(targetBoardId);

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
      await dialog.alert(t("detailExtra.deletedAlert"));
      navigate(
        `${PATHS.ROOMMATE.ROOT}?tab=${encodeURIComponent(CATEGORY_LIST[0])}`,
        { replace: true },
      );
    } catch (error) {
      console.error("삭제 실패:", error);
      void dialog.alert(t("detailExtra.deleteErrorAlert"));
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

  useEffect(() => {
    if (!boardData) return;
    mixpanelTrack.roommateBoardViewed({
      boardId: boardData.boardId,
      isOpponent,
      isMyPost,
      matchedFilterCount:
        typeof boardData.matchedFilterCount === "number"
          ? boardData.matchedFilterCount
          : undefined,
    });
  }, [boardData, isOpponent, isMyPost]);

  useSetHeader({
    title: "",
    menuItems: isMyPost
      ? [
          { label: t("detailExtra.editMenu"), onClick: handleEdit },
          { label: t("detailExtra.deleteMenu"), onClick: handleDelete },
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

    const noInfo = t("detailExtra.noInfo");

    return [
      {
        title: t("detailExtra.basicSection"),
        color: colors.main.main1,
        rows: [
          ...(boardData.year && boardData.semester
            ? [
                {
                  label: t("detailExtra.semesterLabel"),
                  value: `${boardData.year} ${formatSemesterName(boardData.semester)}`,
                },
              ]
            : []),
          {
            label: t("detailExtra.dormLabel"),
            value: boardData.dormType
              ? translateDormitory(boardData.dormType)
              : noInfo,
            fieldKey: "dormType",
          },
          {
            label: t("detailExtra.periodLabel"),
            value:
              boardData.dormPeriod && boardData.dormPeriod.length > 0
                ? boardData.dormPeriod.map((day) => translateDay(day)).join(", ")
                : noInfo,
            fieldKey: "dormPeriodDays",
          },
          {
            label: t("detailExtra.collegeLabel"),
            value: boardData.college
              ? translateCollege(boardData.college)
              : noInfo,
            fieldKey: "colleges",
          },
          {
            label: t("detailExtra.mbtiLabel"),
            value: boardData.mbti || noInfo,
            fieldKey: "mbti",
          },
        ],
      },
      {
        title: t("detailExtra.patternSection"),
        color: colors.main.main4,
        rows: [
          {
            label: t("detailExtra.bedTimeLabel"),
            value: boardData.bedTime
              ? translateRoommateOption(boardData.bedTime)
              : noInfo,
            fieldKey: "bedTime",
          },
          {
            label: t("detailExtra.showerLabel"),
            value:
              [boardData.showerHour, boardData.showerTime]
                .filter(Boolean)
                .map((v) => translateRoommateOption(v))
                .join(" · ") || noInfo,
            fieldKey: ["showerHour", "showerTime"],
          },
          {
            label: t("detailExtra.sleeperLabel"),
            value: boardData.sleeper
              ? translateRoommateOption(boardData.sleeper)
              : noInfo,
            fieldKey: "sleeper",
          },
        ],
      },
      {
        title: t("detailExtra.sensitiveSection"),
        color: "#f5222d",
        rows: [
          {
            label: t("detailExtra.smokingLabel"),
            value: boardData.smoking
              ? translateRoommateOption(boardData.smoking)
              : noInfo,
            fieldKey: "smoking",
          },
          {
            label: t("detailExtra.snoringLabel"),
            value: boardData.snoring
              ? translateRoommateOption(boardData.snoring)
              : noInfo,
            fieldKey: "snoring",
          },
          {
            label: t("detailExtra.toothGrindLabel"),
            value: boardData.toothGrind
              ? translateRoommateOption(boardData.toothGrind)
              : noInfo,
            fieldKey: "toothGrind",
          },
          {
            label: t("detailExtra.arrangementLabel"),
            value: boardData.arrangement
              ? translateRoommateOption(boardData.arrangement)
              : noInfo,
            fieldKey: "arrangement",
          },
          {
            label: t("detailExtra.religionLabel"),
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
    return <LoadingSpinner message={t("detailExtra.loading")} />;
  }

  if (isError || !boardData) {
    return <ErrorMessage>{t("detailExtra.loadError")}</ErrorMessage>;
  }

  const shouldShowBottomBar = !roomId && !isMyPost;


  const displayUserName =
    boardData.userName || (roomId && partnerName ? partnerName : t("detailExtra.anonymous"));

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
              {t("detailExtra.matchedCount", { count: animatedMatchedCount })}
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

  @media (min-width: 768px) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }
`;

const InfoSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 4px;

  @media (min-width: 768px) {
    background: ${colors.bg.bg1};
    border: 1px solid ${colors.gray.gray100};
    border-radius: 14px;
    padding: 16px;
  }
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
