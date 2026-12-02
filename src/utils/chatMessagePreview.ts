import i18n from "@/i18n";

const getDisclosurePreview = (type: "request" | "accept" | "decline" | "cancel") => {
  const keyMap = {
    request: "chat:roomExtra.previewRequest",
    accept: "chat:roomExtra.previewAccept",
    decline: "chat:roomExtra.previewDecline",
    cancel: "chat:roomExtra.previewCancel",
  } as const;
  return i18n.t(keyMap[type]);
};

const isDisclosureRequestPayload = (value: unknown) => {
  if (!value || typeof value !== "object") return false;

  const payload = value as Record<string, unknown>;
  return (
    typeof payload.requestId === "number" &&
    (typeof payload.requesterId === "number" ||
      typeof payload.requesterNickname === "string")
  );
};

const getDerivedRoomPreview = (value: unknown) => {
  if (!value || typeof value !== "object") return null;

  const payload = value as Record<string, unknown>;
  const roomId = payload.derivedRoomId ?? payload.linkedRoomId;
  const roomName = payload.roomName ?? payload.linkedRoomName;

  if (
    typeof roomId !== "number" ||
    typeof roomName !== "string" ||
    !roomName.trim()
  ) {
    return null;
  }

  return i18n.t("chat:roomExtra.previewNewGroup");
};

export const formatChatMessagePreview = (message: unknown, fallback = "") => {
  const rawMessage = String(message ?? "").trim();
  if (!rawMessage) return fallback;

  if (rawMessage.startsWith("[STUDENT_ID_SHARE_REQUEST:")) {
    return getDisclosurePreview("request");
  }
  if (rawMessage.startsWith("[STUDENT_ID_SHARE_ACCEPT:")) {
    return getDisclosurePreview("accept");
  }
  if (rawMessage.startsWith("[STUDENT_ID_SHARE_DECLINE:")) {
    return getDisclosurePreview("decline");
  }
  if (rawMessage.startsWith("[STUDENT_ID_SHARE_CANCEL:")) {
    return getDisclosurePreview("cancel");
  }

  if (rawMessage.includes("[CHATBULI_QUESTION]")) {
    return rawMessage
      .replace(/\n?\[CHATBULI_QUESTION\]$/, "")
      .replace(/^\[CHATBULI_QUESTION\](\n|\s)?/, "")
      .trim();
  }
  if (rawMessage.includes("[CHATBULI_ANSWER]")) {
    return rawMessage
      .replace(/\n?\[CHATBULI_ANSWER\]$/, "")
      .replace(/^\[CHATBULI_ANSWER\](\n|\s)?/, "")
      .trim();
  }

  if (rawMessage.startsWith("{")) {
    try {
      const payload = JSON.parse(rawMessage) as unknown;
      if (isDisclosureRequestPayload(payload)) {
        return getDisclosurePreview("request");
      }

      const derivedRoomPreview = getDerivedRoomPreview(payload);
      if (derivedRoomPreview) {
        return derivedRoomPreview;
      }
    } catch {
      return rawMessage;
    }
  }

  return rawMessage;
};
