import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import BottomBar from "@/components/common/BottomBar/BottomBar";
import SideNav from "@/components/common/BottomBar/SideNav";
import * as S from "@/styles/Layout.styles";
import Header from "@/components/common/Header/Header";
import useCurrentRouteBg from "@/hooks/useCurrentRouteBg";
import LoadingSpinner from "@/components/common/LoadingSpinner";

export default function RootPage() {
  const bgType = useCurrentRouteBg();

  return (
    <S.PageWrapper $bgType={bgType}>
      <SideNav />
      <Header hasBack={false} hasSideNav={true} />
      <S.ContentContainer
        $hasHeader={true}
        $hasBottomBar={true}
        $hasSideNav={true}
      >
        <Suspense fallback={<LoadingSpinner />}>
          <Outlet />
        </Suspense>
      </S.ContentContainer>
      <BottomBar />
    </S.PageWrapper>
  );
}
