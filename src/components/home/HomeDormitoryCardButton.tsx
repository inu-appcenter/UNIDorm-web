import styled from "styled-components";
import { ChevronRight, ClipboardCheck, CreditCard, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import i18n from "@/i18n";
import { colors } from "@/styles/tokens";

export interface HomeDormitoryCardButtonProps {
  onClick: () => void;
  onInfoClick?: () => void;
  onPassClick?: () => void;
  isLoggedIn?: boolean;
  buildingName?: string | null;
  roomNumber?: string | null;
  studentName?: string | null;
  isExpired?: boolean;
  isIssued?: boolean;
}

export interface DormitoryCardDisplayInfo {
  subtitle: string;
  title: string;
  actionText: string;
}

/**
 * 사용자 상태에 따른 카드 텍스트 정보 도출 헬퍼 함수
 */
export function resolveHomeDormitoryCardDisplay(
  {
    isLoggedIn = false,
    buildingName,
    roomNumber,
    studentName,
    isExpired = false,
    isIssued = false,
  }: Omit<HomeDormitoryCardButtonProps, "onClick" | "onInfoClick" | "onPassClick">,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    key,
    options,
  ) => (options ? i18n.t(key, options) : i18n.t(key)) as string,
): DormitoryCardDisplayInfo {
  if (!isLoggedIn) {
    return {
      subtitle: translate("home:dormCardButton.subtitleDefault"),
      title: translate("home:dormCardButton.titleDefault"),
      actionText: translate("home:dormCardButton.actionOpen"),
    };
  }

  if (isExpired) {
    return {
      subtitle: translate("home:dormCardButton.subtitleExpired"),
      title: translate("home:dormCardButton.titleRenew"),
      actionText: translate("home:dormCardButton.actionRenew"),
    };
  }

  if (isIssued) {
    const locationParts = [buildingName, roomNumber].filter(Boolean);
    const subtitle =
      locationParts.length > 0
        ? locationParts.join(" ")
        : translate("home:dormCardButton.subtitleResident");
    const title = studentName
      ? translate("home:dormCardButton.titleResidentNamed", {
          name: studentName,
        })
      : translate("home:dormCardButton.titleResidentDefault");
    return {
      subtitle,
      title,
      actionText: translate("home:dormCardButton.actionEnter"),
    };
  }

  return {
    subtitle: translate("home:dormCardButton.subtitleDefault"),
    title: translate("home:dormCardButton.titleIssue"),
    actionText: translate("home:dormCardButton.actionIssue"),
  };
}

export default function HomeDormitoryCardButton(props: HomeDormitoryCardButtonProps) {
  const { onClick, onInfoClick, onPassClick, isExpired = false } = props;
  const { t } = useTranslation("home");
  const { subtitle, title, actionText } = resolveHomeDormitoryCardDisplay(
    props,
    (key, options) => (options ? t(key, options) : t(key)) as string,
  );
  const showQuickActions = Boolean(onInfoClick || onPassClick);
  const quickColumns: 2 | 3 = onInfoClick && onPassClick ? 3 : 2;

  return (
    <CardContainer>
      <TopActionButton type="button" onClick={onClick}>
        <TextGroup>
          <Subtitle>{subtitle}</Subtitle>
          <Title>{title}</Title>
        </TextGroup>
        <ActionPill $isExpired={isExpired}>
          <span>{actionText}</span>
          <ChevronRight size={14} strokeWidth={2.5} />
        </ActionPill>
      </TopActionButton>

      {showQuickActions && (
        <QuickActionRow $columns={quickColumns}>
          <QuickActionButton type="button" onClick={onClick}>
            <CreditCard size={15} strokeWidth={2} />
            <span>{t("dormCardButton.quickCard")}</span>
          </QuickActionButton>
          {onInfoClick && (
            <>
              <QuickActionDivider aria-hidden="true" />
              <QuickActionButton type="button" onClick={onInfoClick}>
                <FileText size={15} strokeWidth={2} />
                <span>{t("dormCardButton.quickInfo")}</span>
              </QuickActionButton>
            </>
          )}
          {onPassClick && (
            <>
              <QuickActionDivider aria-hidden="true" />
              <QuickActionButton type="button" onClick={onPassClick}>
                <ClipboardCheck size={15} strokeWidth={2} />
                <span>{t("dormCardButton.quickPass")}</span>
              </QuickActionButton>
            </>
          )}
        </QuickActionRow>
      )}
    </CardContainer>
  );
}

const CardContainer = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  background: ${colors.bg.bg1};
  border-radius: 16px;
  border: 1px solid ${colors.gray.gray100};
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
  box-sizing: border-box;
  overflow: hidden;
`;

const TopActionButton = styled.button`
  width: 100%;
  min-height: 72px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  background: transparent;
  border: none;
  text-align: left;
  box-sizing: border-box;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.15s ease;

  &:hover {
    background: ${colors.bg.bg2};
  }

  &:active {
    transform: scale(0.985);
    background: ${colors.bg.bg3};
  }
`;

const TextGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
  margin-right: 12px;
`;

const Subtitle = styled.span`
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  color: ${colors.text.text2};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  word-break: keep-all;
`;

const Title = styled.span`
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
  color: ${colors.text.text1};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  word-break: keep-all;
`;

const ActionPill = styled.span<{ $isExpired: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 6px 12px;
  border-radius: 9999px;
  background: ${({ $isExpired }) =>
    $isExpired ? "rgba(255, 146, 0, 0.12)" : colors.blue.blue100};
  color: ${({ $isExpired }) =>
    $isExpired ? colors.status.cautionary : colors.main.main1};
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  flex-shrink: 0;
  white-space: nowrap;
  transition: filter 0.15s ease;

  ${TopActionButton}:hover & {
    filter: brightness(0.96);
  }
`;

const QuickActionRow = styled.div<{ $columns: 2 | 3 }>`
  display: grid;
  grid-template-columns: ${({ $columns }) =>
    $columns === 3 ? "1fr auto 1fr auto 1fr" : "1fr auto 1fr"};
  align-items: center;
  border-top: 1px solid ${colors.gray.gray100};
`;

const QuickActionDivider = styled.div`
  width: 1px;
  height: 20px;
  background: ${colors.gray.gray100};
`;

const QuickActionButton = styled.button`
  min-width: 0;
  min-height: 46px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  background: transparent;
  border: none;
  color: ${colors.text.text1};
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  word-break: keep-all;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.15s ease,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  svg {
    color: ${colors.main.main1};
    flex-shrink: 0;
  }

  &:hover {
    background: ${colors.bg.bg2};
  }

  &:active {
    background: ${colors.bg.bg3};
    transform: scale(0.98);
  }
`;
