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

import { isKoreanAcademyUser } from "@/utils/koreanAcademyUtils";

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
  const isAcademy = isKoreanAcademyUser(userInfo, tokenInfo);
  const studentNumber = userInfo.studentNumber.trim();

  // isLoading이 false일 때만 정확한 상태를 판별 (한국어학당 계정은 신입생으로 오판하지 않음)
  const isFreshman =
    !isLoading &&
    isLoggedIn &&
    !isAcademy &&
    !STUDENT_NUMBER_PATTERN.test(studentNumber);
  const isPortalAccount =
    !isLoading &&
    isLoggedIn &&
    !isAcademy &&
    STUDENT_NUMBER_PATTERN.test(studentNumber);

  const bannerVariant: MigrationBannerVariant = isFreshman
    ? "freshman"
    : "portal";

  const shouldShowMigrationBanner =
    !isLoading &&
    isFreshmanMigrationEnabled &&
    (isFreshman || (isPortalAccount && isFreshmanLoginEnabled));

  const handleMigrationBannerClick = () => {
    if (!isFreshmanMigrationEnabled) {
      alert(PORTAL_MIGRATION_UNAVAILABLE_MESSAGE());
      return;
    }

    if (isFreshman) {
      navigate(PATHS.FRESHMAN_MIGRATION);
      return;
    }

    if (!isFreshmanLoginEnabled) {
      alert(PORTAL_MIGRATION_UNAVAILABLE_MESSAGE());
      return;
    }

    alert(PORTAL_MIGRATION_GUIDE_MESSAGE());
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
