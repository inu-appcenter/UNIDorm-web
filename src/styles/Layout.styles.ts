import styled from "styled-components";
import { PageBgType } from "@/types/layout";
import {
  DESKTOP_GUTTER,
  DESKTOP_MEDIA,
  PAGE_GUTTER,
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
  $maxWidth?: string;
}>`
  flex: 1;
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  padding-top: ${({ $hasHeader }) =>
    $hasHeader ? "calc(70px + var(--safe-area-top, 0px))" : "0"};
  padding-bottom: ${({ $hasBottomBar }) =>
    $hasBottomBar ? "calc(90px + var(--safe-area-bottom, 0px))" : "0"};
  box-sizing: border-box;

  /* 태블릿/폴더블 펼침(768px~1023px) 패딩: 헤더와 정렬선 일치 */
  @media ${DESKTOP_MEDIA} {
    ${({ $hasSideNav, $maxWidth }) => {
      if ($hasSideNav) {
        return `
          padding-left: 0;
          padding-right: 0;
        `;
      }
      if ($maxWidth && $maxWidth !== "none") {
        return `
          max-width: ${$maxWidth};
          margin-left: auto;
          margin-right: auto;
          padding-left: ${PAGE_GUTTER.tablet};
          padding-right: ${PAGE_GUTTER.tablet};
        `;
      }
      if ($maxWidth === "none") {
        return `
          padding-left: 0;
          padding-right: 0;
        `;
      }
      return `
        padding-left: ${DESKTOP_GUTTER};
        padding-right: ${DESKTOP_GUTTER};
      `;
    }}
  }

  /* 데스크탑 패딩: SideNav 또는 SubPage maxWidth 기준 정렬 (10vw 하드코딩 제거) */
  @media ${PC_MEDIA} {
    width: ${({ $hasSideNav }) =>
      $hasSideNav ? `calc(100% - ${SIDE_NAV_WIDTH})` : "100%"};
    margin-left: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav ? SIDE_NAV_WIDTH : $maxWidth && $maxWidth !== "none" ? "auto" : "0"};
    margin-right: ${({ $maxWidth }) =>
      $maxWidth && $maxWidth !== "none" ? "auto" : "0"};
    padding-left: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav
        ? "0"
        : $maxWidth && $maxWidth !== "none"
          ? PAGE_GUTTER.desktop
          : $maxWidth === "none"
            ? "0"
            : "10vw"};
    padding-right: ${({ $hasSideNav, $maxWidth }) =>
      $hasSideNav
        ? "0"
        : $maxWidth && $maxWidth !== "none"
          ? PAGE_GUTTER.desktop
          : $maxWidth === "none"
            ? "0"
            : "10vw"};
    padding-bottom: ${({ $hasSideNav, $hasBottomBar }) =>
      $hasSideNav
        ? "32px"
        : $hasBottomBar
          ? "calc(90px + var(--safe-area-bottom, 0px))"
          : "0"};
  }
`;
