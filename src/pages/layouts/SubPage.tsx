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

export default function SubPage() {
  const bgType = useCurrentRouteBg();
  const { pathname } = useLocation();
  const subPageMaxWidth = getSubPageMaxWidth(
    getSubPageLayoutVariant(pathname),
  );

  return (
    <S.PageWrapper $bgType={bgType}>
      <Header hasBack={true} maxWidth={subPageMaxWidth} />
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
