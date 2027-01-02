import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { OpenChatReportReason } from "@/apis/report";
import { mixpanelTrack } from "@/utils/mixpanel";

type Action = "menu" | "report";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  senderName: string;
  content: string;
  canKick: boolean;
  onReport: (reason: OpenChatReportReason) => Promise<void>;
  onKick: () => Promise<void>;
}

const REPORT_REASON_KEYS: OpenChatReportReason[] = [
  "SPAM_AD",
  "ABUSE",
  "FRAUD",
  "ETC",
];

export default function ChatMessageActionSheet(props: Props) {
  const { t } = useTranslation("chat");
  const [action, setAction] = useState<Action>("menu");
  const [selected, setSelected] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (props.open) {
      setAction("menu");
      setSelected("");
    }
  }, [props.open]);

  const submit = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      await props.onReport(selected as OpenChatReportReason);
      mixpanelTrack.chatMessageActionSubmitted({
        action: "신고",
        reason: selected,
        success: true,
      });
      props.onOpenChange(false);
    } catch (err) {
      mixpanelTrack.chatMessageActionSubmitted({
        action: "신고",
        reason: selected,
        success: false,
      });
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const kick = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await props.onKick();
      mixpanelTrack.chatMessageActionSubmitted({ action: "강퇴", success: true });
      props.onOpenChange(false);
    } catch (err) {
      mixpanelTrack.chatMessageActionSubmitted({ action: "강퇴", success: false });
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer.Root
      open={props.open}
      onOpenChange={props.onOpenChange}
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Overlay />
        <Content>
          <Handle />
          {action === "menu" ? (
            <Body>
              <Drawer.Title>{t("message.optionsTitle")}</Drawer.Title>
              <MessageInfo>
                <span>{props.senderName}</span>
                <p>{props.content || t("common.photo")}</p>
              </MessageInfo>
              <Primary onClick={() => setAction("report")}>{t("message.reportBtn")}</Primary>
              {props.canKick && (
                <Danger disabled={submitting} onClick={kick}>
                  {t("message.kickBtn")}
                </Danger>
              )}
              <Cancel onClick={() => props.onOpenChange(false)}>{t("common.cancel")}</Cancel>
            </Body>
          ) : (
            <Body>
              <Drawer.Title>{t("message.selectReportReason")}</Drawer.Title>
              <ReasonList>
                {REPORT_REASON_KEYS.map((value) => (
                  <ReasonRow key={value} onClick={() => setSelected(value)}>
                    {t(`message.reportReasons.${value}`)}
                    <Radio $checked={selected === value} />
                  </ReasonRow>
                ))}
              </ReasonList>
              <Primary disabled={!selected || submitting} onClick={submit}>
                {t("message.reportBtn")}
              </Primary>
              <Cancel onClick={() => props.onOpenChange(false)}>{t("common.cancel")}</Cancel>
            </Body>
          )}
        </Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

const Overlay = styled(Drawer.Overlay)`
  position: fixed;
  inset: 0;
  z-index: 20000;
  background: rgba(0, 0, 0, 0.4);
`;
const Content = styled(Drawer.Content)`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20001;
  max-width: 420px;
  margin: 0 auto;
  border-radius: 16px 16px 0 0;
  background: white;
  outline: none;
`;
const Handle = styled.div`
  width: 60px;
  height: 4px;
  margin: 12px auto 16px;
  border-radius: 4px;
  background: #dfdfdf;
`;
const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 20px calc(16px + var(--safe-area-bottom, 0px));
  h2 {
    margin: 0 0 4px;
    color: #3d3d3d;
    font:
      600 20px/1.5 Pretendard,
      sans-serif;
  }
`;
const MessageInfo = styled.div`
  span {
    color: #8b8b8b;
    font:
      400 12px/1.5 Pretendard,
      sans-serif;
  }
  p {
    margin: 4px 0 12px;
    color: #3d3d3d;
    font:
      400 14px/1.5 Pretendard,
      sans-serif;
  }
`;
const SheetButton = styled.button`
  width: 100%;
  height: 48px;
  border: 0;
  border-radius: 8px;
  color: white;
  font:
    600 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;
const Primary = styled(SheetButton)`
  background: #1677ff;
`;
const Danger = styled(SheetButton)`
  background: #f7f7f7;
  color: #ff453a;
`;
const Cancel = styled(SheetButton)`
  background: #f7f7f7;
  color: #b8b8b8;
`;
const ReasonList = styled.div`
  display: flex;
  flex-direction: column;
`;
const ReasonRow = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border: 0;
  background: transparent;
  color: #3d3d3d;
  font:
    400 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
`;
const Radio = styled.span<{ $checked: boolean }>`
  width: 20px;
  height: 20px;
  box-sizing: border-box;
  border-radius: 50%;
  border: 1px solid ${({ $checked }) => ($checked ? "#1677ff" : "#dfdfdf")};
  box-shadow: ${({ $checked }) =>
    $checked ? "inset 0 0 0 4px white, inset 0 0 0 10px #1677ff" : "none"};
`;
