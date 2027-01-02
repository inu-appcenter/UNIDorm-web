import styled from "styled-components";
import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import back from "@/assets/header/back.svg";
import logo from "@/assets/unidorm-logo.webp";
import { Bell, Settings, Menu } from "lucide-react";
import useUserStore from "@/stores/useUserStore";
import useHeaderStore from "@/stores/useHeaderStore";
import { flushAllBroadcastSync } from "@/stores/middleware/broadcastSync";
import { useUserRole } from "@/hooks/useUserRole";
import { getMobilePlatform } from "@/utils/getMobilePlatform";
import TooltipMessage from "src/components/common/TooltipMessage";
import TopRightDropdownMenu from "../TopRightDropdownMenu";
import { PATHS } from "@/constants/paths";
import { useTranslation } from "react-i18next";
import {
  CONTAINER_MAX_WIDTH,
  DESKTOP_GUTTER,
  DESKTOP_MEDIA,
  PAGE_GUTTER,
  PC_MEDIA,
  SIDE_NAV_WIDTH,
} from "@/styles/unidormResponsive";
import HeaderDormitoryCardButton from "./HeaderDormitoryCardButton";
import { mixpanelTrack } from "@/utils/mixpanel";

interface HeaderProps {
  hasBack?: boolean;
  backPath?: string;
  hasSideNav?: boolean;
  maxWidth?: string;
}

export default function Header({
  hasBack = false,
  backPath,
  hasSideNav = false,
  maxWidth,
}: HeaderProps) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, roleName } = useUserRole();
  const { userInfo, clearUnreadNotifications } = useUserStore();
  const platform = getMobilePlatform();

  const {
    title,
    titleBadge,
    menuItems,
    settingOnClick,
    showAlarm,
    secondHeader,
    hamburgerOnClick,
    headerRightElement,
    showDormitoryCard,
    dormitoryCardOnClick,
  } = useHeaderStore();

  const [showSettingTooltip, setShowSettingTooltip] = useState(() => {
    return localStorage.getItem("showKeywordSettingTooltip") !== "false";
  });

  const isHome = location.pathname === "/home" || location.pathname === "/";
  // 공동구매 페이지 여부 확인
  const isGroupPurchase = location.pathname === "/groupPurchase";

  /* 설치 핸들러 */
  const handleInstallClick = () => {
    if (platform === "ios_browser") {
      mixpanelTrack.appInstallClicked("iOS", "공용 헤더");
      window.open(
        "https://apps.apple.com/kr/app/%EC%9C%A0%EB%8B%88%EB%8F%94/id6751404748",
        "_blank",
      );
    } else if (platform === "android_browser") {
      mixpanelTrack.appInstallClicked("Android", "공용 헤더");
      window.open(
        "https://play.google.com/store/apps/details?id=com.hjunieee.inudormitory",
        "_blank",
      );
    }
  };

  /* 알림 핸들러 */
  const handleNotificationClick = () => {
    mixpanelTrack.featureClicked("알림함 이동", "공용 헤더");
    clearUnreadNotifications();
    flushAllBroadcastSync();
    navigate(PATHS.NOTIFICATION);
  };

  return (
    <StyledHeader
      $isHome={isHome}
      $hasSideNav={hasSideNav}
      $maxWidth={maxWidth}
    >
      <MainLine $hasSideNav={hasSideNav} $maxWidth={maxWidth}>
        <Left>
          {hasBack && (
            <img
              src={back}
              alt={t("header.backAlt")}
              onClick={() => (backPath ? navigate(backPath) : navigate(-1))}
            />
          )}
          <div className="Title">
            {isHome ? (
              <img className="logo" src={logo} alt={t("header.logoAlt")} />
            ) : (
              <>
                <TitleText>{title}</TitleText>
                {titleBadge && <TitleBadge>{titleBadge}</TitleBadge>}
              </>
            )}
          </div>
        </Left>
        <Right>
          {headerRightElement}
          {/* 앱 설치 버튼: 비관리자 및 모바일 브라우저 */}
          {!isAdmin &&
            (platform === "ios_browser" || platform === "android_browser") && (
              <RoundButton onClick={handleInstallClick}>
                {t("header.installApp")}
              </RoundButton>
            )}

          {/* 관리자 버튼 */}
          {isAdmin && (
            <RoundButton onClick={() => navigate("/admin")}>
              {roleName}
            </RoundButton>
          )}

          {/* 모바일 사생증 버튼 */}
          {showDormitoryCard && (
            <HeaderDormitoryCardButton
              onClick={() => {
                if (dormitoryCardOnClick) {
                  dormitoryCardOnClick();
                } else {
                  navigate(PATHS.DORMITORY_CARD);
                }
              }}
            />
          )}

          {/* 알림 아이콘 */}
          {showAlarm && (
            <BellWrapper onClick={handleNotificationClick}>
              <Bell size={24} />
              {userInfo.hasUnreadNotifications && <Badge />}
            </BellWrapper>
          )}

          {/* 메뉴 */}
          {menuItems && <TopRightDropdownMenu items={menuItems} />}

          {/* 햄버거 메뉴 */}
          {hamburgerOnClick && (
            <HamburgerWrapper onClick={hamburgerOnClick}>
              <Menu size={24} color="black" />
            </HamburgerWrapper>
          )}

          {/* 설정 아이콘 및 툴팁: 공동구매 페이지에서만 툴팁 노출 */}
          {settingOnClick && (
            <SettingWrapper>
              <Settings size={24} onClick={settingOnClick} />
              {showSettingTooltip && isGroupPurchase && (
                <TooltipMessage
                  message={t("header.keywordSettingTooltip")}
                  onClose={() => {
                    setShowSettingTooltip(false);
                    localStorage.setItem("showKeywordSettingTooltip", "false");
                  }}
                  width={"100px"}
                />
              )}
            </SettingWrapper>
          )}
        </Right>
      </MainLine>
      {secondHeader && (
        <SecondLine $maxWidth={maxWidth}>{secondHeader}</SecondLine>
      )}
    </StyledHeader>
  );
}

const StyledHeader = styled.header<{
  $isHome: boolean;
  $hasSideNav: boolean;
  $maxWidth?: string;
}>`
  min-height: calc(70px + var(--safe-area-top, 0px));
  padding-top: var(--safe-area-top, 0px);
  padding-right: var(--removed-body-scroll-bar-size, 0px);
  position: fixed;
  top: 0;
  left: 0;
  z-index: 10000;
  width: 100%;
  box-sizing: border-box;
  background: color-mix(
    in srgb,
    var(--page-bg, var(--layout-bg, var(--color-bg-bg2, var(--Bg-Bg2, #f9fafb)))) 80%,
    transparent
  );
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);

  @media ${DESKTOP_MEDIA} {
    padding-left: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav || $maxWidth ? "0" : DESKTOP_GUTTER};
    padding-right: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav || $maxWidth
        ? "var(--removed-body-scroll-bar-size, 0px)"
        : `calc(${DESKTOP_GUTTER} + var(--removed-body-scroll-bar-size, 0px))`};
  }

  @media ${PC_MEDIA} {
    left: ${({ $hasSideNav }) => ($hasSideNav ? SIDE_NAV_WIDTH : "0")};
    width: ${({ $hasSideNav }) =>
      $hasSideNav ? `calc(100% - ${SIDE_NAV_WIDTH})` : "100%"};
    padding-left: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav || $maxWidth ? "0" : "10vw"};
    padding-right: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav || $maxWidth
        ? "var(--removed-body-scroll-bar-size, 0px)"
        : `calc(10vw + var(--removed-body-scroll-bar-size, 0px))`};
  }

  img {
    width: 24px;
    height: 24px;
    cursor: pointer;
    display: block;
  }
  .logo {
    width: 60px;
    height: auto;
  }
  .Title {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    font-size: 20px;
    color: #1c1c1e;
    display: flex;
    align-items: center;
    line-height: 1;
  }
`;

const MainLine = styled.div<{ $hasSideNav: boolean; $maxWidth?: string }>`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  height: 70px;
  box-sizing: border-box;
  width: 100%;

  @media ${DESKTOP_MEDIA} {
    ${({ $hasSideNav, $maxWidth }) => {
      if ($hasSideNav) {
        return `
          max-width: ${CONTAINER_MAX_WIDTH.wide};
          margin: 0 auto;
          padding-left: ${PAGE_GUTTER.tablet};
          padding-right: ${PAGE_GUTTER.tablet};
        `;
      }
      if ($maxWidth && $maxWidth !== "none") {
        return `
          max-width: ${$maxWidth};
          margin: 0 auto;
          padding-left: ${PAGE_GUTTER.tablet};
          padding-right: ${PAGE_GUTTER.tablet};
        `;
      }
      return "";
    }}
  }

  @media ${PC_MEDIA} {
    ${({ $hasSideNav, $maxWidth }) => {
      if ($hasSideNav || ($maxWidth && $maxWidth !== "none")) {
        return `
          padding-left: ${PAGE_GUTTER.desktop};
          padding-right: ${PAGE_GUTTER.desktop};
        `;
      }
      return "";
    }}
  }
`;

const TitleBadge = styled.span`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 22px;
  margin-left: 8px;
  padding: 0 8px;
  box-sizing: border-box;
  border-radius: 999px;
  background: #1677ff;
  color: #ffffff;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
`;

const Left = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;

  > img {
    flex-shrink: 0;
  }
`;

const Right = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;
`;

const TitleText = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SecondLine = styled.div<{ $maxWidth?: string }>`
  width: 100%;
  box-sizing: border-box;

  @media ${DESKTOP_MEDIA} {
    ${({ $maxWidth }) =>
      $maxWidth && $maxWidth !== "none"
        ? `
          max-width: ${$maxWidth};
          margin: 0 auto;
          padding-left: ${PAGE_GUTTER.tablet};
          padding-right: ${PAGE_GUTTER.tablet};
        `
        : ""}
  }

  @media ${PC_MEDIA} {
    ${({ $maxWidth }) =>
      $maxWidth && $maxWidth !== "none"
        ? `
          padding-left: ${PAGE_GUTTER.desktop};
          padding-right: ${PAGE_GUTTER.desktop};
        `
        : ""}
  }
`;

const BellWrapper = styled.div`
  position: relative;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
`;

const Badge = styled.div`
  position: absolute;
  top: 2px;
  right: 0;
  width: 8px;
  height: 8px;
  background: #ffd60a;
  border-radius: 50%;
  border: 1.5px solid white;
`;

const RoundButton = styled.button`
  padding: 6px 14px;
  background: linear-gradient(135deg, #0a84ff, #4aa3ff);
  color: white;
  border: none;
  border-radius: 25px;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
  transition: all 0.2s ease;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    background: linear-gradient(135deg, #0980f8, #3794f5);
    transform: translateY(-1px);
  }
`;

const SettingWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  height: 100%;
`;

const HamburgerWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  height: 100%;
`;
