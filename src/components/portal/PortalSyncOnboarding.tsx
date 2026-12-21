import { useState, useEffect, useCallback, useRef } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { User, AlertCircle, Loader2 } from "lucide-react";
import {
  checkPortalAccountLinked,
  fetchDormitoryStudentInfoFromApp,
  fetchAcademicInfoFromApp,
  resolveCurrentStudentId,
  isPortalAgentAvailable,
  type AgentActionResult,
} from "@/apis/mobileAgentBridge";
import { secureStorage } from "@/utils/secureStorage";
import { openUnidormAppOrStore } from "@/utils/portalAppLauncher";
import { mixpanelTrack } from "@/utils/mixpanel";
import { isPledgeConsented } from "@/utils/ssvParser";
import {
  classifyPortalSyncError,
  extractCooldownSeconds,
  getPortalReauthCopy,
  type PortalReauthReason,
} from "@/utils/portalSyncErrors";
import { usePortalReauth, useRecheckOnPageFocus } from "@/hooks/usePortalReauth";
import { usePortalCooldown } from "@/hooks/usePortalCooldown";
import CapsuleButton from "@/components/common/CapsuleButton";
import PortalSyncProgressModal from "./PortalSyncProgressModal";
import {
  mergeAcademicDataIntoDormInfo,
  resolveAcademicSupplementaryNeeds,
} from "./portalSyncHelper";

interface PortalSyncOnboardingProps {
  onSuccess: () => void;
}

/** 학교 서버 보호 등으로 앱이 조회를 거절했을 때 화면에서 처리하고 던지는 오류 */
class HandledPortalIssueError extends Error {}

/**
 * 사생증 발급 화면. 포털 계정은 유니돔 로그인이 성공할 때만 기기에 저장되므로
 * 여기서는 계정을 입력받지 않는다. 계정이 없거나 포털이 비밀번호를 거부하면 다시 로그인으로 보낸다.
 */
export default function PortalSyncOnboarding({
  onSuccess,
}: PortalSyncOnboardingProps) {
  const { t } = useTranslation("dormitory");
  const [isCheckingLinked, setIsCheckingLinked] = useState<boolean>(true);
  const [isLinked, setIsLinked] = useState<boolean>(false);
  const [savedStudentId, setSavedStudentId] = useState<string>("");
  // 계정이 있어도 포털이 비밀번호를 거부했으면(앱이 계정을 지움) 거부 안내를 보여준다.
  const [reauthReason, setReauthReason] = useState<PortalReauthReason>("missing");

  // 로딩 & 에러 상태
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const isSyncingRef = useRef<boolean>(false);

  const { goToReauth, isFreshmanAccount } = usePortalReauth("dormitory_card_onboarding");
  const { remainingSec, isCoolingDown, startCooldown } = usePortalCooldown();

  // 기기 키스토어 연동 상태 확인
  const checkStatus = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setIsCheckingLinked(true);
    try {
      if (isPortalAgentAvailable()) {
        const res = await checkPortalAccountLinked().catch(() => ({
          linked: false,
          studentId: undefined,
        }));
        const linked = Boolean(res?.linked);
        setIsLinked(linked);
        if (linked) {
          setReauthReason("missing");
          setErrorMessage("");
        }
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

  // 다시 로그인 화면에서 돌아오면 새로 저장된 계정을 확인한다.
  useRecheckOnPageFocus(() => {
    if (!isSyncingRef.current) void checkStatus({ silent: true });
  });

  /** 앱이 조회를 거절한 이유가 재로그인·대기·진행 중이면 화면 상태를 바꾸고 true를 돌려준다. */
  const applyPortalIssue = (res: Pick<AgentActionResult, "errorCode" | "retryAfterSec">) => {
    const issue = classifyPortalSyncError(res);
    if (!issue) {
      const cooldownSec = extractCooldownSeconds(res);
      if (cooldownSec) startCooldown(cooldownSec);
      return false;
    }
    if (issue.kind === "reauth") {
      setReauthReason(issue.reason);
      setIsLinked(false);
      setErrorMessage("");
    } else if (issue.kind === "cooldown") {
      startCooldown(issue.retryAfterSec);
      setErrorMessage(t("portalReauth.cooldown", { sec: issue.retryAfterSec }));
    } else {
      setErrorMessage(t("portalReauth.busy"));
    }
    return true;
  };

  // 포털 데이터 동기화 실행 (기기 로컬 처리)
  const executeSync = async (targetStudentId: string) => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    const startTime = Date.now();
    mixpanelTrack.dormitoryCardSyncStarted("saved_account");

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
          year: dormRes.diagnostics?.requestedYear,
          term: dormRes.diagnostics?.requestedTerm,
          responseFormat: dormRes.diagnostics?.responseFormat,
          erpErrorCode: dormRes.diagnostics?.erpErrorCode,
          responsePreview: dormRes.diagnostics?.responsePreview,
          timings: dormRes.timings,
        });
        if (applyPortalIssue(dormRes)) throw new HandledPortalIssueError(msg);
        throw new Error(msg);
      }

      let finalDormData = dormRes.data;
      let hasAttachedPhoto = false;
      let usedAcademicFetch = false;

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

      // 2차 학적 조회는 포털 로그인을 한 번 더 하므로, 1단계와 캐시로 채우지 못했을 때만 한다.
      const afterCacheNeeds = resolveAcademicSupplementaryNeeds(finalDormData);
      if (afterCacheNeeds.needsSupplementary) {
        usedAcademicFetch = true;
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
        usedAcademicFetch,
        year: finalDormData.profile?.year || finalDormData.appliedYear || undefined,
        term: finalDormData.profile?.term || finalDormData.appliedSemester || undefined,
        dormitoryType: finalDormData.dormitoryType || finalDormData.profile?.dormitoryType || undefined,
        hasPledge: Boolean(finalDormData.pledge),
        pledgeConsented: Boolean(
          finalDormData.pledge && isPledgeConsented(finalDormData.pledge.consentStatus),
        ),
        timings: dormRes.timings,
      });

      // 성공 콜백 호출
      onSuccess();
    } catch (err: unknown) {
      if (!(err instanceof HandledPortalIssueError)) {
        const msg =
          err instanceof Error ? err.message : t("portalSync.genericError");
        setErrorMessage(msg);
      }
    } finally {
      isSyncingRef.current = false;
      setIsLoading(false);
      setLoadingMessage("");
    }
  };

  const handleSyncWithSavedAccount = async () => {
    const studentId = savedStudentId || resolveCurrentStudentId();
    if (!studentId) {
      setReauthReason("missing");
      setIsLinked(false);
      return;
    }
    await executeSync(studentId);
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

  // 기기에 포털 계정이 없거나 포털이 비밀번호를 거부한 경우: 유니돔 다시 로그인 안내
  if (!isLinked) {
    const copy = getPortalReauthCopy(reauthReason, isFreshmanAccount);
    return (
      <Container>
        <ContentArea>
          <HeaderSection>
            <Title>{t(copy.titleKey)}</Title>
            <Subtitle>{t(copy.descKey)}</Subtitle>
          </HeaderSection>

          <SecurityCard>
            <SecurityTitle>{t("portalSync.securityTitle")}</SecurityTitle>
            <SecurityDesc>{t("portalSync.securityDesc")}</SecurityDesc>
          </SecurityCard>
        </ContentArea>

        <BottomActionArea>
          <CapsuleButton
            variant="primary"
            fullWidth
            type="button"
            onClick={() => goToReauth(reauthReason)}
          >
            {t(copy.buttonKey)}
          </CapsuleButton>
        </BottomActionArea>
      </Container>
    );
  }

  return (
    <Container>
      <ContentArea>
        <HeaderSection>
          <Title>{t("portalSync.fetchTitle")}</Title>
          <Subtitle>{t("portalSync.fetchSubtitle")}</Subtitle>
        </HeaderSection>

        {/* 기기 로컬 처리 및 외부 전송 배제 안내 */}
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
          disabled={isLoading || isCoolingDown}
        >
          {isCoolingDown
            ? t("portalReauth.cooldownBtn", { sec: remainingSec })
            : t("portalSync.fetchDormCardBtn")}
        </CapsuleButton>
      </BottomActionArea>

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
