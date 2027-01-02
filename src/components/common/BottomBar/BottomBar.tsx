import styled from "styled-components";
import { useTranslation } from "react-i18next";
import TooltipMessage from "@/components/common/TooltipMessage";
import { PC_MEDIA } from "@/styles/unidormResponsive";
import { useMainNavTabs } from "./useMainNavTabs";

interface ButtonProps {
  icon: (isActive: boolean) => React.ReactNode;
  buttonName: string;
  isActive: boolean;
  onClick: () => void;
  showTooltip?: boolean;
  tooltipMessage?: string;
  onTooltipClose?: () => void;
  hasBadge?: boolean;
}

const Button = ({
  icon,
  buttonName,
  isActive,
  onClick,
  showTooltip = false,
  tooltipMessage,
  onTooltipClose,
  hasBadge = false,
}: ButtonProps) => {
  const { t } = useTranslation("common");
  return (
    <ButtonWrapper onClick={onClick}>
      {showTooltip && onTooltipClose && (
        <TooltipMessage
          message={tooltipMessage || t("bottomBar.roommateMatchingTooltip")}
          onClose={onTooltipClose}
          position={"top"}
          align={"center"}
          width={"90px"}
        />
      )}

      <BadgeWrapper>
        {icon(isActive)}
        {hasBadge && <Badge />}
      </BadgeWrapper>

      <div className={`BtnName ${isActive ? "active" : ""}`}>{buttonName}</div>
    </ButtonWrapper>
  );
};

export default function BottomBar() {
  const { items, isHiddenRoute } = useMainNavTabs("BottomBar");

  if (isHiddenRoute) {
    return null;
  }

  return (
    <StyledBottomBar>
      <PillContainer>
        {items.map((item) => (
          <Button
            key={item.id}
            icon={item.icon}
            buttonName={item.label}
            isActive={item.isActive}
            onClick={item.onClick}
            showTooltip={item.showTooltip}
            tooltipMessage={item.tooltipMessage}
            onTooltipClose={item.onTooltipClose}
            hasBadge={item.hasBadge}
          />
        ))}
      </PillContainer>
    </StyledBottomBar>
  );
}

const ButtonWrapper = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 44px;
  gap: 4px;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;

  transition: transform 0.12s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.92);
  }

  .BtnName {
    font-family: "Pretendard", sans-serif;
    font-size: 10px;
    font-weight: 600;
    line-height: normal;
    color: #6f6f6f;
    text-align: center;
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .BtnName.active {
    color: #1677ff;
  }
`;

const BadgeWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
`;

const Badge = styled.div`
  position: absolute;
  top: 0px;
  right: -2px;

  background-color: #ff5a3d;
  width: 8px;
  height: 8px;
  border-radius: 50%;

  border: 1px solid #ffffff;
  box-sizing: border-box;
`;

const StyledBottomBar = styled.footer`
  position: fixed;
  bottom: 0;
  left: 0;
  z-index: 1000;

  display: flex;
  justify-content: center;
  align-items: center;

  width: 100%;
  padding: 8px calc(20px + var(--removed-body-scroll-bar-size, 0px))
    calc(16px + var(--safe-area-bottom, 0px)) 20px;
  box-sizing: border-box;
  pointer-events: none;

  @media ${PC_MEDIA} {
    display: none;
  }
`;

const PillContainer = styled.div`
  pointer-events: auto;
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;

  width: 100%;
  max-width: 360px;
  padding: 10px 16px;
  box-sizing: border-box;

  background: rgba(255, 255, 255, 0.4);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid #ffffff;
  border-radius: 60px;

  box-shadow: 0px 4px 16px rgba(0, 0, 0, 0.08);
`;
