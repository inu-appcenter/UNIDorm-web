import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  isChunkLoadError,
  resetChunkReloadMemoryForTest,
  tryRecoverFromChunkLoadError,
} from "../chunkLoadRecovery";

describe("chunkLoadRecovery - 동적 임포트 청크 로드 실패 복구", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        clear: () => {
          store.clear();
        },
      },
      location: { reload: vi.fn() },
    });
    resetChunkReloadMemoryForTest();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Vite 및 브라우저 청크 로드 실패 오류만 정확히 판별한다", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://unidorm-test.pages.dev/assets/MyPage-DkdFScwg.js",
        ),
      ),
    ).toBe(true);
    expect(
      isChunkLoadError(new Error("Importing a module script failed.")),
    ).toBe(true);

    const webpackLike = new Error("Loading chunk 12 failed.");
    webpackLike.name = "ChunkLoadError";
    expect(isChunkLoadError(webpackLike)).toBe(true);

    expect(isChunkLoadError(new Error("Network Error"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it("첫 청크 오류 시 1회 새로고침하고, 쿨다운 내 재발생 시 무한 루프를 막는다", () => {
    const reload = vi.fn();
    const err = new TypeError("Failed to fetch dynamically imported module: MyPage.js");

    expect(tryRecoverFromChunkLoadError(err, { now: 100_000, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBe("100000");

    expect(
      tryRecoverFromChunkLoadError(err, {
        now: 100_000 + CHUNK_RELOAD_COOLDOWN_MS - 1,
        reload,
      }),
    ).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    expect(
      tryRecoverFromChunkLoadError(err, {
        now: 100_000 + CHUNK_RELOAD_COOLDOWN_MS + 1,
        reload,
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("일반 오류에서는 새로고침을 호출하지 않는다", () => {
    const reload = vi.fn();
    expect(
      tryRecoverFromChunkLoadError(new Error("일반 런타임 오류"), {
        now: 100_000,
        reload,
      }),
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
