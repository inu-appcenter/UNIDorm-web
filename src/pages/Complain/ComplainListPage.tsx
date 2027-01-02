import styled from "styled-components";
import { useTranslation } from "react-i18next";
import SearchInput from "../../components/complain/SearchInput.tsx";
import TitleContentArea from "../../components/common/TitleContentArea.tsx";
import StepFlow from "../../components/complain/StepFlow.tsx";
import ComplainCard from "../../components/complain/ComplainCard.tsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import ComplainListTable from "../../components/complain/ComplainListTable.tsx";
import useUserStore from "../../stores/useUserStore.ts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useComplaintDetail, useMyComplaints } from "@/queries/complaints";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import TopPopupNotification from "../../components/common/TopPopupNotification.tsx";
import { getMobilePlatform } from "@/utils/getMobilePlatform";
import { useSetHeader } from "@/hooks/useSetHeader";
import useAIChatStore from "@/stores/useAIChatStore";
import ChatBulButtonImg from "@/assets/ai-chat/챗불이버튼.webp";
import { mixpanelTrack } from "@/utils/mixpanel";
import { AlertCircle, RotateCw, X } from "lucide-react";
import {
  CONTAINER_MAX_WIDTH,
  FAB_BOTTOM_DESKTOP,
  PAGE_GUTTER,
  PC_MEDIA,
  TABLET_MEDIA,
  getDesktopFabRight,
} from "@/styles/unidormResponsive";

const PERIOD_MENUS = ["전체", "최근 1개월", "최근 3개월", "올해"];

const ComplainListPage = () => {
  const { t } = useTranslation(["board", "common"]);
  const periodMenus = useMemo(
    () => [
      t("board:complain.listPage.periods.all"),
      t("board:complain.listPage.periods.month1"),
      t("board:complain.listPage.periods.month3"),
      t("board:complain.listPage.periods.year"),
    ],
    [t],
  );
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openChat = useAIChatStore((state) => state.openChat);
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);

  // URL searchParams로부터 상태 도출 (뒤로가기 시 복원)
  const appliedKeyword = searchParams.get("keyword") || "";
  const periodParam = searchParams.get("period");
  const selectedFilterIndex = useMemo(() => {
    const num = Number(periodParam);
    return !isNaN(num) && num >= 0 && num < PERIOD_MENUS.length ? num : 0;
  }, [periodParam]);

  // 검색창 입력 폼 상태 (타이핑용 로컬 state)
  const [searchDraft, setSearchDraft] = useState<string>(appliedKeyword);

  useEffect(() => {
    setSearchDraft(appliedKeyword);
  }, [appliedKeyword]);

  // URL 갱신 헬퍼 함수
  const updateFilters = useCallback(
    (newKeyword: string, newPeriodIdx: number) => {
      const params = new URLSearchParams();
      const trimmed = newKeyword.trim();
      if (trimmed) {
        params.set("keyword", trimmed);
      }
      if (newPeriodIdx !== 0) {
        params.set("period", String(newPeriodIdx));
      }
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  const {
    data: complaints = [],
    isLoading: isListLoading,
    isError: isListError,
    refetch: refetchList,
  } = useMyComplaints(isLoggedIn);

  // 가장 최근 민원 상세
  const { data: recentComplain = null, isLoading: isRecentLoading } =
    useComplaintDetail(complaints[0]?.id);

  // 검색창 엔터/아이콘 클릭 핸들러
  const handleSearchSubmit = () => {
    updateFilters(searchDraft, selectedFilterIndex);
  };

  // 기간 선택 핸들러
  const handleSelectPeriod = (idx: number | null) => {
    const nextIdx = idx === null ? 0 : idx;
    updateFilters(appliedKeyword, nextIdx);
  };

  // 검색어 해제 핸들러
  const handleClearKeyword = () => {
    setSearchDraft("");
    updateFilters("", selectedFilterIndex);
  };

  // 전체 초기화 핸들러
  const handleResetAll = () => {
    setSearchDraft("");
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const filteredComplaints = useMemo(() => {
    let list = complaints;
    if (appliedKeyword) {
      list = list.filter((complaint) =>
        complaint.title.toLowerCase().includes(appliedKeyword.toLowerCase()),
      );
    }

    if (selectedFilterIndex === 0) {
      return list; // 전체
    }

    const now = new Date();
    const parseSafeDate = (dateString?: string) => {
      if (!dateString) return new Date(0);
      const safeFormat = dateString.replace(/\./g, "/").replace(/-/g, "/");
      const parsed = new Date(safeFormat);
      return isNaN(parsed.getTime()) ? new Date(0) : parsed;
    };

    if (selectedFilterIndex === 1) {
      // 최근 1개월
      const oneMonthAgo = new Date();
      oneMonthAgo.setMonth(now.getMonth() - 1);
      return list.filter((c) => parseSafeDate(c.date) >= oneMonthAgo);
    }

    if (selectedFilterIndex === 2) {
      // 최근 3개월
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(now.getMonth() - 3);
      return list.filter((c) => parseSafeDate(c.date) >= threeMonthsAgo);
    }

    if (selectedFilterIndex === 3) {
      // 올해
      const currentYear = now.getFullYear();
      return list.filter(
        (c) => parseSafeDate(c.date).getFullYear() === currentYear,
      );
    }

    return list;
  }, [complaints, appliedKeyword, selectedFilterIndex]);

  useEffect(() => {
    const platform = getMobilePlatform();
    if (platform !== "ios_unidorm_app" && platform !== "android_unidorm_app") {
      setNotification({
        title: t("board:complain.appOnlyNotiTitle"),
        message: t("board:complain.appOnlyNotiMsg"),
      });
    }
  }, [t]);

  interface NotificationData {
    title: string;
    message: string;
  }

  const [notification, setNotification] = useState<NotificationData | null>(
    null,
  );

  const handleCloseNotification = () => {
    setNotification(null);
  };

  useSetHeader({
    title: t("complain.title"),
  });

  const hasActiveFilters = Boolean(appliedKeyword || selectedFilterIndex !== 0);

  return (
    <ComplainListPageWrapper>
      {notification && (
        <TopPopupNotification
          title={notification.title}
          message={notification.message}
          onClose={handleCloseNotification}
        />
      )}

      <GuideIntroWrapper>
        <TitleContentArea
          description={t("board:complain.listPage.guideDesc")}
        />
      </GuideIntroWrapper>

      <AIChatBanner
        onClick={() => {
          mixpanelTrack.featureClicked("챗불이", "민원_상단배너");
          openChat();
        }}
      >
        <div className="banner-content">
          <div className="banner-text">
            <span className="banner-title">{t("board:complain.listPage.aiBannerTitle")}</span>
            <span className="banner-desc" style={{ whiteSpace: "pre-line" }}>
              {t("board:complain.listPage.aiBannerDesc")}
            </span>
          </div>
          <div className="banner-character">
            <img src={ChatBulButtonImg} alt={t("board:complain.listPage.aiBannerAlt")} />
          </div>
        </div>
      </AIChatBanner>

      <MainContent>
        {/* 최근 민원 현황: 로딩 중이거나 데이터가 있을 때만 섹션을 표시 */}
        {(isRecentLoading || recentComplain) && (
          <LeftSection>
            <TitleContentArea title={t("board:complain.listPage.recentTitle")}>
              {isRecentLoading ? (
                <LoadingSpinner />
              ) : recentComplain ? (
                <Wrapper1
                  onClick={() => {
                    mixpanelTrack.itemClicked(
                      "민원",
                      recentComplain.id,
                      recentComplain.title,
                      "민원_최근현황",
                    );
                    navigate(`/complain/${recentComplain.id}`);
                  }}
                >
                  <StepFlow
                    activeIndex={
                      recentComplain.status === "대기중"
                        ? 0
                        : recentComplain.status === "담당자 배정"
                          ? 1
                          : recentComplain.status === "처리중"
                            ? 2
                            : recentComplain.status === "처리완료"
                              ? 3
                              : recentComplain.status === "반려"
                                ? 4
                                : 0
                    }
                  />
                  <ComplainCard
                    miniView={true}
                    date={recentComplain.createdDate}
                    type={recentComplain.type}
                    dorm={recentComplain.dormType}
                    location={`${recentComplain.building} / ${recentComplain.floor} / ${recentComplain.roomNumber} / ${recentComplain.bedNumber}`}
                    title={recentComplain.title}
                    content={recentComplain.content}
                    incidentDate={recentComplain.incidentDate}
                    incidentTime={recentComplain.incidentTime}
                    specificLocation={recentComplain.specificLocation}
                    studentNumber={recentComplain.studentNumber}
                  />
                </Wrapper1>
              ) : null}
            </TitleContentArea>
          </LeftSection>
        )}

        {/* 민원 목록 */}
        <RightSection>
          <TitleContentArea
            title={t("board:complain.listPage.myListTitle")}
            description={t("board:complain.listPage.myListDesc")}
          >
            <Wrapper2>
              <SearchInput
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onSearch={handleSearchSubmit}
              />

              <ControlsRow>
                <SelectableChipGroup
                  Groups={periodMenus}
                  selectedIndex={selectedFilterIndex}
                  onSelect={handleSelectPeriod}
                  backgroundColor={"transparent"}
                  color={"#0A84FF"}
                  borderColor={"#007AFF"}
                />
              </ControlsRow>

              {appliedKeyword && (
                <ActiveTagsContainer>
                  <TagChip>
                    <span>
                      {t("board:complain.listPage.appliedKeyword", {
                        keyword: appliedKeyword,
                      })}
                    </span>
                    <TagCloseButton
                      type="button"
                      onClick={handleClearKeyword}
                      aria-label={t("board:complain.listPage.clearKeywordAria")}
                    >
                      <X size={12} />
                    </TagCloseButton>
                  </TagChip>
                  <ResetAllButton type="button" onClick={handleResetAll}>
                    {t("common:actions.reset")}
                  </ResetAllButton>
                </ActiveTagsContainer>
              )}

              {isListLoading ? (
                <LoadingSpinner message={t("board:complain.listPage.loadingList")} />
              ) : isListError ? (
                <ErrorContainer>
                  <ErrorIconWrapper>
                    <AlertCircle size={28} />
                  </ErrorIconWrapper>
                  <ErrorTitle>{t("board:complain.listPage.loadErrorTitle")}</ErrorTitle>
                  <ErrorDescription>
                    {t("board:complain.listPage.loadErrorDesc")}
                  </ErrorDescription>
                  <RetryButton
                    type="button"
                    onClick={() => void refetchList()}
                  >
                    <RotateCw size={14} />
                    <span>{t("board:complain.listPage.retryBtn")}</span>
                  </RetryButton>
                </ErrorContainer>
              ) : filteredComplaints.length > 0 ? (
                <ComplainListTable data={filteredComplaints} />
              ) : (
                <EmptyMessage>
                  {hasActiveFilters
                    ? t("board:complain.listPage.emptyFiltered")
                    : t("board:complain.listPage.emptyDefault")}
                  {hasActiveFilters && (
                    <EmptySubAction type="button" onClick={handleResetAll}>
                      {t("board:complain.listPage.resetFiltersBtn")}
                    </EmptySubAction>
                  )}
                </EmptyMessage>
              )}
            </Wrapper2>
          </TitleContentArea>
        </RightSection>
      </MainContent>

      {isLoggedIn && (
        <WriteButton
          onClick={() => {
            mixpanelTrack.complainStarted();
            navigate("/complain/write");
          }}
        >
          {t("board:complain.listPage.writeBtn")}
        </WriteButton>
      )}
    </ComplainListPageWrapper>
  );
};
export default ComplainListPage;

const ComplainListPageWrapper = styled.div`
  padding: 16px max(16px, env(safe-area-inset-right, 16px))
    calc(100px + env(safe-area-inset-bottom, 0px))
    max(16px, env(safe-area-inset-left, 16px));
  display: flex;
  flex-direction: column;
  gap: 24px;
  box-sizing: border-box;
  overflow-y: auto;
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.split};
  margin: 0 auto;
  flex: 1;
  align-items: center;

  @media ${TABLET_MEDIA} {
    padding: 20px ${PAGE_GUTTER.tablet} 112px;
  }

  @media ${PC_MEDIA} {
    padding: 20px ${PAGE_GUTTER.desktop} 96px;
  }

  .description {
    font-size: 14px;
  }
`;

const GuideIntroWrapper = styled.div`
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.split};
`;

const AIChatBanner = styled.div`
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.split};
  background: linear-gradient(135deg, #eef5ff 0%, #f9fbff 100%);
  border-radius: 16px;
  padding: 18px 20px;
  box-sizing: border-box;
  cursor: pointer;
  border: 1px solid rgba(0, 122, 255, 0.1);
  box-shadow: 0 4px 12px rgba(0, 122, 255, 0.05);
  transition:
    transform 0.2s,
    box-shadow 0.2s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 6px 16px rgba(0, 122, 255, 0.1);
  }

  .banner-content {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .banner-text {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .banner-title {
    font-size: 15px;
    font-weight: 700;
    color: #1c408c;
  }

  .banner-desc {
    font-size: 12px;
    color: #5570a6;
    word-break: keep-all;
  }

  .banner-character {
    position: relative;
    width: 54px;
    height: 54px;
    flex-shrink: 0;

    img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .bubble {
      position: absolute;
      top: -4px;
      right: -4px;
      background: white;
      width: 24px;
      height: 24px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
      border: 1px solid rgba(0, 122, 255, 0.2);
    }
  }
`;

const MainContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  flex: 1;
  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.split};
  box-sizing: border-box;

  @media ${TABLET_MEDIA} {
    gap: 20px;
  }

  @media ${PC_MEDIA} {
    flex-direction: row;
    align-items: flex-start;
  }
`;

const LeftSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  @media (min-width: 1024px) {
    flex: 1;
    min-width: 300px;
  }
`;

const RightSection = styled.div`
  width: 100%;
  @media (min-width: 1024px) {
    flex: 2;
  }
`;

const Wrapper1 = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 8px;
  width: 100%;
  cursor: pointer;
`;

const Wrapper2 = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
`;

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const ActiveTagsContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 2px 0;
`;

const TagChip = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 14px;
  background-color: #f2f4f6;
  color: #333d4b;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
`;

const TagCloseButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: none;
  padding: 0;
  color: #8b95a1;
  cursor: pointer;

  &:hover {
    color: #191f28;
  }
`;

const ResetAllButton = styled.button`
  border: none;
  background: none;
  padding: 4px 8px;
  color: #8b95a1;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  text-decoration: underline;

  &:hover {
    color: #4e5968;
  }
`;

const WriteButton = styled.button`
  position: fixed;
  bottom: calc(96px + var(--safe-area-bottom, 0px));
  right: 20px;
  background-color: #007bff;
  color: #f4f4f4;
  border-radius: 24px;
  padding: 12px 16px;
  font-weight: bold;
  border: none;
  cursor: pointer;
  box-shadow: 0px 4px 12px rgba(0, 0, 0, 0.2);
  z-index: 1001;

  @media ${PC_MEDIA} {
    bottom: ${FAB_BOTTOM_DESKTOP};
    right: ${getDesktopFabRight(CONTAINER_MAX_WIDTH.split)};
  }
`;

const EmptyMessage = styled.div`
  padding: 36px 16px;
  text-align: center;
  color: #8b95a1;
  font-size: 14px;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
`;

const EmptySubAction = styled.button`
  border: none;
  background: none;
  color: #3182f6;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-decoration: underline;

  &:hover {
    color: #1b64da;
  }
`;

const ErrorContainer = styled.div`
  padding: 36px 16px;
  text-align: center;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  border-radius: 16px;
  background-color: #f9fafb;
  border: 1px dashed #e5e8eb;
`;

const ErrorIconWrapper = styled.div`
  color: #f04452;
  margin-bottom: 2px;
`;

const ErrorTitle = styled.h4`
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #191f28;
`;

const ErrorDescription = styled.p`
  margin: 0;
  font-size: 13px;
  color: #8b95a1;
`;

const RetryButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: 10px;
  border: none;
  background-color: #3182f6;
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  margin-top: 8px;
  transition: all 0.15s ease-in-out;

  &:hover {
    background-color: #1b64da;
  }

  &:active {
    transform: scale(0.97);
  }
`;
