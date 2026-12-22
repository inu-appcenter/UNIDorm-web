import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import { Clock } from "lucide-react";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useSetAIChat } from "@/hooks/useSetAIChat";
import { usePortalReauth, useRecheckOnPageFocus } from "@/hooks/usePortalReauth";
import { usePortalCooldown } from "@/hooks/usePortalCooldown";
import { secureStorage } from "@/utils/secureStorage";
import { mixpanelTrack } from "@/utils/mixpanel";
import { openUnidormAppOrStore } from "@/utils/portalAppLauncher";
import {
  classifyPortalSyncError,
  extractCooldownSeconds,
  type PortalReauthReason,
} from "@/utils/portalSyncErrors";
import {
  checkPortalAccountLinked,
  fetchDormitoryPassResultFromApp,
  isPortalAgentAvailable,
  resolveCurrentStudentId,
} from "@/apis/mobileAgentBridge";
import type { DormitoryPassResult } from "@/utils/dormitoryPassParser";
import { PATHS } from "@/constants/paths";
import useUserStore from "@/stores/useUserStore";
import CapsuleButton from "@/components/common/CapsuleButton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import PortalSyncProgressModal from "@/components/portal/PortalSyncProgressModal";
import PortalReauthModal from "@/components/portal/PortalReauthModal";
import { MOBILE_PAGE_GUTTER } from "@/styles/unidormResponsive";

const STORAGE_KEY_PASS_RESULT = "portal_dormitory_pass_result";

type PreviewPassVariant =
  | "passed"
  | "failed"
  | "cancelled"
  | "withdrawn"
  | "out_of_term"
  | "empty"
  | "idle"
  | "web_only";

function buildPreviewResult(variant: PreviewPassVariant): DormitoryPassResult | null {
  if (variant === "idle" || variant === "web_only") return null;
  const nowIso = new Date().toISOString();
  const base: DormitoryPassResult = {
    year: "2026",
    term: "10",
    baseYear: "2026",
    baseTerm: "10",
    requestedYear: "2026",
    requestedTerm: "10",
    isTermOpen: variant !== "out_of_term",
    termNoticeMessage:
      variant === "out_of_term"
        ? "합격자 조회 기간이 아닙니다. (2026-02-05 10:00 ~ 2026-02-10 18:00)"
        : "",
    checkedAt: nowIso,
    status: "NO_INFO",
    rawPassCode: "",
    studentName: "김유니",
    studentId: "202301234",
    departmentName: "컴퓨터공학부",
    grade: "3학년",
    applyDate: "2026-01-12",
    dormCode: "03",
    dormName: "제2기숙사(BTL)",
    roomTypeName: "2인실",
    stayPeriodName: "1학기(정규)",
    studentDormNo: "",
    buildingName: "",
    roomNumber: "",
    bedNumber: "",
    totalAmount: null,
    firstAmount: null,
    secondAmount: null,
    isInstallment: false,
    paymentStatusCode: "",
    paymentStatusLabel: "",
    paidDate: "",
    canPrintBill: false,
    roommateStudentId: "",
    isRoommateMatched: false,
  };

  if (variant === "passed") {
    return {
      ...base,
      status: "PASSED",
      rawPassCode: "01",
      studentDormNo: "03205052",
      buildingName: "B동",
      roomNumber: "505호",
      bedNumber: "2",
      totalAmount: 1280000,
      firstAmount: 640000,
      secondAmount: 640000,
      isInstallment: true,
      paymentStatusCode: "01",
      paymentStatusLabel: "완납",
      paidDate: "2026-02-07",
      canPrintBill: true,
      roommateStudentId: "202305678",
      isRoommateMatched: true,
    };
  }

  if (variant === "failed") {
    return { ...base, status: "FAILED", rawPassCode: "02" };
  }
  if (variant === "cancelled") {
    return { ...base, status: "CANCELLED", rawPassCode: "03" };
  }
  if (variant === "withdrawn") {
    return { ...base, status: "WITHDRAWN", rawPassCode: "05" };
  }
  return base;
}

function formatSemesterTerm(
  term: string,
  t: TFunction<"dormitory">,
): string {
  const clean = (term || "").trim();
  if (clean === "10" || clean === "1") return t("card.semesters.10");
  if (clean === "20" || clean === "2") return t("card.semesters.20");
  if (clean === "30" || clean === "3") return t("card.semesters.30");
  if (clean === "40" || clean === "4") return t("card.semesters.40");
  return clean || "-";
}

function formatAmount(
  amount: number | null,
  t: TFunction<"dormitory">,
): string {
  if (amount === null || !Number.isFinite(amount)) return "-";
  return t("passResult.values.amountWon", {
    amount: new Intl.NumberFormat("ko-KR").format(amount),
  });
}

function formatCheckedAt(
  iso: string,
  t: TFunction<"dormitory">,
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60 * 1000) {
    return t("passResult.sync.justNow");
  }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const mins = String(date.getMinutes()).padStart(2, "0");
  return `${month}.${day} ${hours}:${mins}`;
}

export default function DormitoryPassResultPage() {
  const { t } = useTranslation("dormitory");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo?.accessToken);

  useSetHeader({ title: t("passResult.pageTitle") });
  useSetAIChat({ isVisible: false });

  const previewParam = (searchParams.get("preview_pass") || "") as PreviewPassVariant | "";
  const rawYyParam = (searchParams.get("yy") || "").trim();
  const rawTmGbnParam = (searchParams.get("tmGbn") || "").trim();
  const explicitQueryYear = /^20\d{2}$/.test(rawYyParam) ? rawYyParam : undefined;
  const explicitQueryTerm =
    rawTmGbnParam === "10" ||
    rawTmGbnParam === "20" ||
    rawTmGbnParam === "30" ||
    rawTmGbnParam === "40"
      ? rawTmGbnParam
      : undefined;
  const isPreviewMode = Boolean(previewParam);

  const [isInitialLoading, setIsInitialLoading] = useState(!isPreviewMode);
  const [passResult, setPassResult] = useState<DormitoryPassResult | null>(() =>
    previewParam ? buildPreviewResult(previewParam) : null,
  );
  const [linkedStudentId, setLinkedStudentId] = useState<string>(() =>
    resolveCurrentStudentId(),
  );
  const [isFetching, setIsFetching] = useState(false);
  const [isCacheStale, setIsCacheStale] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [reauthReason, setReauthReason] = useState<PortalReauthReason | null>(null);
  const isFetchingRef = useRef(false);

  const { goToReauth, isFreshmanAccount } = usePortalReauth("dormitory_pass_result");
  const { remainingSec, isCoolingDown, startCooldown } = usePortalCooldown();

  const agentAvailable =
    previewParam === "web_only" ? false : isPreviewMode || isPortalAgentAvailable();

  const loadCachedResult = useCallback(async () => {
    if (isPreviewMode) {
      setPassResult(buildPreviewResult(previewParam as PreviewPassVariant));
      setIsCacheStale(false);
      setIsInitialLoading(false);
      return;
    }

    setIsInitialLoading(true);
    try {
      const currentSid = resolveCurrentStudentId();
      if (currentSid) {
        setLinkedStudentId(currentSid);
      }

      if (isPortalAgentAvailable()) {
        const linkedRes = await checkPortalAccountLinked().catch(() => ({
          linked: false,
          studentId: undefined,
        }));
        if (linkedRes.studentId) {
          setLinkedStudentId(linkedRes.studentId);
        }
      }

      const cached = await secureStorage.getCacheWithTtl<DormitoryPassResult>(
        STORAGE_KEY_PASS_RESULT,
      );
      if (cached?.data) {
        const cachedSid = (cached.data.studentId || "").trim();
        const activeSid = (currentSid || "").trim();
        if (!cachedSid || !activeSid || cachedSid === activeSid) {
          setPassResult(cached.data);
          setIsCacheStale(Boolean(cached.isExpired));
        } else {
          setIsCacheStale(false);
        }
      } else {
        setIsCacheStale(false);
      }
    } catch {
      // 캐시 조회 실패 시 초기 미조회 상태 유지
    } finally {
      setIsInitialLoading(false);
    }
  }, [isPreviewMode, previewParam]);

  useEffect(() => {
    void loadCachedResult();
  }, [loadCachedResult]);

  useRecheckOnPageFocus(() => {
    if (!isFetchingRef.current && !isPreviewMode && isPortalAgentAvailable()) {
      void checkPortalAccountLinked()
        .then((res) => {
          if (res.studentId) setLinkedStudentId(res.studentId);
        })
        .catch(() => {});
    }
  });

  const handleFetchPassResult = async () => {
    if (isPreviewMode) {
      setPassResult(buildPreviewResult(previewParam === "idle" ? "passed" : (previewParam as PreviewPassVariant)));
      setIsCacheStale(false);
      return;
    }
    if (isFetchingRef.current || isCoolingDown) return;

    isFetchingRef.current = true;
    setIsFetching(true);
    setErrorMessage("");
    const startTime = Date.now();
    mixpanelTrack.dormitoryPassSyncStarted({
      isRefetch: Boolean(passResult),
      hasCachedResult: Boolean(passResult),
    });

    try {
      const res = await fetchDormitoryPassResultFromApp({
        stuno: linkedStudentId || resolveCurrentStudentId(),
        ...(explicitQueryYear && explicitQueryTerm
          ? { yy: explicitQueryYear, tmGbn: explicitQueryTerm }
          : {}),
      });

      if (!res.success || !res.data) {
        const issue = classifyPortalSyncError(res);
        const errorMsg = res.errorMessage || t("passResult.errors.fetchFailed");
        mixpanelTrack.dormitoryPassSyncFailed({
          stage: res.errorCode === "PARSE_ERROR" ? "PARSE" : "FETCH",
          issueKind: issue?.kind ?? "error",
          errorCode: res.errorCode || "FETCH_FAILED",
          errorMessage: errorMsg,
          durationMs: Date.now() - startTime,
          year: res.diagnostics?.requestedYear,
          term: res.diagnostics?.requestedTerm,
          responseFormat: res.diagnostics?.responseFormat,
          erpErrorCode: res.diagnostics?.erpErrorCode,
          responsePreview: res.diagnostics?.responsePreview,
          timings: res.timings,
        });

        if (issue?.kind === "reauth") {
          setReauthReason(issue.reason);
          return;
        }
        if (issue?.kind === "cooldown") {
          startCooldown(issue.retryAfterSec);
          setErrorMessage(t("portalReauth.cooldown", { sec: issue.retryAfterSec }));
          return;
        }
        if (issue?.kind === "busy") {
          setErrorMessage(t("portalReauth.busy"));
          return;
        }

        const cooldownSec = extractCooldownSeconds(res);
        if (cooldownSec) startCooldown(cooldownSec);
        setErrorMessage(errorMsg);
        return;
      }

      setPassResult(res.data);
      setIsCacheStale(false);
      try {
        await secureStorage.setCacheWithTtl(STORAGE_KEY_PASS_RESULT, res.data);
      } catch (storageErr: unknown) {
        mixpanelTrack.dormitoryPassSyncFailed({
          stage: "STORAGE_SAVE",
          issueKind: "error",
          errorCode: "STORAGE_SAVE_FAILED",
          errorMessage:
            storageErr instanceof Error ? storageErr.message : "캐시 저장 실패",
          durationMs: Date.now() - startTime,
        });
      }

      mixpanelTrack.dormitoryPassSyncCompleted({
        status: res.data.status,
        isTermOpen: res.data.isTermOpen,
        year: res.data.year,
        term: res.data.term,
        baseYear: res.data.baseYear,
        baseTerm: res.data.baseTerm,
        requestedYear: res.data.requestedYear,
        requestedTerm: res.data.requestedTerm,
        rawPassCode: res.data.rawPassCode,
        hasRoomAssignment: Boolean(res.data.roomNumber || res.data.studentDormNo),
        hasPaymentInfo: res.data.totalAmount !== null,
        termNoticeMessage: res.data.termNoticeMessage,
        durationMs: Date.now() - startTime,
        timings: res.timings,
      });
    } catch (err: unknown) {
      mixpanelTrack.dormitoryPassSyncFailed({
        stage: "UNKNOWN",
        issueKind: "error",
        errorCode: "UNEXPECTED_ERROR",
        errorMessage:
          err instanceof Error ? err.message : t("passResult.errors.fetchFailed"),
        durationMs: Date.now() - startTime,
      });
      setErrorMessage(
        err instanceof Error ? err.message : t("passResult.errors.fetchFailed"),
      );
    } finally {
      isFetchingRef.current = false;
      setIsFetching(false);
    }
  };

  if (isInitialLoading) {
    return (
      <PageContainer as="main">
        <StatusScreenContainer>
          <StatusHeader>
            <Skeleton width="84px" height="28px" style={{ borderRadius: 999 }} />
            <Skeleton width="220px" height="30px" />
            <Skeleton width="100%" height="20px" />
          </StatusHeader>
          <InfoListSection>
            <Skeleton width="100%" height="22px" />
            <Skeleton width="100%" height="22px" />
            <Skeleton width="100%" height="22px" />
            <Skeleton width="80%" height="22px" />
          </InfoListSection>
        </StatusScreenContainer>
      </PageContainer>
    );
  }

  // 1. 일반 웹 브라우저 (앱/확장 미지원)
  if (!agentAvailable) {
    return (
      <PageContainer as="main">
        <StatusScreenContainer>
          {isPreviewMode && <PreviewBadge>{t("passResult.previewBadge")}</PreviewBadge>}
          <StatusHeader>
            <StatusBadge $tone="neutral">{t("passResult.badges.webOnly")}</StatusBadge>
            <StatusTitle>{t("passResult.titles.webOnly")}</StatusTitle>
            <StatusDesc>{t("passResult.descriptions.webOnly")}</StatusDesc>
          </StatusHeader>
          <StatusBottomAction>
            <CapsuleButton
              variant="primary"
              fullWidth
              onClick={() => openUnidormAppOrStore(PATHS.DORMITORY_PASS)}
            >
              {t("passResult.actions.openApp")}
            </CapsuleButton>
          </StatusBottomAction>
        </StatusScreenContainer>
      </PageContainer>
    );
  }

  // 2. 비로그인
  if (!isLoggedIn && !isPreviewMode) {
    return (
      <PageContainer as="main">
        <StatusScreenContainer>
          <StatusHeader>
            <StatusBadge $tone="neutral">{t("passResult.badges.loginRequired")}</StatusBadge>
            <StatusTitle>{t("passResult.titles.loginRequired")}</StatusTitle>
            <StatusDesc>{t("passResult.descriptions.loginRequired")}</StatusDesc>
          </StatusHeader>
          <StatusBottomAction>
            <CapsuleButton
              variant="primary"
              fullWidth
              onClick={() => navigate(PATHS.LOGIN)}
            >
              {t("passResult.actions.goLogin")}
            </CapsuleButton>
          </StatusBottomAction>
        </StatusScreenContainer>
      </PageContainer>
    );
  }

  const displayStudentId = passResult?.studentId || linkedStudentId || "-";
  const fetchButtonLabel = isFetching
    ? t("passResult.actions.fetching")
    : isCoolingDown
      ? t("portalReauth.cooldownBtn", { sec: remainingSec })
      : passResult
        ? t("passResult.actions.refetch")
        : t("passResult.actions.fetch");

  // 3. 초기 미조회 상태 (로컬 캐시 없음)
  if (!passResult) {
    return (
      <PageContainer as="main">
        <StatusScreenContainer>
          {isPreviewMode && <PreviewBadge>{t("passResult.previewBadge")}</PreviewBadge>}
          <StatusHeader>
            <StatusBadge $tone="neutral">{t("passResult.badges.idle")}</StatusBadge>
            <StatusTitle>{t("passResult.titles.idle")}</StatusTitle>
            <StatusDesc>{t("passResult.descriptions.idle")}</StatusDesc>
          </StatusHeader>

          <InfoListSection as="section" aria-label={t("passResult.sections.account")}>
            <InfoRow>
              <span className="label">{t("passResult.labels.studentId")}</span>
              <span className="value tabular">{displayStudentId}</span>
            </InfoRow>
          </InfoListSection>

          {errorMessage && <ErrorBanner role="alert">{errorMessage}</ErrorBanner>}

          <StatusBottomAction>
            <CapsuleButton
              variant="primary"
              fullWidth
              disabled={isFetching || isCoolingDown}
              loading={isFetching}
              onClick={handleFetchPassResult}
            >
              {fetchButtonLabel}
            </CapsuleButton>
          </StatusBottomAction>
        </StatusScreenContainer>

        <PortalSyncProgressModal
          isOpen={isFetching}
          title={t("passResult.pageTitle")}
          currentMessage={t("passResult.actions.fetching")}
        />
        <PortalReauthModal
          reason={reauthReason}
          isFreshmanAccount={isFreshmanAccount}
          onClose={() => setReauthReason(null)}
          onConfirm={(reason) => {
            setReauthReason(null);
            goToReauth(reason);
          }}
        />
      </PageContainer>
    );
  }

  const termLabel = `${passResult.year ? t("passResult.values.yearSuffix", { year: passResult.year }) + " " : ""}${formatSemesterTerm(passResult.term, t)}`;
  const checkedAtText = formatCheckedAt(passResult.checkedAt, t);

  // 4. 조회 기간 아님 (findCourTermAuthOne yn != '1')
  if (!passResult.isTermOpen) {
    return (
      <PageContainer as="main">
        <StatusScreenContainer>
          {isPreviewMode && <PreviewBadge>{t("passResult.previewBadge")}</PreviewBadge>}
          <StatusHeader>
            <StatusBadge $tone="warn">{t("passResult.badges.outOfTerm")}</StatusBadge>
            <StatusTitle>{t("passResult.titles.outOfTerm")}</StatusTitle>
            <StatusDesc>{t("passResult.descriptions.outOfTerm")}</StatusDesc>
          </StatusHeader>

          <InfoListSection as="section" aria-label={t("passResult.sections.termNotice")}>
            <InfoRow>
              <span className="label">{t("passResult.labels.term")}</span>
              <span className="value">{termLabel}</span>
            </InfoRow>
            {passResult.termNoticeMessage && (
              <NoticeMessageBox>{passResult.termNoticeMessage}</NoticeMessageBox>
            )}
          </InfoListSection>

          {checkedAtText && (
            <SyncInfoBar>
              <SyncTimeWrapper>
                <Clock size={12} color="var(--text-tertiary)" />
                <span>{t("passResult.sync.lastChecked", { time: checkedAtText })}</span>
              </SyncTimeWrapper>
            </SyncInfoBar>
          )}

          {isCacheStale && (
            <StaleCacheBanner role="status">
              {t("passResult.sync.staleNotice")}
            </StaleCacheBanner>
          )}

          {errorMessage && <ErrorBanner role="alert">{errorMessage}</ErrorBanner>}

          <StatusBottomAction>
            <CapsuleButton
              variant="secondary"
              fullWidth
              disabled={isFetching || isCoolingDown}
              loading={isFetching}
              onClick={handleFetchPassResult}
            >
              {fetchButtonLabel}
            </CapsuleButton>
          </StatusBottomAction>
        </StatusScreenContainer>

        <PortalSyncProgressModal
          isOpen={isFetching}
          title={t("passResult.pageTitle")}
          currentMessage={t("passResult.actions.fetching")}
        />
        <PortalReauthModal
          reason={reauthReason}
          isFreshmanAccount={isFreshmanAccount}
          onClose={() => setReauthReason(null)}
          onConfirm={(reason) => {
            setReauthReason(null);
            goToReauth(reason);
          }}
        />
      </PageContainer>
    );
  }

  // 5~8. 조회 기간 내 판정 분기
  const isPassed = passResult.status === "PASSED";
  const isFailed = passResult.status === "FAILED";
  const isCancelled = passResult.status === "CANCELLED";
  const isWithdrawn = passResult.status === "WITHDRAWN";
  const hasRoomOrDormNo = Boolean(passResult.studentDormNo || passResult.roomNumber);

  const badgeTone: "positive" | "warn" | "neutral" = isPassed
    ? "positive"
    : isCancelled || isWithdrawn
      ? "warn"
      : "neutral";

  const badgeLabel = isPassed
    ? t("passResult.badges.passed")
    : isFailed
      ? t("passResult.badges.failed")
      : isCancelled
        ? t("passResult.badges.cancelled")
        : isWithdrawn
          ? t("passResult.badges.withdrawn")
          : t("passResult.badges.noInfo");

  const statusTitle = isPassed
    ? passResult.studentName
      ? t("passResult.titles.passed", { name: passResult.studentName })
      : t("passResult.titles.passedNoName")
    : isFailed
      ? t("passResult.titles.failed")
      : isCancelled
        ? t("passResult.titles.cancelled")
        : isWithdrawn
          ? t("passResult.titles.withdrawn")
          : t("passResult.titles.noInfo");

  const statusDesc = isPassed
    ? t("passResult.descriptions.passed")
    : isFailed
      ? t("passResult.descriptions.failed")
      : isCancelled
        ? t("passResult.descriptions.cancelled")
        : isWithdrawn
          ? t("passResult.descriptions.withdrawn")
          : t("passResult.descriptions.noInfo");

  const roomAndBedDisplay = [
    passResult.buildingName,
    passResult.roomNumber,
    passResult.bedNumber ? `${passResult.bedNumber}번` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <PageContainer as="main">
      <StatusScreenContainer>
        {isPreviewMode && <PreviewBadge>{t("passResult.previewBadge")}</PreviewBadge>}

        <StatusHeader>
          <StatusBadge $tone={badgeTone}>{badgeLabel}</StatusBadge>
          <StatusTitle>{statusTitle}</StatusTitle>
          <StatusDesc>{statusDesc}</StatusDesc>
        </StatusHeader>

        {passResult.status !== "NO_INFO" ? (
          <>
            <SectionBlock as="section" aria-label={t("passResult.sections.assignment")}>
              <SectionTitle>{t("passResult.sections.assignment")}</SectionTitle>
              <InfoListSection>
                <InfoRow>
                  <span className="label">{t("passResult.labels.term")}</span>
                  <span className="value">{termLabel}</span>
                </InfoRow>
                {passResult.dormName && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.dormitory")}</span>
                    <DormitoryBadge
                      dormType={passResult.dormName}
                      variant="subtle"
                      size="sm"
                    />
                  </InfoRow>
                )}
                {passResult.roomTypeName && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.roomType")}</span>
                    <span className="value">{passResult.roomTypeName}</span>
                  </InfoRow>
                )}
                {passResult.stayPeriodName && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.stayPeriod")}</span>
                    <span className="value">{passResult.stayPeriodName}</span>
                  </InfoRow>
                )}
                {isPassed && roomAndBedDisplay && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.roomAndBed")}</span>
                    <span className="value tabular">{roomAndBedDisplay}</span>
                  </InfoRow>
                )}
                {isPassed && passResult.studentDormNo && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.studentDormNo")}</span>
                    <span className="value tabular">{passResult.studentDormNo}</span>
                  </InfoRow>
                )}
                {passResult.applyDate && (
                  <InfoRow>
                    <span className="label">{t("passResult.labels.applyDate")}</span>
                    <span className="value tabular">{passResult.applyDate}</span>
                  </InfoRow>
                )}
              </InfoListSection>
            </SectionBlock>

            {isPassed && (
              <>
                <SectionBlock as="section" aria-label={t("passResult.sections.payment")}>
                  <SectionTitle>{t("passResult.sections.payment")}</SectionTitle>
                  <InfoListSection>
                    {passResult.totalAmount !== null && (
                      <InfoRow>
                        <span className="label">{t("passResult.labels.totalAmount")}</span>
                        <span className="value strong tabular">
                          {formatAmount(passResult.totalAmount, t)}
                        </span>
                      </InfoRow>
                    )}
                    <InfoRow>
                      <span className="label">{t("passResult.labels.installment")}</span>
                      <span className="value">
                        {passResult.isInstallment
                          ? t("passResult.values.yes")
                          : t("passResult.values.no")}
                      </span>
                    </InfoRow>
                    {passResult.isInstallment && passResult.firstAmount !== null && (
                      <InfoRow>
                        <span className="label">{t("passResult.labels.firstAmount")}</span>
                        <span className="value tabular">
                          {formatAmount(passResult.firstAmount, t)}
                        </span>
                      </InfoRow>
                    )}
                    {passResult.isInstallment && passResult.secondAmount !== null && (
                      <InfoRow>
                        <span className="label">{t("passResult.labels.secondAmount")}</span>
                        <span className="value tabular">
                          {formatAmount(passResult.secondAmount, t)}
                        </span>
                      </InfoRow>
                    )}
                    {passResult.paymentStatusLabel && (
                      <InfoRow>
                        <span className="label">{t("passResult.labels.paymentStatus")}</span>
                        <span
                          className={`value ${passResult.paymentStatusCode === "00" ? "warn" : "positive"}`}
                        >
                          {passResult.paymentStatusLabel}
                        </span>
                      </InfoRow>
                    )}
                    {passResult.paidDate && (
                      <InfoRow>
                        <span className="label">{t("passResult.labels.paidDate")}</span>
                        <span className="value tabular">{passResult.paidDate}</span>
                      </InfoRow>
                    )}
                    <InfoRow>
                      <span className="label">{t("passResult.labels.billPrint")}</span>
                      <span className="value">
                        {passResult.canPrintBill
                          ? t("passResult.values.billAvailable")
                          : t("passResult.values.billUnavailable")}
                      </span>
                    </InfoRow>
                  </InfoListSection>
                </SectionBlock>

                {(passResult.roommateStudentId || passResult.isRoommateMatched) && (
                  <SectionBlock as="section" aria-label={t("passResult.sections.roommate")}>
                    <SectionTitle>{t("passResult.sections.roommate")}</SectionTitle>
                    <InfoListSection>
                      {passResult.roommateStudentId && (
                        <InfoRow>
                          <span className="label">{t("passResult.labels.roommateId")}</span>
                          <span className="value tabular">
                            {passResult.roommateStudentId}
                          </span>
                        </InfoRow>
                      )}
                      <InfoRow>
                        <span className="label">{t("passResult.labels.roommateMatched")}</span>
                        <span
                          className={`value ${passResult.isRoommateMatched ? "positive" : ""}`}
                        >
                          {passResult.isRoommateMatched
                            ? t("passResult.values.matched")
                            : t("passResult.values.unmatched")}
                        </span>
                      </InfoRow>
                    </InfoListSection>
                  </SectionBlock>
                )}
              </>
            )}
          </>
        ) : (
          <GuideList>
            <GuideText>{t("passResult.guide.step1")}</GuideText>
            <GuideText>
              {t("passResult.guide.step2Prefix")}
              <InquiryLink
                href="https://forms.gle/PGkiDutmmT8gzddF7"
                target="_blank"
                rel="noreferrer"
              >
                {t("passResult.guide.step2Link")}
              </InquiryLink>
              {t("passResult.guide.step2Suffix")}
            </GuideText>
          </GuideList>
        )}

        {checkedAtText && (
          <SyncInfoBar>
            <SyncTimeWrapper>
              <Clock size={12} color="var(--text-tertiary)" />
              <span>{t("passResult.sync.lastChecked", { time: checkedAtText })}</span>
            </SyncTimeWrapper>
          </SyncInfoBar>
        )}

        {isCacheStale && (
          <StaleCacheBanner role="status">
            {t("passResult.sync.staleNotice")}
          </StaleCacheBanner>
        )}

        {errorMessage && <ErrorBanner role="alert">{errorMessage}</ErrorBanner>}

        <StatusBottomAction>
          <CapsuleButton
            variant={isPassed && !isCacheStale ? "secondary" : "primary"}
            fullWidth
            disabled={isFetching || isCoolingDown}
            loading={isFetching}
            onClick={handleFetchPassResult}
          >
            {fetchButtonLabel}
          </CapsuleButton>
          {isPassed && hasRoomOrDormNo && (
            <>
              <CardSyncHint>{t("passResult.hints.cardSyncDelay")}</CardSyncHint>
              <SecondaryTextButton
                type="button"
                onClick={() => {
                  mixpanelTrack.dormitoryCardEntryClicked("합격조회화면");
                  navigate(PATHS.DORMITORY_CARD);
                }}
              >
                {t("passResult.actions.viewCard")}
              </SecondaryTextButton>
            </>
          )}
          {isPassed && !hasRoomOrDormNo && (
            <CardSyncHint>{t("passResult.hints.cardPendingAssignment")}</CardSyncHint>
          )}
        </StatusBottomAction>
      </StatusScreenContainer>

      <PortalSyncProgressModal
        isOpen={isFetching}
        title={t("passResult.pageTitle")}
        currentMessage={t("passResult.actions.fetching")}
      />
      <PortalReauthModal
        reason={reauthReason}
        isFreshmanAccount={isFreshmanAccount}
        onClose={() => setReauthReason(null)}
        onConfirm={(reason) => {
          setReauthReason(null);
          goToReauth(reason);
        }}
      />
    </PageContainer>
  );
}

const PageContainer = styled.div`
  width: 100%;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px ${MOBILE_PAGE_GUTTER} calc(36px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
`;

const StatusScreenContainer = styled.div`
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const PreviewBadge = styled.div`
  align-self: flex-start;
  padding: 6px 12px;
  border-radius: var(--radius-full, 999px);
  background: var(--bg-warn, #fffaeb);
  color: var(--text-warn, #b58000);
  font-size: 12px;
  font-weight: 600;
`;

const StatusHeader = styled.header`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding-top: 8px;
`;

const StatusBadge = styled.span<{ $tone: "positive" | "warn" | "neutral" }>`
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: var(--radius-full, 999px);
  font-size: 12px;
  font-weight: 700;
  background: ${({ $tone }) =>
    $tone === "positive"
      ? "var(--bg-brand, #eff6ff)"
      : $tone === "warn"
        ? "var(--bg-warn, #fffaeb)"
        : "var(--bg-muted, #f1f3f5)"};
  color: ${({ $tone }) =>
    $tone === "positive"
      ? "var(--text-brand, #0061ff)"
      : $tone === "warn"
        ? "var(--text-warn, #b58000)"
        : "var(--text-secondary, #333d4b)"};
`;

const StatusTitle = styled.h1`
  margin: 0;
  font-size: 22px;
  line-height: 1.35;
  font-weight: 700;
  color: var(--text-primary, #191f28);
  word-break: keep-all;
`;

const StatusDesc = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--text-secondary, #333d4b);
  word-break: keep-all;
`;

const SectionBlock = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-tertiary, #8b95a1);
  padding-left: 4px;
`;

const InfoListSection = styled.div`
  background: var(--bg-base, #ffffff);
  border: 1px solid var(--border-default, #e5e8eb);
  border-radius: var(--radius-lg, 16px);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const InfoRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;

  .label {
    font-size: 14px;
    color: var(--text-tertiary, #8b95a1);
    flex-shrink: 0;
  }

  .value {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary, #191f28);
    text-align: right;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    word-break: keep-all;
  }

  .value.tabular {
    font-variant-numeric: tabular-nums;
  }

  .value.strong {
    font-weight: 700;
  }

  .value.positive {
    color: var(--text-brand, #0061ff);
  }

  .value.warn {
    color: var(--text-warn, #b58000);
  }
`;

const NoticeMessageBox = styled.p`
  margin: 0;
  padding: 12px;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-subtle, #f8f9fb);
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary, #333d4b);
  word-break: keep-all;
`;

const GuideList = styled.div`
  background: var(--bg-base, #ffffff);
  border: 1px solid var(--border-default, #e5e8eb);
  border-radius: var(--radius-lg, 16px);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const GuideText = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary, #333d4b);
  word-break: keep-all;
`;

const InquiryLink = styled.a`
  color: var(--text-brand, #0061ff);
  font-weight: 600;
  text-decoration: underline;
`;

const SyncInfoBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 4px;
`;

const SyncTimeWrapper = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-tertiary, #8b95a1);
  font-variant-numeric: tabular-nums;
`;

const StaleCacheBanner = styled.div`
  padding: 10px 12px;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-warn, #fffaeb);
  color: var(--text-warn, #b58000);
  font-size: 13px;
  line-height: 1.45;
  word-break: keep-all;
`;

const ErrorBanner = styled.div`
  padding: 12px 14px;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-error, #fff0f0);
  border: 1px solid var(--border-error-subtle, #ffd8d8);
  color: var(--text-error, #ef4444);
  font-size: 13px;
  line-height: 1.45;
  word-break: keep-all;
`;

const StatusBottomAction = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
`;

const SecondaryTextButton = styled.button`
  width: 100%;
  min-height: 44px;
  border: none;
  border-radius: var(--radius-full, 999px);
  background: transparent;
  color: var(--text-secondary, #333d4b);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    background: var(--bg-muted, #f1f3f5);
  }
`;

const CardSyncHint = styled.p`
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-tertiary, #8b95a1);
  text-align: center;
  word-break: keep-all;
`;
