import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { ChevronRight } from "lucide-react";
import Box from "@/components/common/Box";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useAcademyCurrentPledge } from "@/queries/koreanAcademy";
import { colors, typography } from "@/styles/tokens";

export interface AcademyPledgeEntryCardProps {
  enabled?: boolean;
}

export default function AcademyPledgeEntryCard({
  enabled = true,
}: AcademyPledgeEntryCardProps) {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch, isFetching } =
    useAcademyCurrentPledge(enabled);

  if (!enabled) return null;

  if (isLoading) {
    return (
      <div aria-busy="true" style={{ width: "100%" }}>
        <EntryCard>
          <HeaderRow>
            <Skeleton variant="text" width="120px" height="18px" />
            <Skeleton variant="tag" width="56px" height="24px" />
          </HeaderRow>
          <Skeleton variant="text" width="70%" height="14px" />
        </EntryCard>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div role="alert" style={{ width: "100%" }}>
        <EntryCard>
          <TopRow>
            <TextCol>
              <CardTitle>{t("academyPledge.entry.title")}</CardTitle>
              <CardDesc>{t("academyPledge.entry.loadError")}</CardDesc>
            </TextCol>
            <ActionButton
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {isFetching
                ? t("academyPledge.entry.retrying")
                : t("academyPledge.entry.retry")}
            </ActionButton>
          </TopRow>
        </EntryCard>
      </div>
    );
  }

  const isSubmitted = data.availability === "ALREADY_SUBMITTED";
  const isWritable = data.availability === "WRITABLE";

  const statusText = isSubmitted
    ? t("academyPledge.entry.statusSubmitted")
    : isWritable
      ? t("academyPledge.entry.statusNotSubmitted")
      : data.availability === "OUT_OF_PERIOD"
        ? t("academyPledge.entry.statusOutOfPeriod")
        : data.availability === "NOT_TARGET"
          ? t("academyPledge.entry.statusNotTarget")
          : t("academyPledge.entry.statusNotRegistered");

  const buttonLabel = isSubmitted
    ? t("academyPledge.entry.viewHistory")
    : isWritable
      ? t("academyPledge.entry.writeNow")
      : t("academyPledge.entry.viewHistory");

  const handleAction = () => {
    if (isWritable) {
      navigate(PATHS.DORMITORY_PLEDGE_WRITE);
    } else {
      navigate(PATHS.DORMITORY_PLEDGE_HISTORY);
    }
  };

  return (
    <EntryCard>
      <TopRow>
        <TextCol>
          <TitleRow>
            <CardTitle>
              {data.title || t("academyPledge.entry.title")}
            </CardTitle>
            <StatusPill $submitted={isSubmitted} $writable={isWritable}>
              {statusText}
            </StatusPill>
          </TitleRow>
          <CardDesc>
            {data.semesterLabel
              ? `${data.semesterLabel}${data.startDate && data.endDate ? ` · ${data.startDate} ~ ${data.endDate}` : ""}`
              : t("academyPledge.entry.defaultDesc")}
          </CardDesc>
        </TextCol>
        <ActionButton type="button" onClick={handleAction}>
          <span>{buttonLabel}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </ActionButton>
      </TopRow>
    </EntryCard>
  );
}

const EntryCard = styled(Box)`
  padding: 16px 18px;
  gap: 8px;
  border: 1px solid ${colors.gray.gray100};
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
`;

const TextCol = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
`;

const CardTitle = styled.span`
  ${typography.body1Normal};
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const CardDesc = styled.span`
  ${typography.label2};
  color: ${colors.text.text2};
  word-break: keep-all;
`;

const StatusPill = styled.span<{ $submitted: boolean; $writable: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  background: ${({ $submitted, $writable }) =>
    $submitted
      ? "rgba(0, 191, 64, 0.1)"
      : $writable
        ? colors.blue.blue100
        : colors.bg.bg3};
  color: ${({ $submitted, $writable }) =>
    $submitted
      ? colors.status.positive
      : $writable
        ? colors.main.main2
        : colors.text.text2};
`;

const ActionButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 44px;
  padding: 8px 12px;
  border: none;
  border-radius: 10px;
  background: ${colors.blue.blue100};
  color: ${colors.main.main2};
  ${typography.label1Normal};
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  &:active:not(:disabled) {
    transform: scale(0.97);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;
