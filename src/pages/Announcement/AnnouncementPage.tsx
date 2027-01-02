import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BsEye } from "react-icons/bs";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import EmptyMessage from "../../constants/EmptyMessage.tsx";
import { useUserRole } from "@/hooks/useUserRole";
import { formatTimeAgo } from "@/utils/dateUtils";
import {
  NoticeTagWrapper,
  TypeBadge,
  UrgentBadge,
} from "@/styles/announcement";
import {
  ANNOUNCE_CATEGORY_LIST,
  ANNOUNCE_SUB_CATEGORY_LIST,
} from "@/constants/announcement";
import { CategoryItem, CategoryWrapper } from "@/styles/header";
import { FiX } from "react-icons/fi";
import {
  FilterWrapper,
  Label,
  RecentSearchWrapper,
  SearchArea,
  Tag,
  TagList,
} from "@/styles/common";
import { getLabelByValue } from "@/utils/announceUtils";
import { stripHtmlTags } from "@/utils/text";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";

import { useInView } from "react-intersection-observer";

import { useAnnouncementScroll } from "@/queries/announcements";
import { useActivePopupNotifications } from "@/queries/popupNotifications";
import type { AnnouncementPost } from "@/types/announcements";
import HomeNoticeListBottomSheet from "@/components/modal/HomeNoticeListBottomSheet";
import HomeNoticeBottomSheet from "@/components/modal/HomeNoticeBottomSheet";
import { PopupNotification } from "@/types/popup-notifications";
import { guardAppOnly, guardLogin } from "@/utils/guard";
import { mixpanelTrack } from "@/utils/mixpanel";
import AIOverviewCard from "@/components/announce/AIOverviewCard";
import searchIcon from "@/assets/roommate/search-normal.svg";
import useAIChatStore from "@/stores/useAIChatStore";
import useUserStore from "@/stores/useUserStore";
import { colors, typography } from "@/styles/tokens";
import { streamUnidormChat } from "@/apis/unidormChat";

export default function AnnouncementPage() {
  const { t, i18n } = useTranslation("board");
  const currentLang = (["ko", "en", "zh", "vi"].includes(i18n.language)
    ? i18n.language
    : "ko") as "ko" | "en" | "zh" | "vi";
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isLoggedIn, isAdmin } = useUserRole();
  const { userInfo } = useUserStore();
  const { ref, inView } = useInView();
  const openAIChat = useAIChatStore((state) => state.openChat);

  // 홈 공지사항 리스트 및 상세 바텀시트 상태
  const [isListOpen, setIsListOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedHomeNoti, setSelectedHomeNoti] =
    useState<PopupNotification | null>(null);

  const { data: homeNotis = [] } = useActivePopupNotifications();

  // 스크롤 컨테이너 ref
  const scrollRef = useRef<HTMLDivElement>(null);

  const selectedCategory = (searchParams.get("tab") ||
    "ALL") as (typeof ANNOUNCE_CATEGORY_LIST)[number]["value"];

  const selectedSubValue = searchParams.get("sub");
  const searchQueryParam = searchParams.get("q")?.trim() ?? "";

  const selectedSubCategoryIndex = useMemo(() => {
    if (!selectedSubValue) return 0;
    const index = ANNOUNCE_SUB_CATEGORY_LIST.findIndex(
      (item) => item.value === selectedSubValue,
    );
    return index >= 0 ? index : 0;
  }, [selectedSubValue]);

  const [searchDraft, setSearchDraft] = useState(searchQueryParam);
  const [submittedSearch, setSubmittedSearch] = useState(searchQueryParam);
  const [searchRequestId, setSearchRequestId] = useState(0);
  const [aiAnswer, setAIAnswer] = useState("");
  const [isAILoading, setIsAILoading] = useState(false);
  const [aiError, setAIError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(
    JSON.parse(localStorage.getItem("recentSearches_announcement") || "[]"),
  );

  const [isSearchFocused, setIsSearchFocused] = useState(false);

  useEffect(() => {
    setSearchDraft(searchQueryParam);
    setSubmittedSearch(searchQueryParam);

    if (!searchQueryParam) {
      setAIAnswer("");
      setAIError(null);
      setIsAILoading(false);
      setIsSearchFocused(false);
    }
  }, [searchQueryParam]);

  // 검색어 및 AI 상태 초기화 함수
  const resetSearchState = useCallback(() => {
    setSearchDraft("");
    setSubmittedSearch("");
    setAIAnswer("");
    setAIError(null);
    setIsAILoading(false);
  }, []);

  const handleCategoryClick = useCallback(
    (category: (typeof ANNOUNCE_CATEGORY_LIST)[number]["value"]) => {
      resetSearchState();
      mixpanelTrack.categoryFiltered(category, "ALL", "공지사항_상단탭");
      setSearchParams({ tab: category }, { replace: true });
    },
    [resetSearchState, setSearchParams],
  );

  const handleSubCategoryClick = (index: number) => {
    resetSearchState();
    const subValue = ANNOUNCE_SUB_CATEGORY_LIST[index]?.value;

    mixpanelTrack.categoryFiltered(
      selectedCategory,
      subValue || "ALL",
      "공지사항_서브필터",
    );

    setSearchParams(
      (prev) => {
        const newParams = new URLSearchParams(prev);
        if (subValue && subValue !== "ALL") {
          newParams.set("sub", subValue);
        } else {
          newParams.delete("sub");
        }
        newParams.delete("q");
        return newParams;
      },
      { replace: true },
    );
  };

  const subCategoryValue = useMemo(() => {
    if (selectedCategory !== "DORMITORY") return "ALL";
    return selectedSubValue || ANNOUNCE_SUB_CATEGORY_LIST[0].value;
  }, [selectedCategory, selectedSubValue]);

  // AI 검색은 전체/생활원 탭에서만 제공한다.
  // 서포터즈/유니돔 탭은 공지 목록 검색만 수행한다.
  const isAIEnabledCategory =
    selectedCategory === "ALL" || selectedCategory === "DORMITORY";

  // AI 개요 노출 조건 판단
  const isAIOverviewVisible = useMemo(() => {
    return isAIEnabledCategory && Boolean(submittedSearch);
  }, [isAIEnabledCategory, submittedSearch]);

  useEffect(() => {
    if (isAIEnabledCategory) return;

    setAIAnswer("");
    setAIError(null);
    setIsAILoading(false);
  }, [isAIEnabledCategory]);

  // 탭/서브탭 변경 시 스크롤 최상단 이동 (Window + Element 모두 대응)
  useEffect(() => {
    // 1. 전체 윈도우 스크롤 초기화
    window.scrollTo(0, 0);

    // 2. 내부 컨테이너 스크롤 초기화
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [selectedCategory, subCategoryValue]);

  const pageSize = 10;

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useAnnouncementScroll({
    type: selectedCategory,
    category: subCategoryValue,
    search: submittedSearch,
    size: pageSize,
    requestId: searchRequestId,
  });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const notices = useMemo(() => {
    return (data?.pages.flat() ?? []) as AnnouncementPost[];
  }, [data]);

  const lastTrackedSearchIdRef = useRef(0);
  const activeSearchIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      submittedSearch.trim() !== "" &&
      searchRequestId > 0 &&
      searchRequestId !== lastTrackedSearchIdRef.current &&
      !isLoading &&
      !isError
    ) {
      lastTrackedSearchIdRef.current = searchRequestId;
      const nextSearchId = `notice_search_${searchRequestId}_${Date.now()}`;
      activeSearchIdRef.current = nextSearchId;
      mixpanelTrack.searchPerformed({
        location: "공지사항_리스트",
        resultCount: notices.length,
        searchId: nextSearchId,
        hasResults: notices.length > 0,
      });
    }
  }, [submittedSearch, searchRequestId, isLoading, isError, notices.length]);

  useEffect(() => {
    if (!isAIOverviewVisible) return;

    const controller = new AbortController();
    let accumulatedAnswer = "";

    setAIAnswer("");
    setAIError(null);
    setIsAILoading(true);

    const aiRequestId = `ai_notice_${searchRequestId}_${Date.now()}`;
    const aiStartTime = performance.now();
    let aiFirstResponseMs: number | undefined;
    mixpanelTrack.chatBuliQuestionSubmitted({
      requestId: aiRequestId,
      entrySource: "공지_AI개요",
    });

    streamUnidormChat({
      question: submittedSearch,
      history: [],
      userId: userInfo?.id,
      sessionId: "notice-search",
      signal: controller.signal,
      onChunk: (chunk) => {
        if (aiFirstResponseMs === undefined) {
          aiFirstResponseMs = Math.round(performance.now() - aiStartTime);
        }
        accumulatedAnswer += chunk;
        setAIAnswer(accumulatedAnswer);
      },
    })
      .then(() => {
        const isEmpty = accumulatedAnswer.trim() === "";
        mixpanelTrack.chatBuliResponseCompleted({
          requestId: aiRequestId,
          entrySource: "공지_AI개요",
          status: controller.signal.aborted
            ? "abort"
            : isEmpty
              ? "error"
              : "success",
          firstResponseMs: aiFirstResponseMs,
          totalMs: Math.round(performance.now() - aiStartTime),
          ...(!controller.signal.aborted &&
            isEmpty && { errorType: "empty_response" }),
        });
        if (!controller.signal.aborted && accumulatedAnswer.trim() === "") {
          setAIError(t("announcementPage.aiError"));
        }
      })
      .catch((error: unknown) => {
        const isAborted =
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError");
        mixpanelTrack.chatBuliResponseCompleted({
          requestId: aiRequestId,
          entrySource: "공지_AI개요",
          status: isAborted ? "abort" : "error",
          firstResponseMs: aiFirstResponseMs,
          totalMs: Math.round(performance.now() - aiStartTime),
          ...(!isAborted && {
            errorType: error instanceof Error ? error.name : "stream_error",
          }),
        });
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }

        setAIError(
          t("announcementPage.chatbuliError"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsAILoading(false);
        }
      });

    return () => controller.abort();
  }, [submittedSearch, searchRequestId, isAIOverviewVisible, userInfo?.id, t]);

  const handleSearchSubmit = () => {
    const trimmedTerm = searchDraft.trim();

    if (trimmedTerm === "") return;

    // 검색 수행 추적 추가
    // 검색 수행 결과는 데이터 로드 완료 시점의 useEffect에서 기록한다.

    const updatedSearches = [
      trimmedTerm,
      ...recentSearches.filter((item) => item !== trimmedTerm),
    ].slice(0, 5);

    setRecentSearches(updatedSearches);
    localStorage.setItem(
      "recentSearches_announcement",
      JSON.stringify(updatedSearches),
    );

    setSearchDraft(trimmedTerm);
    setSubmittedSearch(trimmedTerm);
    setSearchRequestId((currentId) => currentId + 1);
    setIsSearchFocused(false);

    const nextParams = new URLSearchParams(searchParams);
    const alreadySearching = Boolean(nextParams.get("q"));
    nextParams.set("q", trimmedTerm);
    setSearchParams(nextParams, { replace: alreadySearching });
  };

  const handleDeleteRecent = (e: React.MouseEvent, term: string) => {
    e.stopPropagation();

    const updatedSearches = recentSearches.filter((item) => item !== term);
    setRecentSearches(updatedSearches);
    localStorage.setItem(
      "recentSearches_announcement",
      JSON.stringify(updatedSearches),
    );
  };

  const headerConfig = useMemo(
    () => ({
      title: t("announcementPage.title"),
      menuItems: [
        {
          label: t("announcement.homePopupListMenu"),
          onClick: () => setIsListOpen(true),
        },
      ],
      secondHeader: (
        <CategoryWrapper>
          {ANNOUNCE_CATEGORY_LIST.map((category) => (
            <CategoryItem
              key={category.value}
              className={selectedCategory === category.value ? "active" : ""}
              onClick={() => handleCategoryClick(category.value)}
            >
              {(category.label as Record<string, string>)[currentLang] || category.label.ko}
            </CategoryItem>
          ))}
        </CategoryWrapper>
      ),
    }),
    [handleCategoryClick, selectedCategory, t, currentLang],
  );
  useSetHeader(headerConfig);

  return (
    <NoticePageWrapper ref={scrollRef}>
      {selectedCategory === "DORMITORY" && (
        <FilterWrapper>
          <SelectableChipGroup
            Groups={ANNOUNCE_SUB_CATEGORY_LIST.map((option) => (option.label as Record<string, string>)[currentLang] || option.label.ko)}
            selectedIndex={selectedSubCategoryIndex}
            onSelect={handleSubCategoryClick}
            unselectable
            rowScrollable={true}
          />
        </FilterWrapper>
      )}

      <SearchArea>
        <AnnouncementSearchBar>
          <SearchSubmitButton
            type="button"
            aria-label={t("announcementPage.searchAria")}
            onClick={handleSearchSubmit}
          >
            <SearchIcon src={searchIcon} alt="" aria-hidden />
          </SearchSubmitButton>
          <AnnouncementSearchInput
            type="search"
            placeholder={t("announcement.searchPlaceholder")}
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSearchSubmit();
            }}
            onFocus={() => setIsSearchFocused(true)}
          />
        </AnnouncementSearchBar>

        {isSearchFocused && recentSearches.length > 0 && (
          <RecentSearchWrapper>
            <Label>{t("announcementPage.recentSearch")}</Label>
            <TagList>
              {recentSearches.map((term) => (
                <Tag
                  key={term}
                  onClick={() => {
                    setSearchDraft(term);
                  }}
                >
                  {term}{" "}
                  <FiX
                    size="14"
                    color="#1C1C1E"
                    onClick={(e) => handleDeleteRecent(e, term)}
                  />
                </Tag>
              ))}
            </TagList>
          </RecentSearchWrapper>
        )}
      </SearchArea>

      {isAIOverviewVisible && (
        <>
          <AIOverviewCard
            query={submittedSearch}
            answer={aiAnswer}
            isLoading={isAILoading}
            error={aiError}
            notices={notices}
            onOpenNotice={(noticeId) => {
              if (activeSearchIdRef.current) {
                mixpanelTrack.noticeSearchResultClicked({
                  searchId: activeSearchIdRef.current,
                  noticeId,
                });
              }
              navigate(`/announcements/${noticeId}`);
            }}
            onOpenChat={() => {
              mixpanelTrack.featureClicked("챗불이 AI", "공지사항_AI개요");
              mixpanelTrack.chatBuliOpened("공지사항_AI개요");
              openAIChat();
            }}
          />

          <ResultHeader>
            <h2>{t("announcementPage.relatedTitle")}</h2>
            <p>{t("announcementPage.relatedSubtitle")}</p>
          </ResultHeader>
        </>
      )}

      {isLoading ? (
        <LoadingSpinner
          message={
            submittedSearch
              ? t("announcementPage.loadingRelated")
              : t("announcementPage.loadingLatest")
          }
        />
      ) : isError ? (
        <EmptyMessage message={t("announcementPage.loadError")} />
      ) : notices.length > 0 ? (
        <>
          <NoticeList>
            {notices.map((notice) => (
              <NoticeCard
                key={notice.id}
                onClick={() => {
                  mixpanelTrack.itemClicked(
                    "공지",
                    notice.id,
                    notice.title,
                    "공지사항_리스트",
                  );
                  if (submittedSearch.trim() !== "" && activeSearchIdRef.current) {
                    mixpanelTrack.noticeSearchResultClicked({
                      searchId: activeSearchIdRef.current,
                      noticeId: notice.id,
                    });
                  }
                  navigate(`/announcements/${notice.id}`);
                }}
              >
                <NoticeTop>
                  <NoticeTitle>{notice.title}</NoticeTitle>
                  <NoticeTagWrapper>
                    {notice.emergency && <UrgentBadge>{t("announcementPage.urgent")}</UrgentBadge>}
                    <TypeBadge type={notice.type}>
                      {getLabelByValue(notice.type)}
                    </TypeBadge>
                  </NoticeTagWrapper>
                </NoticeTop>

                <NoticeContent>{stripHtmlTags(notice.content)}</NoticeContent>

                <NoticeBottom>
                  <div className="viewCount">
                    <BsEye size={16} /> {notice.viewCount}
                  </div>
                  <div className="createdDate">
                    {formatTimeAgo(notice.createdDate)}
                  </div>
                </NoticeBottom>
              </NoticeCard>
            ))}
          </NoticeList>

          <div ref={ref} style={{ height: "20px" }}>
            {isFetchingNextPage && (
              <LoadingSpinner message={t("announcementPage.loadingMore")} />
            )}
          </div>
        </>
      ) : (
        <EmptyMessage
          message={
            submittedSearch
              ? t("announcementPage.emptyRelated")
              : t("announcementPage.emptyDefault")
          }
        />
      )}

      {isAdmin && (
        <WriteButton onClick={() => navigate("/announcements/write")}>
          ✏️ {t("announcementPage.writeBtn")}
        </WriteButton>
      )}

      {/* 홈 공지사항 리스트 바텀시트 */}
      <HomeNoticeListBottomSheet
        isOpen={isListOpen}
        onOpenChange={setIsListOpen}
        notifications={homeNotis}
        onSelect={(noti) => {
          setSelectedHomeNoti(noti);
          setIsDetailOpen(true);
        }}
      />

      {/* 홈 공지사항 상세 바텀시트 */}
      {selectedHomeNoti && (
        <HomeNoticeBottomSheet
          id={`manual-${selectedHomeNoti.id}`}
          isOpen={isDetailOpen}
          setIsOpen={setIsDetailOpen}
          title={selectedHomeNoti.title}
          text={selectedHomeNoti.content}
        >
          {selectedHomeNoti.imagePath?.map((path, idx) => (
            <img key={idx} src={path} alt="notice detail" />
          ))}
        </HomeNoticeBottomSheet>
      )}

      {/* 키워드 알림 설정 플로팅 버튼 */}
      <FloatingAlertButton
        onClick={async () => {
          if (!(await guardAppOnly())) {
            //앱 환경이 아니면 리턴
            return;
          }
          if (!(await guardLogin(isLoggedIn, navigate))) {
            //로그인하지 않았으면 리턴
            return;
          }
          navigate("/notification-setting");
        }}
      >
        <Bell size={18} />{t("announcementPage.newPostAlertBtn")}
      </FloatingAlertButton>
    </NoticePageWrapper>
  );
}

const NoticePageWrapper = styled.div`
  padding: 56px 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  overflow-y: auto;
  flex: 1;

  @media (min-width: 768px) {
    padding: 56px 0 100px;
  }
`;

const AnnouncementSearchBar = styled.div`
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

const SearchSubmitButton = styled.button`
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  padding: 0;
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
`;

const SearchIcon = styled.img`
  width: 16px;
  height: 16px;
  display: block;
`;

const AnnouncementSearchInput = styled.input`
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

const ResultHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;

  h2 {
    ${typography.headline2}
    margin: 0;
    color: ${colors.gray.gray800};
  }

  p {
    ${typography.caption1}
    margin: 0;
    color: ${colors.gray.gray400};
  }
`;

const FloatingAlertButton = styled.button`
  position: fixed;
  bottom: calc(24px + var(--safe-area-bottom, 0px));
  left: 50%;
  transform: translateX(-50%);
  background-color: #212121;
  color: white;
  padding: 12px 20px;
  border-radius: 30px;
  font-size: 14px;
  font-weight: 600;
  border: none;
  display: flex;
  align-items: center;
  gap: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  z-index: 100;
  cursor: pointer;
  transition:
    transform 0.2s,
    background-color 0.2s;
  white-space: nowrap;

  &:active {
    transform: translateX(-50%) scale(0.95);
    background-color: #000;
  }
`;

const NoticeList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;

  @media (min-width: 768px) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    align-items: stretch;
  }
`;

const NoticeCard = styled.div`
  padding: 16px;
  background: white;
  border: 1px solid ${colors.gray.gray100};
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 100%;
  height: 100%;
  min-width: 0;
  box-sizing: border-box;
  gap: 8px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  cursor: pointer;
  transition: transform 0.2s ease-in-out;

  &:hover {
    transform: translateY(-2px);
  }
`;

const NoticeTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const NoticeTitle = styled.div`
  font-weight: 600;
  font-size: 14px;
  color: #1c1c1e;
  padding-right: 8px;

  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const NoticeContent = styled.div`
  font-size: 12px;
  color: #444;

  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const NoticeBottom = styled.div`
  font-size: 12px;
  color: #444;
  display: flex;
  align-items: center;
  gap: 4px;

  flex-direction: row;
  justify-content: space-between;

  .viewCount {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 4px;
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
  z-index: 100;

  @media (min-width: 1024px) {
    bottom: 28px;
    right: max(28px, calc((100vw - 1120px) / 2 + 28px));
  }
`;
