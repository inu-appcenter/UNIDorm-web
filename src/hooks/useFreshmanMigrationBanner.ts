import type { MigrationBannerVariant } from "@/components/common/MigrationBanner";
import { PATHS } from "@/constants/paths";
import {
  FRESHMAN_LOGIN_FEATURE_FLAG_KEY,
  FRESHMAN_MIGRATION_FEATURE_FLAG_KEY,
} from "@/constants/featureFlags";
import { useFeatureFlag } from "@/hooks/useFeatureFlags";
import useUserStore from "@/stores/useUserStore";
import { useNavigate } from "react-router-dom";
import i18n from "@/i18n";
import { dialog } from "@/utils/dialog";

const STUDENT_NUMBER_PATTERN = /^[0-9]{8,10}$/;
const PORTAL_MIGRATION_GUIDE_MESSAGE = () =>
  i18n.t("common:hooks.migrationConfirm");
const PORTAL_MIGRATION_UNAVAILABLE_MESSAGE = () =>
  i18n.t("common:hooks.migrationDisabledAlert");

export const useFreshmanMigrationBanner = () => {
  const navigate = useNavigate();
  const { flag: isFreshmanLoginEnabled } = useFeatureFlag(
    FRESHMAN_LOGIN_FEATURE_FLAG_KEY,
  );
  const { flag: isFreshmanMigrationEnabled } = useFeatureFlag(
    FRESHMAN_MIGRATION_FEATURE_FLAG_KEY,
  );
  const { tokenInfo, userInfo, isLoading } = useUserStore();

  const isLoggedIn = Boolean(tokenInfo.accessToken);
  const studentNumber = userInfo.studentNumber.trim();

  // isLoading이 false일 때만 정확한 상태를 판별
  const isFreshman =
    !isLoading && isLoggedIn && !STUDENT_NUMBER_PATTERN.test(studentNumber);
  const isPortalAccount =
    !isLoading && isLoggedIn && STUDENT_NUMBER_PATTERN.test(studentNumber);

  const bannerVariant: MigrationBannerVariant = isFreshman
    ? "freshman"
    : "portal";

  const shouldShowMigrationBanner =
    !isLoading &&
    isFreshmanMigrationEnabled &&
    (isFreshman || (isPortalAccount && isFreshmanLoginEnabled));

  const handleMigrationBannerClick = async () => {
    if (!isFreshmanMigrationEnabled) {
      await dialog.alert(PORTAL_MIGRATION_UNAVAILABLE_MESSAGE());
      return;
    }

    if (isFreshman) {
      navigate(PATHS.FRESHMAN_MIGRATION);
      return;
    }

    if (!isFreshmanLoginEnabled) {
      await dialog.alert(PORTAL_MIGRATION_UNAVAILABLE_MESSAGE());
      return;
    }

    await dialog.alert(PORTAL_MIGRATION_GUIDE_MESSAGE());
    navigate(PATHS.FRESHMAN_LOGIN);
  };

  return {
    bannerVariant,
    handleMigrationBannerClick,
    isFreshman,
    isPortalAccount,
    shouldShowMigrationBanner,
  };
};
