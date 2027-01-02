import { CONTAINER_MAX_WIDTH } from "@/styles/unidormResponsive";

export type SubPageLayoutVariant = "wide" | "reading" | "narrow" | "full";

const NARROW_PATTERNS: RegExp[] = [
  /^\/login(?:\/.*)?$/,
  /^\/agreement$/,
  /^\/myinfoedit\/freshman-migration$/,
  /^\/dormitory\/card$/,
];

const WIDE_PATTERNS: RegExp[] = [
  /^\/myposts$/,
  /^\/liked$/,
  /^\/announcements$/,
  /^\/tips$/,
  /^\/form$/,
  /^\/calendar$/,
  /^\/groupPurchase\/(?!write$|keywordSetting$)[^/]+$/,
  /^\/roommate\/list$/,
  /^\/admin$/,
  /^\/admin\/complain$/,
  /^\/admin\/statistics$/,
  /^\/admin\/dormitory-residents$/,
  /^\/admin\/open-chat-reports$/,
  /^\/admin\/open-chat-rooms$/,
  /^\/admin\/popup-notifications$/,
  /^\/admin\/feature-flag$/,
  /^\/admin\/calendar$/,
  /^\/admin\/form\/[^/]+\/result$/,
];

const FULL_PATTERNS: RegExp[] = [/^\/dormitory\/viewer$/];

export function getSubPageLayoutVariant(
  pathname: string,
): SubPageLayoutVariant {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (FULL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return "full";
  }

  if (NARROW_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return "narrow";
  }

  if (WIDE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return "wide";
  }

  return "reading";
}

export function getSubPageMaxWidth(variant: SubPageLayoutVariant): string {
  if (variant === "full") {
    return "none";
  }

  return CONTAINER_MAX_WIDTH[variant];
}
