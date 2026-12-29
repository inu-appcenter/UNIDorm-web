import { useTranslation } from "react-i18next";
import useUserStore from "../stores/useUserStore.ts";

type RoleInfo = {
  isLoggedIn: boolean;
  isAdmin: boolean;
  isDormAdmin: boolean;
  isSupporters: boolean;
  isMainAdmin: boolean;
  roleName: string;
};

export const useUserRole = (): RoleInfo => {
  const { t } = useTranslation("common");
  const { tokenInfo } = useUserStore();

  const role = tokenInfo?.role ?? "ROLE_USER";
  const isLoggedIn = !!tokenInfo?.accessToken;

  const isAdmin =
    isLoggedIn &&
    (role === "ROLE_ADMIN" ||
      role === "ROLE_DORM_MANAGER" ||
      role === "ROLE_DORM_LIFE_MANAGER" ||
      role === "ROLE_DORM_ROOMMATE_MANAGER" ||
      role === "ROLE_DORM_SUPPORTERS");

  const isDormAdmin =
    isLoggedIn &&
    (role === "ROLE_DORM_MANAGER" ||
      role === "ROLE_DORM_LIFE_MANAGER" ||
      role === "ROLE_DORM_ROOMMATE_MANAGER");

  const isSupporters = isLoggedIn && role === "ROLE_DORM_SUPPORTERS";
  const isMainAdmin = isLoggedIn && role === "ROLE_ADMIN";

  const roleKeyMap: Record<string, string> = {
    ROLE_ADMIN: "roles.ROLE_ADMIN",
    ROLE_DORM_MANAGER: "roles.ROLE_DORM_MANAGER",
    ROLE_DORM_LIFE_MANAGER: "roles.ROLE_DORM_LIFE_MANAGER",
    ROLE_DORM_ROOMMATE_MANAGER: "roles.ROLE_DORM_ROOMMATE_MANAGER",
    ROLE_DORM_SUPPORTERS: "roles.ROLE_DORM_SUPPORTERS",
    ROLE_USER: "roles.ROLE_USER",
  };

  return {
    isLoggedIn,
    isAdmin,
    isDormAdmin,
    isSupporters,
    isMainAdmin,
    roleName: roleKeyMap[role] ? t(roleKeyMap[role]) : t("roles.unknown"),
  };
};
