import type { ReactNode } from "react";
import type { CapsuleButtonVariant } from "@/components/common/CapsuleButton";

export type DialogInputType =
  | "text"
  | "textarea"
  | "number"
  | "password"
  | "email"
  | "tel";

export interface BaseDialogOptions {
  title?: string;
  description?: ReactNode;
  content?: ReactNode;
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  closeOnBack?: boolean;
  dedupeKey?: string;
}

export interface AlertDialogOptions extends BaseDialogOptions {
  confirmText?: string;
  confirmVariant?: CapsuleButtonVariant;
  onConfirm?: () => void | Promise<void>;
}

export interface ConfirmDialogOptions extends BaseDialogOptions {
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: CapsuleButtonVariant;
  cancelVariant?: CapsuleButtonVariant;
  onConfirm?: () => void | Promise<void>;
}

export interface PromptDialogOptions extends BaseDialogOptions {
  defaultValue?: string;
  placeholder?: string;
  inputLabel?: string;
  inputType?: DialogInputType;
  maxLength?: number;
  trim?: boolean;
  allowEmpty?: boolean;
  validate?: (
    value: string,
  ) => string | null | undefined | Promise<string | null | undefined>;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: CapsuleButtonVariant;
  cancelVariant?: CapsuleButtonVariant;
  onConfirm?: (value: string) => void | Promise<void>;
}

export interface NormalizedAlertOptions extends AlertDialogOptions {
  confirmVariant: CapsuleButtonVariant;
  closeOnOverlayClick: boolean;
  closeOnEscape: boolean;
  closeOnBack: boolean;
}

export interface NormalizedConfirmOptions extends ConfirmDialogOptions {
  confirmVariant: CapsuleButtonVariant;
  cancelVariant: CapsuleButtonVariant;
  closeOnOverlayClick: boolean;
  closeOnEscape: boolean;
  closeOnBack: boolean;
}

export interface NormalizedPromptOptions extends PromptDialogOptions {
  defaultValue: string;
  inputType: DialogInputType;
  trim: boolean;
  allowEmpty: boolean;
  confirmVariant: CapsuleButtonVariant;
  cancelVariant: CapsuleButtonVariant;
  closeOnOverlayClick: boolean;
  closeOnEscape: boolean;
  closeOnBack: boolean;
}

export interface PromptValidationMessages {
  emptyInputError: string;
  maxLengthError: (max: number) => string;
  fallbackError: string;
}

export type PromptValidationResult =
  | { valid: true; value: string }
  | { valid: false; error: string };

export function normalizeAlertOptions(
  input: string | AlertDialogOptions,
): NormalizedAlertOptions {
  const raw = typeof input === "string" ? { description: input } : input;
  const closeOnOverlayClick = raw.closeOnOverlayClick ?? true;

  return {
    ...raw,
    confirmVariant: raw.confirmVariant ?? "brand",
    closeOnOverlayClick,
    closeOnEscape: raw.closeOnEscape ?? true,
    closeOnBack: raw.closeOnBack ?? true,
  };
}

export function normalizeConfirmOptions(
  input: string | ConfirmDialogOptions,
): NormalizedConfirmOptions {
  const raw = typeof input === "string" ? { description: input } : input;
  const closeOnOverlayClick = raw.closeOnOverlayClick ?? true;

  return {
    ...raw,
    confirmVariant: raw.confirmVariant ?? "brand",
    cancelVariant: raw.cancelVariant ?? "secondary",
    closeOnOverlayClick,
    closeOnEscape: raw.closeOnEscape ?? true,
    closeOnBack: raw.closeOnBack ?? true,
  };
}

export function normalizePromptOptions(
  input: string | PromptDialogOptions,
): NormalizedPromptOptions {
  const raw = typeof input === "string" ? { description: input } : input;

  return {
    ...raw,
    defaultValue: raw.defaultValue ?? "",
    inputType: raw.inputType ?? "text",
    trim: raw.trim ?? true,
    allowEmpty: raw.allowEmpty ?? false,
    confirmVariant: raw.confirmVariant ?? "brand",
    cancelVariant: raw.cancelVariant ?? "secondary",
    closeOnOverlayClick: raw.closeOnOverlayClick ?? false,
    closeOnEscape: raw.closeOnEscape ?? true,
    closeOnBack: raw.closeOnBack ?? true,
  };
}

export function extractDialogErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: unknown }).response;
    if (typeof response === "object" && response !== null && "data" in response) {
      const data = (response as { data?: unknown }).data;
      if (typeof data === "object" && data !== null && "message" in data) {
        const message = (data as { message?: unknown }).message;
        if (typeof message === "string" && message.trim().length > 0) {
          return message.trim();
        }
      }
    }
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }

  return fallback;
}

export async function validatePromptValue(
  rawValue: string,
  options: Pick<
    NormalizedPromptOptions,
    "trim" | "allowEmpty" | "maxLength" | "validate"
  >,
  messages: PromptValidationMessages,
): Promise<PromptValidationResult> {
  const candidate = options.trim ? rawValue.trim() : rawValue;

  if (!options.allowEmpty && candidate.length === 0) {
    return { valid: false, error: messages.emptyInputError };
  }

  if (
    typeof options.maxLength === "number" &&
    options.maxLength >= 0 &&
    candidate.length > options.maxLength
  ) {
    return { valid: false, error: messages.maxLengthError(options.maxLength) };
  }

  if (options.validate) {
    try {
      const customError = await options.validate(candidate);
      if (typeof customError === "string" && customError.trim().length > 0) {
        return { valid: false, error: customError.trim() };
      }
    } catch (error) {
      return {
        valid: false,
        error: extractDialogErrorMessage(error, messages.fallbackError),
      };
    }
  }

  return { valid: true, value: candidate };
}
