export const CHUNK_RELOAD_STORAGE_KEY = "unidorm_chunk_reload_at";
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  "failed to fetch dynamically imported module",
  "importing a module script failed",
  "error loading dynamically imported module",
  "loading chunk",
  "unable to preload css",
];

let memoryLastReloadAt = 0;

function readLastReloadAt(): number {
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.max(parsed, memoryLastReloadAt);
      }
    }
  } catch {
    return memoryLastReloadAt;
  }
  return memoryLastReloadAt;
}

function writeLastReloadAt(timestamp: number): void {
  memoryLastReloadAt = timestamp;
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(timestamp));
  } catch {
    // sessionStorage를 사용할 수 없는 환경에서는 메모리 타임스탬프만 유지
  }
}

export function resetChunkReloadMemoryForTest(): void {
  memoryLastReloadAt = 0;
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: unknown; message?: unknown };
  const name = typeof err.name === "string" ? err.name : "";
  if (name === "ChunkLoadError") return true;

  const message = typeof err.message === "string" ? err.message.toLowerCase() : "";
  if (!message) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern));
}

export function tryRecoverFromChunkLoadError(
  error: unknown,
  options?: { now?: number; reload?: () => void },
): boolean {
  if (typeof window === "undefined") return false;
  if (!isChunkLoadError(error)) return false;

  const now = options?.now ?? Date.now();
  const lastReloadAt = readLastReloadAt();
  if (lastReloadAt > 0 && now - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS) {
    return false;
  }

  writeLastReloadAt(now);
  const reload = options?.reload ?? (() => window.location.reload());
  reload();
  return true;
}

export function installVitePreloadErrorRecovery(): () => void {
  if (typeof window === "undefined") return () => undefined;

  const handlePreloadError = (event: Event) => {
    event.preventDefault();
    const preloadEvent = event as Event & { payload?: unknown };
    tryRecoverFromChunkLoadError(
      preloadEvent.payload ?? new Error("Failed to fetch dynamically imported module"),
    );
  };

  window.addEventListener("vite:preloadError", handlePreloadError);
  return () => {
    window.removeEventListener("vite:preloadError", handlePreloadError);
  };
}
