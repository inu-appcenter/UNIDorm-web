import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import styled, { keyframes } from "styled-components";
import { ChevronRight, Clock, RotateCw } from "lucide-react";
import Box from "@/components/common/Box";
import CapsuleButton from "@/components/common/CapsuleButton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useAcademyDormitoryCard } from "@/queries/koreanAcademy";
import { typography } from "@/styles/unidormTypography";
import {
  evaluateAcademyCardValidity,
  formatKstDateTime,
} from "@/utils/koreanAcademyUtils";

export default function AcademyDormitoryCardView() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();

  const {
    data,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useAcademyDormitoryCard(true);

  const [refreshError, setRefreshError] = useState<string | null>(null);

  useSetHeader({ title: t("academyCard.headerTitle") });

  const handleManualRefresh = async () => {
    if (isFetching) return;
    setRefreshError(null);
    const result = await refetch();
    if (result.isError || !result.data) {
      // KA-08: 조회 실패 시 이전 표시 정보와 최근 조회 시각을 바꾸지 않고 재시도만 안내
      setRefreshError(t("academyCard.refreshError"));
    }
  };

  if (isLoading && !data) {
    return (
      <PageWrapper aria-busy="true">
        <SkeletonCard>
          <Skeleton variant="tag" width="84px" height="24px" />
          <Skeleton variant="text" width="55%" height="28px" />
          <Skeleton variant="text" width="75%" height="18px" />
          <Skeleton variant="card" width="100%" height="120px" />
        </SkeletonCard>
      </PageWrapper>
    );
  }

  // 초기 조회 실패 시 이용 종료나 정상으로 임의 판정하지 않음 (KA-07, KA-09)
  if ((isError || !data) && !data) {
    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>{t("academyCard.loadErrorTitle")}</StatusTitle>
          <StatusDesc>{t("academyCard.loadErrorDesc")}</StatusDesc>
          <CapsuleButton
            variant="brand"
            fullWidth
            loading={isFetching}
            disabled={isFetching}
            onClick={() => void handleManualRefresh()}
          >
            {t("academyCard.retryBtn")}
          </CapsuleButton>
        </StatusCard>
      </PageWrapper>
    );
  }

  const validity = evaluateAcademyCardValidity(data);

  // KA-09: 퇴사 또는 KST 기준 입사 종료일 익일 00:00 이후 이용 종료 안내
  if (!validity.isValid) {
    const reasonText =
      validity.terminationReason === "WITHDRAWN"
        ? t("academyCard.expired.reasonWithdrawn")
        : t("academyCard.expired.reasonPeriod");

    return (
      <PageWrapper>
        <StatusCard>
          <ExpiredBadge>{t("academyCard.expired.badge")}</ExpiredBadge>
          <StatusTitle>{t("academyCard.expired.title")}</StatusTitle>
          <StatusDesc>{t("academyCard.expired.desc")}</StatusDesc>

          <SummaryBox>
            <SummaryRow>
              <SummaryLabel>{t("academyCard.fields.name")}</SummaryLabel>
              <SummaryValue>{data.name}</SummaryValue>
            </SummaryRow>
            <SummaryRow>
              <SummaryLabel>{t("academyCard.fields.status")}</SummaryLabel>
              <SummaryValue>{reasonText}</SummaryValue>
            </SummaryRow>
            <SummaryRow>
              <SummaryLabel>{t("academyCard.fields.dormitory")}</SummaryLabel>
              <SummaryValue>
                <DormitoryBadge
                  dormType={data.dormitoryType}
                  variant="subtle"
                  size="sm"
                />
              </SummaryValue>
            </SummaryRow>
            <SummaryRow>
              <SummaryLabel>{t("academyCard.fields.room")}</SummaryLabel>
              <SummaryValue>{data.roomNumber}</SummaryValue>
            </SummaryRow>
            <SummaryRow>
              <SummaryLabel>{t("academyCard.fields.endDate")}</SummaryLabel>
              <SummaryValue>{data.checkOutDate}</SummaryValue>
            </SummaryRow>
          </SummaryBox>

          <RefreshArea>
            {refreshError && (
              <InlineError role="alert">{refreshError}</InlineError>
            )}
            <ButtonStack>
              <CapsuleButton
                variant="brand"
                fullWidth
                onClick={() => navigate(PATHS.HOME)}
              >
                {t("academyCard.expired.goHome")}
              </CapsuleButton>
              <CapsuleButton
                variant="secondary"
                fullWidth
                loading={isFetching}
                disabled={isFetching}
                onClick={() => void handleManualRefresh()}
              >
                {t("academyCard.refreshBtn")}
              </CapsuleButton>
            </ButtonStack>
          </RefreshArea>
        </StatusCard>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <CardContainer>
        <CardHeader>
          <div>
            <HeaderSub>{t("academyCard.universitySub")}</HeaderSub>
            <HeaderTitle>{t("academyCard.cardTitle")}</HeaderTitle>
          </div>
          <ActiveBadge>{t("academyCard.activeBadge")}</ActiveBadge>
        </CardHeader>

        <IdentitySection>
          <StudentName>{data.name}</StudentName>
          <MetaLine>
            {t("academyCard.fields.personalNumber")} · {data.personalNumber}
          </MetaLine>
          {data.department ? (
            <MetaLine>
              {t("academyCard.fields.department")} · {data.department}
            </MetaLine>
          ) : null}
        </IdentitySection>

        <DetailBox>
          <DetailRow>
            <DetailLabel>{t("academyCard.fields.dormitory")}</DetailLabel>
            <DetailValue>
              <DormitoryBadge
                dormType={data.dormitoryType}
                variant="subtle"
                size="sm"
              />
            </DetailValue>
          </DetailRow>
          <DetailRow>
            <DetailLabel>{t("academyCard.fields.room")}</DetailLabel>
            <DetailValue>{data.roomNumber}</DetailValue>
          </DetailRow>
          <DetailRow>
            <DetailLabel>{t("academyCard.fields.period")}</DetailLabel>
            <DetailValue>
              {data.checkInDate} ~ {data.checkOutDate}
            </DetailValue>
          </DetailRow>
        </DetailBox>

        <FooterStamp>
          <Clock size={14} aria-hidden="true" />
          <span>
            {t("academyCard.lastFetchedAt", {
              time: formatKstDateTime(data.serverFetchedAt),
            })}
          </span>
        </FooterStamp>
      </CardContainer>

      {refreshError && <InlineError role="alert">{refreshError}</InlineError>}

      <ActionRow>
        <CapsuleButton
          variant="secondary"
          fullWidth
          disabled={isFetching}
          onClick={() => void handleManualRefresh()}
          leftIcon={
            <RefreshIcon $spinning={isFetching} aria-hidden="true">
              <RotateCw size={16} />
            </RefreshIcon>
          }
        >
          {isFetching
            ? t("academyCard.refreshingBtn")
            : t("academyCard.refreshBtn")}
        </CapsuleButton>
      </ActionRow>

      <PledgeLinkButton
        type="button"
        onClick={() => navigate(PATHS.DORMITORY_PLEDGE_HISTORY)}
      >
        <span>{t("academyCard.goPledgeHistory")}</span>
        <ChevronRight size={18} aria-hidden="true" />
      </PledgeLinkButton>
    </PageWrapper>
  );
}

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const RefreshIcon = styled.span<{ $spinning: boolean }>`
  display: inline-flex;
  animation: ${({ $spinning }) => ($spinning ? spin : "none")} 0.9s linear
    infinite;
`;

const PageWrapper = styled.div`
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  padding: 20px 16px calc(40px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
`;

const SkeletonCard = styled(Box)`
  padding: 24px;
  gap: 14px;
  border: 1px solid #e5e8eb;
`;

const CardContainer = styled.section`
  background: var(--bg-base, #ffffff);
  border-radius: var(--radius-2xl, 24px);
  border: 1px solid #e5e8eb;
  box-shadow: var(--elevation-1-shadow, 0 4px 16px rgba(0, 0, 0, 0.05));
  overflow: hidden;
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 22px 22px 16px;
  border-bottom: 1px solid #f1f3f5;
`;

const HeaderSub = styled.p`
  margin: 0 0 2px;
  ${typography.caption1};
  color: var(--text-tertiary, #8b95a1);
`;

const HeaderTitle = styled.h1`
  margin: 0;
  ${typography.heading2};
  color: var(--text-primary, #191f28);
`;

const ActiveBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 999px;
  background: #e6f4ff;
  color: #0958d9;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
`;

const IdentitySection = styled.div`
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const StudentName = styled.h2`
  margin: 0 0 4px;
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary, #191f28);
`;

const MetaLine = styled.p`
  margin: 0;
  ${typography.body2};
  color: var(--text-secondary, #333d4b);
  word-break: keep-all;
`;

const DetailBox = styled.div`
  margin: 0 20px 18px;
  padding: 16px;
  border-radius: 16px;
  background: var(--bg-subtle, #f8f9fb);
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const DetailRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
`;

const DetailLabel = styled.span`
  ${typography.label2};
  color: var(--text-tertiary, #8b95a1);
  flex-shrink: 0;
`;

const DetailValue = styled.span`
  ${typography.body2};
  font-weight: 600;
  color: var(--text-primary, #191f28);
  text-align: right;
  min-width: 0;
`;

const FooterStamp = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px 20px;
  background: var(--bg-muted, #f1f3f5);
  color: var(--text-secondary, #333d4b);
  ${typography.caption1};
  font-variant-numeric: tabular-nums;
`;

const ActionRow = styled.div`
  width: 100%;
`;

const PledgeLinkButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 52px;
  padding: 14px 18px;
  border-radius: 16px;
  border: 1px solid #e5e8eb;
  background: #ffffff;
  color: var(--text-primary, #191f28);
  ${typography.body2};
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.985);
  }
`;

const StatusCard = styled(Box)`
  padding: 24px 20px;
  gap: 14px;
  border: 1px solid #e5e8eb;
`;

const ExpiredBadge = styled.span`
  display: inline-flex;
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: 999px;
  background: #fff7e6;
  color: #d48806;
  font-size: 12px;
  font-weight: 700;
`;

const StatusTitle = styled.h2`
  margin: 0;
  ${typography.heading2};
  color: var(--text-primary, #191f28);
  word-break: keep-all;
`;

const StatusDesc = styled.p`
  margin: 0;
  ${typography.body2};
  color: var(--text-secondary, #333d4b);
  word-break: keep-all;
`;

const SummaryBox = styled.div`
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--bg-subtle, #f8f9fb);
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SummaryRow = styled(DetailRow)``;
const SummaryLabel = styled(DetailLabel)``;
const SummaryValue = styled(DetailValue)``;

const RefreshArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
`;

const ButtonStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const InlineError = styled.div`
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff2f0;
  border: 1px solid #ffccc7;
  color: #cf1322;
  ${typography.label2};
  word-break: keep-all;
`;
