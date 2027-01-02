import styled from "styled-components";
import { useTranslation } from "react-i18next";
import GroupPurchaseInfo from "./GroupPurchaseInfo.tsx";
import RoundSquareButton from "../button/RoundSquareButton.tsx";
import { requestRoommateMatchingByChatRoom } from "@/apis/roommate";
import { MdHelpOutline } from "react-icons/md";
import RoundSquareWhiteButton from "../button/RoundSquareWhiteButton.tsx";
import { useEffect, useState } from "react";
import 궁금해하는횃불이 from "../../assets/roommate/궁금해하는횃불이.webp";
import TooltipMessage from "../common/TooltipMessage.tsx";
import { createPortal } from "react-dom";
import { ChevronRight } from "lucide-react";

import { useNavigate } from "react-router-dom";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

// 로컬 스토리지 키 정의
const TOOLTIP_CLOSED_STORAGE_KEY = "roommate_chat_tooltip_closed_list";

interface ChatInfoProps {
  selectedTab: string;
  partnerName?: string;
  roomId?: number;
  isChatted?: boolean;
  boardTitle?: string;
  onBoardTitleClick?: () => void;
  isMyRoommate?: boolean;
  isBlocked?: boolean;
}

const ChatInfo = ({
  selectedTab,
  partnerName,
  roomId,
  isChatted,
  boardTitle,
  onBoardTitleClick,
  isMyRoommate = false,
  isBlocked = false,
}: ChatInfoProps) => {
  const { t } = useTranslation("chat");
  const navigate = useNavigate();
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [isRequestMode, setIsRequestMode] = useState(false);
  // 초기값은 false로 두고, useEffect에서 확인 후 true로 변경
  const [showTooltip, setShowTooltip] = useState(false);

  // roomId가 바뀌면 해당 방에서 툴팁을 닫은 적이 있는지 확인
  useEffect(() => {
    if (!roomId) return;

    const checkTooltipStatus = () => {
      try {
        const storedList = localStorage.getItem(TOOLTIP_CLOSED_STORAGE_KEY);
        const closedList: number[] = storedList ? JSON.parse(storedList) : [];

        // 이 방 ID가 닫은 목록에 없으면 툴팁 표시
        if (!closedList.includes(roomId)) {
          setShowTooltip(true);
        } else {
          setShowTooltip(false);
        }
      } catch (error) {
        console.error("로컬 스토리지 파싱 에러", error);
        setShowTooltip(true);
      }
    };

    checkTooltipStatus();
  }, [roomId]);

  // 툴팁 닫기 핸들러 (영구 저장)
  const handleCloseTooltip = () => {
    setShowTooltip(false);
    if (!roomId) return;

    try {
      const storedList = localStorage.getItem(TOOLTIP_CLOSED_STORAGE_KEY);
      const closedList: number[] = storedList ? JSON.parse(storedList) : [];

      // 중복되지 않게 현재 roomId 추가
      if (!closedList.includes(roomId)) {
        closedList.push(roomId);
        localStorage.setItem(
          TOOLTIP_CLOSED_STORAGE_KEY,
          JSON.stringify(closedList),
        );
      }
    } catch (error) {
      console.error("툴팁 상태 저장 실패", error);
    }
  };

  const handleMatchingRequest = async () => {
    const confirmed = await dialog.confirm({
      description: t("info.requestRoommateConfirm", { name: partnerName }),
      confirmText: "신청하기",
    });
    if (!confirmed) {
      return;
    }

    if (!roomId) {
      void dialog.alert(t("info.requestError"));
      return;
    }
    try {
      const response = await requestRoommateMatchingByChatRoom({
        chatRoomId: roomId,
      });
      mixpanelTrack.chatRoommateMatchRequested({ roomId, success: true });
      console.log("매칭 요청 성공:", response.data);
      void dialog.alert(t("infoExtra.matchSuccessAlert"));
    } catch (error: unknown) {
      const err = error as { response?: { status?: number } };
      mixpanelTrack.chatRoommateMatchRequested({
        roomId,
        success: false,
        httpStatus: err.response?.status,
      });
      if (err.response?.status === 404) {
        void dialog.alert(t("info.roomOrUserNotFound"));
        console.error("채팅방 또는 사용자를 찾을 수 없습니다.");
      } else if (err.response?.status === 409) {
        void dialog.alert(t("info.alreadyRequested"));
        console.error("이미 매칭 요청을 보낸 상태입니다.");
      } else {
        void dialog.alert(t("infoExtra.unknownErrorPrefix", { error: String(error) }));
        console.error("알 수 없는 오류 발생:", error);
      }
    }
  };

  return (
    <ChatInfoWrapper>
      <ContentWrapper>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            minWidth: 0,
          }}
        >
          <div className="title">{partnerName}</div>
          {boardTitle && (
            <BoardTitleButton type="button" onClick={onBoardTitleClick}>
              <span>{boardTitle}</span>
              <ChevronRight size={14} aria-hidden="true" />
            </BoardTitleButton>
          )}
          {selectedTab === "공동구매" && <GroupPurchaseInfo />}
        </div>
      </ContentWrapper>
      <FunctionWrapper>
        {selectedTab === "룸메이트" && (
          <RelativeWrapper>
            {isMyRoommate ? (
              <RoundSquareButton
                btnName={t("infoExtra.myRoommateBtn")}
                onClick={() => navigate("/roommate/my")}
              />
            ) : (
              <RoundSquareButton
                btnName={t("infoExtra.applyRoommateBtn")}
                disabled={isBlocked}
                onClick={() => {
                  if (isBlocked) {
                    void dialog.alert(t("info.blockedUserError"));
                    return;
                  }
                  if (!isChatted) {
                    void dialog.alert(t("infoExtra.needChatFirst"));
                    return;
                  }
                  setIsRequestMode(true);
                  setShowInfoModal(true);
                }}
              />
            )}
            {!isMyRoommate && !isBlocked && showTooltip && (
              <TooltipMessage
                message={t("infoExtra.applyPrompt")}
                onClose={handleCloseTooltip} // 닫기 버튼 클릭 시 저장 로직 실행
                position="bottom"
                align="right"
                width="110px"
              />
            )}
          </RelativeWrapper>
        )}
      </FunctionWrapper>
      <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
        <MdHelpOutline
          color={"gray"}
          size={24}
          style={{ cursor: "pointer" }}
          onClick={() => {
            mixpanelTrack.featureClicked("채팅방 매칭 도움말 열기", "채팅방");
            setShowInfoModal(true);
          }}
        />
      </div>
      {showInfoModal &&
        createPortal(
          <ModalBackGround>
            <Modal>
              <ModalContentWrapper>
                <ModalHeader>
                  <img src={궁금해하는횃불이} className="wonder-character" />
                  <h2>{t("infoExtra.modalTitle")}</h2>
                  <span>{t("infoExtra.modalSubtitle")}</span>
                </ModalHeader>
                <ModalScrollArea>
                  <h3>{t("infoExtra.q1Title")}</h3>
                  <p>
                    {t("infoExtra.q1Body1")}
                    <strong>{t("infoExtra.q1BodyStrong")}</strong>
                    {t("infoExtra.q1Body2")}
                  </p>

                  <p>
                    {t("infoExtra.q1Body3")}
                    <br />
                    <strong>
                      {t("infoExtra.q1Body4")}
                      <br />
                      <span style={{ color: "red" }}>
                        {t("infoExtra.q1Body5")}
                      </span>
                    </strong>
                  </p>
                  <h3>{t("infoExtra.q2Title")}</h3>
                  <p>
                    <strong style={{ color: "red" }}>
                      {t("infoExtra.q2Body1")}
                      <br />
                      {t("infoExtra.q2Period")}
                    </strong>
                    <br />
                    <NoticeButtonRow>
                      <NoticeShortcutButton
                        type="button"
                        onClick={() => {
                          setShowInfoModal(false);
                          navigate("/announcements");
                        }}
                      >
                        {t("infoExtra.goToNotices")}
                        <ChevronRight size={14} />
                      </NoticeShortcutButton>
                    </NoticeButtonRow>
                    <br />
                    {t("infoExtra.q2MethodTitle")}
                    <br />
                    {t("infoExtra.q2MethodPath")}
                    <a
                      href="https://portal.inu.ac.kr"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      https://portal.inu.ac.kr
                    </a>
                    {t("infoExtra.q2MethodPathSuffix")}
                    <br />
                    {t("infoExtra.q2CautionTitle")}
                    <br />
                    {t("infoExtra.q2Caution1")}
                    <br />
                    {t("infoExtra.q2Caution2")}
                    <br />
                    {t("infoExtra.q2Caution3")}
                    <br />
                    <br />
                    {t("infoExtra.q2MorePrefix")}
                    <a
                      href="https://dorm.inu.ac.kr/dorm/6521/subview.do?enc=Zm5jdDF8QEB8JTJGYmJzJTJGZG9ybSUyRjIwMDMlMkY0MTc4MDglMkZhcnRjbFZpZXcuZG8lM0ZwYWdlJTNEMSUyNnNyY2hDb2x1bW4lM0QlMjZzcmNoV3JkJTNEJTI2YmJzQ2xTZXElM0QlMjZiYnNPcGVuV3JkU2VxJTNEJTI2cmdzQmduZGVTdHIlM0QlMjZyZ3NFbmRkZVN0ciUzRCUyNmlzVmlld01pbmUlM0RmYWxzZSUyNnBhc3N3b3JkJTNEJTI2"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("infoExtra.q2MoreLink")}
                    </a>
                    {t("infoExtra.q2MoreSuffix")}
                  </p>
                </ModalScrollArea>
              </ModalContentWrapper>
              {isRequestMode && (
                <div style={{ padding: "10px 0", textAlign: "center" }}>
                  {t("info.requestRoommateConfirm", { name: partnerName })}
                </div>
              )}
              <ButtonGroupWrapper>
                <RoundSquareWhiteButton
                  btnName={t("common.close")}
                  onClick={() => {
                    setShowInfoModal(false);
                    setIsRequestMode(false);
                  }}
                />
                {isRequestMode && (
                  <RoundSquareButton
                    btnName={t("common.send")}
                    onClick={handleMatchingRequest}
                  />
                )}
              </ButtonGroupWrapper>
            </Modal>
          </ModalBackGround>,
          document.body,
        )}
    </ChatInfoWrapper>
  );
};
export default ChatInfo;

const ChatInfoWrapper = styled.div`
  width: 100%;
  height: fit-content;
  padding: 8px 20px;

  display: flex;
  flex-direction: row;

  box-sizing: border-box;

  gap: 16px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.1);
  background: white;
  position: relative; /* z-index 컨텍스트 생성 */
  z-index: 100;
`;

const ContentWrapper = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;

  .title {
    font-style: normal;
    font-weight: 500;
    font-size: 16px;
    line-height: 24px;
    letter-spacing: 0.38px;

    color: #1c1c1e;
  }
`;

const BoardTitleButton = styled.button`
  display: flex;
  width: 100%;
  max-width: 100%;
  align-items: center;
  gap: 2px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #1677ff;
  font:
    500 12px/1.5 Pretendard,
    sans-serif;
  text-align: left;
  cursor: pointer;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  svg {
    flex: 0 0 auto;
  }
`;

const FunctionWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
`;

const RelativeWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
`;

const ModalBackGround = styled.div`
  position: fixed;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.5);
  inset: 0 0 0 0;
  z-index: 20000;
`;

const Modal = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  padding: 32px 20px;
  border-radius: 16px;
  width: 90%;
  max-width: 420px;
  max-height: 80%;
  background: white;
  color: #333366;
  font-weight: 500;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  animation: fadeIn 0.3s ease-out;
  overflow: hidden;
  position: relative;

  .wonder-character {
    position: absolute;
    top: 10px;
    right: 0;
    width: 100px;
    height: 100px;
    z-index: 1000;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

const ModalContentWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;
`;

const ModalHeader = styled.div`
  flex-shrink: 0;
  margin-bottom: 12px;
  justify-content: space-between;
  padding-right: 50px;
  overflow-wrap: break-word;
  word-break: keep-all;

  h2 {
    margin: 0;
    box-sizing: border-box;
  }
  span {
    font-size: 14px;
  }
`;

const ModalScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding-right: 8px;
`;

const ButtonGroupWrapper = styled.div`
  display: flex;
  flex-direction: row;
  gap: 6px;
`;

const NoticeButtonRow = styled.div`
  margin: 8px 0 12px 0;
`;

const NoticeShortcutButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background-color: #1677ff;
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.2s;

  &:hover {
    background-color: #0958d9;
  }
`;
