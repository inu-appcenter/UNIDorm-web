import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import * as S from "@/styles/Layout.styles";
import Header from "@/components/common/Header/Header";
import useCurrentRouteBg from "@/hooks/useCurrentRouteBg";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import {
  getSubPageLayoutVariant,
  getSubPageMaxWidth,
} from "@/constants/subPageLayout";
import { CONTAINER_MAX_WIDTH } from "@/styles/unidormResponsive";

export default function SubPage() {
  const bgType = useCurrentRouteBg();
  const { pathname } = useLocation();
  const subPageMaxWidth = getSubPageMaxWidth(
    getSubPageLayoutVariant(pathname),
  );
  const headerMaxWidth =
    subPageMaxWidth === "none" ? "none" : CONTAINER_MAX_WIDTH.wide;

  return (
    <S.PageWrapper $bgType={bgType}>
      <Header hasBack={true} maxWidth={headerMaxWidth} />
      <S.ContentContainer
        $hasHeader={true}
        $hasBottomBar={false}
        $maxWidth={subPageMaxWidth}
      >
        <Suspense fallback={<LoadingSpinner />}>
          <Outlet />
        </Suspense>
      </S.ContentContainer>
    </S.PageWrapper>
  );
}
