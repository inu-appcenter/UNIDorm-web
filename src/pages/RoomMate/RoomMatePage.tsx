import { isAxiosError } from "axios";
import styled from "styled-components";
import { Trans, useTranslation } from "react-i18next";
import { translateRoommateOption } from "@/utils/i18nMappings";
import TitleContentArea from "../../components/common/TitleContentArea.tsx";
import RoomMateCard from "../../components/roommate/RoomMateCard.tsx";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import useUserStore from "../../stores/useUserStore.ts";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  getMyRoommateBoardId,
  getRoomMateScrollList,
} from "@/apis/roommate";
import {
  roommateKeys,
  useMatchingPostList,
  useMyRoommateInfo,
  useRoommateNotificationFilter,
} from "@/queries/roommates";
import { useMemberLikePosts } from "@/queries/members";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import ComingSoonOverlay from "../../components/common/ComingSoonOverlay.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import { PATHS } from "@/constants/paths";
import { CategoryItem, CategoryWrapper } from "@/styles/header";
import { CATEGORY_LIST } from "@/constants/roommate";
import { useMemo, useEffect, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RoommatePost } from "@/types/roommates";
import type { MyPost_RoommateBoard } from "@/types/members";
import { useRoommateMatchingStatus } from "@/hooks/useRoommateMatchingStatus";
import { formatSemesterName } from "@/utils/semester";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";
import MatchedRoomMateCard from "@/components/roommate/MatchedRoomMateCard";
import RoommateEmptyState from "@/components/roommate/RoommateEmptyState";
import { colors, typography } from "@/styles/tokens";
import {
  CONTAINER_MAX_WIDTH,
  FAB_BOTTOM_DESKTOP,
  PAGE_GUTTER,
  PC_MEDIA,
  TABLET_MEDIA,
  getDesktopFabRight,
} from "@/styles/unidormResponsive";
import ResponsiveGrid from "@/components/layout/ResponsiveGrid";
import ChipButton from "@/components/button/ChipButton";
import searchIcon from "@/assets/roommate/search-normal.svg";
import caretDownIcon from "@/assets/roommate/caret-down.svg";
import settingsSlidersIcon from "@/assets/roommate/settings-sliders.svg";

const CURRENT_YEAR = new Date().getFullYear();

function FilterTags({
  filters,
  onClick,
}: {
  filters: Record<string, unknown>;
  onClick: () => void;
}) {
  const { t } = useTranslation("roommate");
  const filteredTags = Object.values(filters).filter((value) => {
    if (value == null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.trim() !== "";
    return true;
  });

  if (filteredTags.length === 0) return null;

  return (
    <TagsWrapper onClick={onClick} role="button" tabIndex={0}>
      <div className="filtertitle">{t("page.appliedFilters")}</div>
      {filteredTags.map((value, idx) => {
        const displayValue = Array.isArray(value)
          ? value.map((v) => translateRoommateOption(String(v))).join(", ")
          : translateRoommateOption(String(value));
        return <Tag key={idx}>#{displayValue}</Tag>;
      })}
    </TagsWrapper>
  );
}

export default function RoomMatePage() {
  const { t } = useTranslation("roommate");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { ref, inView } = useInView();
  const { tokenInfo, userInfo } = useUserStore();
  const {
    data: matchingStatus,
    isClosed: isMatchingClosed,
    isLoading: isStatusLoading,
  } = useRoommateMatchingStatus();

  const isLoggedIn = Boolean(tokenInfo.accessToken);
  const hasChecklist = userInfo.roommateCheckList;
  const { data: roommateInfo } = useMyRoommateInfo({ enabled: isLoggedIn });

  const selectedCategory = searchParams.get("tab") || CATEGORY_LIST[0];
  const semesterParam = searchParams.get("semester");
  const selectedSemesterCode =
    semesterParam !== null
      ? Number(semesterParam)
      : matchingStatus?.semester
        ? Number(matchingStatus.semester)
        : undefined;

  const [searchKeyword, setSearchKeyword] = useState("");
  const [debouncedSearchKeyword, setDebouncedSearchKeyword] = useState("");
  const [isOpeningMyPost, setIsOpeningMyPost] = useState(false);
  const matchingCardRailRef = useRef<HTMLDivElement>(null);
  const [canScrollMatchingRailLeft, setCanScrollMatchingRailLeft] =
    useState(false);
  const [canScrollMatchingRailRight, setCanScrollMatchingRailRight] =
    useState(false);

  const updateMatchingRailButtons = () => {
    const rail = matchingCardRailRef.current;
    if (!rail) return;

    const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
    setCanScrollMatchingRailLeft(rail.scrollLeft > 1);
    setCanScrollMatchingRailRight(rail.scrollLeft < maxScrollLeft - 1);
  };

  const handleMatchingRailScroll = (direction: "left" | "right") => {
    const rail = matchingCardRailRef.current;
    if (!rail) return;

    rail.scrollBy({
      left:
        (direction === "left" ? -1 : 1) * Math.max(220, rail.clientWidth * 0.7),
      behavior: "smooth",
    });
  };

  const semesterOptions = useMemo(() => {
    if (!matchingStatus) {
      return [
        {
          label: t("page.semesterLabel", {
            year: CURRENT_YEAR,
            semester: formatSemesterName("1"),
          }),
          value: 1,
        },
      ];
    }
    const currentVal = Number(matchingStatus.semester) || 1;
    const options = [
      {
        label: t("page.semesterLabel", {
          year: matchingStatus.year,
          semester: formatSemesterName(matchingStatus.semester),
        }),
        value: currentVal,
      },
    ];

    return options;
  }, [matchingStatus, t]);

  const handleSemesterChange = (code: number) => {
    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev);
        newParams.set("semester", String(code));
        return newParams;
      },
      { replace: true },
    );
  };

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

  const handleCategoryClick = (category: string) => {
    mixpanelTrack.roommateTabChanged(category);
    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev);
        newParams.set("tab", category);
        return newParams;
      },
      { replace: true },
    );
  };

  useSetHeader({
    title: t("title"),
    secondHeader: (
      <CategoryWrapper>
        {CATEGORY_LIST.map((category) => (
          <CategoryItem
            key={category}
            className={selectedCategory === category ? "active" : ""}
            onClick={() => handleCategoryClick(category)}
            style={{ position: "relative" }}
          >
            {category === CATEGORY_LIST[0] ? t("tabs.all") : t("tabs.liked")}
          </CategoryItem>
        ))}
      </CategoryWrapper>
    ),
    showAlarm: true,
  });

  const isLocked = !isStatusLoading && isMatchingClosed;

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearchKeyword(searchKeyword.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchKeyword]);

  const { data: notificationFilterData } = useRoommateNotificationFilter({
    enabled: isLoggedIn,
  });

  const isFilterSet = useMemo(() => {
    if (!notificationFilterData) return false;

    return Object.values(notificationFilterData).some((value) => {
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === "string") return value.trim().length > 0;
      return value !== null && value !== undefined;
    });
  }, [notificationFilterData]);

  const matchingFilterLabels = useMemo(() => {
    if (!notificationFilterData) return [];

    return Object.values(notificationFilterData).flatMap((value) => {
      if (Array.isArray(value)) {
        return value.filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0,
        );
      }

      return typeof value === "string" && value.trim().length > 0
        ? [value]
        : [];
    });
  }, [notificationFilterData]);

  const {
    data: scrollData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isLatestLoading,
    isError: isLatestError,
  } = useInfiniteQuery({
    queryKey: [
      "roommates",
      "scroll",
      debouncedSearchKeyword,
      selectedSemesterCode,
    ],
    queryFn: ({ pageParam }) =>
      getRoomMateScrollList(pageParam, 10, {
        keyword: debouncedSearchKeyword || undefined,
        year: matchingStatus?.year,
        semester:
          selectedSemesterCode ??
          (matchingStatus?.semester
            ? Number(matchingStatus.semester)
            : undefined),
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) => {
      if (lastPage.length < 10) return undefined;
      return lastPage[lastPage.length - 1].boardId;
    },
    staleTime: 1000 * 60 * 5,
  });

  useEffect(() => {
    if (
      inView &&
      hasNextPage &&
      !isFetchingNextPage &&
      selectedCategory === CATEGORY_LIST[0]
    ) {
      fetchNextPage();
    }
  }, [
    inView,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    selectedCategory,
  ]);

  const filteredRoommates = useMemo<RoommatePost[]>(() => {
    const combined = scrollData?.pages.flat() || [];
    if (Object.keys(filters).length === 0) return combined;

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
      if (filters.religion && post.religion !== filters.religion) return false;
      return true;
    });
  }, [scrollData, filters]);

  const searchedRoommates = filteredRoommates;

  const { data: matchingRoommates, isLoading: isMatchingLoading } =
    useMatchingPostList({
      enabled: isLoggedIn && hasChecklist && isFilterSet,
    });

  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(
      updateMatchingRailButtons,
    );
    window.addEventListener("resize", updateMatchingRailButtons);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", updateMatchingRailButtons);
    };
  }, [matchingRoommates?.length]);

  const {
    data: allMemberLikePosts = [],
    isLoading: isLikedLoading,
    isError: isLikedError,
  } = useMemberLikePosts({ enabled: isLoggedIn });

  const likedRoommates = useMemo(() => {
    if (!isLoggedIn || selectedCategory !== CATEGORY_LIST[1]) return [];
    return allMemberLikePosts.filter(
      (post): post is MyPost_RoommateBoard => post.type === "ROOMMATE",
    );
  }, [allMemberLikePosts, isLoggedIn, selectedCategory]);

  const [likedTabFilter, setLikedTabFilter] = useState<"ALL" | "RECRUITING">(
    "ALL",
  );

  const recruitingCount = useMemo(
    () => likedRoommates.filter((post) => !post.matched).length,
    [likedRoommates],
  );

  const filteredLikedRoommates = useMemo(() => {
    if (likedTabFilter === "RECRUITING") {
      return likedRoommates.filter((post) => !post.matched);
    }
    return likedRoommates;
  }, [likedRoommates, likedTabFilter]);

  const handleChecklistButtonClick = async () => {
    if (!hasChecklist) {
      navigate(PATHS.ROOMMATE.CHECKLIST);
      return;
    }

    if (isOpeningMyPost) return;
    setIsOpeningMyPost(true);

    try {
      const resData = await queryClient.fetchQuery({
        queryKey: roommateKeys.myChecklistBoardId(),
        queryFn: async () => (await getMyRoommateBoardId()).data,
        staleTime: 1000 * 60 * 5,
      });
      const boardId = resData.boardId;

      navigate(PATHS.ROOMMATE.DETAIL(boardId), {
        state: { isMyPost: true },
      });
    } catch (error) {
      if (
        isAxiosError<{ errorCode?: string }>(error) &&
        error.response?.status === 404 &&
        error.response.data?.errorCode === "ROOMMATE_BOARD_NOT_FOUND"
      ) {
        await dialog.alert(t("noChecklistAlert"));
        navigate(PATHS.ROOMMATE.CHECKLIST);
        return;
      }

      console.error("내 체크리스트 게시글 조회 실패:", error);
      void dialog.alert(t("loadChecklistError"));
    } finally {
      setIsOpeningMyPost(false);
    }
  };

  return (
    <RoomMatePageWrapper $isLocked={isLocked}>
      {!isStatusLoading && isMatchingClosed && (
        <ComingSoonOverlay
          message={
            matchingStatus
              ? t("page.matchingClosedTitle", {
                  year: matchingStatus.year,
                  semester: formatSemesterName(matchingStatus.semester),
                })
              : t("page.matchingClosedDefault")
          }
          subMessage={t("page.matchingClosedSub")}
        />
      )}

      {selectedCategory === CATEGORY_LIST[0] && (
        <>
          {isLoggedIn && roommateInfo && (
            <MyRoommateBanner
              role="button"
              tabIndex={0}
              onClick={() => {
                mixpanelTrack.featureClicked(
                  "내 룸메이트 바로가기",
                  "룸메이트_홈",
                );
                navigate(PATHS.ROOMMATE.MY);
              }}
            >
              <MyRoommateBannerLeft>
                <Trans
                  i18nKey="page.myRoommateWith"
                  ns="roommate"
                  values={{ name: roommateInfo.name }}
                  components={{ name: <span className="roommate-name" /> }}
                />
              </MyRoommateBannerLeft>
              <MyRoommateBannerRight>
                {t("page.viewMyRoommate")}
                <ChevronRight size={16} />
              </MyRoommateBannerRight>
            </MyRoommateBanner>
          )}

          <TitleContentArea
            title={t("customRoommate")}
            description={t("banner.matchingSub")}
            location="룸메이트_홈"
          >
            <>
              {isLoggedIn && isFilterSet && matchingFilterLabels.length > 0 && (
                <MatchingFilterRow
                  onClick={() => navigate(PATHS.ROOMMATE.FIND_SETTING)}
                  role="button"
                  tabIndex={0}
                >
                  <MatchingFilterChipsGroup>
                    {matchingFilterLabels.slice(0, 2).map((label, index) => (
                      <MatchingFilterChip key={`${label}-${index}`}>
                        {label}
                      </MatchingFilterChip>
                    ))}
                    {matchingFilterLabels.length > 2 && (
                      <MatchingFilterChip>
                        +{matchingFilterLabels.length - 2}
                      </MatchingFilterChip>
                    )}
                  </MatchingFilterChipsGroup>

                  <FilterEditIconButton
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(PATHS.ROOMMATE.FIND_SETTING);
                    }}
                    aria-label={t("page.filterEditAria")}
                  >
                    <img
                      src={settingsSlidersIcon}
                      alt=""
                      aria-hidden
                      width={20}
                      height={20}
                    />
                  </FilterEditIconButton>
                </MatchingFilterRow>
              )}

              {!isLoggedIn ? (
                <ChecklistBanner onClick={() => navigate(PATHS.LOGIN)}>
                  {t("page.loginPrefix")}
                  <br />
                  {t("page.loginDesc")}
                  <strong>{t("page.loginAction")}</strong>
                </ChecklistBanner>
              ) : !hasChecklist ? (
                <ChecklistBanner
                  onClick={() => navigate(PATHS.ROOMMATE.CHECKLIST)}
                >
                  {t("page.noChecklistLine1")} <br />{" "}
                  {t("page.noChecklistLine2")}
                  <strong>{t("page.noChecklistAction")}</strong>
                </ChecklistBanner>
              ) : null}

              {isMatchingLoading ? (
                <LoadingSpinner message={t("page.loadingRecommended")} />
              ) : (
                isLoggedIn &&
                hasChecklist && (
                  <>
                    {matchingRoommates && matchingRoommates.length > 0 ? (
                      <MatchingCardRailWrapper>
                        <MatchingCardRail
                          ref={matchingCardRailRef}
                          onScroll={updateMatchingRailButtons}
                        >
                          {matchingRoommates.map((item) => {
                            const post =
                              "post" in item
                                ? item.post
                                : (item as unknown as RoommatePost);
                            const matchedFilterFields =
                              "matchedFilterFields" in item
                                ? item.matchedFilterFields
                                : undefined;

                            return (
                              <MatchedRoomMateCard
                                key={post.boardId}
                                post={post}
                                matchedFilterFields={matchedFilterFields}
                              />
                            );
                          })}
                        </MatchingCardRail>
                        {matchingRoommates.length > 1 &&
                          canScrollMatchingRailLeft && (
                            <MatchingRailButton
                              type="button"
                              $side="left"
                              aria-label={t("banner.prevAria")}
                              onClick={() => handleMatchingRailScroll("left")}
                            >
                              <ChevronLeft size={20} aria-hidden="true" />
                            </MatchingRailButton>
                          )}
                        {matchingRoommates.length > 1 &&
                          canScrollMatchingRailRight && (
                            <MatchingRailButton
                              type="button"
                              $side="right"
                              aria-label={t("banner.nextAria")}
                              onClick={() => handleMatchingRailScroll("right")}
                            >
                              <ChevronRight size={20} aria-hidden="true" />
                            </MatchingRailButton>
                          )}
                      </MatchingCardRailWrapper>
                    ) : !isFilterSet ? (
                      <EmptyStateCard>
                        <EmptyStateText style={{ whiteSpace: "pre-line" }}>
                          {t("banner.matchingCardDesc")}
                        </EmptyStateText>
                        <PrimarySettingButton
                          type="button"
                          onClick={() =>
                            navigate(
                              isLoggedIn
                                ? PATHS.ROOMMATE.FIND_SETTING
                                : PATHS.LOGIN,
                            )
                          }
                        >
                          {t("banner.settingBtn")}
                        </PrimarySettingButton>
                        <EmptyStateSubText style={{ whiteSpace: "pre-line" }}>
                          {t("banner.noFilterGuide")}
                        </EmptyStateSubText>
                      </EmptyStateCard>
                    ) : (
                      <EmptyMessage>
                        {t("page.noFilterMatches")}
                      </EmptyMessage>
                    )}
                  </>
                )
              )}
            </>
          </TitleContentArea>

          <TitleContentArea
            title={t("allList")}
            location="룸메이트_홈"
            rightAction={
              <SemesterSelect
                value={
                  selectedSemesterCode ??
                  (matchingStatus?.semester
                    ? Number(matchingStatus.semester)
                    : 1)
                }
                onChange={(event) => {
                  handleSemesterChange(Number(event.target.value));
                }}
                aria-label={t("page.selectSemesterAria")}
              >
                {semesterOptions.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SemesterSelect>
            }
          >
            <>
              <SearchBox role="search">
                <SearchIcon src={searchIcon} alt="" aria-hidden />
                <SearchInput
                  type="search"
                  value={searchKeyword}
                  onChange={(event) => setSearchKeyword(event.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("page.searchAria")}
                />
                <SettingsIconButton
                  type="button"
                  onClick={() =>
                    navigate("/roommate/filter", { state: { filters } })
                  }
                  aria-label={t("page.filterSettingAria")}
                >
                  <SettingsIcon src={settingsSlidersIcon} alt="" aria-hidden />
                </SettingsIconButton>
              </SearchBox>

              <FilterTags
                filters={filters}
                onClick={() =>
                  navigate("/roommate/filter", { state: { filters } })
                }
              />

              {isLatestLoading ? (
                <LoadingSpinner message={t("page.loadingLatest")} />
              ) : searchedRoommates.length > 0 ? (
                <ResponsiveGrid mobileCols={1} tabletCols={2} desktopCols={2} gap="12px">
                  {searchedRoommates.map((post) => (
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
                      location="룸메이트_홈"
                    />
                  ))}
                </ResponsiveGrid>
              ) : isLatestError ? (
                <EmptyMessage>
                  룸메이트 목록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.
                </EmptyMessage>
              ) : searchKeyword.trim() ? (
                <EmptyMessage>{t("page.noSearchResults")}</EmptyMessage>
              ) : Object.keys(filters).length > 0 ? (
                <EmptyMessage>
                  {t("page.noFilterMatches")}
                </EmptyMessage>
              ) : (
                <RoommateEmptyState />
              )}

              <div ref={ref} style={{ height: "20px" }}>
                {isFetchingNextPage && (
                  <LoadingSpinner message={t("page.loadingMore")} />
                )}
              </div>
            </>
          </TitleContentArea>
        </>
      )}

      {selectedCategory === CATEGORY_LIST[1] && (
        <TitleContentArea
          title={t("totalSaved", { count: likedRoommates.length })}
          description={
            isLoggedIn
              ? t("liked.recruitingCount", { count: recruitingCount })
              : undefined
          }
          location="룸메이트_좋아요"
        >
          <>
            {isLoggedIn && likedRoommates.length > 0 && (
              <LikedFilterChipsRow>
                <ChipButton
                  active={likedTabFilter === "ALL"}
                  onClick={() => setLikedTabFilter("ALL")}
                >
                  {t("liked.all")}
                </ChipButton>
                <ChipButton
                  active={likedTabFilter === "RECRUITING"}
                  onClick={() => setLikedTabFilter("RECRUITING")}
                >
                  {t("liked.recruiting")}
                </ChipButton>
              </LikedFilterChipsRow>
            )}

            <LikedPostsSection>
              {!isLoggedIn ? (
                <ChecklistBanner onClick={() => navigate(PATHS.LOGIN)}>
                  {t("liked.loginPrompt")}
                  <strong>{t("liked.loginAction")}</strong>
                </ChecklistBanner>
              ) : isLikedLoading ? (
                <LoadingSpinner message={t("liked.loading")} />
              ) : isLikedError ? (
                <EmptyMessage>
                  {t("liked.error")}
                </EmptyMessage>
              ) : filteredLikedRoommates.length > 0 ? (
                <ResponsiveGrid mobileCols={1} tabletCols={2} desktopCols={2} gap="12px">
                  {filteredLikedRoommates.map((post) => (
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
                      location="룸메이트_좋아요"
                    />
                  ))}
                </ResponsiveGrid>
              ) : (
                <EmptyMessage>{t("liked.empty")}</EmptyMessage>
              )}
            </LikedPostsSection>
          </>
        </TitleContentArea>
      )}

      {isLoggedIn && !isLocked && (
        <WriteButton
          type="button"
          disabled={isOpeningMyPost}
          onClick={handleChecklistButtonClick}
        >
          {isOpeningMyPost
            ? t("checklistButton.loading")
            : hasChecklist
              ? t("checklistButton.view")
              : t("checklistButton.write")}
        </WriteButton>
      )}
    </RoomMatePageWrapper>
  );
}

// 스크롤 및 터치 차단 속성 추가
const RoomMatePageWrapper = styled.div<{ $isLocked?: boolean }>`
  padding: 52px 16px 140px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  overflow-y: ${({ $isLocked }) => ($isLocked ? "hidden" : "auto")};
  touch-action: ${({ $isLocked }) => ($isLocked ? "none" : "auto")};
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.wide};
  margin: 0 auto;
  flex: 1;

  @media ${TABLET_MEDIA} {
    padding: 52px ${PAGE_GUTTER.tablet} 120px;
  }

  @media ${PC_MEDIA} {
    padding: 52px ${PAGE_GUTTER.desktop} 96px;
  }
`;

const MatchingFilterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  cursor: pointer;
`;

const MatchingFilterChipsGroup = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const SearchBox = styled.div`
  width: 100%;
  height: 40px;
  padding: 8px 12px;
  border: 1px solid ${colors.gray.gray200};
  border-radius: 8px;
  box-sizing: border-box;
  background: ${colors.bg.bg1};
  display: flex;
  align-items: center;
  gap: 8px;

  &:focus-within {
    border-color: ${colors.blue.blue200};
  }
`;

const SearchIcon = styled.img`
  width: 16px;
  height: 16px;
  display: block;
  flex: 0 0 16px;
`;

const SearchInput = styled.input`
  ${typography.label1Normal}
  min-width: 0;
  flex: 1;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: ${colors.gray.gray800};

  &::placeholder {
    color: ${colors.gray.gray500};
  }

  &::-webkit-search-cancel-button {
    display: none;
  }
`;

const SettingsIconButton = styled.button`
  background: none;
  border: none;
  padding: 2px;
  margin: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 20px;
`;

const SettingsIcon = styled.img`
  width: 20px;
  height: 20px;
  display: block;
`;

const SemesterSelect = styled.select`
  ${typography.label1Normal}
  min-width: 155px;
  width: auto;
  height: 36px;
  padding: 6px 28px 6px 12px;
  border: 0;
  border-radius: 8px;
  box-sizing: border-box;
  appearance: none;
  background-color: var(--Bg-Bg3, #efefef);
  background-image: url("${caretDownIcon}");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 9px 5px;
  color: var(--Gray-Gray500, #8b8b8b);

  /* Label 1_Normal */
  font-family: Pretendard;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 21px */
  outline: 0;

  &:focus-visible {
    box-shadow: 0 0 0 2px ${colors.blue.blue200};
  }
`;

const FilterEditIconButton = styled.button`
  background: none;
  border: none;
  padding: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  img {
    width: 20px;
    height: 20px;
  }
`;

const LikedPostsSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
`;

const LikedFilterChipsRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 4px 0 12px;
`;

const MatchingFilterChip = styled.span`
  ${typography.caption1}
  flex: 0 0 auto;
  padding: 4px 12px;
  border: 1px solid ${colors.gray.gray200};
  border-radius: 23px;
  background: ${colors.bg.bg1};
  color: ${colors.gray.gray500};

  &.empty {
    color: ${colors.gray.gray400};
    border-style: dashed;
  }
`;

const MatchingCardRailWrapper = styled.div`
  position: relative;
  width: calc(100% + 32px);
  margin-left: -16px;
  margin-right: -16px;

  &::after {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 48px;
    background: linear-gradient(
      to right,
      rgba(250, 250, 250, 0) 0%,
      #fafafa 100%
    );
    pointer-events: none;
    z-index: 2;
  }
`;

const MatchingCardRail = styled.div`
  display: flex;
  gap: 6px;
  padding: 4px 16px 8px;
  overflow-x: auto;
  scroll-padding-inline: 16px;
  scroll-snap-type: x proximity;
  scroll-behavior: smooth;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const MatchingRailButton = styled.button<{ $side: "left" | "right" }>`
  position: absolute;
  top: 50%;
  ${({ $side }) => `${$side}: 8px;`}
  z-index: 3;
  display: flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid ${colors.gray.gray200};
  border-radius: 50%;
  background: ${colors.bg.bg1};
  color: ${colors.main.main1};
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.12));
  cursor: pointer;
  transform: translateY(-50%);

  &:hover {
    background: ${colors.gray.gray100};
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: 2px;
  }
`;

const EmptyStateCard = styled.div`
  background: ${colors.bg.bg1};
  filter: drop-shadow(0px 4px 4px ${colors.gray.gray200});
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  padding: 16px 32px;
  border-radius: 8px;
  width: 100%;
  box-sizing: border-box;
  text-align: center;
`;

const EmptyStateText = styled.p`
  ${typography.label1Normal}
  color: ${colors.gray.gray800};
  text-align: center;
  line-height: 1.5;
  margin: 0;
`;

const PrimarySettingButton = styled.button`
  background-color: ${colors.main.main1};
  border: none;
  padding: 8px 68px;
  border-radius: 68px;
  cursor: pointer;
  color: ${colors.bg.bg1};
  ${typography.body1Normal}
  line-height: 1.5;
  white-space: nowrap;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    opacity: 0.9;
  }
`;

const EmptyStateSubText = styled.p`
  ${typography.caption1}
  color: ${colors.gray.gray500};
  text-align: center;
  line-height: 1.5;
  margin: 0;
`;

const TagsWrapper = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  //margin-top: 8px;
  cursor: pointer;

  .filtertitle {
    font-size: 14px;
    font-weight: 600;
    color: ${colors.gray.gray800};
  }

  &:hover {
    opacity: 0.8;
  }
`;

const Tag = styled.div`
  background-color: ${colors.bg.bg1};
  border: 1px solid ${colors.gray.gray200};
  padding: 4px 10px;
  border-radius: 16px;
  font-size: 13px;
  color: ${colors.gray.gray600};
`;

const EmptyMessage = styled.div`
  padding: 48px 24px;
  text-align: center;
  color: #aaa;
  font-size: 14px;
`;

const ChecklistBanner = styled.div`
  background-color: #fff3cd;
  color: #856404;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid #ffeeba;
  font-size: 14px;
  line-height: 1.5;
  cursor: pointer;
  margin-bottom: 16px;
  strong {
    display: block;
    margin-top: 6px;
    font-weight: 600;
    color: #8a6d3b;
  }
  &:hover {
    background-color: #ffe8a1;
  }
`;

const WriteButton = styled.button`
  position: fixed;
  bottom: calc(90px + var(--safe-area-bottom, 0px));
  right: 20px;
  background-color: #007bff;
  color: white;
  border-radius: 24px;
  padding: 12px 16px;
  font-weight: bold;
  border: none;
  cursor: pointer;
  box-shadow: 0px 2px 6px rgba(0, 0, 0, 0.2);
  z-index: 2;

  @media ${PC_MEDIA} {
    bottom: ${FAB_BOTTOM_DESKTOP};
    right: ${getDesktopFabRight(CONTAINER_MAX_WIDTH.wide)};
  }

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
`;


const MyRoommateBanner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background-color: #ffffff;
  border: 1px solid ${colors.gray.gray200};
  border-radius: 16px;
  cursor: pointer;
  user-select: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  transition: transform 0.12s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.12s ease;

  &:active {
    transform: scale(0.98);
    background-color: ${colors.bg.bg1};
  }
`;

const MyRoommateBannerLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 500;
  color: ${colors.gray.gray700};

  .roommate-name {
    font-weight: 700;
    color: ${colors.gray.gray900};
  }
`;

const MyRoommateBannerRight = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  font-family: "Pretendard", sans-serif;
  font-size: 13px;
  font-weight: 600;
  color: #1677ff;
`;
