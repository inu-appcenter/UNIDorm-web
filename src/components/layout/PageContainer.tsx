import type { ReactNode } from "react";
import styled from "styled-components";
import {
  CONTAINER_MAX_WIDTH,
  PAGE_GUTTER,
  PC_MEDIA,
  TABLET_MEDIA,
} from "@/styles/unidormResponsive";

export type PageContainerVariant = keyof typeof CONTAINER_MAX_WIDTH;

interface PageContainerProps {
  variant?: PageContainerVariant;
  className?: string;
  children: ReactNode;
}

export default function PageContainer({
  variant = "wide",
  className,
  children,
}: PageContainerProps) {
  return (
    <StyledContainer $variant={variant} className={className}>
      {children}
    </StyledContainer>
  );
}

const StyledContainer = styled.div<{ $variant: PageContainerVariant }>`
  width: 100%;
  max-width: ${({ $variant }) => CONTAINER_MAX_WIDTH[$variant]};
  margin: 0 auto;
  padding-left: ${PAGE_GUTTER.mobile};
  padding-right: ${PAGE_GUTTER.mobile};
  box-sizing: border-box;

  @media ${TABLET_MEDIA} {
    padding-left: ${PAGE_GUTTER.tablet};
    padding-right: ${PAGE_GUTTER.tablet};
  }

  @media ${PC_MEDIA} {
    padding-left: ${PAGE_GUTTER.desktop};
    padding-right: ${PAGE_GUTTER.desktop};
  }
`;
