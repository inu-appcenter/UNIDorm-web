import { ButtonHTMLAttributes, ReactNode } from "react";
import styled, { css, keyframes } from "styled-components";
import Ripple from "@/components/common/Ripple";
import { colors, typography } from "@/styles/tokens";

export type ButtonVariant = "primary" | "secondary" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

function getRippleColor(variant: ButtonVariant): string {
  if (variant === "secondary") {
    return "rgba(0, 0, 0, 0.06)";
  }
  return "rgba(255, 255, 255, 0.24)";
}

export default function Button({
  variant = "primary",
  fullWidth = false,
  loading = false,
  leftIcon,
  rightIcon,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <StyledButton
      type={type}
      $variant={variant}
      $fullWidth={fullWidth}
      $loading={loading}
      disabled={isDisabled}
      {...rest}
    >
      {!isDisabled && <Ripple color={getRippleColor(variant)} />}
      <ContentWrapper>
        {loading && <Spinner />}
        {!loading && leftIcon}
        {children}
        {!loading && rightIcon}
      </ContentWrapper>
    </StyledButton>
  );
}

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const StyledButton = styled.button<{
  $variant: ButtonVariant;
  $fullWidth: boolean;
  $loading: boolean;
}>`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${({ $fullWidth }) => ($fullWidth ? "100%" : "auto")};
  min-width: 0;
  min-height: 48px;
  padding: 12px 20px;
  border: none;
  border-radius: 12px;
  box-sizing: border-box;
  ${typography.body1Normal}
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
  overflow: hidden;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    transform 120ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 150ms ease,
    filter 150ms ease;

  ${({ $variant }) =>
    $variant === "primary"
      ? css`
          background-color: ${colors.main.main2};
          color: ${colors.gray.gray0};

          @media (hover: hover) and (pointer: fine) {
            &:hover:not(:disabled) {
              background-color: ${colors.cta.hover};
            }
          }
        `
      : $variant === "danger"
        ? css`
            background-color: ${colors.status.destructive};
            color: ${colors.gray.gray0};

            @media (hover: hover) and (pointer: fine) {
              &:hover:not(:disabled) {
                filter: brightness(0.93);
              }
            }
          `
        : css`
            background-color: ${colors.gray.gray100};
            color: ${colors.text.text1};

            @media (hover: hover) and (pointer: fine) {
              &:hover:not(:disabled) {
                background-color: ${colors.gray.gray200};
              }
            }
          `}

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:focus-visible {
    box-shadow: 0 0 0 3px ${colors.blue.blue100};
  }

  ${({ $loading }) =>
    $loading
      ? css`
          pointer-events: none;
          cursor: progress;
          opacity: 0.9;
        `
      : css`
          &:disabled {
            background-color: ${colors.cta.disabled};
            color: ${colors.gray.gray0};
            cursor: not-allowed;
            transform: none;
          }
        `}
`;

const ContentWrapper = styled.span`
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Spinner = styled.span`
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-right-color: transparent;
  flex-shrink: 0;
  animation: ${spin} 0.75s linear infinite;
`;
