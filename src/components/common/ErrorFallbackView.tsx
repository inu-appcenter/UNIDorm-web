import { useEffect, useRef, useState } from "react";
import styled, { keyframes } from "styled-components";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Copy } from "lucide-react";
import comfortMascot from "@/assets/눈물 닦아주는 횃불이.webp";
import SquareButton from "@/components/common/SquareButton";
import { colors, typography } from "@/styles/tokens";
import { formatErrorReport } from "@/utils/errorFallback";
import { mixpanelTrack } from "@/utils/mixpanel";

export interface ErrorFallbackViewProps {
  error: Error | null;
  onRetry: () => void;
  onGoHome: () => void;
}

type CopyStatus = "idle" | "copied" | "failed";

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      mixpanelTrack.shareOrCopyFailed({
        method: "클립보드 복사",
        location: "오류 복구 화면",
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      // 클립보드 권한 제한 환경에서는 아래 textarea 선택 복사로 폴백합니다.
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";

  document.body.appendChild(textarea);
  textarea.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export default function ErrorFallbackView({
  error,
  onRetry,
  onGoHome,
}: ErrorFallbackViewProps) {
  const { t } = useTranslation("common");
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const currentPathname =
    typeof window !== "undefined" ? window.location.pathname : "";
  const errorReport = formatErrorReport(error, currentPathname);

  const handleCopyError = async () => {
    const copied = await copyTextWithFallback(errorReport);
    setCopyStatus(copied ? "copied" : "failed");

    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <PageShell role="alert" aria-live="polite">
      <ContentColumn>
        <CenterSection>
          <MascotImage
            src={comfortMascot}
            alt={t("errorBoundary.illustrationAlt")}
          />

          <Title>{t("errorBoundary.title")}</Title>
          <Description>{t("errorBoundary.desc")}</Description>

          <DetailsSection>
            <DetailsToggleButton
              type="button"
              aria-expanded={isDetailsOpen}
              aria-controls="error-boundary-details"
              onClick={() => setIsDetailsOpen((prev) => !prev)}
            >
              <span>
                {isDetailsOpen
                  ? t("errorBoundary.detailsHideBtn")
                  : t("errorBoundary.detailsShowBtn")}
              </span>
              <ToggleChevron $open={isDetailsOpen} aria-hidden="true">
                <ChevronDown size={16} strokeWidth={2.2} />
              </ToggleChevron>
            </DetailsToggleButton>

            {isDetailsOpen && (
              <DetailsPanel id="error-boundary-details">
                <DetailsHint>{t("errorBoundary.detailsHint")}</DetailsHint>
                <ErrorCodeBox>{errorReport}</ErrorCodeBox>
                <CopyRow>
                  <CopyActionButton type="button" onClick={handleCopyError}>
                    {copyStatus === "copied" ? (
                      <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                    ) : (
                      <Copy size={15} strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>
                      {copyStatus === "copied"
                        ? t("errorBoundary.copiedAlert")
                        : t("errorBoundary.copyBtn")}
                    </span>
                  </CopyActionButton>
                  {copyStatus === "failed" && (
                    <CopyStatusText role="status">
                      {t("errorBoundary.copyFailedAlert")}
                    </CopyStatusText>
                  )}
                </CopyRow>
              </DetailsPanel>
            )}
          </DetailsSection>
        </CenterSection>

        <ActionFooter>
          <PrimaryActionButton
            text={t("errorBoundary.homeBtn")}
            variant="primary"
            onClick={onGoHome}
          />
          <RetrySquareButton
            text={t("errorBoundary.retryBtn")}
            variant="secondary"
            onClick={onRetry}
          />
        </ActionFooter>
      </ContentColumn>
    </PageShell>
  );
}

const fadeInUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const PageShell = styled.main`
  min-height: 100dvh;
  width: 100%;
  background-color: ${colors.bg.bg1};
  color: ${colors.text.text1};
  display: flex;
  flex-direction: column;
  align-items: center;
  box-sizing: border-box;
`;

const ContentColumn = styled.div`
  width: 100%;
  max-width: 440px;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding-top: calc(24px + var(--safe-area-top, 0px));
  padding-left: calc(20px + var(--safe-area-left, 0px));
  padding-right: calc(20px + var(--safe-area-right, 0px));
`;

const CenterSection = styled.section`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 24px 0 32px;
  animation: ${fadeInUp} 300ms cubic-bezier(0.16, 1, 0.3, 1) both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const MascotImage = styled.img`
  width: 148px;
  max-width: 42vw;
  height: auto;
  object-fit: contain;
  margin-bottom: 24px;
  pointer-events: none;
  user-select: none;
`;

const Title = styled.h1`
  ${typography.heading1}
  color: ${colors.text.text1};
  margin: 0 0 10px;
  word-break: keep-all;
`;

const Description = styled.p`
  ${typography.body2Normal}
  color: ${colors.text.text2};
  margin: 0;
  white-space: pre-line;
  word-break: keep-all;
`;

const DetailsSection = styled.div`
  width: 100%;
  margin-top: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const DetailsToggleButton = styled.button`
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: 10px;
  background-color: transparent;
  color: ${colors.text.text2};
  ${typography.label2}
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.16s ease,
    transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background-color: ${colors.bg.bg2};
  }

  &:active {
    transform: scale(0.985);
  }
`;

const ToggleChevron = styled.span<{ $open: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  transform: rotate(${({ $open }) => ($open ? "180deg" : "0deg")});

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const DetailsPanel = styled.div`
  width: 100%;
  margin-top: 8px;
  padding: 14px;
  box-sizing: border-box;
  background-color: ${colors.bg.bg2};
  border: 1px solid ${colors.gray.gray100};
  border-radius: 12px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const DetailsHint = styled.p`
  ${typography.caption1}
  color: ${colors.text.text2};
  margin: 0;
  word-break: keep-all;
`;

const ErrorCodeBox = styled.pre`
  margin: 0;
  padding: 12px;
  max-height: 160px;
  overflow: auto;
  background-color: ${colors.bg.bg1};
  border: 1px solid ${colors.gray.gray100};
  border-radius: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  color: ${colors.text.text2};
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
`;

const CopyRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
`;

const CopyActionButton = styled.button`
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid ${colors.gray.gray200};
  border-radius: 8px;
  background-color: ${colors.bg.bg1};
  color: ${colors.text.text1};
  ${typography.label2}
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.16s ease,
    transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background-color: ${colors.gray.gray50};
  }

  &:active {
    transform: scale(0.985);
  }
`;

const CopyStatusText = styled.span`
  ${typography.caption1}
  color: ${colors.status.destructive};
  word-break: keep-all;
`;

const ActionFooter = styled.footer`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 0 calc(20px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
`;

const PrimaryActionButton = styled(SquareButton)`
  border-radius: 12px;
  transition:
    background-color 0.16s ease,
    transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);

  &:active:not(:disabled) {
    transform: scale(0.985);
  }
`;

const RetrySquareButton = styled(SquareButton)`
  border-radius: 12px;
  background-color: ${colors.gray.gray100};
  color: ${colors.text.text1};
  transition:
    background-color 0.16s ease,
    transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover:not(:disabled) {
    background-color: ${colors.gray.gray200};
  }

  &:active:not(:disabled) {
    transform: scale(0.985);
  }
`;
