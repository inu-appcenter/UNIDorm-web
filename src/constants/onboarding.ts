/**
 * 온보딩 완료 여부를 저장하는 localStorage 키 (개편 버전).
 * 기존 키("isFirstVisit", "isFirstVisit(10.20)")와 분리해
 * 개편된 온보딩(언어 선택·신규 안내)을 기존 사용자에게도 1회 노출합니다.
 */
export const ONBOARDING_STORAGE_KEY = "unidorm-onboarding-v2";

export const LEGACY_ONBOARDING_STORAGE_KEYS = [
  "isFirstVisit",
  "isFirstVisit(10.20)",
] as const;
