import { lazy } from "react";
import { Navigate, useParams } from "react-router-dom";
import { PATHS } from "@/constants/paths";
import { ONBOARDING_STORAGE_KEY } from "@/constants/onboarding";

const ChattingPage = lazy(() => import("@/pages/Chat/ChattingPage"));

export function ChattingPageRoute() {
  const { chatType, id } = useParams();
  return <ChattingPage key={`${chatType}-${id}`} />;
}

export function RootIndexRedirect() {
  const firstVisit =
    typeof window !== "undefined"
      ? localStorage.getItem(ONBOARDING_STORAGE_KEY)
      : "false";

  if (firstVisit === null) {
    return <Navigate to={PATHS.ONBOARDING} replace />;
  }

  return <Navigate to={PATHS.HOME} replace />;
}
