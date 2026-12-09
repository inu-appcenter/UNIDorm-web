import React, { useState, useEffect, useCallback, useRef } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import {
  User,
  Lock,
  AlertCircle,
  Loader2,
} from "lucide-react";
import {
  checkPortalAccountLinked,
  savePortalAccount,
  fetchDormitoryStudentInfoFromApp,
  fetchAcademicInfoFromApp,
  resolveCurrentStudentId,
  isPortalAgentAvailable,
} from "@/apis/mobileAgentBridge";
import { secureStorage } from "@/utils/secureStorage";
import { openUnidormAppOrStore } from "@/utils/portalAppLauncher";
import { mixpanelTrack } from "@/utils/mixpanel";
import CapsuleButton from "@/components/common/CapsuleButton";
import PortalSyncProgressModal from "./PortalSyncProgressModal";
import {
  mergeAcademicDataIntoDormInfo,
  resolveAcademicSupplementaryNeeds,
} from "./portalSyncHelper";

interface PortalSyncOnboardingProps {
  onSuccess: () => void;
}

export default function PortalSyncOnboarding({
  onSuccess,
}: PortalSyncOnboardingProps) {
  const { t } = useTranslation("dormitory");
  const [isCheckingLinked, setIsCheckingLinked] = useState<boolean>(true);
  const [isLinked, setIsLinked] = useState<boolean>(false);
  const [savedStudentId, setSavedStudentId] = useState<string>("");

  // 폼 입력 상태
  const [studentIdInput, setStudentIdInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [isRelinkMode, setIsRelinkMode] = useState<boolean>(false);

  // 로딩 & 에러 상태
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const isSyncingRef = useRef<boolean>(false);

  // 기기 키스토어 연동 상태 초기 확인
  const checkStatus = useCallback(async () => {
    setIsCheckingLinked(true);
    try {
      if (isPortalAgentAvailable()) {
        const res = await checkPortalAccountLinked().catch(() => ({
          linked: false,
          studentId: undefined,
        }));
        const linked = Boolean(res?.linked);
        setIsLinked(linked);
        const resolvedId =
          res?.studentId ||
          localStorage.getItem("portal_student_id") ||
          resolveCurrentStudentId();
        if (resolvedId) {
          setSavedStudentId(resolvedId);
        }
      } else {
        setIsLinked(false);
      }
    } finally {
      setIsCheckingLinked(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  // 포털 데이터 동기화 실행 (기기 로컬 처리)
  const executeSync = async (
    targetStudentId: string,
    syncType: "saved_account" | "manual_input" = "saved_account",
  ) => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    const startTime = Date.now();
    mixpanelTrack.dormitoryCardSyncStarted(syncType);

    setIsLoading(true);
    setErrorMessage("");
    setLoadingMessage(t("portalSync.fetchingDorm"));

    try {
      // 1. 사생정보 조회
      const dormRes = await fetchDormitoryStudentInfoFromApp({
        stuno: targetStudentId,
      });

      if (!dormRes.success || !dormRes.data) {
        const msg =
          dormRes.errorMessage || t("portalSync.fetchDormFailed");
        mixpanelTrack.dormitoryCardSyncFailed({
          stage: "DORM_FETCH",
          errorCode: dormRes.errorCode || "DORM_FETCH_FAILED",
          errorMessage: msg,
          durationMs: Date.now() - startTime,
        });
        throw new Error(msg);
      }

      let finalDormData = dormRes.data;
      let hasAttachedPhoto = false;

      // 2. 1단계 배치에 사진/학적 기본정보가 부족한 경우에만 캐시 확인 후 2차 학적 조회 실행
      const initialNeeds = resolveAcademicSupplementaryNeeds(finalDormData);
      if (initialNeeds.needsSupplementary) {
        try {
          const cachedAcademic = await secureStorage.getItem<unknown>("portal_student_info");
          if (cachedAcademic && typeof cachedAcademic === "object") {
            const cacheMerge = mergeAcademicDataIntoDormInfo(
              finalDormData,
              cachedAcademic as Record<string, unknown>
            );
            finalDormData = cacheMerge.merged;
            hasAttachedPhoto = hasAttachedPhoto || cacheMerge.attachedPhoto;
          }
        } catch {
          // 캐시 읽기 실패 시 네트워크 보강으로 진행
        }
      }

      const afterCacheNeeds = resolveAcademicSupplementaryNeeds(finalDormData);
      if (afterCacheNeeds.needsSupplementary) {
        setLoadingMessage(t("portalSync.checkingAcademic"));
        try {
          const academicRes = await fetchAcademicInfoFromApp(false);
          if (academicRes.success && academicRes.data) {
            await secureStorage.setItem("portal_student_info", academicRes.data);
            const liveMerge = mergeAcademicDataIntoDormInfo(
              finalDormData,
              academicRes.data
            );
            finalDormData = liveMerge.merged;
            hasAttachedPhoto = hasAttachedPhoto || liveMerge.attachedPhoto;
          } else if (!academicRes.success) {
            mixpanelTrack.dormitoryCardSyncFailed({
              stage: "ACADEMIC_FETCH",
              errorCode: academicRes.errorCode || "ACADEMIC_FETCH_WARNING",
              errorMessage:
                academicRes.errorMessage || t("portalSync.academicSkipped"),
              durationMs: Date.now() - startTime,
            });
          }
        } catch (acErr) {
          console.warn("학적 추가 동기화 실패 (무시하고 계속)", acErr);
        }
      }

      // 3. 로컬 보안 스토리지에 저장
      try {
        const nowIso = new Date().toISOString();
        const sanitizedDormData = {
          ...finalDormData,
          rawDatasets: {},
          rawFields: undefined,
        };
        await secureStorage.setCacheWithTtl(
          "portal_dormitory_student_info",
          sanitizedDormData,
          24 * 60 * 60 * 1000
        );
        localStorage.setItem("portal_dormitory_last_updated", nowIso);
      } catch (storageErr) {
        const storageMsg =
          storageErr instanceof Error
            ? storageErr.message
            : t("portalSync.storageSaveFailed");
        mixpanelTrack.dormitoryCardSyncFailed({
          stage: "STORAGE_SAVE",
          errorCode: "STORAGE_ERROR",
          errorMessage: storageMsg,
          durationMs: Date.now() - startTime,
        });
        throw new Error(t("portalSync.saveDeviceFailed"));
      }

      // 동기화 성공 믹스패널 기록
      mixpanelTrack.dormitoryCardSyncSuccess({
        durationMs: Date.now() - startTime,
        hasPhoto: Boolean(finalDormData.photoBase64 || finalDormData.profile?.photoBase64 || hasAttachedPhoto),
        hasDormInfo: Boolean(finalDormData.studentDormNo || finalDormData.dormitoryType),
      });

      // 성공 콜백 호출
      onSuccess();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : t("portalSync.genericError");
      setErrorMessage(msg);
    } finally {
      isSyncingRef.current = false;
      setIsLoading(false);
      setLoadingMessage("");
    }
  };

  // 1) 이미 저장된 계정으로 바로 가져오기
  const handleSyncWithSavedAccount = async () => {
    const studentId = savedStudentId || resolveCurrentStudentId();
    if (!studentId) {
      setIsRelinkMode(true);
      return;
    }
    await executeSync(studentId, "saved_account");
  };

  // 2) 신규 또는 재입력 계정 등록 후 가져오기
  const handleSubmitNewAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentIdInput.trim() || !passwordInput.trim()) {
      setErrorMessage(t("portalSync.missingCredentials"));
      return;
    }

    if (!isPortalAgentAvailable()) {
      setErrorMessage(t("portalSync.appOnly"));
      return;
    }

    setIsLoading(true);
    setLoadingMessage(t("portalSync.saving"));
    setErrorMessage("");

    try {
      const saveRes = await savePortalAccount(
        studentIdInput.trim(),
        passwordInput.trim(),
      );

      if (!saveRes.success) {
        const errorMsg = saveRes.errorMessage || t("portalSync.linkFailed");
        mixpanelTrack.dormitoryCardSyncFailed({
          stage: "SAVE_ACCOUNT",
          errorCode: saveRes.errorCode || "SAVE_FAILED",
          errorMessage: errorMsg,
        });
        throw new Error(errorMsg);
      }

      localStorage.setItem("portal_student_id", studentIdInput.trim());
      setSavedStudentId(studentIdInput.trim());
      setIsLinked(true);
      setIsRelinkMode(false);

      // 저장 성공 후 즉시 사생정보 동기화 실행
      await executeSync(studentIdInput.trim(), "manual_input");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : t("portalSync.genericError");
      setErrorMessage(msg);
      setIsLoading(false);
      setLoadingMessage("");
    }
  };

  if (isCheckingLinked) {
    return (
      <Container>
        <LoadingCenterBox>
          <Loader2 size={32} className="spin" color="#3182F6" />
          <LoadingText>{t("portalSync.checkingLinked")}</LoadingText>
        </LoadingCenterBox>
      </Container>
    );
  }

  // 모바일 앱 환경이 아닌 경우
  if (!isPortalAgentAvailable()) {
    return (
      <Container>
        <ContentArea>
          <HeaderSection>
            <Title style={{ whiteSpace: "pre-line" }}>{t("portalSync.appOnlyTitle")}</Title>
            <Subtitle>{t("portalSync.appOnlyDesc")}</Subtitle>
          </HeaderSection>

          <SecurityCard>
            <SecurityTitle>{t("portalSync.deviceOnlyTitle")}</SecurityTitle>
            <SecurityDesc>{t("portalSync.deviceOnlyDesc")}</SecurityDesc>
          </SecurityCard>
        </ContentArea>

        <BottomActionArea>
          <CapsuleButton variant="primary" fullWidth type="button" onClick={() => openUnidormAppOrStore()}>
            {t("portalSync.openAppBtn")}
          </CapsuleButton>
        </BottomActionArea>
      </Container>
    );
  }

  return (
    <Container>
      {/* 상태별 화면: 저장된 계정이 있는 경우 */}
      {isLinked && !isRelinkMode ? (
        <>
          <ContentArea>
            <HeaderSection>
              <Title>{t("portalSync.fetchTitle")}</Title>
              <Subtitle>{t("portalSync.fetchSubtitle")}</Subtitle>
            </HeaderSection>

            {/* 기기 로컬 처리 및 외부 전송 배제 안심 보안 안내 */}
            <SecurityCard>
              <SecurityTitle>{t("portalSync.securityTitle")}</SecurityTitle>
              <SecurityDesc>{t("portalSync.securityDesc")}</SecurityDesc>
            </SecurityCard>

            <SavedAccountBox>
              <AccountInfoRow>
                <User size={18} color="#4E5968" />
                <AccountLabel>{t("portalSync.savedStudentIdLabel")}</AccountLabel>
                <AccountStudentId>{savedStudentId || t("portalSync.savedStudentIdFallback")}</AccountStudentId>
              </AccountInfoRow>
              <AccountSubHint>{t("portalSync.savedAccountReady")}</AccountSubHint>
            </SavedAccountBox>

            {errorMessage && (
              <ErrorBox role="alert">
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </ErrorBox>
            )}
          </ContentArea>

          <BottomActionArea>
            <CapsuleButton
              variant="primary"
              fullWidth
              type="button"
              onClick={handleSyncWithSavedAccount}
              disabled={isLoading}
            >
              {t("portalSync.fetchDormCardBtn")}
            </CapsuleButton>

            {!isLoading && (
              <SecondaryTextButton
                type="button"
                onClick={() => {
                  setErrorMessage("");
                  setIsRelinkMode(true);
                }}
              >
                {t("portalSync.useOtherAccount")}
              </SecondaryTextButton>
            )}
          </BottomActionArea>
        </>
      ) : (
        /* 상태별 화면: 계정이 없거나 다른 계정 입력 모드인 경우 */
        <Form onSubmit={handleSubmitNewAccount}>
          <ContentArea>
            <HeaderSection>
              <Title>{t("portalSync.fetchTitle")}</Title>
              <Subtitle>{t("portalSync.fetchSubtitle")}</Subtitle>
            </HeaderSection>

            <SecurityCard>
              <SecurityTitle>{t("portalSync.securityTitle")}</SecurityTitle>
              <SecurityDesc>{t("portalSync.securityDesc")}</SecurityDesc>
            </SecurityCard>

            <InputGroup>
              <InputLabel htmlFor="portal-student-id">{t("portalSync.studentIdLabel")}</InputLabel>
              <InputWrap>
                <User size={18} color="#8B95A1" />
                <StyledInput
                  id="portal-student-id"
                  type="text"
                  inputMode="numeric"
                  placeholder={t("portalSync.studentIdPlaceholder")}
                  value={studentIdInput}
                  onChange={(e) => setStudentIdInput(e.target.value)}
                  disabled={isLoading}
                />
              </InputWrap>
            </InputGroup>

            <InputGroup>
              <InputLabel htmlFor="portal-password">{t("portalSync.passwordLabel")}</InputLabel>
              <InputWrap>
                <Lock size={18} color="#8B95A1" />
                <StyledInput
                  id="portal-password"
                  type="password"
                  placeholder={t("portalSync.passwordPlaceholder")}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  disabled={isLoading}
                />
              </InputWrap>
            </InputGroup>

            {errorMessage && (
              <ErrorBox role="alert">
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </ErrorBox>
            )}
          </ContentArea>

          <BottomActionArea>
            <CapsuleButton
              variant="primary"
              fullWidth
              type="submit"
              disabled={
                isLoading || !studentIdInput.trim() || !passwordInput.trim()
              }
            >
              {t("portalSync.fetchInfoBtn")}
            </CapsuleButton>

            {isLinked && !isLoading && (
              <SecondaryTextButton
                type="button"
                onClick={() => {
                  setErrorMessage("");
                  setIsRelinkMode(false);
                }}
              >
                {t("portalSync.useSavedAccount")}
              </SecondaryTextButton>
            )}
          </BottomActionArea>
        </Form>
      )}

      <PortalSyncProgressModal
        isOpen={isLoading}
        title={t("portalSync.progressTitle")}
        currentMessage={loadingMessage}
      />
    </Container>
  );
}

const Container = styled.div`
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  padding: 8px 0 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 100%;
  flex: 1;

  .spin {
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
`;

const ContentArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
`;

const LoadingCenterBox = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-height: 280px;
`;

const LoadingText = styled.p`
  font-size: 15px;
  font-weight: 500;
  color: #4e5968;
`;

const HeaderSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Title = styled.h2`
  font-size: 24px;
  font-weight: 700;
  line-height: 1.35;
  color: #191f28;
  white-space: pre-line;
  letter-spacing: -0.4px;
  margin: 0;
`;

const Subtitle = styled.p`
  font-size: 15px;
  line-height: 1.5;
  color: #4e5968;
  margin: 0;
`;

const SecurityCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  background: #f2f4f6;
  border-radius: 14px;
  box-sizing: border-box;
`;

const SecurityTitle = styled.span`
  font-size: 14px;
  font-weight: 700;
  color: #191f28;
`;

const SecurityDesc = styled.span`
  font-size: 13px;
  line-height: 1.45;
  color: #4e5968;
`;

const SavedAccountBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 20px;
  background: #ffffff;
  border: 1px solid #e5e8eb;
  border-radius: 16px;
  box-sizing: border-box;
`;

const AccountInfoRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const AccountLabel = styled.span`
  font-size: 14px;
  color: #4e5968;
`;

const AccountStudentId = styled.span`
  font-size: 16px;
  font-weight: 700;
  color: #191f28;
  margin-left: auto;
`;

const AccountSubHint = styled.p`
  font-size: 13px;
  color: #8b95a1;
  margin: 0;
  line-height: 1.4;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 100%;
`;

const InputGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const InputLabel = styled.label`
  font-size: 13px;
  font-weight: 600;
  color: #4e5968;
`;

const InputWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  height: 52px;
  background: #ffffff;
  border: 1px solid #e5e8eb;
  border-radius: 14px;
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &:focus-within {
    border-color: #3182f6;
    box-shadow: 0 0 0 1px #3182f6;
  }
`;

const StyledInput = styled.input`
  flex: 1;
  border: none;
  background: transparent;
  font-size: 15px;
  color: #191f28;
  outline: none;

  &::placeholder {
    color: #b0b8c1;
  }

  &:disabled {
    color: #8b95a1;
  }
`;

const ErrorBox = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  background: #fff0f0;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  color: #f04452;
`;

const BottomActionArea = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: auto;
  padding-top: 12px;
  width: 100%;
`;


const SecondaryTextButton = styled.button`
  background: none;
  border: none;
  color: #8b95a1;
  font-size: 14px;
  font-weight: 500;
  padding: 10px;
  cursor: pointer;
  text-align: center;
  transition: color 0.15s ease;

  &:hover {
    color: #4e5968;
  }

  &:active {
    opacity: 0.7;
  }
`;
