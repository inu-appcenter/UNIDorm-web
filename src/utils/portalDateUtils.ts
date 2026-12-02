import i18n from "@/i18n";

/**
 * ISO 날짜 문자열을 한국어 형식으로 변환
 * @param isoString ISO 8601 날짜 문자열
 * @returns 포맷팅된 날짜 문자열
 */
export const formatKoreanDateTime = (isoString: string | null): string => {
  if (!isoString) return "";

  const date = new Date(isoString);

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();

  return i18n.t("common:portalDate.fullFormat", {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
  });
};

/**
 * 날짜 문자열을 상대적 시간 표현(방금 전, n분 전, n시간 전, n일 전)으로 변환
 * 7일 이상 경과했거나 연도가 다를 경우 "YYYY.MM.DD" 포맷으로 반환
 */
export const formatTimeAgo = (
  isoString: string | null | undefined,
): string => {
  if (!isoString) return "";

  try {
    const raw = isoString.trim();
    // YYYY.MM.DD -> YYYY-MM-DD
    const normalized = raw
      .replace(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/, "$1-$2-$3")
      .replace(" ", "T")
      .replace(/(\.\d{3})\d+/, "$1");

    // 시간 정보가 없는 순수 날짜 형태 (YYYY-MM-DD)인지 확인
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalized);

    const now = new Date();

    if (isDateOnly) {
      const [y, m, d] = normalized.split("-").map((v) => parseInt(v, 10));
      const targetDate = new Date(y, m - 1, d);
      const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );

      const diffMs = todayStart.getTime() - targetDate.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays <= 0) {
        return i18n.t("common:portalDate.today");
      }
      if (diffDays < 7) {
        return i18n.t("common:portalDate.daysAgo", { count: diffDays });
      }

      const pad = (n: number) => String(n).padStart(2, "0");
      return `${y}.${pad(m)}.${pad(d)}`;
    }

    const date = new Date(normalized);
    if (isNaN(date.getTime())) return isoString;

    const diffMs = now.getTime() - date.getTime();

    // 미래의 시간일 경우 처리
    if (diffMs < 0) {
      return i18n.t("common:portalDate.justNow");
    }

    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) {
      return i18n.t("common:portalDate.justNow");
    }
    if (diffMins < 60) {
      return i18n.t("common:portalDate.minutesAgo", { count: diffMins });
    }
    if (diffHours < 24) {
      return i18n.t("common:portalDate.hoursAgo", { count: diffHours });
    }
    if (diffDays < 7) {
      return i18n.t("common:portalDate.daysAgo", { count: diffDays });
    }

    // 7일 이상은 YYYY.MM.DD 포맷으로 반환
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}.${month}.${day}`;
  } catch (error) {
    console.error("날짜 파싱 실패:", error);
    return isoString || "";
  }
};
