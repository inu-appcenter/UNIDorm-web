/** BottomBar(1000)·Modal(9999)·Header(10000) 아래에 위치하는 기본 z-index */
export const FLOATING_SEARCH_BAR_Z_INDEX = 990;

/** 플로팅 검색바를 배치한 화면 본문 하단에 확보할 권장 여백 */
export const FLOATING_SEARCH_BAR_CLEARANCE = "84px";

/**
 * 하단 탭바 유무와 사용자 지정 오프셋에 따라 검색바 하단 여백을 계산합니다.
 */
export function resolveFloatingSearchBarBottomOffset({
  hasBottomBar = false,
  bottomOffset,
}: {
  hasBottomBar?: boolean;
  bottomOffset?: string;
}): string {
  if (bottomOffset && bottomOffset.trim().length > 0) {
    return bottomOffset;
  }
  return hasBottomBar ? "86px" : "16px";
}

/**
 * 검색어 앞뒤 공백을 제거합니다.
 */
export function normalizeSearchQuery(value: string): string {
  return value.trim();
}
