import { useEffect, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import CapsuleButton from "@/components/common/CapsuleButton";
import PortalConfirmModal from "@/components/portal/PortalConfirmModal";
import { resolveDormitoryPledgeDocument } from "@/constants/dormitoryPledgeDocument";
import { typography } from "@/styles/unidormTypography";
import { normalizeSemesterCode } from "@/utils/semesterGuard";
import { DormitoryPledgeItem, isPledgeConsented } from "@/utils/ssvParser";

export interface DormitoryPledgePanelProps {
  pledge: DormitoryPledgeItem | null;
  year?: string;
  term?: string;
  isLoadingPledge: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  submitSuccessMessage: string | null;
  onRefreshPledge: () => void;
  onSubmitPledge: () => Promise<void>;
  onSubmitClick?: () => void;
  onConfirmCancel?: () => void;
  formatConsentDate: (raw?: string) => string;
}

export default function DormitoryPledgePanel({
  pledge,
  year,
  term,
  isLoadingPledge,
  isSubmitting,
  submitError,
  submitSuccessMessage,
  onRefreshPledge,
  onSubmitPledge,
  onSubmitClick,
  onConfirmCancel,
  formatConsentDate,
}: DormitoryPledgePanelProps) {
  const { t, i18n } = useTranslation("dormitory");
  const [agreed, setAgreed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const effectiveYear = (pledge?.rawFields?.yy || year || "").trim();
  const effectiveTerm = (pledge?.rawFields?.tmGbn || term || "").trim();
  const normalizedTerm = normalizeSemesterCode(effectiveTerm);
  const termLabel =
    effectiveYear && effectiveTerm
      ? `${t("card.yearSuffix", { year: effectiveYear })} ${t(
          `card.semesters.${normalizedTerm || effectiveTerm}`,
          { defaultValue: effectiveTerm },
        )}`
      : "";

  const isConsented = Boolean(pledge && isPledgeConsented(pledge.consentStatus));
  const resolvedDocument = pledge
    ? resolveDormitoryPledgeDocument(
        pledge.documentContent,
        i18n.resolvedLanguage || i18n.language,
      )
    : null;

  useEffect(() => {
    setAgreed(false);
  }, [pledge?.consentStatus, pledge?.documentContent, isConsented]);

  if (!pledge) {
    return (
      <EmptyCard>
        {termLabel ? <TermBadge>{termLabel}</TermBadge> : null}
        <EmptyTitle>{t("pledge.emptyTitle")}</EmptyTitle>
        <EmptyDesc>{t("pledge.emptyDesc")}</EmptyDesc>
        <CapsuleButton
          variant="brand"
          disabled={isLoadingPledge}
          loading={isLoadingPledge}
          onClick={onRefreshPledge}
        >
          {isLoadingPledge ? t("pledge.loadingBtn") : t("pledge.loadBtn")}
        </CapsuleButton>
      </EmptyCard>
    );
  }

  return (
    <Wrapper>
      <PledgeCard>
        <HeaderRow>
          <HeaderLeft>
            <SectionTitle>{t("pledge.sectionTitle")}</SectionTitle>
            {termLabel ? <TermBadge>{termLabel}</TermBadge> : null}
            <StatusBadge $consented={isConsented}>
              {isConsented ? t("pledge.consented") : t("pledge.notSubmitted")}
            </StatusBadge>
          </HeaderLeft>
          {pledge.consentDate ? (
            <DateCaption>
              {t("pledge.consentDate", {
                date: formatConsentDate(pledge.consentDate),
              })}
            </DateCaption>
          ) : null}
        </HeaderRow>

        {pledge.studentInfo ? (
          <MetaRow>
            <MetaLabel>{t("pledge.studentInfoLabel")}</MetaLabel>
            <MetaValue>{pledge.studentInfo}</MetaValue>
          </MetaRow>
        ) : null}

        {resolvedDocument?.content ? (
          <DocumentBox tabIndex={0} aria-label={t("pledge.documentAriaLabel")}>
            {resolvedDocument.content}
          </DocumentBox>
        ) : (
          <MissingDocNotice>{t("pledge.missingDoc")}</MissingDocNotice>
        )}

        {submitSuccessMessage ? (
          <SuccessBanner role="status">{submitSuccessMessage}</SuccessBanner>
        ) : null}

        {!isConsented ? (
          <SubmitSection>
            <ConsentLabel $disabled={isSubmitting}>
              <ConsentCheckbox
                type="checkbox"
                checked={agreed}
                disabled={isSubmitting}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <ConsentText>{t("pledge.agreeCheckbox")}</ConsentText>
            </ConsentLabel>

            {submitError ? (
              <ErrorBanner role="alert">{submitError}</ErrorBanner>
            ) : null}

            <CapsuleButton
              variant="brand"
              fullWidth
              disabled={!agreed || isSubmitting}
              loading={isSubmitting}
              onClick={() => {
                onSubmitClick?.();
                setConfirmOpen(true);
              }}
            >
              {isSubmitting ? t("pledge.submittingBtn") : t("pledge.submitBtn")}
            </CapsuleButton>
          </SubmitSection>
        ) : null}
      </PledgeCard>

      <PortalConfirmModal
        isOpen={confirmOpen}
        onClose={() => {
          if (!isSubmitting) {
            setConfirmOpen(false);
            onConfirmCancel?.();
          }
        }}
        closeOnOverlayClick={!isSubmitting}
        title={t("pledge.confirmTitle")}
        description={t("pledge.confirmDesc")}
        secondaryButton={{
          text: t("pledge.cancel"),
          onClick: () => {
            setConfirmOpen(false);
            onConfirmCancel?.();
          },
          disabled: isSubmitting,
        }}
        primaryButton={{
          text: t("pledge.submit"),
          variant: "brand",
          loading: isSubmitting,
          disabled: isSubmitting,
          onClick: async () => {
            setConfirmOpen(false);
            await onSubmitPledge();
          },
        }}
      />
    </Wrapper>
  );
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
`;

const EmptyCard = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 36px 20px;
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  width: 100%;
  box-sizing: border-box;
`;

const EmptyTitle = styled.div`
  ${typography.title2}
  color: var(--text-primary);
  word-break: keep-all;
`;

const EmptyDesc = styled.p`
  margin: 0 0 6px;
  ${typography.caption1}
  color: var(--text-tertiary);
  line-height: 1.5;
  word-break: keep-all;
`;

const PledgeCard = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 16px;
  background-color: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  width: 100%;
  box-sizing: border-box;
`;

const HeaderRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

const SectionTitle = styled.h3`
  margin: 0;
  ${typography.title2}
  color: var(--text-primary);
`;

const StatusBadge = styled.span<{ $consented: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background-color: ${({ $consented }) =>
    $consented ? "rgba(0, 191, 64, 0.12)" : "rgba(255, 146, 0, 0.14)"};
  color: ${({ $consented }) => ($consented ? "#008f30" : "#b86200")};
`;

const TermBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background-color: var(--bg-subtle);
  color: var(--text-secondary);
  white-space: nowrap;
`;

const DateCaption = styled.span`
  ${typography.caption1}
  color: var(--text-tertiary);
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background-color: var(--bg-subtle);
  border-radius: var(--radius-sm);
`;

const MetaLabel = styled.span`
  ${typography.caption1}
  color: var(--text-tertiary);
  flex-shrink: 0;
`;

const MetaValue = styled.span`
  ${typography.label1}
  color: var(--text-primary);
  text-align: right;
  word-break: keep-all;
`;

const DocumentBox = styled.div`
  padding: 14px;
  background-color: var(--bg-subtle);
  border-radius: var(--radius-sm);
  ${typography.caption1}
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: keep-all;
  max-height: 360px;
  overflow-y: auto;
  width: 100%;
  box-sizing: border-box;

  &:focus-visible {
    outline: 2px solid var(--interactive-primary);
    outline-offset: 2px;
  }
`;

const MissingDocNotice = styled.div`
  padding: 14px;
  background-color: var(--bg-subtle);
  border-radius: var(--radius-sm);
  ${typography.caption1}
  color: var(--text-tertiary);
  word-break: keep-all;
`;

const SubmitSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
  border-top: 1px solid var(--border-default);
`;

const ConsentLabel = styled.label<{ $disabled: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 6px 4px;
  cursor: ${({ $disabled }) => ($disabled ? "not-allowed" : "pointer")};
  user-select: none;
`;

const ConsentCheckbox = styled.input`
  width: 20px;
  height: 20px;
  accent-color: var(--interactive-primary);
  cursor: inherit;
  flex-shrink: 0;

  &:focus-visible {
    outline: 2px solid var(--interactive-primary);
    outline-offset: 2px;
  }
`;

const ConsentText = styled.span`
  ${typography.label1}
  color: var(--text-primary);
  line-height: 1.45;
  word-break: keep-all;
`;

const ErrorBanner = styled.div`
  padding: 11px 12px;
  border-radius: var(--radius-sm);
  background-color: rgba(240, 68, 82, 0.08);
  color: #d92d3a;
  ${typography.caption1}
  line-height: 1.5;
  word-break: keep-all;
`;

const SuccessBanner = styled.div`
  padding: 11px 12px;
  border-radius: var(--radius-sm);
  background-color: rgba(0, 191, 64, 0.1);
  color: #008f30;
  ${typography.caption1}
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
`;
