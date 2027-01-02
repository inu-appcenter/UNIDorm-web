type TrackFn = (eventName: string, properties?: Record<string, unknown>) => void;

export function createAuthTrackers(track: TrackFn) {
  return {
    onboardingLanguageSelected: (language: string) => {
      track("온보딩 언어 선택", { 선택_언어: language });
    },
    onboardingStepChanged: (params: {
      fromStep: number;
      toStep: number;
      method: "버튼" | "스와이프" | "뒤로가기";
    }) => {
      track("온보딩 단계 이동", {
        이전_단계: params.fromStep + 1,
        이동_단계: params.toStep + 1,
        이동_방식: params.method,
      });
    },
    onboardingSkipped: (step: number) => {
      track("온보딩 건너뛰기", { 이탈_단계: step + 1 });
    },
    onboardingCompleted: (language: string) => {
      track("온보딩 완료", { 선택_언어: language });
    },
    loginCompleted: (params: {
      loginType: "포털 계정" | "신입생 임시 계정";
      isPortalReauth?: boolean;
    }) => {
      track("로그인 완료", {
        로그인_유형: params.loginType,
        ...(params.isPortalReauth !== undefined && {
          포털_재인증_여부: params.isPortalReauth,
        }),
      });
    },
    loginFailed: (params: {
      loginType: "포털 계정" | "신입생 임시 계정";
      httpStatus?: number;
      isPortalReauth?: boolean;
    }) => {
      track("로그인 실패", {
        로그인_유형: params.loginType,
        ...(params.httpStatus !== undefined && { HTTP_상태코드: params.httpStatus }),
        ...(params.isPortalReauth !== undefined && {
          포털_재인증_여부: params.isPortalReauth,
        }),
      });
    },
    freshmanSignupCompleted: () => {
      track("신입생 회원가입 완료");
    },
    freshmanSignupFailed: (httpStatus?: number) => {
      track("신입생 회원가입 실패", {
        ...(httpStatus !== undefined && { HTTP_상태코드: httpStatus }),
      });
    },
    freshmanMigrationCompleted: () => {
      track("신입생 계정 통합 완료");
    },
    freshmanMigrationFailed: (httpStatus?: number) => {
      track("신입생 계정 통합 실패", {
        ...(httpStatus !== undefined && { HTTP_상태코드: httpStatus }),
      });
    },
    agreementDocumentOpened: (agreementType: "이용약관" | "개인정보처리방침") => {
      track("약관 문서 열람", { 약관_유형: agreementType });
    },
    agreementSubmitted: (allAgreed: boolean) => {
      track("약관 동의 완료", { 전체_동의_여부: allAgreed });
    },
    agreementFailed: (httpStatus?: number) => {
      track("약관 동의 실패", {
        ...(httpStatus !== undefined && { HTTP_상태코드: httpStatus }),
      });
    },
  };
}
