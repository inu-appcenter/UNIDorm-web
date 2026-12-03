import { create } from "zustand";
import i18n, {
  getInitialLanguage,
  isSupportedLanguage,
  LANGUAGE_STORAGE_KEY,
  type Language,
} from "@/i18n";
import { broadcastSync } from "@/stores/middleware/broadcastSync";
import { appBridge } from "@/utils/appBridgeAdapter";
import { safeLocalStorage } from "@/utils/safeStorage";

interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
}

function applyLanguageSideEffects(language: Language) {
  safeLocalStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
  }
  if (i18n.language !== language) {
    void i18n.changeLanguage(language);
  }
}

export const useLanguageStore = create<LanguageState>()(
  broadcastSync<LanguageState>({
    name: "language-store-sync",
    partialize: (state) => ({ language: state.language }),
    onReceive: (partial) => {
      if (partial.language && isSupportedLanguage(partial.language)) {
        applyLanguageSideEffects(partial.language);
      }
    },
  })((set) => ({
    language: getInitialLanguage(),
    setLanguage: (language) => {
      applyLanguageSideEffects(language);
      set({ language });
    },
  })),
);

/**
 * 저장소(localStorage)의 언어 값과 현재 스토어·i18n 상태를 대조해 동기화합니다.
 * 다중 웹뷰에서 브로드캐스트를 놓쳤을 때 복귀 시점 폴백으로 사용합니다.
 */
export function syncLanguageFromStorage(): void {
  const stored = safeLocalStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (!isSupportedLanguage(stored)) return;

  if (useLanguageStore.getState().language !== stored) {
    useLanguageStore.setState({ language: stored });
  }
  applyLanguageSideEffects(stored);
}

let cleanupLanguageSync: (() => void) | null = null;

/**
 * 앱 부팅 시 한 번 호출해 모든 웹뷰에서 언어 브로드캐스트 구독과
 * 복귀(pageFocus/focus/visibilitychange/storage) 폴백 동기화를 활성화합니다.
 */
export function installLanguageSync(): () => void {
  if (cleanupLanguageSync) return cleanupLanguageSync;

  syncLanguageFromStorage();

  const offPageFocus = appBridge.onPageFocus(syncLanguageFromStorage);
  let offWindow: (() => void) | null = null;

  if (typeof window !== "undefined") {
    const currentWindow = window;
    const currentDoc = typeof document !== "undefined" ? document : null;
    const onVisibilityChange = () => {
      if (currentDoc?.visibilityState === "visible") {
        syncLanguageFromStorage();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LANGUAGE_STORAGE_KEY) {
        syncLanguageFromStorage();
      }
    };

    currentWindow.addEventListener("focus", syncLanguageFromStorage);
    currentWindow.addEventListener("storage", onStorage);
    currentDoc?.addEventListener("visibilitychange", onVisibilityChange);

    offWindow = () => {
      try {
        currentWindow.removeEventListener("focus", syncLanguageFromStorage);
        currentWindow.removeEventListener("storage", onStorage);
        currentDoc?.removeEventListener("visibilitychange", onVisibilityChange);
      } catch {
        // 테스트/종료 환경 정리 예외 무시
      }
    };
  }

  cleanupLanguageSync = () => {
    offPageFocus();
    offWindow?.();
    cleanupLanguageSync = null;
  };

  return cleanupLanguageSync;
}

export function _resetLanguageSyncForTest(): void {
  cleanupLanguageSync?.();
  cleanupLanguageSync = null;
}

export type { Language };
