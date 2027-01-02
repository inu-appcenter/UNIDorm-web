import { RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { router } from "./routes/Router";
import { queryClient } from "./queryClient";
import { installLanguageSync } from "./stores/useLanguageStore";
import { installServerDataSync } from "./utils/serverDataSync";
import GlobalDialogHost from "./components/modal/GlobalDialogHost";
import "./index.css";
import "./init";

// 쓰기 성공·화면 복귀 시 화면 데이터 자동 재조회 (src/utils/serverDataSync.ts)
installServerDataSync(queryClient);
// 다중 웹뷰 언어 설정 브로드캐스트 구독 및 복귀 시 동기화 (src/stores/useLanguageStore.ts)
installLanguageSync();

function App() {
  return (
    // RouterProvider 전체를 QueryClientProvider로 래핑
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <GlobalDialogHost />
    </QueryClientProvider>
  );
}

export default App;
