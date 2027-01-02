import { useEffect, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { useSetHeader } from "@/hooks/useSetHeader";
import {
  clearDebugLogs,
  DEBUG_LOG_UPDATED_EVENT,
  DebugLogEntry,
  getDebugLogs,
} from "@/utils/debugLog";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

const formatTimestamp = (timestamp: string) => {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }

  return date.toLocaleString("ko-KR", {
    hour12: false,
  });
};

const formatDetailValue = (value: unknown) => {
  if (value === null || value === undefined) {
    return "-";
  }

  if (typeof value === "string") {
    return value;
  }

  return JSON.stringify(value);
};

const DebugLogPage = () => {
  const { t } = useTranslation("mypage");
  const [logs, setLogs] = useState<DebugLogEntry[]>([]);

  const syncLogs = () => {
    setLogs([...getDebugLogs()].reverse());
  };

  useSetHeader({
    title: t("debugLog.title"),
  });

  useEffect(() => {
    syncLogs();

    window.addEventListener("storage", syncLogs);
    window.addEventListener(DEBUG_LOG_UPDATED_EVENT, syncLogs);

    return () => {
      window.removeEventListener("storage", syncLogs);
      window.removeEventListener(DEBUG_LOG_UPDATED_EVENT, syncLogs);
    };
  }, []);

  const handleClearLogs = async () => {
    const confirmed = await dialog.confirm({
      description: t("debugLog.clearConfirm"),
      confirmText: "지우기",
      confirmVariant: "danger",
    });
    if (!confirmed) {
      return;
    }

    clearDebugLogs();
    mixpanelTrack.featureClicked("디버그 로그 초기화", "디버그로그페이지");
  };

  return (
    <PageWrapper>
      <TopSection>
        <SummaryCard>
          <SummaryTitle>{t("debugLog.summaryTitle")}</SummaryTitle>
          <SummaryText>{t("debugLog.summaryDesc")}</SummaryText>
          <SummaryMeta>{t("debugLog.summaryMeta")}</SummaryMeta>
        </SummaryCard>

        <ButtonRow>
          <ActionButton type="button" onClick={syncLogs}>
            {t("debugLog.refresh")}
          </ActionButton>
          <DangerButton type="button" onClick={handleClearLogs}>
            {t("debugLog.clear")}
          </DangerButton>
        </ButtonRow>
      </TopSection>

      {logs.length === 0 ? (
        <EmptyState>
          {t("debugLog.emptyTitle")}
          <br />
          {t("debugLog.emptyDesc")}
        </EmptyState>
      ) : (
        <LogList>
          {logs.map((log) => (
            <LogCard key={log.id}>
              <LogHeader>
                <CategoryBadge>{log.category}</CategoryBadge>
                <TimestampText>{formatTimestamp(log.timestamp)}</TimestampText>
              </LogHeader>
              <ActionText>{log.action}</ActionText>
              {log.details && Object.keys(log.details).length > 0 && (
                <DetailList>
                  {Object.entries(log.details).map(([key, value]) => (
                    <DetailRow key={`${log.id}-${key}`}>
                      <DetailKey>{key}</DetailKey>
                      <DetailValue>{formatDetailValue(value)}</DetailValue>
                    </DetailRow>
                  ))}
                </DetailList>
              )}
            </LogCard>
          ))}
        </LogList>
      )}
    </PageWrapper>
  );
};

export default DebugLogPage;

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  height: 100%;
  padding: 24px 16px 100px;
  box-sizing: border-box;
  overflow-y: auto;
`;

const TopSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const SummaryCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid #e5e7eb;
  border-radius: 18px;
  background: #ffffff;
`;

const SummaryTitle = styled.div`
  font-size: 17px;
  font-weight: 700;
  color: #111827;
`;

const SummaryText = styled.div`
  font-size: 14px;
  line-height: 1.6;
  color: #4b5563;
`;

const SummaryMeta = styled.div`
  font-size: 12px;
  color: #6b7280;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ActionButton = styled.button`
  flex: 1;
  height: 44px;
  border: none;
  border-radius: 14px;
  background: #111827;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
`;

const DangerButton = styled(ActionButton)`
  background: #fee2e2;
  color: #b91c1c;
`;

const EmptyState = styled.div`
  padding: 40px 20px;
  border: 1px dashed #d1d5db;
  border-radius: 18px;
  background: #ffffff;
  text-align: center;
  color: #6b7280;
  font-size: 14px;
  line-height: 1.7;
`;

const LogList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const LogCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid #e5e7eb;
  border-radius: 18px;
  background: #ffffff;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04);
`;

const LogHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
`;

const CategoryBadge = styled.span`
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 6px 10px;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 700;
`;

const TimestampText = styled.span`
  font-size: 12px;
  color: #6b7280;
  text-align: right;
`;

const ActionText = styled.div`
  font-size: 15px;
  font-weight: 700;
  color: #111827;
`;

const DetailList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
`;

const DetailRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
`;

const DetailKey = styled.span`
  flex-shrink: 0;
  color: #6b7280;
`;

const DetailValue = styled.span`
  color: #111827;
  text-align: right;
  word-break: break-word;
`;

