import { create } from "zustand";
import {
  normalizeAlertOptions,
  normalizeConfirmOptions,
  normalizePromptOptions,
  type AlertDialogOptions,
  type ConfirmDialogOptions,
  type NormalizedAlertOptions,
  type NormalizedConfirmOptions,
  type NormalizedPromptOptions,
  type PromptDialogOptions,
} from "@/components/modal/dialogHelpers";

export interface AlertDialogItem {
  id: number;
  kind: "alert";
  options: NormalizedAlertOptions;
  resolvers: Array<() => void>;
}

export interface ConfirmDialogItem {
  id: number;
  kind: "confirm";
  options: NormalizedConfirmOptions;
  resolvers: Array<(value: boolean) => void>;
}

export interface PromptDialogItem {
  id: number;
  kind: "prompt";
  options: NormalizedPromptOptions;
  resolvers: Array<(value: string | null) => void>;
}

export type DialogQueueItem =
  | AlertDialogItem
  | ConfirmDialogItem
  | PromptDialogItem;

export type DialogOutcome =
  | { kind: "alert" }
  | { kind: "confirm"; value: boolean }
  | { kind: "prompt"; value: string | null };

interface DialogStoreState {
  queue: DialogQueueItem[];
  openAlert: (input: string | AlertDialogOptions) => Promise<void>;
  openConfirm: (input: string | ConfirmDialogOptions) => Promise<boolean>;
  openPrompt: (input: string | PromptDialogOptions) => Promise<string | null>;
  resolveById: (id: number, outcome: DialogOutcome) => void;
  closeAll: () => void;
}

let nextDialogId = 1;

function resolveItem(item: DialogQueueItem, outcome: DialogOutcome): void {
  if (item.kind === "alert") {
    for (const resolve of item.resolvers) {
      resolve();
    }
    return;
  }

  if (item.kind === "confirm") {
    const value = outcome.kind === "confirm" ? outcome.value : false;
    for (const resolve of item.resolvers) {
      resolve(value);
    }
    return;
  }

  const value = outcome.kind === "prompt" ? outcome.value : null;
  for (const resolve of item.resolvers) {
    resolve(value);
  }
}

export const useDialogStore = create<DialogStoreState>((set) => ({
  queue: [],

  openAlert: (input) => {
    const options = normalizeAlertOptions(input);
    const dedupeKey = options.dedupeKey;

    return new Promise<void>((resolve) => {
      set((state) => {
        if (dedupeKey) {
          const existingIdx = state.queue.findIndex(
            (item) =>
              item.kind === "alert" && item.options.dedupeKey === dedupeKey,
          );
          if (existingIdx !== -1) {
            const existing = state.queue[existingIdx] as AlertDialogItem;
            const updatedQueue = [...state.queue];
            updatedQueue[existingIdx] = {
              ...existing,
              resolvers: [...existing.resolvers, resolve],
            };
            return { queue: updatedQueue };
          }
        }

        const item: AlertDialogItem = {
          id: nextDialogId++,
          kind: "alert",
          options,
          resolvers: [resolve],
        };
        return { queue: [...state.queue, item] };
      });
    });
  },

  openConfirm: (input) => {
    const options = normalizeConfirmOptions(input);
    const dedupeKey = options.dedupeKey;

    return new Promise<boolean>((resolve) => {
      set((state) => {
        if (dedupeKey) {
          const existingIdx = state.queue.findIndex(
            (item) =>
              item.kind === "confirm" && item.options.dedupeKey === dedupeKey,
          );
          if (existingIdx !== -1) {
            const existing = state.queue[existingIdx] as ConfirmDialogItem;
            const updatedQueue = [...state.queue];
            updatedQueue[existingIdx] = {
              ...existing,
              resolvers: [...existing.resolvers, resolve],
            };
            return { queue: updatedQueue };
          }
        }

        const item: ConfirmDialogItem = {
          id: nextDialogId++,
          kind: "confirm",
          options,
          resolvers: [resolve],
        };
        return { queue: [...state.queue, item] };
      });
    });
  },

  openPrompt: (input) => {
    const options = normalizePromptOptions(input);
    const dedupeKey = options.dedupeKey;

    return new Promise<string | null>((resolve) => {
      set((state) => {
        if (dedupeKey) {
          const existingIdx = state.queue.findIndex(
            (item) =>
              item.kind === "prompt" && item.options.dedupeKey === dedupeKey,
          );
          if (existingIdx !== -1) {
            const existing = state.queue[existingIdx] as PromptDialogItem;
            const updatedQueue = [...state.queue];
            updatedQueue[existingIdx] = {
              ...existing,
              resolvers: [...existing.resolvers, resolve],
            };
            return { queue: updatedQueue };
          }
        }

        const item: PromptDialogItem = {
          id: nextDialogId++,
          kind: "prompt",
          options,
          resolvers: [resolve],
        };
        return { queue: [...state.queue, item] };
      });
    });
  },

  resolveById: (id, outcome) => {
    let targetItem: DialogQueueItem | null = null;

    set((state) => {
      const idx = state.queue.findIndex((item) => item.id === id);
      if (idx === -1) return state;

      const candidate = state.queue[idx];
      if (candidate.kind !== outcome.kind) return state;

      targetItem = candidate;
      return {
        queue: state.queue.filter((item) => item.id !== id),
      };
    });

    if (targetItem) {
      resolveItem(targetItem, outcome);
    }
  },

  closeAll: () => {
    let snapshot: DialogQueueItem[] = [];

    set((state) => {
      if (state.queue.length === 0) return state;
      snapshot = state.queue;
      return { queue: [] };
    });

    for (const item of snapshot) {
      if (item.kind === "alert") {
        resolveItem(item, { kind: "alert" });
      } else if (item.kind === "confirm") {
        resolveItem(item, { kind: "confirm", value: false });
      } else {
        resolveItem(item, { kind: "prompt", value: null });
      }
    }
  },
}));
