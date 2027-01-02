import styled from "styled-components";
import { PageBgType } from "@/types/layout";
import {
  DESKTOP_GUTTER,
  DESKTOP_MEDIA,
  PC_MEDIA,
  SIDE_NAV_WIDTH,
} from "@/styles/unidormResponsive";

// 전체 페이지 래퍼
export const PageWrapper = styled.div<{ $bgType?: PageBgType }>`
  width: 100%;
  min-height: 100vh;
  --layout-bg: ${({ $bgType }) =>
    $bgType === "white"
      ? "var(--color-bg-bg1, var(--Bg-Bg1, #ffffff))"
      : "var(--color-bg-bg2, var(--Bg-Bg2, #f9fafb))"};
  background: var(--page-bg, var(--layout-bg));

  display: flex;
  flex-direction: column;
  box-sizing: border-box;
`;

// 콘텐츠 영역
export const ContentContainer = styled.main<{
  $hasHeader?: boolean;
  $hasBottomBar?: boolean;
  $hasSideNav?: boolean;
}>`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding-top: ${({ $hasHeader }) =>
    $hasHeader ? "calc(70px + var(--safe-area-top, 0px))" : "0"};
  padding-bottom: ${({ $hasBottomBar }) =>
    $hasBottomBar ? "calc(90px + var(--safe-area-bottom, 0px))" : "0"};
  box-sizing: border-box;

  /* 태블릿/폴더블 펼침(768px~1023px) 패딩: 헤더와 정렬선 일치 */
  @media ${DESKTOP_MEDIA} {
    padding-left: ${({ $hasSideNav }) => ($hasSideNav ? "0" : DESKTOP_GUTTER)};
    padding-right: ${({ $hasSideNav }) => ($hasSideNav ? "0" : DESKTOP_GUTTER)};
  }

  /* 데스크탑 패딩: SideNav가 있는 RootPage는 10vw 대신 SideNav 오프셋 사용 */
  @media ${PC_MEDIA} {
    margin-left: ${({ $hasSideNav }) => ($hasSideNav ? SIDE_NAV_WIDTH : "0")};
    padding-left: ${({ $hasSideNav }) => ($hasSideNav ? "0" : "10vw")};
    padding-right: ${({ $hasSideNav }) => ($hasSideNav ? "0" : "10vw")};
    padding-bottom: ${({ $hasSideNav, $hasBottomBar }) =>
      $hasSideNav ? "32px" : $hasBottomBar ? "calc(90px + var(--safe-area-bottom, 0px))" : "0"};
  }
`;
