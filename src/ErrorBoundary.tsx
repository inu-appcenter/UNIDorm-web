import { Component, type ErrorInfo, type ReactNode } from "react";
import i18n from "@/i18n";
import { tryRecoverFromChunkLoadError } from "@/utils/chunkLoadRecovery";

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

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    tryRecoverFromChunkLoadError(error);
  }

  copyErrorToClipboard = () => {
    const errorText = `
${this.state.error?.name}
${this.state.error?.message}
${this.state.error?.stack}
    `;
    navigator.clipboard.writeText(errorText).then(
      () => alert(i18n.t("common:errorBoundary.copiedAlert")),
      () => alert(i18n.t("common:errorBoundary.copyFailedAlert")),
    );
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "20px", color: "red" }}>
          <h2>{i18n.t("common:errorBoundary.title")}</h2>
          <p>{i18n.t("common:errorBoundary.desc")}</p>
          <pre>{this.state.error?.name}</pre>
          <pre>{this.state.error?.message}</pre>
          <pre>{this.state.error?.stack}</pre>
          <button
            onClick={this.copyErrorToClipboard}
            style={{ marginLeft: "10px" }}
          >
            {i18n.t("common:errorBoundary.copyBtn")}
          </button>
          <br />
          <br />

          <button
            onClick={() => {
              window.location.href = "https://unidorm.inuappcenter.kr/home";
            }}
          >
            {i18n.t("common:errorBoundary.homeBtn")}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
