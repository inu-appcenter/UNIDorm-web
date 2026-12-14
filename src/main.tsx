import ReactDOM from "react-dom/client";
import "@/i18n";
import App from "./App";
import "@/styles/portalVariables.css";
import "@/styles/tokens/tokens.css";
import CommonStyles from "@/resources/styles/CommonStyles";
import { initMixpanel } from "@/utils/mixpanel";
import { installVitePreloadErrorRecovery } from "@/utils/chunkLoadRecovery";

initMixpanel();
installVitePreloadErrorRecovery();

ReactDOM.createRoot(document.getElementById("root")!).render(
  // <React.StrictMode>
  <>
    <CommonStyles />
    <App />
  </>,

  // </React.StrictMode>,
);
