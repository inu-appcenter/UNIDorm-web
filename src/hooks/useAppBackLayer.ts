import { useEffect, useRef } from "react";
import { appBridge } from "@/utils/appBridgeAdapter";

/**
 * 모달·바텀시트·스텝 UI처럼 URL 변경 없이 열려 있는 뎁스를 앱 브릿지에 등록한다.
 * active가 true인 동안 네이티브의 예측 뒤로가기를 일시 비활성화하고,
 * 시스템 뒤로가기 입력 시 onBack을 호출해 해당 뎁스를 닫는다.
 */
export function useAppBackLayer(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return appBridge.registerBackLayer(() => {
      onBackRef.current();
      return true;
    });
  }, [active]);
}
