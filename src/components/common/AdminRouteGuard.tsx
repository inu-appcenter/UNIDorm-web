import { type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { PATHS } from "@/constants/paths";
import { useUserRole } from "@/hooks/useUserRole";
import useUserStore from "@/stores/useUserStore";

export type RequiredRole =
  | "admin"
  | "mainAdmin"
  | "dormAdmin"
  | "supportersOrAdmin"
  | "adminWithoutSupporters";

interface AdminRouteGuardProps {
  requiredRole?: RequiredRole;
  fallbackPath?: string;
  children: ReactNode;
}

const AdminRouteGuard = ({
  requiredRole = "admin",
  fallbackPath = PATHS.HOME,
  children,
}: AdminRouteGuardProps) => {
  const { isLoading } = useUserStore();
  const { isLoggedIn, isAdmin, isMainAdmin, isDormAdmin, isSupporters } =
    useUserRole();

  if (isLoading && isLoggedIn) {
    return <LoadingSpinner />;
  }

  if (!isLoggedIn) {
    return <Navigate to={PATHS.LOGIN} replace />;
  }

  const hasPermission = (() => {
    switch (requiredRole) {
      case "mainAdmin":
        return isMainAdmin;
      case "dormAdmin":
        return isDormAdmin || isMainAdmin;
      case "supportersOrAdmin":
        return isSupporters || isMainAdmin;
      case "adminWithoutSupporters":
        return isAdmin && !isSupporters;
      case "admin":
      default:
        return isAdmin;
    }
  })();

  if (!hasPermission) {
    return <Navigate to={fallbackPath} replace />;
  }

  return <>{children}</>;
};

export default AdminRouteGuard;
