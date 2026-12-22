export type DormitoryTypeKind = "1기숙사" | "2기숙사" | "3기숙사" | "other";

/**
 * 기숙사 문자열을 1기숙사 / 2기숙사 / 3기숙사 분류로 정규화
 */
export function parseDormitoryKind(rawType?: string): DormitoryTypeKind {
  if (!rawType) return "other";
  const str = rawType.replace(/\s/g, "");
  if (str.includes("1기숙사") || str.includes("제1")) return "1기숙사";
  if (
    str.includes("2기숙사") ||
    str.includes("제2") ||
    str.includes("A동") ||
    str.includes("B동") ||
    str.includes("02") ||
    str.includes("03")
  ) {
    return "2기숙사";
  }
  if (
    str.includes("3기숙사") ||
    str.includes("제3") ||
    str.includes("04") ||
    str.includes("05")
  ) {
    return "3기숙사";
  }
  return "other";
}
