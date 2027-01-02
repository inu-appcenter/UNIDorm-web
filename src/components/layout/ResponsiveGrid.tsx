import type { ReactNode } from "react";
import styled from "styled-components";
import { PC_MEDIA, TABLET_MEDIA } from "@/styles/unidormResponsive";

interface ResponsiveGridProps {
  mobileCols?: number;
  tabletCols?: number;
  desktopCols?: number;
  gap?: string;
  alignItems?: "stretch" | "start" | "center" | "end";
  className?: string;
  children: ReactNode;
}

export default function ResponsiveGrid({
  mobileCols = 1,
  tabletCols = 2,
  desktopCols = 2,
  gap = "12px",
  alignItems = "stretch",
  className,
  children,
}: ResponsiveGridProps) {
  return (
    <StyledGrid
      $mobileCols={mobileCols}
      $tabletCols={tabletCols}
      $desktopCols={desktopCols}
      $gap={gap}
      $alignItems={alignItems}
      className={className}
    >
      {children}
    </StyledGrid>
  );
}

const StyledGrid = styled.div<{
  $mobileCols: number;
  $tabletCols: number;
  $desktopCols: number;
  $gap: string;
  $alignItems: string;
}>`
  display: grid;
  width: 100%;
  grid-template-columns: ${({ $mobileCols }) =>
    `repeat(${$mobileCols}, minmax(0, 1fr))`};
  gap: ${({ $gap }) => $gap};
  align-items: ${({ $alignItems }) => $alignItems};
  box-sizing: border-box;

  @media ${TABLET_MEDIA} {
    grid-template-columns: ${({ $tabletCols }) =>
      `repeat(${$tabletCols}, minmax(0, 1fr))`};
  }

  @media ${PC_MEDIA} {
    grid-template-columns: ${({ $desktopCols }) =>
      `repeat(${$desktopCols}, minmax(0, 1fr))`};
  }
`;
