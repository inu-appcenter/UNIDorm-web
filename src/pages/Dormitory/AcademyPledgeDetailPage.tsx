import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { Check } from "lucide-react";
import Box from "@/components/common/Box";
import CapsuleButton from "@/components/common/CapsuleButton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useAcademyPledgeDetail } from "@/queries/koreanAcademy";
import { colors, typography } from "@/styles/tokens";
import { formatKstDateTime } from "@/utils/koreanAcademyUtils";

export default function AcademyPledgeDetailPage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const { submissionId } = useParams<{ submissionId: string }>();
  const numericId = Number(submissionId);
  const isValidId = Number.isInteger(numericId) && numericId > 0;

  const { data, isLoading, isError, error, isFetching, refetch } =
    useAcademyPledgeDetail(isValidId ? numericId : undefined, isValidId);

  useSetHeader({ title: t("academyPledge.detail.headerTitle") });

  if (!isValidId) {
    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>{t("academyPledge.detail.notFoundTitle")}</StatusTitle>
          <StatusDesc>{t("academyPledge.detail.notFoundDesc")}</StatusDesc>
          <CapsuleButton
            variant="secondary"
            fullWidth
            onClick={() => navigate(PATHS.DORMITORY_PLEDGE_HISTORY)}
          >
            {t("academyPledge.detail.backToHistory")}
          </CapsuleButton>
        </StatusCard>
      </PageWrapper>
    );
  }

  if (isLoading) {
    return (
      <PageWrapper aria-busy="true">
        <StatusCard>
          <Skeleton variant="text" width="50%" height="24px" />
          <Skeleton variant="card" width="100%" height="260px" />
        </StatusCard>
      </PageWrapper>
    );
  }

  if (isError || !data) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    const isForbidden = status === 403;
    const isNotFound = status === 404;

    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>
            {isForbidden
              ? t("academyPledge.detail.forbiddenTitle")
              : isNotFound
                ? t("academyPledge.detail.notFoundTitle")
                : t("academyPledge.detail.loadErrorTitle")}
          </StatusTitle>
          <StatusDesc>
            {isForbidden
              ? t("academyPledge.detail.forbiddenDesc")
              : isNotFound
                ? t("academyPledge.detail.notFoundDesc")
                : t("academyPledge.detail.loadErrorDesc")}
          </StatusDesc>
          <ButtonStack>
            {!isForbidden && !isNotFound && (
              <CapsuleButton
                variant="brand"
                fullWidth
                loading={isFetching}
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                {t("academyPledge.entry.retry")}
              </CapsuleButton>
            )}
            <CapsuleButton
              variant="secondary"
              fullWidth
              onClick={() => navigate(PATHS.DORMITORY_PLEDGE_HISTORY)}
            >
              {t("academyPledge.detail.backToHistory")}
            </CapsuleButton>
          </ButtonStack>
        </StatusCard>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <DetailCard>
        <BadgeRow>
          <SubmittedBadge>
            {t("academyPledge.entry.statusSubmitted")}
          </SubmittedBadge>
          <SemesterText>{data.semesterLabel}</SemesterText>
        </BadgeRow>

        <Title>{data.pledgeTitle}</Title>

        <StudentBox>
          <InfoRow>
            <InfoLabel>{t("academyPledge.write.studentName")}</InfoLabel>
            <InfoValue>{data.student.name}</InfoValue>
          </InfoRow>
          <InfoRow>
            <InfoLabel>{t("academyPledge.write.personalNumber")}</InfoLabel>
            <InfoValue>{data.student.personalNumber}</InfoValue>
          </InfoRow>
          <InfoRow>
            <InfoLabel>{t("academyPledge.write.assignment")}</InfoLabel>
            <InfoValueWrap>
              <DormitoryBadge
                dormType={data.student.dormitoryType}
                variant="subtle"
                size="sm"
              />
              <span>{data.student.roomNumber}</span>
            </InfoValueWrap>
          </InfoRow>
        </StudentBox>

        <DocumentBox tabIndex={0} aria-label={t("academyPledge.write.documentAria")}>
          {data.contentSnapshot}
        </DocumentBox>

        <RecordFooter>
          <AgreedRow>
            <Check size={16} color={colors.status.positive} aria-hidden="true" />
            <span>{t("academyPledge.detail.agreedRecord")}</span>
          </AgreedRow>
          <SubmittedAtText>
            {t("academyPledge.done.submittedAt", {
              date: formatKstDateTime(data.submittedAt),
            })}
          </SubmittedAtText>
        </RecordFooter>
      </DetailCard>
    </PageWrapper>
  );
}

const PageWrapper = styled.div`
  width: 100%;
  max-width: 600px;
  margin: 0 auto;
  padding: 20px 16px calc(48px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
`;

const DetailCard = styled(Box)`
  padding: 22px 18px;
  gap: 14px;
  border: 1px solid ${colors.gray.gray100};
`;

const BadgeRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const SubmittedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(0, 191, 64, 0.1);
  color: ${colors.status.positive};
  font-size: 12px;
  font-weight: 600;
`;

const SemesterText = styled.span`
  ${typography.label2};
  color: ${colors.text.text2};
`;

const Title = styled.h1`
  margin: 0;
  ${typography.heading2};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const StudentBox = styled.div`
  padding: 14px 16px;
  border-radius: 14px;
  background: ${colors.bg.bg2};
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const InfoRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
`;

const InfoLabel = styled.span`
  ${typography.label2};
  color: ${colors.text.text2};
  flex-shrink: 0;
`;

const InfoValue = styled.span`
  ${typography.body2Normal};
  font-weight: 600;
  color: ${colors.text.text1};
`;

const InfoValueWrap = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  ${typography.body2Normal};
  font-weight: 600;
  color: ${colors.text.text1};
`;

const DocumentBox = styled.div`
  padding: 16px;
  border-radius: 14px;
  background: ${colors.bg.bg2};
  border: 1px solid ${colors.gray.gray100};
  ${typography.body2Normal};
  line-height: 1.65;
  color: ${colors.text.text1};
  white-space: pre-wrap;
  word-break: keep-all;
`;

const RecordFooter = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid ${colors.gray.gray100};
`;

const AgreedRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  ${typography.body2Normal};
  font-weight: 600;
  color: ${colors.text.text1};
`;

const SubmittedAtText = styled.p`
  margin: 0;
  ${typography.label2};
  color: ${colors.text.text2};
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

const ButtonStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;
