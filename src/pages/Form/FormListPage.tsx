import styled from "styled-components";
import { useTranslation } from "react-i18next";
import SearchInput from "../../components/complain/SearchInput.tsx";
import TitleContentArea from "../../components/common/TitleContentArea.tsx";
import { useNavigate } from "react-router-dom";
// 1. useMemo 임포트 추가
import { useMemo, useState } from "react";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import FormCard from "../../components/form/FormCard.tsx";
import { useSurveys } from "@/queries/surveys";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import { useUserRole } from "@/hooks/useUserRole";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";
import ResponsiveGrid from "@/components/layout/ResponsiveGrid";

const FormListPage = () => {
  const { t } = useTranslation("board");
  const navigate = useNavigate();
  const { isAdmin } = useUserRole();

  const {
    data: forms = [],
    isLoading: isListLoading,
    isError: isListError,
    refetch: refetchForms,
  } = useSurveys();

  const [searchTerm, setSearchTerm] = useState<string>("");

  // 2. 요청하신 대로 필터 이름 변경
  const filter = [
    t("form.sortOptions.latest"),
    t("form.sortOptions.startDate"),
    t("form.sortOptions.deadline"),
  ];
  const [selectedFilterIndex, setSelectedFilterIndex] = useState(0);

  // 3. 검색 및 정렬 로직 추가
  const filteredAndSortedForms = useMemo(() => {
    // 3-1. 검색어로 필터링
    const filtered = forms.filter((form) =>
      form.title.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    // 3-2. 선택된 인덱스로 정렬
    switch (selectedFilterIndex) {
      case 0: // 등록순 (최신순으로 정렬)
        return filtered.sort(
          (a, b) =>
            new Date(b.createdDate).getTime() -
            new Date(a.createdDate).getTime(),
        );
      case 1: // 설문시작순 (시작일이 빠른 순)
        return filtered.sort(
          (a, b) =>
            new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
        );
      case 2: // 설문마감순 (마감일이 빠른 순)
        return filtered.sort(
          (a, b) =>
            new Date(a.endDate).getTime() - new Date(b.endDate).getTime(),
        );
      default:
        return filtered;
    }
  }, [forms, selectedFilterIndex, searchTerm]);

  useSetHeader({ title: t("form.title") });

  return (
    <PageWrapper>
      <MainContent>
        <TitleContentArea title={""}>
          <Wrapper2>
            <SearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("form.searchPlaceholder")}
            />
            <SelectableChipGroup
              Groups={filter}
              selectedIndex={selectedFilterIndex}
              onSelect={(idx) => {
                setSelectedFilterIndex(idx);
                const sortLabels = ["등록순", "설문시작순", "설문마감순"];
                mixpanelTrack.categoryFiltered("폼정렬", sortLabels[idx] ?? "등록순", "폼리스트");
              }}
              backgroundColor={"transparent"}
              color={"#0A84FF"}
              borderColor={"#007AFF"}
            />

            {/* 4. 렌더링 시 forms 대신 filteredAndSortedForms 사용 */}
            {isListLoading ? (
              <LoadingSpinner message={t("form.loadingList")} />
            ) : isListError ? (
              <EmptyMessage>
                설문 목록을 불러오지 못했어요.{" "}
                <RetryButton
                  type="button"
                  onClick={() => {
                    mixpanelTrack.featureClicked("폼 목록 재시도", "폼리스트");
                    void refetchForms();
                  }}
                >
                  다시 시도
                </RetryButton>
              </EmptyMessage>
            ) : filteredAndSortedForms.length > 0 ? (
              <ResponsiveGrid mobileCols={1} tabletCols={2} desktopCols={2} gap="14px">
                {filteredAndSortedForms.map((form, i) => (
                  <FormCard key={form.id || i} SurveySummary={form} />
                ))}
              </ResponsiveGrid>
            ) : (
              <EmptyMessage>
                {searchTerm ? t("form.emptySearch") : t("form.emptyList")}
              </EmptyMessage>
            )}
          </Wrapper2>
        </TitleContentArea>
      </MainContent>

      {isAdmin && (
        <WriteButton
          onClick={() => {
            mixpanelTrack.featureClicked("폼 등록 이동", "폼리스트");
            navigate("/admin/form/create");
          }}
        >
          {t("form.registerBtn")}
        </WriteButton>
      )}
    </PageWrapper>
  );
};
export default FormListPage;

const PageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 32px;
  box-sizing: border-box;
  overflow-y: auto;
  flex: 1;
  align-items: center;

  @media (min-width: 768px) {
    padding: 8px 0 80px;
  }

  .description {
    font-size: 14px;
  }
`;

// 🔽 추가된 스타일: 메인 콘텐츠 레이아웃 래퍼
const MainContent = styled.div`
  display: flex;
  flex-direction: column; // 모바일 기본: 세로 배치
  gap: 32px;
  flex: 1;
  width: 100%;

  /* PC 화면 (1024px 이상)에서 가로 배치로 변경 */
  @media (min-width: 1024px) {
    flex-direction: row;
    align-items: flex-start; /* 상단 정렬 */
    max-width: 1200px;
    //padding: 32px;
    box-sizing: border-box;
  }
`;

const Wrapper2 = styled.div`
  display: flex;
  flex-direction: column;
  gap: 15px;
  width: 100%;
`;

const WriteButton = styled.button`
  position: fixed;
  bottom: calc(40px + var(--safe-area-bottom, 0px));
  right: 20px;
  background-color: #007bff;
  color: #f4f4f4;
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

const EmptyMessage = styled.div`
  padding: 24px;
  text-align: center;
  color: #6b7280;
  font-size: 14px;
`;

const RetryButton = styled.button`
  margin-left: 8px;
  padding: 4px 10px;
  border: 1px solid #0a84ff;
  border-radius: 6px;
  background: transparent;
  color: #0a84ff;
  font-size: 13px;
  cursor: pointer;
`;
