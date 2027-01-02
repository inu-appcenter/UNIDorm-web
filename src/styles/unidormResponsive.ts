export const DESKTOP_BREAKPOINT = "768px";
export const DESKTOP_MEDIA = `(min-width: ${DESKTOP_BREAKPOINT})`;
export const DESKTOP_CONTENT_MAX_WIDTH = "1600px";
export const DESKTOP_GUTTER = "clamp(24px, 4vw, 48px)";
export const DESKTOP_READING_WIDTH = "1280px";
export const DESKTOP_SEARCH_BAR_MAX_WIDTH = "760px";

export const MOBILE_PAGE_GUTTER = "16px";
export const MOBILE_HEADER_TOUCH_TARGET_SIZE = "48px";
export const MOBILE_BACK_ICON_SIZE = "20px";
export const MOBILE_BACK_ICON_VISUAL_OFFSET = `calc(${MOBILE_PAGE_GUTTER} - ((${MOBILE_HEADER_TOUCH_TARGET_SIZE} - ${MOBILE_BACK_ICON_SIZE}) / 2))`;

export const TABLET_BREAKPOINT = "768px";
export const PC_BREAKPOINT = "1024px";
export const WIDE_BREAKPOINT = "1440px";

export const TABLET_MEDIA = `(min-width: ${TABLET_BREAKPOINT})`;
export const PC_MEDIA = `(min-width: ${PC_BREAKPOINT})`;
export const WIDE_MEDIA = `(min-width: ${WIDE_BREAKPOINT})`;
export const HOVER_MEDIA = "(hover: hover) and (pointer: fine)";

export const SIDE_NAV_WIDTH = "220px";

export const CONTAINER_MAX_WIDTH = {
  wide: "1120px",
  split: "1120px",
  reading: "800px",
  narrow: "480px",
} as const;

export const PAGE_GUTTER = {
  mobile: "16px",
  tablet: "24px",
  desktop: "28px",
} as const;

export const FAB_BOTTOM_DESKTOP = "24px";

export const getDesktopFabRight = (maxWidth: string) =>
  `max(${PAGE_GUTTER.desktop}, calc((100vw - ${SIDE_NAV_WIDTH} - ${maxWidth}) / 2 + ${PAGE_GUTTER.desktop}))`;
