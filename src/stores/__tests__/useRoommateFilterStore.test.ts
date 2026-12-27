import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("mixpanel-browser", () => ({
  default: { init: vi.fn(), track: vi.fn(), identify: vi.fn(), reset: vi.fn() },
}));

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

let channelInstances: MockBroadcastChannel[] = [];
const postMessageMock = vi.fn();

class MockBroadcastChannel {
  name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor(name: string) {
    this.name = name;
    channelInstances.push(this);
  }
  postMessage = postMessageMock;
  close = vi.fn();
}

describe("useRoommateFilterStore", () => {
  beforeEach(() => {
    vi.resetModules();
    channelInstances = [];
    postMessageMock.mockClear();

    const localStorageMock = createMemoryStorage();
    const sessionStorageMock = createMemoryStorage();
    vi.stubGlobal("localStorage", localStorageMock);
    vi.stubGlobal("sessionStorage", sessionStorageMock);
    vi.stubGlobal("window", {
      localStorage: localStorageMock,
      sessionStorage: sessionStorageMock,
      BroadcastChannel: MockBroadcastChannel,
    });
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);
    vi.stubGlobal("navigator", { userAgent: "vitest" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("setFilters와 clearFilters가 상태와 localStorage를 갱신하고 브로드캐스트한다", async () => {
    const {
      useRoommateFilterStore,
      flushRoommateFilterSync,
      ROOMMATE_FILTER_STORAGE_KEY,
    } = await import("../useRoommateFilterStore");

    useRoommateFilterStore.getState().setFilters({
      dormType: "2기숙사",
      smoking: "안 피워요",
    });
    flushRoommateFilterSync();

    expect(useRoommateFilterStore.getState().filters).toEqual({
      dormType: "2기숙사",
      smoking: "안 피워요",
    });
    expect(
      JSON.parse(localStorage.getItem(ROOMMATE_FILTER_STORAGE_KEY) || "{}"),
    ).toEqual({
      dormType: "2기숙사",
      smoking: "안 피워요",
    });
    expect(postMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: {
          filters: {
            dormType: "2기숙사",
            smoking: "안 피워요",
          },
        },
      }),
    );

    useRoommateFilterStore.getState().clearFilters();
    flushRoommateFilterSync();

    expect(useRoommateFilterStore.getState().filters).toEqual({});
    expect(localStorage.getItem(ROOMMATE_FILTER_STORAGE_KEY)).toBeNull();
  });

  it("sessionStorage의 레거시 값을 초기 로드 시 localStorage로 1회 마이그레이션한다", async () => {
    sessionStorage.setItem(
      "roommateSearchFilters",
      JSON.stringify({ dormType: "1기숙사" }),
    );

    const { useRoommateFilterStore, ROOMMATE_FILTER_STORAGE_KEY } =
      await import("../useRoommateFilterStore");

    expect(useRoommateFilterStore.getState().filters).toEqual({
      dormType: "1기숙사",
    });
    expect(
      JSON.parse(localStorage.getItem(ROOMMATE_FILTER_STORAGE_KEY) || "{}"),
    ).toEqual({ dormType: "1기숙사" });
    expect(sessionStorage.getItem(ROOMMATE_FILTER_STORAGE_KEY)).toBeNull();
  });

  it("다른 웹뷰의 브로드캐스트 메시지를 받으면 스토어와 localStorage에 반영한다", async () => {
    const {
      useRoommateFilterStore,
      ROOMMATE_FILTER_CHANNEL_NAME,
      ROOMMATE_FILTER_STORAGE_KEY,
    } = await import("../useRoommateFilterStore");

    const filterChannel = channelInstances.find(
      (ch) => ch.name === ROOMMATE_FILTER_CHANNEL_NAME,
    );
    expect(filterChannel).toBeDefined();

    filterChannel?.onmessage?.({
      data: {
        senderId: "other-webview",
        updatedAt: Date.now() + 1000,
        payload: {
          filters: {
            college: "정보기술대학",
          },
        },
      },
    } as MessageEvent);

    expect(useRoommateFilterStore.getState().filters).toEqual({
      college: "정보기술대학",
    });
    expect(
      JSON.parse(localStorage.getItem(ROOMMATE_FILTER_STORAGE_KEY) || "{}"),
    ).toEqual({
      college: "정보기술대학",
    });
  });
});
