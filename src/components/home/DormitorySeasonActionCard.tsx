import styled from "styled-components";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { colors, typography } from "@/styles/tokens";
import ArrowRight from "@/assets/arrow-right.svg";
import type { DormitorySeasonPromptItem } from "@/utils/dormitorySeasonPrompt";

interface DormitorySeasonActionCardProps {
  prompt: DormitorySeasonPromptItem;
  className?: string;
  onAction: () => void;
  onDismiss: () => void;
}

const DormitorySeasonActionCard = ({
  prompt,
  className,
  onAction,
  onDismiss,
}: DormitorySeasonActionCardProps) => {
  const { t } = useTranslation("home");

  const semesterLabel = t(`dormSeasonPrompt.semesters.${prompt.term}`, {
    defaultValue: "",
  });
  const termBadgeText = semesterLabel
    ? `${prompt.year} ${semesterLabel}`
    : prompt.year;

  const contentKey =
    prompt.stage === "pledge"
      ? prompt.pledgeVariant === "unsubmitted"
        ? "pledgeUnsubmitted"
        : "pledgeUnconfirmed"
      : prompt.stage;

  const title = t(`dormSeasonPrompt.${contentKey}.title`);
  const description = t(`dormSeasonPrompt.${contentKey}.description`);

  return (
    <CardShell className={className} role="region" aria-label={title}>
      <MainActionButton type="button" onClick={onAction}>
        <TopRow>
          <TermBadge>{termBadgeText}</TermBadge>
        </TopRow>
        <BodyRow>
          <TextGroup>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </TextGroup>
          <ArrowIcon src={ArrowRight} alt="" aria-hidden="true" />
        </BodyRow>
      </MainActionButton>
      <DismissButton
        type="button"
        aria-label={t("dormSeasonPrompt.closeAria")}
        onClick={onDismiss}
      >
        <X size={16} strokeWidth={1.75} aria-hidden="true" />
      </DismissButton>
    </CardShell>
  );
};

export default DormitorySeasonActionCard;

const CardShell = styled.div`
  position: relative;
  width: 100%;
  box-sizing: border-box;
  background: ${colors.bg.bg1};
  border: 1px solid ${colors.gray.gray100};
  border-radius: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  overflow: hidden;
`;

const MainActionButton = styled.button`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  appearance: none;
  transition:
    transform 0.14s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.14s ease;

  &:active {
    transform: scale(0.985);
    background: ${colors.bg.bg2};
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: -2px;
    border-radius: 16px;
  }
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  padding-right: 36px;
`;

const BodyRow = styled.div`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const TextGroup = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
`;

const TermBadge = styled.span`
  ${typography.caption1}
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 2px 8px;
  border-radius: 8px;
  background: ${colors.blue.blue100};
  color: ${colors.main.main2};
  line-height: 1.4;
  white-space: nowrap;
`;

const CardTitle = styled.h3`
  ${typography.headline2}
  color: ${colors.text.text1};
  margin: 0;
  word-break: keep-all;
`;

const CardDescription = styled.p`
  ${typography.label2}
  color: ${colors.text.text2};
  margin: 0;
  line-height: 1.4;
  word-break: keep-all;
`;

const ArrowIcon = styled.img`
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  opacity: 0.7;
  pointer-events: none;
`;

const DismissButton = styled.button`
  position: absolute;
  top: 4px;
  right: 4px;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: ${colors.text.text3};
  cursor: pointer;
  appearance: none;
  transition:
    transform 0.14s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.14s ease,
    color 0.14s ease;

  &:active {
    transform: scale(0.96);
    background: ${colors.bg.bg2};
    color: ${colors.text.text2};
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: -2px;
  }
`;
