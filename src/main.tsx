import ReactDOM from "react-dom/client";
import "@/i18n";
import App from "./App";
import "@/styles/portalVariables.css";
import "@/styles/tokens/tokens.css";
import CommonStyles from "@/resources/styles/CommonStyles";
import { initMixpanel, mixpanelTrack } from "@/utils/mixpanel";
import { installVitePreloadErrorRecovery } from "@/utils/chunkLoadRecovery";

initMixpanel();
installVitePreloadErrorRecovery();

if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    mixpanelTrack.globalRuntimeError({
      source: "스크립트 오류",
      errorName: event.error?.name || "Error",
      errorMessage: event.message || String(event.error ?? "알 수 없는 오류"),
      fileName: event.filename || undefined,
      lineNumber: event.lineno || undefined,
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    mixpanelTrack.globalRuntimeError({
      source: "미처리 프로미스",
      errorName: reason instanceof Error ? reason.name : "UnhandledRejection",
      errorMessage: reason instanceof Error ? reason.message : String(reason ?? "알 수 없는 오류"),
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  // <React.StrictMode>
  <>
    <CommonStyles />
    <App />
  </>,

  // </React.StrictMode>,
);
