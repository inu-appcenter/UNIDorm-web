import styled from "styled-components";
import { colors } from "@/styles/tokens";
import { HOVER_MEDIA, PC_MEDIA, SIDE_NAV_WIDTH } from "@/styles/unidormResponsive";
import { useMainNavTabs } from "./useMainNavTabs";

export default function SideNav() {
  const { items, isHiddenRoute } = useMainNavTabs("SideNav");

  if (isHiddenRoute) {
    return null;
  }

  return (
    <StyledSideNav aria-label="주요 메뉴">
      {items.map((item) => (
        <NavItemButton
          key={item.id}
          type="button"
          $active={item.isActive}
          aria-current={item.isActive ? "page" : undefined}
          onClick={item.onClick}
        >
          <IconSlot>
            {item.icon(item.isActive)}
            {item.hasBadge && <UnreadDot aria-hidden="true" />}
          </IconSlot>
          <NavLabel>{item.label}</NavLabel>
        </NavItemButton>
      ))}
    </StyledSideNav>
  );
}

const StyledSideNav = styled.nav`
  display: none;

  @media ${PC_MEDIA} {
    display: flex;
    flex-direction: column;
    gap: 6px;
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    width: ${SIDE_NAV_WIDTH};
    padding: 20px 12px;
    box-sizing: border-box;
    background: ${colors.bg.bg1};
    border-right: 1px solid ${colors.gray.gray100};
    z-index: 10001;
  }
`;

const NavItemButton = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: none;
  border-radius: 10px;
  box-sizing: border-box;
  background: ${({ $active }) => ($active ? colors.blue.blue100 : "transparent")};
  color: ${({ $active }) => ($active ? colors.main.main2 : colors.text.text2)};
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 0.15s cubic-bezier(0.16, 1, 0.3, 1),
    color 0.15s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.12s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: -2px;
  }

  @media ${HOVER_MEDIA} {
    &:hover {
      background: ${({ $active }) =>
        $active ? colors.blue.blue100 : colors.bg.bg2};
    }
  }
`;

const IconSlot = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
`;

const UnreadDot = styled.span`
  position: absolute;
  top: 0;
  right: -2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ff5a3d;
  border: 1px solid ${colors.bg.bg1};
  box-sizing: border-box;
`;

const NavLabel = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
