import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { useNavigate } from "react-router-dom";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "@/stores/useUserStore";
import {
  checkPortalAccountLinked,
  deletePortalAccount,
  fetchAcademicInfoFromApp,
  isPortalAgentAvailable,
} from "@/apis/mobileAgentBridge";
import { guardPortalAgent } from "@/utils/guard";
import { StudentInfo } from "@/types/portal";
import { secureStorage } from "@/utils/secureStorage";
import { adaptAcademicInfoToStudentInfo } from "@/apis/portalAdapter";
import { PATHS } from "@/constants/paths";
import { MOBILE_PAGE_GUTTER, DESKTOP_MEDIA } from "@/styles/unidormResponsive";
import Button from "@/components/common/Button";
import { mixpanelTrack } from "@/utils/mixpanel";
import ConfirmDialog from "@/components/modal/ConfirmDialog";
import { dialog } from "@/utils/dialog";
import Skeleton from "@/components/common/Skeleton";
import { usePortalReauth, useRecheckOnPageFocus } from "@/hooks/usePortalReauth";
import { usePortalCooldown } from "@/hooks/usePortalCooldown";
import {
  classifyPortalSyncError,
  extractCooldownSeconds,
  getPortalReauthCopy,
  type PortalReauthReason,
} from "@/utils/portalSyncErrors";
import {
  ShieldCheck,
  CheckCircle2,
  GraduationCap,
  FileText,
  RotateCcw,
  Trash2,
  ChevronRight,
  Smartphone,
  Globe,
  RefreshCw,
} from "lucide-react";

export default function MobilePortalAccountPage() {
  const { t } = useTranslation(["mypage", "common", "dormitory"]);
  const navigate = useNavigate();
  const { userInfo } = useUserStore();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLinked, setIsLinked] = useState<boolean>(false);
  const [studentInfo, setStudentInfo] = useState<Partial<StudentInfo> | null>(null);

  // 포털 실제 접속 테스트 상태
  const [connectionStatus, setConnectionStatus] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [connectionError, setConnectionError] = useState<string>("");

  // 포털 계정은 유니돔 로그인이 성공할 때만 저장된다. 없거나 거부되면 다시 로그인으로 보낸다.
  const [reauthReason, setReauthReason] = useState<PortalReauthReason>("missing");
  const { goToReauth, isFreshmanAccount } = usePortalReauth("mypage_portal_account");
  const { remainingSec: cooldownSec, isCoolingDown, startCooldown } = usePortalCooldown();

  // 모달 상태
  const [isUnlinkModalOpen, setIsUnlinkModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useSetHeader({
    title: t("mypage:portalAccount.title"),
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const loadStatus = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setIsLoading(true);
    try {
      // 1. 보안 스토리지에 캐시된 학적 정보 확인 (Fast-Path)
      const savedInfo = await secureStorage.getItem<StudentInfo>("portal_student_info");
      if (savedInfo) {
        setStudentInfo(savedInfo);
      }

      // 2. 로컬 포털 에이전트(모바일 앱 또는 PC 크롬 확장) 환경이면 계정 등록 여부 확인
      if (isPortalAgentAvailable()) {
        const res = await checkPortalAccountLinked().catch(() => ({ linked: false, studentId: undefined }));
        const isLinkedBool = Boolean(res?.linked);
        setIsLinked(isLinkedBool);
        if (isLinkedBool) setReauthReason("missing");

        const sid = res?.studentId || localStorage.getItem("portal_student_id");
        if (isLinkedBool && sid && !savedInfo?.studentId) {
          setStudentInfo((prev) => ({
            ...prev,
            studentId: sid,
            koreanName: prev?.koreanName || userInfo?.name || t("mypage:portalAccount.defaultStudentName"),
            departmentName: prev?.departmentName || "",
            enrollmentStatusName: prev?.enrollmentStatusName || "",
          }));
        }
      } else {
        setIsLinked(false);
      }
    } finally {
      // 포털 전체 스크래핑을 대기하지 않고 즉시 화면 표시
      setIsLoading(false);
    }
  }, [userInfo, t]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // 다시 로그인 화면에서 돌아오면 새로 저장된 계정을 확인한다.
  useRecheckOnPageFocus(() => {
    void loadStatus({ silent: true });
  });

  // 포털 실제 접속 여부 테스트 핸들러
  const handleTestConnection = async () => {
    if (!(await guardPortalAgent({ navigate }))) return;

    setConnectionStatus("testing");
    setConnectionError("");

    try {
      const academicRes = await fetchAcademicInfoFromApp(true);
      if (academicRes.success && academicRes.data) {
        mixpanelTrack.featureClicked("포털 접속 테스트 성공", "포털계정관리");
        const student = adaptAcademicInfoToStudentInfo(academicRes.data);
        setStudentInfo(student);
        await secureStorage.setItem("portal_student_info", student);
        localStorage.setItem("portal_info_last_updated", new Date().toISOString());
        setConnectionStatus("success");
        showToast(t("mypage:portalAccount.testSuccess"));
      } else {
        const issue = classifyPortalSyncError(academicRes);
        if (issue?.kind === "reauth") {
          // 앱이 거부된 계정을 지웠거나 계정이 없다. 다시 로그인 안내 화면으로 바꾼다.
          setConnectionStatus("idle");
          setReauthReason(issue.reason);
          setIsLinked(false);
          return;
        }
        if (issue?.kind === "cooldown") {
          startCooldown(issue.retryAfterSec);
        } else {
          const cooldownSec = extractCooldownSeconds(academicRes);
          if (cooldownSec) startCooldown(cooldownSec);
        }
        setConnectionStatus("error");
        const errMsg =
          issue?.kind === "cooldown"
            ? t("dormitory:portalReauth.cooldown", { sec: issue.retryAfterSec })
            : issue?.kind === "busy"
              ? t("dormitory:portalReauth.busy")
              : academicRes.errorMessage || t("mypage:portalAccount.testLoginFail");
        setConnectionError(errMsg);
        showToast(t("mypage:portalAccount.testFail", { message: errMsg }));
      }
    } catch (err: unknown) {
      setConnectionStatus("error");
      const errMsg = err instanceof Error ? err.message : t("mypage:portalAccount.networkError");
      setConnectionError(errMsg);
      showToast(errMsg);
    }
  };

  const handleUnlink = async () => {
    setIsUnlinkModalOpen(false);
    try {
      if (isPortalAgentAvailable()) {
        await deletePortalAccount().catch(() => {});
      }
      secureStorage.clearAllPortalCaches();
      mixpanelTrack.featureClicked("포털 계정 연동 해제", "포털계정관리");
      setStudentInfo(null);
      setIsLinked(false);
      showToast(t("mypage:portalAccount.unlinkSuccess"));
    } catch (e: unknown) {
      void dialog.alert(
        e instanceof Error ? e.message : t("mypage:portalAccount.unlinkError"),
      );
    }
  };

  return (
    <PageWrapper as="main">
      {toastMessage && (
        <ToastBanner role="status">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </ToastBanner>
      )}

      {isLoading ? (
        <ContentContainer>
          <Skeleton width="100%" height="160px" style={{ borderRadius: "16px" }} />
          <Skeleton width="100%" height="220px" style={{ borderRadius: "16px" }} />
        </ContentContainer>
      ) : !isPortalAgentAvailable() ? (
        /* 0. 모바일 앱 환경 아닐 때 안내 화면 */
        <ContentContainer>
          <NotAppCard>
            <Smartphone size={36} color="var(--interactive-primary)" />
            <NotAppTitle>{t("mypage:portalAccount.notAppTitle")}</NotAppTitle>
            <NotAppDesc>
              {t("mypage:portalAccount.notAppDesc")}
            </NotAppDesc>

            <UsageGuideBox>
              <UsageGuideTitle>{t("mypage:portalAccount.usageGuideTitle")}</UsageGuideTitle>
              <UsageGuideList>
                <li>{t("mypage:portalAccount.feature1")}</li>
                <li>{t("mypage:portalAccount.feature2")}</li>
                <li>{t("mypage:portalAccount.feature3")}</li>
              </UsageGuideList>
            </UsageGuideBox>

            <Button
              variant="primary"
              onClick={() => void guardPortalAgent({ navigate })}
              style={{ width: "100%", marginTop: "8px" }}
            >
              {t("mypage:portalAccount.openInstallApp")}
            </Button>

            <FootnoteText>{t("mypage:portalAccount.appFootnote")}</FootnoteText>
          </NotAppCard>
        </ContentContainer>
      ) : isLinked ? (
        /* 1. 연동 완료 상태 화면 */
        <ContentContainer>
          <StatusCard as="section">
            <StatusHeader>
              <StatusBadge>
                <CheckCircle2 size={15} />
                <span>{t("mypage:portalAccount.linkedBadge")}</span>
              </StatusBadge>
              <SecurityTag>
                <ShieldCheck size={14} />
                <span>{t("mypage:portalAccount.keystoreLabel")}</span>
              </SecurityTag>
            </StatusHeader>

            <AccountInfoSection>
              <StudentTitle>
                {t("mypage:portalAccount.linkedTitle", {
                  name: studentInfo?.koreanName || userInfo.name || t("mypage:portalAccount.defaultStudentName"),
                })}
              </StudentTitle>
              <StudentDetailGrid>
                <DetailItem>
                  <span className="label">{t("mypage:portalAccount.studentIdLabel")}</span>
                  <span className="value">{studentInfo?.studentId || t("mypage:portalAccount.registeredFallback")}</span>
                </DetailItem>
                {studentInfo?.departmentName && (
                  <DetailItem>
                    <span className="label">{t("mypage:portalAccount.departmentLabel")}</span>
                    <span className="value">{studentInfo.departmentName}</span>
                  </DetailItem>
                )}
                {studentInfo?.enrollmentStatusName && (
                  <DetailItem>
                    <span className="label">{t("mypage:portalAccount.enrollmentStatusLabel")}</span>
                    <span className="value">{studentInfo.enrollmentStatusName}</span>
                  </DetailItem>
                )}
              </StudentDetailGrid>
            </AccountInfoSection>

            {/* 포털 실제 연결 상태 확인 섹션 */}
            <ConnectionBox $status={connectionStatus}>
              <ConnectionHeader>
                <ConnectionTitleRow>
                  <Globe size={15} color="var(--interactive-primary)" />
                  <span className="title">{t("mypage:portalAccount.connectionTitle")}</span>
                </ConnectionTitleRow>
                <ConnectionStatusBadge $status={connectionStatus}>
                  {connectionStatus === "idle" && <span>{t("mypage:portalAccount.statusIdle")}</span>}
                  {connectionStatus === "testing" && <span>{t("mypage:portalAccount.statusTesting")}</span>}
                  {connectionStatus === "success" && <span>{t("mypage:portalAccount.statusSuccess")}</span>}
                  {connectionStatus === "error" && <span>{t("mypage:portalAccount.statusError")}</span>}
                </ConnectionStatusBadge>
              </ConnectionHeader>

              <ConnectionDesc>
                {connectionStatus === "idle" && t("mypage:portalAccount.idleDesc")}
                {connectionStatus === "testing" && t("mypage:portalAccount.testingMessage")}
                {connectionStatus === "success" && t("mypage:portalAccount.testOkMessage")}
                {connectionStatus === "error" &&
                  (connectionError || t("mypage:portalAccount.testLoginFail"))}
              </ConnectionDesc>

              <ConnectionBtnWrapper>
                <Button
                  variant={connectionStatus === "success" ? "secondary" : "primary"}
                  onClick={handleTestConnection}
                  disabled={connectionStatus === "testing" || isCoolingDown}
                  loading={connectionStatus === "testing"}
                  fullWidth
                >
                  <RefreshCw size={13} className={connectionStatus === "testing" ? "spin" : ""} style={{ marginRight: 6 }} />
                  {connectionStatus === "testing"
                    ? t("mypage:portalAccount.testButtonLoading")
                    : isCoolingDown
                      ? t("dormitory:portalReauth.cooldownBtn", { sec: cooldownSec })
                      : t("mypage:portalAccount.testButton")}
                </Button>
              </ConnectionBtnWrapper>
            </ConnectionBox>

            <ActionButtonsRow>
              <SubActionBtn onClick={() => goToReauth("missing")}>
                <RotateCcw size={14} />
                <span>{t("mypage:portalAccount.relink")}</span>
              </SubActionBtn>
              <DangerActionBtn onClick={() => setIsUnlinkModalOpen(true)}>
                <Trash2 size={14} />
                <span>{t("mypage:portalAccount.unlink")}</span>
              </DangerActionBtn>
            </ActionButtonsRow>
          </StatusCard>

          {/* 원클릭 연동 서비스 안내 */}
          <SectionHeaderRow>
            <SectionTitle>{t("mypage:portalAccount.autoSyncTitle")}</SectionTitle>
          </SectionHeaderRow>
          <ServiceListCard as="section">
            <ServiceItem onClick={() => navigate(PATHS.DORMITORY_INFO)} role="button" tabIndex={0}>
              <ServiceLeft>
                <FileText size={18} color="var(--interactive-primary)" />
                <ServiceText>
                  <strong>{t("mypage:portalAccount.dormInfoTitle")}</strong>
                  <span>{t("mypage:portalAccount.dormInfoDesc")}</span>
                </ServiceText>
              </ServiceLeft>
              <ChevronRight size={18} color="var(--text-disabled)" />
            </ServiceItem>

            <ServiceDivider />

            <ServiceItem
              onClick={() => {
                mixpanelTrack.dormitoryCardEntryClicked("마이페이지");
                navigate(PATHS.DORMITORY_CARD);
              }}
              role="button"
              tabIndex={0}
            >
              <ServiceLeft>
                <GraduationCap size={18} color="var(--interactive-primary)" />
                <ServiceText>
                  <strong>{t("mypage:portalAccount.dormCardTitle")}</strong>
                  <span>{t("mypage:portalAccount.dormCardDesc")}</span>
                </ServiceText>
              </ServiceLeft>
              <ChevronRight size={18} color="var(--text-disabled)" />
            </ServiceItem>
          </ServiceListCard>

          <FootnoteText>{t("mypage:portalAccount.securityFootnote")}</FootnoteText>
        </ContentContainer>
      ) : (
        /* 2. 미연동(계정 없음·비밀번호 거부) 화면: 유니돔 다시 로그인 안내 */
        <ContentContainer>
          <HeroCard as="section">
            <HeroTitle>
              {t(`dormitory:${getPortalReauthCopy(reauthReason, isFreshmanAccount).titleKey}`)}
            </HeroTitle>
            <HeroSubtitle>
              {t(`dormitory:${getPortalReauthCopy(reauthReason, isFreshmanAccount).descKey}`)}
            </HeroSubtitle>

            <UsageGuideBox>
              <UsageGuideTitle>{t("mypage:portalAccount.usageGuideTitle")}</UsageGuideTitle>
              <UsageGuideList>
                <li>{t("mypage:portalAccount.feature1")}</li>
                <li>{t("mypage:portalAccount.feature2Alt")}</li>
                <li>{t("mypage:portalAccount.feature3")}</li>
              </UsageGuideList>
            </UsageGuideBox>
          </HeroCard>

          {/* 기기 보안 저장소 안내 배너 */}
          <SecurityNoticeCard>
            <SecurityNoticeContent>
              <strong>{t("mypage:portalAccount.noServerTitle")}</strong>
              <p>
                {t("mypage:portalAccount.noServerDesc")}
              </p>
            </SecurityNoticeContent>
          </SecurityNoticeCard>

          <Button
            type="button"
            variant="primary"
            fullWidth
            onClick={() => goToReauth(reauthReason)}
          >
            {t(`dormitory:${getPortalReauthCopy(reauthReason, isFreshmanAccount).buttonKey}`)}
          </Button>

          <FootnoteText>{t("mypage:portalAccount.securityFootnote")}</FootnoteText>
        </ContentContainer>
      )}

      {/* 등록 해제 확인 모달 */}
      <ConfirmDialog
        isOpen={isUnlinkModalOpen}
        onClose={() => setIsUnlinkModalOpen(false)}
        title={t("mypage:portalAccount.unlinkModalTitle")}
        description={t("mypage:portalAccount.unlinkModalDesc")}
        primaryButton={{
          text: t("mypage:portalAccount.unlink"),
          variant: "danger",
          onClick: handleUnlink,
        }}
        secondaryButton={{
          text: t("common:actions.cancel"),
          onClick: () => setIsUnlinkModalOpen(false),
        }}
      />
    </PageWrapper>
  );
}

// ================= STYLES =================

const PageWrapper = styled.main`
  width: 100%;
  min-height: 100svh;
  box-sizing: border-box;
  padding: 16px ${MOBILE_PAGE_GUTTER} calc(32px + var(--safe-area-bottom, 0px));

  @media ${DESKTOP_MEDIA} {
    max-width: 640px;
    margin: 0 auto;
    padding: 24px 20px calc(32px + var(--safe-area-bottom, 0px));
  }
`;

const ContentContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
`;

const ToastBanner = styled.div`
  position: fixed;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--gray-900);
  color: var(--text-inverse);
  padding: 10px 18px;
  border-radius: var(--radius-full);
  font-size: 13.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  z-index: 10000;
`;

const StatusCard = styled.div`
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
`;

const StatusHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
`;

const StatusBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--blue-50);
  color: var(--text-brand);
  padding: 5px 12px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 700;
`;

const SecurityTag = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 500;
`;

const AccountInfoSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 0 2px;
`;

const StudentTitle = styled.h2`
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
`;

const StudentDetailGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
  gap: 12px;
  background: var(--bg-muted);
  border-radius: var(--radius-md);
  padding: 12px 14px;
`;

const DetailItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;

  .label {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-tertiary);
  }
  .value {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
  }
`;

const ConnectionBox = styled.div<{ $status: "idle" | "testing" | "success" | "error" }>`
  background: ${({ $status }) =>
    $status === "success"
      ? "var(--blue-50)"
      : $status === "error"
      ? "var(--bg-error)"
      : "var(--bg-subtle)"};
  border: 1px solid
    ${({ $status }) =>
      $status === "success"
        ? "var(--border-brand-subtle)"
        : $status === "error"
        ? "var(--border-error-subtle)"
        : "var(--border-default)"};
  border-radius: var(--radius-md);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition:
    background-color 0.2s ease-in-out,
    border-color 0.2s ease-in-out;
`;

const ConnectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const ConnectionTitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;

  .title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
  }
`;

const ConnectionStatusBadge = styled.div<{ $status: "idle" | "testing" | "success" | "error" }>`
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: ${({ $status }) =>
    $status === "success"
      ? "var(--blue-600)"
      : $status === "error"
      ? "var(--text-error)"
      : $status === "testing"
      ? "var(--interactive-primary)"
      : "var(--border-default)"};
  color: ${({ $status }) => ($status === "idle" ? "var(--text-secondary)" : "var(--text-inverse)")};
`;

const ConnectionDesc = styled.p`
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-secondary);
`;

const ConnectionBtnWrapper = styled.div`
  margin-top: 2px;
`;

const ActionButtonsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 2px;
`;

const SubActionBtn = styled.button`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--bg-muted);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 10px 0;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, opacity 0.15s ease;

  &:active {
    background: var(--border-default);
  }
`;

const DangerActionBtn = styled.button`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--bg-error);
  color: var(--text-error);
  border: 1px solid var(--border-error-subtle);
  border-radius: var(--radius-md);
  padding: 10px 0;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, opacity 0.15s ease;

  &:active {
    opacity: 0.8;
  }
`;

const SectionHeaderRow = styled.div`
  padding: 4px 4px 0;
`;

const SectionTitle = styled.h3`
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-secondary);
`;

const ServiceListCard = styled.div`
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 6px 16px;
  display: flex;
  flex-direction: column;
`;

const ServiceItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  cursor: pointer;
  transition: opacity 0.15s ease;

  &:active {
    opacity: 0.7;
  }
`;

const ServiceLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  svg {
    flex-shrink: 0;
  }
`;

const ServiceText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;

  strong {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
  }
  span {
    font-size: 12px;
    color: var(--text-tertiary);
  }
`;

const ServiceDivider = styled.div`
  height: 1px;
  background: var(--border-default);
  width: 100%;
`;

const FootnoteText = styled.p`
  margin: 12px 4px 0;
  font-size: 12px;
  color: var(--text-tertiary);
  text-align: center;
  line-height: 1.4;
`;

const NotAppCard = styled.div`
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 32px 20px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
`;

const NotAppTitle = styled.h3`
  margin: 4px 0 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
`;

const NotAppDesc = styled.p`
  margin: 0 0 8px;
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.5;
  max-width: 320px;
`;

const HeroCard = styled.div`
  background: var(--bg-base);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 24px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const HeroTitle = styled.h2`
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.3px;
`;

const HeroSubtitle = styled.p`
  margin: 0;
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.5;
`;

const UsageGuideBox = styled.div`
  background: var(--bg-muted);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
`;

const UsageGuideTitle = styled.div`
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
`;

const UsageGuideList = styled.ul`
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;

  li {
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.4;
  }
`;

const SecurityNoticeCard = styled.div`
  display: flex;
  flex-direction: column;
  background: var(--blue-50);
  border-radius: 16px;
  padding: 16px 18px;
  margin-bottom: 14px;
`;

const SecurityNoticeContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  strong {
    font-size: 14px;
    font-weight: 700;
    color: var(--interactive-primary);
  }

  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--text-secondary);
  }
`;

