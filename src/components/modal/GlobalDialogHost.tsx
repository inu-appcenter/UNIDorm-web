import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled, { css } from "styled-components";
import ConfirmDialog from "@/components/modal/ConfirmDialog";
import {
  extractDialogErrorMessage,
  validatePromptValue,
} from "@/components/modal/dialogHelpers";
import {
  useDialogStore,
  type DialogQueueItem,
} from "@/stores/useDialogStore";
import { colors, typography } from "@/styles/tokens";

function canSetSelectionRange(inputType: string): boolean {
  return inputType !== "number" && inputType !== "email";
}

interface ActiveDialogRendererProps {
  item: DialogQueueItem;
  isOpen: boolean;
  onExitComplete: () => void;
}

function ActiveDialogRenderer({
  item,
  isOpen,
  onExitComplete,
}: ActiveDialogRendererProps) {
  const { t } = useTranslation("common");
  const resolveById = useDialogStore((state) => state.resolveById);

  const inputId = useId();
  const errorId = useId();

  const [inputValue, setInputValue] = useState(() =>
    item.kind === "prompt" ? item.options.defaultValue : "",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const focusPromptInput = (moveCaretToEnd: boolean) => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (
      moveCaretToEnd &&
      item.kind === "prompt" &&
      canSetSelectionRange(item.options.inputType) &&
      typeof el.setSelectionRange === "function"
    ) {
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  };

  const handleDismiss = () => {
    if (!isOpen || submittingRef.current) return;

    if (item.kind === "alert") {
      resolveById(item.id, { kind: "alert" });
      return;
    }

    if (item.kind === "confirm") {
      resolveById(item.id, { kind: "confirm", value: false });
      return;
    }

    resolveById(item.id, { kind: "prompt", value: null });
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;

    if (item.kind === "prompt") {
      submittingRef.current = true;
      setIsSubmitting(true);
      setErrorMessage(null);

      const result = await validatePromptValue(inputValue, item.options, {
        emptyInputError: t("dialog.emptyInputError"),
        maxLengthError: (max) => t("dialog.maxLengthError", { max }),
        fallbackError: t("dialog.actionFailedError"),
      });

      if (!result.valid) {
        if (mountedRef.current) {
          setErrorMessage(result.error);
          setIsSubmitting(false);
          submittingRef.current = false;
          focusPromptInput(false);
        }
        return;
      }

      if (item.options.onConfirm) {
        try {
          await item.options.onConfirm(result.value);
        } catch (error) {
          if (mountedRef.current) {
            setErrorMessage(
              extractDialogErrorMessage(error, t("dialog.actionFailedError")),
            );
            setIsSubmitting(false);
            submittingRef.current = false;
            focusPromptInput(false);
          }
          return;
        }
      }

      if (mountedRef.current) {
        submittingRef.current = false;
        resolveById(item.id, { kind: "prompt", value: result.value });
      }
      return;
    }

    if (item.options.onConfirm) {
      submittingRef.current = true;
      setIsSubmitting(true);
      setErrorMessage(null);

      try {
        await item.options.onConfirm();
      } catch (error) {
        if (mountedRef.current) {
          setErrorMessage(
            extractDialogErrorMessage(error, t("dialog.actionFailedError")),
          );
          setIsSubmitting(false);
          submittingRef.current = false;
        }
        return;
      }
    }

    if (mountedRef.current) {
      submittingRef.current = false;
      resolveById(
        item.id,
        item.kind === "confirm"
          ? { kind: "confirm", value: true }
          : { kind: "alert" },
      );
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setInputValue(e.target.value);
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const handleInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    if (item.kind !== "prompt") return;
    if (e.nativeEvent.isComposing) return;

    if (item.options.inputType === "textarea") {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void handleConfirm();
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      void handleConfirm();
    }
  };

  const setInputEl = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
    inputRef.current = el;
  };

  const isTwoButton = item.kind === "confirm" || item.kind === "prompt";
  const hasBodyContent = Boolean(
    item.options.content || item.kind === "prompt" || errorMessage,
  );

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={handleDismiss}
      onExitComplete={onExitComplete}
      title={item.options.title}
      description={item.options.description}
      ariaLabel={t("dialog.defaultAriaLabel")}
      closeOnOverlayClick={item.options.closeOnOverlayClick}
      closeOnEscape={item.options.closeOnEscape}
      closeOnBack={item.options.closeOnBack}
      onOpenAutoFocus={
        item.kind === "prompt"
          ? (event) => {
              event.preventDefault();
              focusPromptInput(true);
            }
          : undefined
      }
      secondaryButton={
        isTwoButton
          ? {
              text: item.options.cancelText ?? t("actions.cancel"),
              variant: item.options.cancelVariant,
              disabled: isSubmitting,
              onClick: handleDismiss,
            }
          : undefined
      }
      primaryButton={{
        text: item.options.confirmText ?? t("actions.confirm"),
        variant: item.options.confirmVariant,
        loading: isSubmitting,
        onClick: () => {
          void handleConfirm();
        },
      }}
    >
      {hasBodyContent && (
        <>
          {item.options.content}

          {item.kind === "prompt" && (
            <PromptField>
              {item.options.inputLabel && (
                <InputLabel htmlFor={inputId}>
                  {item.options.inputLabel}
                </InputLabel>
              )}

              {item.options.inputType === "textarea" ? (
                <StyledTextarea
                  ref={setInputEl}
                  id={inputId}
                  value={inputValue}
                  placeholder={item.options.placeholder}
                  maxLength={item.options.maxLength}
                  disabled={isSubmitting}
                  $hasError={Boolean(errorMessage)}
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? errorId : undefined}
                  onChange={handleInputChange}
                  onKeyDown={handleInputKeyDown}
                />
              ) : (
                <StyledInput
                  ref={setInputEl}
                  id={inputId}
                  type={item.options.inputType}
                  value={inputValue}
                  placeholder={item.options.placeholder}
                  maxLength={item.options.maxLength}
                  disabled={isSubmitting}
                  $hasError={Boolean(errorMessage)}
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? errorId : undefined}
                  onChange={handleInputChange}
                  onKeyDown={handleInputKeyDown}
                />
              )}

              {(errorMessage || typeof item.options.maxLength === "number") && (
                <MetaRow>
                  {errorMessage ? (
                    <InlineError id={errorId} role="alert">
                      {errorMessage}
                    </InlineError>
                  ) : (
                    <span />
                  )}

                  {typeof item.options.maxLength === "number" && (
                    <CharCounter>
                      {inputValue.length} / {item.options.maxLength}
                    </CharCounter>
                  )}
                </MetaRow>
              )}
            </PromptField>
          )}

          {item.kind !== "prompt" && errorMessage && (
            <InlineError role="alert">{errorMessage}</InlineError>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}

export default function GlobalDialogHost() {
  const activeItem = useDialogStore((state) => state.queue[0] ?? null);
  const [renderedItem, setRenderedItem] = useState<DialogQueueItem | null>(
    activeItem,
  );

  if (activeItem && activeItem.id !== renderedItem?.id) {
    setRenderedItem(activeItem);
  }

  useEffect(() => {
    const handlePopState = () => {
      useDialogStore.getState().closeAll();
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  if (!renderedItem) return null;

  const isCurrentOpen = Boolean(activeItem && activeItem.id === renderedItem.id);

  return (
    <ActiveDialogRenderer
      key={renderedItem.id}
      item={renderedItem}
      isOpen={isCurrentOpen}
      onExitComplete={() => {
        setRenderedItem((prev) =>
          prev?.id === renderedItem.id && !useDialogStore.getState().queue[0]
            ? null
            : prev,
        );
      }}
    />
  );
}

const PromptField = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
`;

const InputLabel = styled.label`
  ${typography.label2}
  font-weight: 600;
  line-height: 1.4;
  color: ${colors.text.text1};
  text-align: left;
  word-break: keep-all;
`;

const fieldStyles = css<{ $hasError: boolean }>`
  width: 100%;
  box-sizing: border-box;
  font-family: inherit;
  font-size: 16px;
  line-height: 1.5;
  color: ${colors.text.text1};
  background-color: ${colors.bg.bg2};
  border: 1.5px solid
    ${({ $hasError }) =>
      $hasError ? colors.status.destructive : colors.gray.gray200};
  border-radius: 10px;
  padding: 12px 14px;
  transition:
    border-color 150ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 150ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &::placeholder {
    color: ${colors.text.text3};
  }

  &:focus {
    outline: none;
    background-color: ${colors.bg.bg1};
    border-color: ${({ $hasError }) =>
      $hasError ? colors.status.destructive : colors.main.main1};
    box-shadow: 0 0 0 3px
      ${({ $hasError }) =>
        $hasError ? "rgba(255, 66, 66, 0.12)" : colors.blue.blue100};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const StyledInput = styled.input<{ $hasError: boolean }>`
  ${fieldStyles}
`;

const StyledTextarea = styled.textarea<{ $hasError: boolean }>`
  ${fieldStyles}
  min-height: 96px;
  resize: vertical;
`;

const MetaRow = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

const InlineError = styled.p`
  margin: 0;
  min-width: 0;
  flex: 1;
  ${typography.caption1}
  line-height: 1.4;
  color: ${colors.status.destructive};
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

const CharCounter = styled.span`
  flex-shrink: 0;
  ${typography.caption1}
  line-height: 1.4;
  color: ${colors.text.text3};
  font-variant-numeric: tabular-nums;
`;
