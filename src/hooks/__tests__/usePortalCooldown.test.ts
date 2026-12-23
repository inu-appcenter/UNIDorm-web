import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stateSlots: unknown[] = [];
const cleanups: Array<() => void> = [];
let slotIndex = 0;

vi.mock("react", () => ({
  useState: (initial: unknown) => {
    const idx = slotIndex++;
    if (!(idx in stateSlots)) {
      stateSlots[idx] = typeof initial === "function" ? (initial as () => unknown)() : initial;
    }
    const setState = (next: unknown) => {
      stateSlots[idx] =
        typeof next === "function" ? (next as (prev: unknown) => unknown)(stateSlots[idx]) : next;
    };
    return [stateSlots[idx], setState];
  },
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (typeof cleanup === "function") cleanups.push(cleanup);
  },
  useCallback: <T>(fn: T): T => fn,
}));

import {
  __resetPortalCooldownForTests,
  clearPortalCooldown,
  usePortalCooldown,
} from "../usePortalCooldown";

function createStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
  };
}

function mountHook() {
  stateSlots.length = 0;
  cleanups.length = 0;
  slotIndex = 0;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return usePortalCooldown();
}

function rerenderHook() {
  cleanups.forEach((fn) => fn());
  cleanups.length = 0;
  slotIndex = 0;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return usePortalCooldown();
}

describe("usePortalCooldown", () => {
  let sessionStorageMock: ReturnType<typeof createStorage>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T00:00:00Z"));
    sessionStorageMock = createStorage();
    vi.stubGlobal("window", {
      sessionStorage: sessionStorageMock,
      setInterval,
      clearInterval,
    });
    __resetPortalCooldownForTests();
  });

  afterEach(() => {
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
    __resetPortalCooldownForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("쿨다운 시작 후 언마운트·재마운트해도 sessionStorage로 남은 시간을 유지한다", () => {
    const first = mountHook();
    expect(first.isCoolingDown).toBe(false);
    expect(first.remainingSec).toBe(0);

    first.startCooldown(60);
    expect(sessionStorageMock.getItem("unidorm_portal_cooldown_until")).not.toBeNull();

    // 15초 경과 후 다른 화면에서 새로 마운트된 상황
    cleanups.forEach((fn) => fn());
    vi.advanceTimersByTime(15_000);

    const remounted = mountHook();
    expect(remounted.isCoolingDown).toBe(true);
    expect(remounted.remainingSec).toBe(45);
  });

  it("만료 시간이 지나면 쿨다운이 해제되고 sessionStorage 값이 정리된다", () => {
    const hook = mountHook();
    hook.startCooldown(30);
    expect(sessionStorageMock.getItem("unidorm_portal_cooldown_until")).not.toBeNull();

    vi.advanceTimersByTime(30_000);
    // 첫 렌더의 useEffect가 만료를 감지해 상태를 갱신하고, 다음 렌더에 반영된다.
    rerenderHook();
    const afterExpiry = rerenderHook();
    expect(afterExpiry.isCoolingDown).toBe(false);
    expect(afterExpiry.remainingSec).toBe(0);
    expect(sessionStorageMock.getItem("unidorm_portal_cooldown_until")).toBeNull();
  });

  it("clearPortalCooldown 호출 시 메모리와 sessionStorage 쿨다운이 즉시 해제된다", () => {
    const hook = mountHook();
    hook.startCooldown(60);
    expect(sessionStorageMock.getItem("unidorm_portal_cooldown_until")).not.toBeNull();

    clearPortalCooldown();
    const cleared = rerenderHook();
    expect(cleared.isCoolingDown).toBe(false);
    expect(cleared.remainingSec).toBe(0);
    expect(sessionStorageMock.getItem("unidorm_portal_cooldown_until")).toBeNull();
  });
});
