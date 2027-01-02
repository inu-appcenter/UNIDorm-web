import { getBridgeCapabilitiesSnapshot } from "@/utils/nativeFeatures";
import { isOfficialApp } from "@/utils/getMobilePlatform";
import { resolvePageTrackingInfo } from "./pageMap";

type TrackFn = (eventName: string, properties?: Record<string, unknown>) => void;

const ERROR_THROTTLE_MS = 5_000;
const recentErrorTimestamps = new Map<string, number>();

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|cookie|refreshToken|accessToken|studentId|studentNumber|stuno|resident|jumin)/i;

/**
 * 오류 메시지에서 토큰·학번·비밀번호처럼 보일 수 있는 민감 문자열을 마스킹하고 길이를 제한합니다.
 */
export function sanitizeDebugText(input: unknown, maxLen = 200): string {
  const raw =
    input instanceof Error
      ? `${input.name}: ${input.message}`
      : typeof input === "string"
        ? input
        : (() => {
            try {
              return JSON.stringify(input);
            } catch {
              return String(input ?? "");
            }
          })();

  const masked = raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [마스킹]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, "[토큰 마스킹]")
    .replace(/\b20\d{7}\b/g, "[학번 마스킹]")
    .replace(
      /(password|passwd|token|refreshToken|accessToken|secret)\s*[:=]\s*["']?[^"',}\s]+/gi,
      "$1=[마스킹]",
    );

  return masked.slice(0, maxLen);
}

/**
 * 원시 브릿지 JSON 미리보기에서 민감 키 값을 가린 뒤 앞부분만 추출합니다.
 */
export function sanitizeRawPreview(raw: string, maxLen = 120): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const redacted: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (SENSITIVE_KEY_PATTERN.test(k)) {
          redacted[k] = "[마스킹]";
        } else if (typeof v === "string") {
          redacted[k] = sanitizeDebugText(v, 40);
        } else if (v && typeof v === "object") {
          redacted[k] = Array.isArray(v) ? `[배열:${v.length}]` : "[객체]";
        } else {
          redacted[k] = v;
        }
      }
      return JSON.stringify(redacted).slice(0, maxLen);
    }
  } catch {
    // JSON이 아닌 문자열은 일반 텍스트 마스킹으로 폴백
  }
  return sanitizeDebugText(raw, maxLen);
}

/**
 * 동일 오류가 짧은 시간에 폭주해 Mixpanel 쿼터를 소모하지 않도록 쓰로틀링합니다.
 */
export function shouldThrottleError(key: string, windowMs = ERROR_THROTTLE_MS): boolean {
  const now = Date.now();
  const prev = recentErrorTimestamps.get(key);
  if (prev !== undefined && now - prev < windowMs) {
    return true;
  }
  recentErrorTimestamps.set(key, now);
  if (recentErrorTimestamps.size > 100) {
    const oldestKey = recentErrorTimestamps.keys().next().value;
    if (oldestKey) recentErrorTimestamps.delete(oldestKey);
  }
  return false;
}

/** 테스트 전용: 쓰로틀 캐시 초기화 */
export function resetErrorThrottleCache(): void {
  recentErrorTimestamps.clear();
}

/**
 * 현재 실행 환경 라벨을 한국어로 반환합니다.
 */
export function getExecutionEnvKorean(): "앱 웹뷰" | "일반 웹" {
  return isOfficialApp() ? "앱 웹뷰" : "일반 웹";
}

/**
 * 비-서버 / App Bridge / 전역 오류 이벤트에 공통으로 첨부하는 디버깅 컨텍스트.
 * 모든 키와 값은 한국어 팀 분석 기준에 맞춥니다.
 */
export function buildBridgeDebugContext(): Record<string, unknown> {
  const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
  const pageInfo = resolvePageTrackingInfo(pathname);
  const capabilities = getBridgeCapabilitiesSnapshot();
  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : undefined;
  const visibilityState =
    typeof document !== "undefined"
      ? document.visibilityState === "hidden"
        ? "백그라운드"
        : "표시"
      : undefined;

  return {
    경로_패턴: pageInfo.routePattern,
    페이지명: pageInfo.pageName,
    실행_환경: getExecutionEnvKorean(),
    ...(isOnline !== undefined && { 온라인_여부: isOnline }),
    ...(visibilityState !== undefined && { 화면_가시성: visibilityState }),
    브릿지_지원_기능: capabilities.join(","),
    지원_기능_수: capabilities.length,
  };
}

function safeEmit(track: TrackFn, eventName: string, properties?: Record<string, unknown>) {
  try {
    track(eventName, properties);
  } catch {
    // 트래킹 오류가 앱 동작을 깨뜨리지 않도록 방어
  }
}

export function createBridgeTrackers(track: TrackFn) {
  return {
    /** 앱 브릿지 수신 메시지 스키마/파싱 오류 */
    appBridgeMessageError: (params: {
      channelType: "웹채널" | "안드로이드 레거시" | "iOS 레거시";
      errorMessage: string;
      rawPreview?: string;
    }) => {
      const key = `bridge_msg_err:${params.channelType}:${params.errorMessage.slice(0, 60)}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "앱 브릿지 메시지 오류", {
        채널_유형: params.channelType,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...(params.rawPreview && { 원본_미리보기: sanitizeRawPreview(params.rawPreview, 120) }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 앱 브릿지 송신 예외 */
    appBridgeSendFailed: (params: {
      bridgeEvent: string;
      channelType: "웹채널" | "안드로이드 레거시" | "iOS 레거시";
      errorMessage: string;
    }) => {
      const key = `bridge_send_err:${params.bridgeEvent}:${params.channelType}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "앱 브릿지 전송 실패", {
        브릿지_이벤트: params.bridgeEvent,
        채널_유형: params.channelType,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 네이티브 셸이 광고한 브릿지 지원 기능 스냅샷 */
    appBridgeCapabilitiesReceived: (params: {
      features: string[];
      protocolVersion?: string | number;
    }) => {
      safeEmit(track, "앱 브릿지 기능 수신", {
        지원_기능_목록: params.features.join(","),
        지원_기능_수: params.features.length,
        ...(params.protocolVersion !== undefined && {
          프로토콜_버전: String(params.protocolVersion),
        }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 네이티브 토큰 재발급 요청 결과 (토큰 원문 절대 제외) */
    appBridgeTokenRefreshResult: (params: {
      status: "성공" | "타임아웃" | "응답 불일치" | "실패";
      durationMs: number;
      timeoutMs: number;
      retryable?: boolean;
      errorCode?: string;
      errorMessage?: string;
    }) => {
      safeEmit(track, "앱 브릿지 토큰 재발급 결과", {
        결과_상태: params.status,
        소요시간_ms: params.durationMs,
        타임아웃_ms: params.timeoutMs,
        ...(params.retryable !== undefined && { 재시도_가능_여부: params.retryable }),
        ...(params.errorCode && { 오류_코드: params.errorCode }),
        ...(params.errorMessage && { 오류_메시지: sanitizeDebugText(params.errorMessage, 200) }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 에이전트 브릿지 개별 액션 완료 */
    agentBridgeActionCompleted: (params: {
      actionType: string;
      durationMs: number;
      timeoutMs: number;
      resultSummary?: string;
      itemCount?: number;
      linked?: boolean;
    }) => {
      safeEmit(track, "에이전트 브릿지 액션 완료", {
        액션_유형: params.actionType,
        소요시간_ms: params.durationMs,
        타임아웃_ms: params.timeoutMs,
        ...(params.resultSummary && { 결과_요약: params.resultSummary }),
        ...(params.itemCount !== undefined && { 항목_수: params.itemCount }),
        ...(params.linked !== undefined && { 연동_여부: params.linked }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 에이전트 브릿지 개별 액션 실패/타임아웃/쿨다운 */
    agentBridgeActionFailed: (params: {
      actionType: string;
      errorCode: string;
      errorMessage: string;
      durationMs?: number;
      timeoutMs?: number;
      wasHidden?: boolean;
      retryAfterSec?: number;
    }) => {
      safeEmit(track, "에이전트 브릿지 액션 실패", {
        액션_유형: params.actionType,
        오류_코드: params.errorCode || "UNKNOWN",
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...(params.durationMs !== undefined && { 소요시간_ms: params.durationMs }),
        ...(params.timeoutMs !== undefined && { 타임아웃_ms: params.timeoutMs }),
        ...(params.wasHidden !== undefined && { 백그라운드_전환_여부: params.wasHidden }),
        ...(params.retryAfterSec !== undefined && { 재시도_대기_초: params.retryAfterSec }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 화면 캡처 방지(FLAG_SECURE) 설정 실패 */
    screenCaptureGuardFailed: (params: { enabled: boolean; errorMessage: string }) => {
      safeEmit(track, "화면 캡처 방지 설정 실패", {
        활성화_여부: params.enabled,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 앱 준비 신호(bridgeReady / onAppReady) 전송 실패 */
    appReadySignalFailed: (params: { signal: string; errorMessage: string }) => {
      safeEmit(track, "앱 준비 신호 전송 실패", {
        신호_유형: params.signal,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** FCM 토큰 서버 등록 실패 (토큰 원문 절대 제외) */
    fcmTokenRegisterFailed: (params: {
      httpStatus?: number;
      errorMessage: string;
      tokenSource: "콜백" | "이벤트" | "로컬스토리지";
    }) => {
      const key = `fcm_reg_err:${params.httpStatus ?? "none"}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "FCM 토큰 등록 실패", {
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
        토큰_출처: params.tokenSource,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 알림 딥링크 진입 및 경로 변환 결과 */
    notificationDeepLinkMoved: (params: {
      sourcePattern: string;
      resolvedPattern: string;
      chatType?: string;
    }) => {
      safeEmit(track, "알림 딥링크 이동", {
        원본_경로_패턴: params.sourcePattern,
        변환_경로_패턴: params.resolvedPattern,
        ...(params.chatType && { 채팅_유형: params.chatType }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 알림 딥링크 채팅방 유형 해석 실패 */
    notificationDeepLinkFailed: (params: { sourcePattern: string; errorMessage: string }) => {
      safeEmit(track, "알림 딥링크 해석 실패", {
        원본_경로_패턴: params.sourcePattern,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 보안 저장소(Web Crypto / localStorage) 오류 (값 원문 절대 제외) */
    secureStorageError: (params: {
      storageKey: string;
      operation: "읽기" | "쓰기" | "암호화" | "복호화" | "구버전 폐기" | "키 생성";
      errorName: string;
      errorMessage: string;
    }) => {
      const key = `sec_store_err:${params.storageKey}:${params.operation}:${params.errorName}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "보안 저장소 오류", {
        저장소_키: params.storageKey,
        작업_유형: params.operation,
        오류_이름: params.errorName,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 멀티 웹뷰 broadcastSync / 채널 오류 */
    multiWebViewSyncError: (params: {
      channelName: string;
      operation: "채널 생성" | "전송" | "수신" | "직렬화";
      errorMessage: string;
    }) => {
      const key = `mwv_sync_err:${params.channelName}:${params.operation}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "멀티 웹뷰 동기화 오류", {
        채널명: params.channelName,
        작업_유형: params.operation,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 외부 앱 딥링크 시도 및 스토어 폴백 */
    externalAppLaunchAttempted: (params: {
      targetPath: string;
      platform: "Android" | "iOS" | "PC";
      mode: "딥링크 시도" | "스토어 폴백 이동" | "PC 스토어 새창";
    }) => {
      safeEmit(track, modeToEventName(params.mode), {
        대상_경로: params.targetPath || "/",
        플랫폼: params.platform,
        실행_방식: params.mode,
        ...buildBridgeDebugContext(),
      });
    },

    /** 공유 또는 클립보드 복사 실패 */
    shareOrCopyFailed: (params: {
      method: "네이티브 공유" | "클립보드 복사";
      errorMessage: string;
      location: string;
    }) => {
      safeEmit(track, "공유 및 복사 실패", {
        방식: params.method,
        위치: params.location,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** 채팅 WebSocket/STOMP 연결 상태 및 오류 */
    chatSocketStatusChanged: (params: {
      status: "연결 성공" | "연결 실패" | "연결 끊김" | "재연결 시도";
      roomType: "오픈채팅" | "룸메이트채팅" | "공동구매채팅";
      roomId?: number | string;
      closeCode?: number;
      closeReason?: string;
      reconnectCount?: number;
      errorMessage?: string;
    }) => {
      const key = `chat_ws:${params.status}:${params.roomType}:${params.closeCode ?? ""}`;
      if (params.status !== "연결 성공" && shouldThrottleError(key, 3_000)) return;
      safeEmit(track, "채팅 소켓 상태 변경", {
        소켓_상태: params.status,
        채팅_유형: params.roomType,
        ...(params.roomId !== undefined && { 채팅방_ID: params.roomId }),
        ...(params.closeCode !== undefined && { 종료_코드: params.closeCode }),
        ...(params.closeReason && { 종료_사유: sanitizeDebugText(params.closeReason, 120) }),
        ...(params.reconnectCount !== undefined && { 재연결_횟수: params.reconnectCount }),
        ...(params.errorMessage && { 오류_메시지: sanitizeDebugText(params.errorMessage, 200) }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 채팅 메시지/사진 전송 실패 (메시지 원문 절대 제외) */
    chatMessageSendFailed: (params: {
      roomType: "오픈채팅" | "룸메이트채팅" | "공동구매채팅";
      roomId?: number | string;
      messageType: "텍스트" | "이미지";
      socketConnected: boolean;
      errorMessage: string;
    }) => {
      safeEmit(track, "채팅 메시지 전송 실패", {
        채팅_유형: params.roomType,
        ...(params.roomId !== undefined && { 채팅방_ID: params.roomId }),
        메시지_유형: params.messageType,
        소켓_연결_여부: params.socketConnected,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...buildBridgeDebugContext(),
      });
    },

    /** ErrorBoundary 렌더링 크래시 */
    screenRenderError: (params: {
      errorName: string;
      errorMessage: string;
      componentStack?: string;
    }) => {
      const key = `render_err:${params.errorName}:${params.errorMessage.slice(0, 60)}`;
      if (shouldThrottleError(key)) return;
      const topStack = (params.componentStack || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(" | ");
      safeEmit(track, "화면 렌더링 오류", {
        오류_이름: params.errorName,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...(topStack && { 컴포넌트_스택: topStack.slice(0, 200) }),
        ...buildBridgeDebugContext(),
      });
    },

    /** 오류 화면에서 사용자의 복구 행동 클릭 */
    errorRecoveryClicked: (action: "새로고침" | "홈으로 이동") => {
      safeEmit(track, "오류 화면 복구 클릭", {
        복구_행동: action,
        ...buildBridgeDebugContext(),
      });
    },

    /** window.error / unhandledrejection 전역 런타임 오류 */
    globalRuntimeError: (params: {
      source: "스크립트 오류" | "미처리 프로미스";
      errorName: string;
      errorMessage: string;
      fileName?: string;
      lineNumber?: number;
    }) => {
      const key = `global_err:${params.source}:${params.errorName}:${params.errorMessage.slice(0, 60)}`;
      if (shouldThrottleError(key)) return;
      safeEmit(track, "전역 런타임 오류", {
        발생_원인: params.source,
        오류_이름: params.errorName,
        오류_메시지: sanitizeDebugText(params.errorMessage, 200),
        ...(params.fileName && { 파일명: params.fileName.split("/").pop()?.slice(0, 80) }),
        ...(params.lineNumber !== undefined && { 줄_번호: params.lineNumber }),
        ...buildBridgeDebugContext(),
      });
    },
  };
}

function modeToEventName(mode: "딥링크 시도" | "스토어 폴백 이동" | "PC 스토어 새창"): string {
  if (mode === "스토어 폴백 이동") return "외부 앱 스토어 폴백 이동";
  return "외부 앱 딥링크 시도";
}
