export {};

declare global {
    interface Window {
        // ✅ React Native WebView 단일 채널
        ReactNativeWebView?: {
            postMessage: (message: string) => void;
        };

        // ✅ 네이티브 셸이 페이지 로드 전에 주입하는 지원 기능 목록 (예: "tokenRefresh")
        __unidormNativeFeatures?: string[];

        // ✅ 안드로이드 브릿지 정의
        AndroidBridge?: {
            onRouteChange: (path: string) => void;
            requestAppUpdate: () => void;
            onAppReady?: () => void;
            requestCameraPermission?: () => void;
        };

        // ✅ iOS WebKit 브릿지 정의
        webkit?: {
            messageHandlers: {
                [key: string]: { postMessage?: (message: unknown) => void } | undefined;
                requestAppUpdate?: {
                    postMessage: (message: unknown) => void;
                };
                enterDetailView?: {
                    postMessage: (message: { type: "CHAT" | "NOTICE"; id: string }) => void;
                };
                onAppReady?: {
                    postMessage: (message: unknown) => void;
                };
                routeChange?: {
                    postMessage: (message: unknown) => void;
                };
            };
        };

        // ✅ 기존 useAppInit에서 사용하던 FCM 수신 함수
        onReceiveFcmToken?: ((token: string) => void) | null;

        // ✅ 알림 라우팅용 전역 함수 정의
        navigateToPath?: (path: string) => void;
    }
}