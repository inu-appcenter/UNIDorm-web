export interface RoommateDetailRouteParams {
  roomId?: number;
  partnerName?: string;
  matchedFilterFields?: string[];
}

function parsePositiveInt(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : undefined;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

export function buildOpponentChecklistUrl(
  roomId: number,
  partnerName?: string,
): string {
  const params = new URLSearchParams({ roomId: String(roomId) });
  const trimmedName = partnerName?.trim();
  if (trimmedName) {
    params.set("partnerName", trimmedName);
  }
  return `/roommate/list/opponent?${params.toString()}`;
}

export function buildRoommateDetailUrl(
  boardId: number,
  matchedFilterFields?: string[],
): string {
  const normalizedFields = (matchedFilterFields ?? [])
    .map((field) => field.trim())
    .filter(Boolean);
  if (normalizedFields.length === 0) {
    return `/roommate/list/${boardId}`;
  }
  const params = new URLSearchParams({ matched: normalizedFields.join(",") });
  return `/roommate/list/${boardId}?${params.toString()}`;
}

export function parseRoommateDetailParams(
  searchParams: URLSearchParams,
  locationState: unknown,
): RoommateDetailRouteParams {
  const state =
    locationState && typeof locationState === "object"
      ? (locationState as Record<string, unknown>)
      : undefined;

  const roomId =
    parsePositiveInt(searchParams.get("roomId")) ??
    parsePositiveInt(state?.roomId);

  const queryPartnerName = searchParams.get("partnerName")?.trim();
  const statePartnerName =
    typeof state?.partnerName === "string"
      ? state.partnerName.trim()
      : undefined;
  const partnerName = queryPartnerName || statePartnerName || undefined;

  const queryMatched = searchParams.get("matched");
  let matchedFilterFields: string[] | undefined;
  if (queryMatched !== null) {
    const parsed = queryMatched
      .split(",")
      .map((field) => field.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      matchedFilterFields = parsed;
    }
  } else if (Array.isArray(state?.matchedFilterFields)) {
    const parsed = state.matchedFilterFields
      .filter((field): field is string => typeof field === "string")
      .map((field) => field.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      matchedFilterFields = parsed;
    }
  }

  return {
    roomId,
    partnerName,
    matchedFilterFields,
  };
}
