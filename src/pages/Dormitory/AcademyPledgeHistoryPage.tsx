import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import Box from "@/components/common/Box";
import CapsuleButton from "@/components/common/CapsuleButton";
import EmptyState from "@/components/common/EmptyState";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useAcademyPledgeHistory } from "@/queries/koreanAcademy";
import { colors, typography } from "@/styles/tokens";
import { formatKstDateTime } from "@/utils/koreanAcademyUtils";

export default function AcademyPledgeHistoryPage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const { data: items, isLoading, isError, isFetching, refetch } =
    useAcademyPledgeHistory(true);

  useSetHeader({ title: t("academyPledge.history.headerTitle") });

  if (isLoading) {
    return (
      <PageWrapper aria-busy="true">
        <StatusCard>
          <Skeleton variant="text" width="45%" height="20px" />
          <Skeleton variant="card" width="100%" height="96px" />
          <Skeleton variant="card" width="100%" height="96px" />
        </StatusCard>
      </PageWrapper>
    );
  }

  // KA-15: 통신 실패와 0건/미제출을 엄격히 구분
  if (isError || !items) {
    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>{t("academyPledge.history.loadErrorTitle")}</StatusTitle>
          <StatusDesc>{t("academyPledge.history.loadErrorDesc")}</StatusDesc>
          <CapsuleButton
            variant="brand"
            fullWidth
            loading={isFetching}
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t("academyPledge.entry.retry")}
          </CapsuleButton>
        </StatusCard>
      </PageWrapper>
    );
  }

  if (items.length === 0) {
    return (
      <PageWrapper>
        <StatusCard>
          <EmptyState>{t("academyPledge.history.empty")}</EmptyState>
        </StatusCard>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <ListContainer>
        {items.map((item) => {
          const isSubmitted = item.status === "SUBMITTED";
          return (
            <HistoryItemCard key={`${item.pledgeId}-${item.submissionId ?? "none"}`}>
              <ItemTop>
                <ItemSemester>{item.semesterLabel}</ItemSemester>
                <StatusBadge $submitted={isSubmitted}>
                  {isSubmitted
                    ? t("academyPledge.entry.statusSubmitted")
                    : t("academyPledge.entry.statusNotSubmitted")}
                </StatusBadge>
              </ItemTop>

              <ItemTitle>{item.pledgeTitle}</ItemTitle>

              <ItemFooter>
                <DateText>
                  {t("academyPledge.history.submittedAtLabel")}{" "}
                  {isSubmitted ? formatKstDateTime(item.submittedAt) : "—"}
                </DateText>

                {isSubmitted && item.submissionId ? (
                  <RowActionButton
                    type="button"
                    onClick={() =>
                      navigate(PATHS.DORMITORY_PLEDGE_DETAIL(item.submissionId!))
                    }
                  >
                    {t("academyPledge.history.viewDetailBtn")}
                  </RowActionButton>
                ) : item.canWrite ? (
                  <RowActionButton
                    type="button"
                    $primary
                    onClick={() => navigate(PATHS.DORMITORY_PLEDGE_WRITE)}
                  >
                    {t("academyPledge.entry.writeNow")}
                  </RowActionButton>
                ) : null}
              </ItemFooter>
            </HistoryItemCard>
          );
        })}
      </ListContainer>
    </PageWrapper>
  );
}

const PageWrapper = styled.div`
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  padding: 20px 16px calc(48px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
`;

const ListContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const HistoryItemCard = styled(Box)`
  padding: 18px;
  gap: 10px;
  border: 1px solid ${colors.gray.gray100};
`;

const ItemTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const ItemSemester = styled.span`
  ${typography.label2};
  color: ${colors.text.text2};
`;

const StatusBadge = styled.span<{ $submitted: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: ${({ $submitted }) =>
    $submitted ? "rgba(0, 191, 64, 0.1)" : "#fff7e6"};
  color: ${({ $submitted }) =>
    $submitted ? colors.status.positive : "#d48806"};
`;

const ItemTitle = styled.h2`
  margin: 0;
  ${typography.body1Normal};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const ItemFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
  border-top: 1px solid ${colors.gray.gray100};
`;

const DateText = styled.span`
  ${typography.caption1};
  color: ${colors.text.text2};
  font-variant-numeric: tabular-nums;
`;

const RowActionButton = styled.button<{ $primary?: boolean }>`
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 10px;
  border: none;
  background: ${({ $primary }) =>
    $primary ? colors.main.main1 : colors.blue.blue100};
  color: ${({ $primary }) => ($primary ? "#ffffff" : colors.main.main2)};
  ${typography.label1Normal};
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
`;

const StatusCard = styled(Box)`
  padding: 24px 20px;
  gap: 14px;
  border: 1px solid ${colors.gray.gray100};
`;

const StatusTitle = styled.h2`
  margin: 0;
  ${typography.heading2};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const StatusDesc = styled.p`
  margin: 0;
  ${typography.body2Normal};
  color: ${colors.text.text2};
  word-break: keep-all;
`;
