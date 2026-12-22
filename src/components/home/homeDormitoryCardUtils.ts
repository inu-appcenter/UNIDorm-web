import i18n from "@/i18n";

export interface HomeDormitoryCardDisplayInput {
  isLoggedIn?: boolean;
  buildingName?: string | null;
  roomNumber?: string | null;
  studentName?: string | null;
  isExpired?: boolean;
  isIssued?: boolean;
}

export interface DormitoryCardDisplayInfo {
  subtitle: string;
  title: string;
  actionText: string;
}

/**
 * 사용자 상태에 따른 카드 텍스트 정보 도출 헬퍼 함수
 */
export function resolveHomeDormitoryCardDisplay(
  {
    isLoggedIn = false,
    buildingName,
    roomNumber,
    studentName,
    isExpired = false,
    isIssued = false,
  }: HomeDormitoryCardDisplayInput,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    key,
    options,
  ) => (options ? i18n.t(key, options) : i18n.t(key)) as string,
): DormitoryCardDisplayInfo {
  if (!isLoggedIn) {
    return {
      subtitle: translate("home:dormCardButton.subtitleDefault"),
      title: translate("home:dormCardButton.titleDefault"),
      actionText: translate("home:dormCardButton.actionOpen"),
    };
  }

  if (isExpired) {
    return {
      subtitle: translate("home:dormCardButton.subtitleExpired"),
      title: translate("home:dormCardButton.titleRenew"),
      actionText: translate("home:dormCardButton.actionRenew"),
    };
  }

  if (isIssued) {
    const locationParts = [buildingName, roomNumber].filter(Boolean);
    const subtitle =
      locationParts.length > 0
        ? locationParts.join(" ")
        : translate("home:dormCardButton.subtitleResident");
    const title = studentName
      ? translate("home:dormCardButton.titleResidentNamed", {
          name: studentName,
        })
      : translate("home:dormCardButton.titleResidentDefault");
    return {
      subtitle,
      title,
      actionText: translate("home:dormCardButton.actionEnter"),
    };
  }

  return {
    subtitle: translate("home:dormCardButton.subtitleDefault"),
    title: translate("home:dormCardButton.titleIssue"),
    actionText: translate("home:dormCardButton.actionIssue"),
  };
}
