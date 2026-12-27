import { create } from "zustand";
import {
  broadcastSync,
  flushBroadcastSync,
} from "@/stores/middleware/broadcastSync";

export type RoommateSearchFilterValue = string | string[] | null | undefined;
export type RoommateSearchFilters = Record<string, RoommateSearchFilterValue>;

const STORAGE_KEY = "roommateSearchFilters";
const CHANNEL_NAME = "roommate-search-filters";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseFilters(raw: string | null): RoommateSearchFilters | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    return parsed as RoommateSearchFilters;
  } catch {
    return null;
  }
}

export function loadInitialRoommateFilters(): RoommateSearchFilters {
  if (typeof window === "undefined") return {};

  try {
    const localFilters = parseFilters(window.localStorage.getItem(STORAGE_KEY));
    if (localFilters) {
      return localFilters;
    }

    const legacySessionRaw = window.sessionStorage.getItem(STORAGE_KEY);
    const legacyFilters = parseFilters(legacySessionRaw);
    if (legacyFilters) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(legacyFilters));
      window.sessionStorage.removeItem(STORAGE_KEY);
      return legacyFilters;
    }
  } catch {
    return {};
  }

  return {};
}

function persistRoommateFilters(filters: RoommateSearchFilters): void {
  if (typeof window === "undefined") return;

  try {
    const hasEntries = Object.keys(filters).length > 0;
    if (!hasEntries) {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 저장소 접근 불가 환경(프라이빗 모드 등)에서는 메모리 상태만 유지
  }
}

interface RoommateFilterStoreState {
  filters: RoommateSearchFilters;
  setFilters: (filters: RoommateSearchFilters) => void;
  clearFilters: () => void;
}

export const useRoommateFilterStore = create<RoommateFilterStoreState>()(
  broadcastSync<RoommateFilterStoreState>({
    name: CHANNEL_NAME,
    partialize: (state) => ({ filters: state.filters }),
    onReceive: (partial) => {
      if (partial.filters && isPlainObject(partial.filters)) {
        persistRoommateFilters(partial.filters);
      }
    },
  })((set) => ({
    filters: loadInitialRoommateFilters(),
    setFilters: (filters) => {
      const normalized = isPlainObject(filters) ? { ...filters } : {};
      persistRoommateFilters(normalized);
      set({ filters: normalized });
    },
    clearFilters: () => {
      persistRoommateFilters({});
      set({ filters: {} });
    },
  })),
);

export function flushRoommateFilterSync(): void {
  flushBroadcastSync(CHANNEL_NAME);
}

export const ROOMMATE_FILTER_STORAGE_KEY = STORAGE_KEY;
export const ROOMMATE_FILTER_CHANNEL_NAME = CHANNEL_NAME;
