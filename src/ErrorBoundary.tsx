import { Component, type ErrorInfo, type ReactNode } from "react";
import ErrorFallbackView from "@/components/common/ErrorFallbackView";
import { navigateToHomeSafe } from "@/utils/errorFallback";
import { mixpanelTrack } from "@/utils/mixpanel";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    mixpanelTrack.screenRenderError({
      errorName: error?.name || "Error",
      errorMessage: error?.message || String(error),
      componentStack: errorInfo?.componentStack || undefined,
    });
  }

  handleRetry = () => {
    mixpanelTrack.errorRecoveryClicked("새로고침");
    window.location.reload();
  };

  handleGoHome = () => {
    mixpanelTrack.errorRecoveryClicked("홈으로 이동");
    navigateToHomeSafe(window.location.pathname);
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallbackView
          error={this.state.error}
          onRetry={this.handleRetry}
          onGoHome={this.handleGoHome}
        />
      );
    }

    return this.props.children;
  }
}
