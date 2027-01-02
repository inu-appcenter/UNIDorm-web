import styled from "styled-components";
import { useTranslation } from "react-i18next";
import TitleContentArea from "../../components/common/TitleContentArea.tsx";
import RoomMateCard from "../../components/roommate/RoomMateCard.tsx";
import RoommateEmptyState from "@/components/roommate/RoommateEmptyState";
import { useEffect, useMemo } from "react";
import { RoommatePost } from "@/types/roommates"; // 타입 임포트
import { useLocation, useNavigate } from "react-router-dom";
import FilterButton from "../../components/button/FilterButton.tsx";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useInView } from "react-intersection-observer";
import { useRoommateScroll } from "@/queries/roommates";
import { useRoommateMatchingStatus } from "@/hooks/useRoommateMatchingStatus";
import { formatSemesterName } from "@/utils/semester";
import ResponsiveGrid from "@/components/layout/ResponsiveGrid";

function FilterTags({ filters }: { filters: Record<string, unknown> }) {
  const { t } = useTranslation("roommate");
  const filteredTags = Object.values(filters).filter((value) => {
    if (value == null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.trim() !== "";
    return true;
  });

  if (filteredTags.length === 0) return null;

  return (
    <TagsWrapper>
      <div className="filtertitle">{t("listExtra.appliedFilters")}</div>
      {filteredTags.map((value, idx) => {
        const displayValue = Array.isArray(value) ? value.join(", ") : String(value);
        return <Tag key={idx}>#{displayValue}</Tag>;
      })}
    </TagsWrapper>
  );
}

const TagsWrapper = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  .filtertitle {
    font-size: 14px;
    font-weight: 600;
  }
`;

const Tag = styled.div`
  background-color: #e0e0e0;
  padding: 4px 10px;
  border-radius: 16px;
  font-size: 13px;
  color: #333;
`;

export default function RoomMateListPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { ref, inView } = useInView();

  const filters = useMemo(() => {
    if (location.state?.filters !== undefined) {
      const stateFilters = location.state.filters || {};
      sessionStorage.setItem(
        "roommateSearchFilters",
        JSON.stringify(stateFilters),
      );
      return stateFilters;
    }
    const stored = sessionStorage.getItem("roommateSearchFilters");
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        return {};
      }
    }
    return {};
  }, [location.state?.filters]);

  const { data: matchingStatus } = useRoommateMatchingStatus();

  const currentSemesterFilters = useMemo(() => {
    if (!matchingStatus?.year || !matchingStatus?.semester) return undefined;
    return {
      year: matchingStatus.year,
      semester: Number(matchingStatus.semester),
    };
  }, [matchingStatus?.year, matchingStatus?.semester]);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useRoommateScroll(10, currentSemesterFilters);

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // 1. useMemo 반환 타입에 RoommatePost[] 명시
  const allRoommates = useMemo<RoommatePost[]>(() => {
    const combined = data?.pages.flat() || [];

    return combined.filter((post: RoommatePost) => {
      if (filters.dormType && post.dormType !== filters.dormType) return false;
      if (filters.college && post.college !== filters.college) return false;
      if (filters.dormPeriod && filters.dormPeriod.length > 0) {
        const matchAllDays = filters.dormPeriod.every((day: string) =>
          post.dormPeriod.includes(day),
        );
        if (!matchAllDays) return false;
      }
      if (filters.mbti) {
        const filterLetters = filters.mbti.split("");
        const matchesAll = filterLetters.every((letter: string) =>
          post.mbti.includes(letter),
        );
        if (!matchesAll) return false;
      }
      if (filters.smoking && post.smoking !== filters.smoking) return false;
      if (filters.snoring && post.snoring !== filters.snoring) return false;
      if (filters.toothGrind && post.toothGrind !== filters.toothGrind)
        return false;
      if (filters.sleeper && post.sleeper !== filters.sleeper) return false;
      if (filters.showerHour && post.showerHour !== filters.showerHour)
        return false;
      if (filters.showerTime && post.showerTime !== filters.showerTime)
        return false;
      if (filters.bedTime && post.bedTime !== filters.bedTime) return false;
      if (filters.arrangement && post.arrangement !== filters.arrangement)
        return false;
      return true;
    });
  }, [data, filters]);

  const { t } = useTranslation("roommate");
  const pageTitle = matchingStatus
    ? t("listExtra.titleWithSemester", {
        year: matchingStatus.year,
        semester: formatSemesterName(matchingStatus.semester),
      })
    : t("listExtra.title");

  useSetHeader({ title: pageTitle });

  return (
    <RoomMateListPageWrapper>
      <TitleContentArea
        title={t("listExtra.latest")}
        description={t("listExtra.description")}
        location="룸메이트_리스트"
      >
        <>
          <FilterArea>
            <FilterButton
              onClick={() => {
                navigate("/roommate/filter", {
                  state: { filters: filters },
                });
              }}
            />
            <FilterTags filters={filters} />
          </FilterArea>

          {isLoading && <LoadingSpinner message={t("listExtra.loading")} />}
          {isError && <EmptyMessage>{t("listExtra.loadError")}</EmptyMessage>}

          {!isLoading && allRoommates.length > 0
            ? (
              <ResponsiveGrid mobileCols={1} tabletCols={2} desktopCols={2} gap="12px">
                {allRoommates.map((post: RoommatePost) => (
                  <RoomMateCard
                    key={post.boardId}
                    title={post.title}
                    boardId={post.boardId}
                    dormType={post.dormType}
                    mbti={post.mbti}
                    college={post.college}
                    isSmoker={post.smoking === "피워요"}
                    isClean={post.arrangement === "깔끔해요"}
                    stayDays={post.dormPeriod}
                    description={post.comment}
                    roommateBoardLike={post.roommateBoardLike}
                    matched={post.matched}
                    location="룸메이트_리스트"
                  />
                ))}
              </ResponsiveGrid>
            )
            : !isLoading && (
              Object.keys(filters).length > 0 ? (
                <EmptyMessage>{t("listExtra.emptyFiltered")}</EmptyMessage>
              ) : (
                <RoommateEmptyState />
              )
            )}

          <div ref={ref} style={{ height: "20px" }}>
            {isFetchingNextPage && (
              <LoadingSpinner message={t("listExtra.loadingMore")} />
            )}
          </div>
        </>
      </TitleContentArea>
    </RoomMateListPageWrapper>
  );
}

const RoomMateListPageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  overflow-y: auto;
`;

const EmptyMessage = styled.div`
  padding: 24px;
  text-align: center;
  color: #aaa;
  font-size: 14px;
`;

const FilterArea = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
`;
