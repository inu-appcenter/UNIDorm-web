import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { CheckCircle2 } from "lucide-react";
import { submitAcademyPledge } from "@/apis/koreanAcademy";
import Box from "@/components/common/Box";
import CapsuleButton from "@/components/common/CapsuleButton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useAcademyCurrentPledge } from "@/queries/koreanAcademy";
import type { AcademyPledgeSubmitResponse } from "@/types/koreanAcademy";
import { colors, typography } from "@/styles/tokens";
import { formatKstDateTime } from "@/utils/koreanAcademyUtils";

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pledge-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function AcademyPledgeWritePage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();

  const { data, isLoading, isError, isFetching, refetch } =
    useAcademyCurrentPledge(true);

  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUncertain, setIsUncertain] = useState(false);
  const [completedResult, setCompletedResult] =
    useState<AcademyPledgeSubmitResponse | null>(null);

  useSetHeader({ title: t("academyPledge.write.headerTitle") });

  const handleSubmit = async () => {
    if (!data?.pledgeId || !data.content || !agreed || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    setIsUncertain(false);

    try {
      const response = await submitAcademyPledge(
        data.pledgeId,
        true,
        createIdempotencyKey(),
      );
      setCompletedResult(response.data);
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const status = error.response.status;
        const payload = error.response.data as {
          code?: string;
          message?: string;
        };
        if (status === 409 || payload?.code === "ALREADY_SUBMITTED") {
          await refetch();
          setSubmitError(t("academyPledge.write.errors.alreadySubmitted"));
        } else if (payload?.code === "OUT_OF_PLEDGE_PERIOD") {
          await refetch();
          setSubmitError(t("academyPledge.write.errors.outOfPeriod"));
        } else {
          setSubmitError(
            payload?.message || t("academyPledge.write.errors.submitFailed"),
          );
        }
      } else {
        // KA-13, KA-17: 응답 중단/불명확 시 먼저 저장 여부를 재조회해 중복 생성 차단
        const recheck = await refetch();
        if (
          recheck.data?.availability === "ALREADY_SUBMITTED" &&
          recheck.data.submission
        ) {
          setCompletedResult({
            submissionId: recheck.data.submission.submissionId,
            pledgeId: recheck.data.pledgeId ?? data.pledgeId,
            pledgeTitle: recheck.data.title,
            submittedAt: recheck.data.submission.submittedAt,
          });
        } else {
          setIsUncertain(true);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <PageWrapper aria-busy="true">
        <StatusCard>
          <Skeleton variant="text" width="55%" height="24px" />
          <Skeleton variant="text" width="80%" height="16px" />
          <Skeleton variant="card" width="100%" height="220px" />
        </StatusCard>
      </PageWrapper>
    );
  }

  if (isError || !data) {
    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>{t("academyPledge.write.loadErrorTitle")}</StatusTitle>
          <StatusDesc>{t("academyPledge.write.loadErrorDesc")}</StatusDesc>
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

  // KA-14: 저장 성공 확정 완료 화면
  if (completedResult) {
    return (
      <PageWrapper>
        <CompletedCard>
          <CheckCircle2 size={36} color={colors.main.main1} aria-hidden="true" />
          <CompletedTitle>{t("academyPledge.done.title")}</CompletedTitle>
          <CompletedMeta>{completedResult.pledgeTitle}</CompletedMeta>
          <CompletedDate>
            {t("academyPledge.done.submittedAt", {
              date: formatKstDateTime(completedResult.submittedAt),
            })}
          </CompletedDate>
          <CapsuleButton
            variant="brand"
            fullWidth
            onClick={() =>
              navigate(PATHS.DORMITORY_PLEDGE_HISTORY, { replace: true })
            }
          >
            {t("academyPledge.done.viewHistory")}
          </CapsuleButton>
        </CompletedCard>
      </PageWrapper>
    );
  }

  // KA-13, KA-17: 응답 불명확 상태 안내
  if (isUncertain) {
    return (
      <PageWrapper role="alert">
        <StatusCard>
          <StatusTitle>{t("academyPledge.uncertain.title")}</StatusTitle>
          <StatusDesc>{t("academyPledge.uncertain.desc")}</StatusDesc>
          <ButtonStack>
            <CapsuleButton
              variant="brand"
              fullWidth
              loading={isFetching}
              disabled={isFetching}
              onClick={async () => {
                const res = await refetch();
                if (res.data?.availability === "ALREADY_SUBMITTED") {
                  navigate(PATHS.DORMITORY_PLEDGE_HISTORY, { replace: true });
                }
              }}
            >
              {t("academyPledge.uncertain.checkStatus")}
            </CapsuleButton>
            <CapsuleButton
              variant="secondary"
              fullWidth
              onClick={() => setIsUncertain(false)}
            >
              {t("academyPledge.uncertain.backToForm")}
            </CapsuleButton>
          </ButtonStack>
        </StatusCard>
      </PageWrapper>
    );
  }

  // KA-17: 이미 제출 완료된 경우 읽기 전용 내역으로 연결
  if (data.availability === "ALREADY_SUBMITTED") {
    return (
      <PageWrapper>
        <StatusCard>
          <StatusTitle>{t("academyPledge.alreadySubmitted.title")}</StatusTitle>
          <StatusDesc>{t("academyPledge.alreadySubmitted.desc")}</StatusDesc>
          <CapsuleButton
            variant="brand"
            fullWidth
            onClick={() => {
              if (data.submission?.submissionId) {
                navigate(
                  PATHS.DORMITORY_PLEDGE_DETAIL(data.submission.submissionId),
                );
              } else {
                navigate(PATHS.DORMITORY_PLEDGE_HISTORY);
              }
            }}
          >
            {t("academyPledge.entry.viewHistory")}
          </CapsuleButton>
        </StatusCard>
      </PageWrapper>
    );
  }

  // KA-12, KA-17: 본문 미등록 / 대상 아님 / 기간 외 안내 (공식 본문 없이 제출 불가)
  if (data.availability !== "WRITABLE" || !data.content.trim() || !data.pledgeId) {
    const noticeTitleKey =
      data.availability === "OUT_OF_PERIOD"
        ? "academyPledge.unavailable.outOfPeriodTitle"
        : data.availability === "NOT_TARGET"
          ? "academyPledge.unavailable.notTargetTitle"
          : "academyPledge.unavailable.notRegisteredTitle";
    const noticeDescKey =
      data.availability === "OUT_OF_PERIOD"
        ? "academyPledge.unavailable.outOfPeriodDesc"
        : data.availability === "NOT_TARGET"
          ? "academyPledge.unavailable.notTargetDesc"
          : "academyPledge.unavailable.notRegisteredDesc";

    return (
      <PageWrapper>
        <StatusCard>
          <StatusTitle>{t(noticeTitleKey)}</StatusTitle>
          <StatusDesc>{t(noticeDescKey)}</StatusDesc>
          <CapsuleButton
            variant="secondary"
            fullWidth
            onClick={() => navigate(PATHS.DORMITORY_PLEDGE_HISTORY)}
          >
            {t("academyPledge.entry.viewHistory")}
          </CapsuleButton>
        </StatusCard>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <PledgeCard>
        <Title>{data.title}</Title>
        <PeriodText>
          {t("academyPledge.write.periodLabel", {
            start: data.startDate,
            end: data.endDate,
          })}
        </PeriodText>

        <StudentInfoBox>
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
        </StudentInfoBox>

        <DocumentBox tabIndex={0} aria-label={t("academyPledge.write.documentAria")}>
          {data.content}
        </DocumentBox>

        <ConsentLabel $disabled={isSubmitting}>
          <ConsentCheckbox
            type="checkbox"
            checked={agreed}
            disabled={isSubmitting}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <ConsentText>{t("academyPledge.write.agreeCheckbox")}</ConsentText>
        </ConsentLabel>

        {submitError && <ErrorBanner role="alert">{submitError}</ErrorBanner>}

        <CapsuleButton
          variant="brand"
          fullWidth
          disabled={!agreed || isSubmitting}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
        >
          {isSubmitting
            ? t("academyPledge.write.submittingBtn")
            : t("academyPledge.write.submitBtn")}
        </CapsuleButton>
      </PledgeCard>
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

const PledgeCard = styled(Box)`
  padding: 22px 18px;
  gap: 14px;
  border: 1px solid ${colors.gray.gray100};
`;

const Title = styled.h1`
  margin: 0;
  ${typography.heading2};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const PeriodText = styled.p`
  margin: 0;
  ${typography.label2};
  color: ${colors.text.text2};
`;

const StudentInfoBox = styled.div`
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
  min-width: 0;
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
  max-height: 300px;
  overflow-y: auto;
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

const ConsentLabel = styled.label<{ $disabled: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 6px 0;
  cursor: ${({ $disabled }) => ($disabled ? "not-allowed" : "pointer")};
  opacity: ${({ $disabled }) => ($disabled ? 0.6 : 1)};
`;

const ConsentCheckbox = styled.input`
  width: 20px;
  height: 20px;
  margin-top: 2px;
  accent-color: ${colors.main.main1};
  flex-shrink: 0;
`;

const ConsentText = styled.span`
  ${typography.body2Normal};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const ErrorBanner = styled.div`
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff2f0;
  border: 1px solid #ffccc7;
  color: ${colors.status.destructive};
  ${typography.label2};
  word-break: keep-all;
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

const CompletedCard = styled(Box)`
  align-items: center;
  text-align: center;
  padding: 32px 20px;
  gap: 12px;
  border: 1px solid ${colors.gray.gray100};
`;

const CompletedTitle = styled.h2`
  margin: 0;
  ${typography.heading1};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const CompletedMeta = styled.p`
  margin: 0;
  ${typography.body1Normal};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const CompletedDate = styled.p`
  margin: 0 0 8px;
  ${typography.label1Normal};
  color: ${colors.text.text2};
`;
