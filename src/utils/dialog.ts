import { useDialogStore } from "@/stores/useDialogStore";
import type {
  AlertDialogOptions,
  ConfirmDialogOptions,
  PromptDialogOptions,
} from "@/components/modal/dialogHelpers";

export const dialog = {
  alert: (input: string | AlertDialogOptions): Promise<void> =>
    useDialogStore.getState().openAlert(input),
  confirm: (input: string | ConfirmDialogOptions): Promise<boolean> =>
    useDialogStore.getState().openConfirm(input),
  prompt: (input: string | PromptDialogOptions): Promise<string | null> =>
    useDialogStore.getState().openPrompt(input),
  closeAll: (): void => useDialogStore.getState().closeAll(),
} as const;

export type {
  AlertDialogOptions,
  ConfirmDialogOptions,
  PromptDialogOptions,
  DialogInputType,
  DialogButtonVariant,
  BaseDialogOptions,
} from "@/components/modal/dialogHelpers";
