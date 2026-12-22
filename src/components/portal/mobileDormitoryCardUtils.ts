import i18n from "@/i18n";

/**
 * 사생번호 뒤 4자리(3자리 호수, 1자리 침대번호) 파싱
 * 예: 24013041 -> room: 304호, bed: 1번 침대
 */
export function parseDormRoomAndBed(
  studentDormNo?: string,
  translate: (key: string, options?: Record<string, unknown>) => string = (
    key,
    options,
  ) => (options ? i18n.t(key, options) : i18n.t(key)) as string,
): { room: string; bed: string } | null {
  if (!studentDormNo) return null;
  const clean = studentDormNo.trim();
  if (clean.length < 4 || clean === "-") return null;

  const last4 = clean.slice(-4);
  const roomPart = last4.slice(0, 3);
  const bedPart = last4.slice(3);

  if (!roomPart || !bedPart) return null;

  return {
    room: translate("dormitory:card.roomUnit", { room: roomPart }),
    bed: translate("dormitory:card.bedUnit", { bed: bedPart }),
  };
}
