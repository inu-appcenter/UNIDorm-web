import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import StepFlow from "../../components/complain/StepFlow.tsx";
import ComplainCard from "../../components/complain/ComplainCard.tsx";
import ComplainAnswerCard from "../../components/complain/ComplainAnswerCard.tsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { deleteComplaint } from "@/apis/complain";
import { useComplaintDetail } from "@/queries/complaints";
import {
  assignComplaintOfficer,
  updateComplaintStatus,
} from "@/apis/complainAdmin";
import RoundSquareWhiteButton from "../../components/button/RoundSquareWhiteButton.tsx";
import RoundSquareButton from "../../components/button/RoundSquareButton.tsx";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import EmptyMessage from "../../constants/EmptyMessage.tsx";
import { useUserRole } from "@/hooks/useUserRole";
import { TipImage } from "@/types/tips";
import { useSetHeader } from "@/hooks/useSetHeader";
import { PATHS } from "@/constants/paths";
import { mixpanelTrack } from "@/utils/mixpanel";

const ComplainDetailPage = () => {
  const { t } = useTranslation("board");
  const { isAdmin } = useUserRole();

  const { complainId } = useParams<{ complainId: string }>();
  const [selectedManager, setSelectedManager] = useState("생활원");
  const navigate = useNavigate();

  const { data: complaintData, isLoading } = useComplaintDetail(
    complainId ? Number(complainId) : undefined,
    { asAdmin: isAdmin },
  );
  const complaint = complaintData ?? null;
  const complainImages = useMemo(
    () =>
      (complaint?.images ?? []).map(
        (url: string, index): TipImage => ({
          contentType: "",
          imageUrl: url,
          fileSize: 0,
          imageName: t("complainDetailExtra.imageAlt", { index: index + 1 }),
        }),
      ),
    [complaint, t],
  );
  const [showModal, setShowModal] = useState(false);

  // 민원 상세 조회 추적 (민원당 한 번)
  const trackedIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!complaint || trackedIdRef.current === complaint.id) return;
    trackedIdRef.current = complaint.id;
    mixpanelTrack.postViewed("민원", complaint.id, complaint.title);
  }, [complaint]);

  const handleStatus = async (status: string) => {
    try {
      if (!isAdmin || !complainId) {
        return;
      }
      if (status === "처리완료") {
        void dialog.alert(t("complain.detail.statusNeedAssign"));
        return;
      }
      const confirmed = await dialog.confirm({
        description: t("complain.detail.statusChangeConfirm", { status }),
        confirmText: "변경하기",
      });
      if (!confirmed) {
        return;
      }
      if (status === "담당자 배정") {
        setShowModal(true);
        return;
      } else {
        await updateComplaintStatus(
          Number(complainId),
          status,
        );
      }
    } catch (error) {
      console.error("민원 처리상태 변경 실패:", error);
    }
  };

  const handleAssign = async () => {
    if (!selectedManager) {
      void dialog.alert(t("complain.detail.selectManagerAlert"));
      return;
    }
    if (!complainId) return;

    try {
      await updateComplaintStatus(Number(complainId), "담당자 배정");
      await assignComplaintOfficer(Number(complainId), selectedManager);
      mixpanelTrack.featureClicked("민원 담당자 배정 완료", "민원_상세");

      setShowModal(false);
    } catch (err) {
      mixpanelTrack.featureClicked("민원 담당자 배정 실패", "민원_상세");
      console.error("담당자 배정 실패:", err);
    }
  };

  const handleDelete = useCallback(async () => {
    try {
      const confirmed = await dialog.confirm({
        description: t("complain.detail.deleteConfirm"),
        confirmText: "삭제하기",
        confirmVariant: "danger",
      });
      if (!confirmed) return;

      if (!complaint?.id) {
        console.error("삭제 중 오류가 발생했습니다.");
        return;
      }

      await deleteComplaint(complaint?.id);
      mixpanelTrack.featureClicked("민원 삭제 완료", "민원_상세");

      await dialog.alert(t("complain.detail.deletedAlert"));
      navigate(PATHS.COMPLAIN.ROOT, { replace: true });
    } catch (err) {
      mixpanelTrack.featureClicked("민원 삭제 실패", "민원_상세");
      console.error("민원 삭제 실패:", err);
    }
  }, [complaint?.id, navigate, t]);

  const headerConfig = useMemo(
    () => ({
      title: t("complain.detail.title"),
      menuItems:
        complaint?.status === "대기중"
          ? [
              {
                label: t("complainDetailExtra.edit"),
                onClick: () => {
                  navigate(`${PATHS.COMPLAIN.WRITE}?id=${complainId}`, {
                    state: {
                      complain: complaint,
                      complainImages: complainImages,
                    },
                  });
                },
              },
              {
                label: t("complainDetailExtra.delete"),
                onClick: handleDelete,
              },
            ]
          : null,
    }),
    [complainImages, complaint, complainId, handleDelete, navigate, t],
  );

  useSetHeader(headerConfig);

  return (
    <ComplainListPageWrapper data-mp-mask="true">
      {isLoading ? (
        <LoadingSpinner message={t("complainDetailExtra.loading")} />
      ) : complaint ? (
        <>
          <StepFlow
            activeIndex={
              complaint.status === "대기중"
                ? 0
                : complaint.status === "담당자 배정"
                  ? 1
                  : complaint.status === "처리중"
                    ? 2
                    : complaint.status === "처리완료"
                      ? 3
                      : complaint.status === "반려"
                        ? 4
                        : 0
            }
            assignee={complaint.officer}
            handleStatus={isAdmin ? handleStatus : undefined}
          />
          <ComplainCardsContainer>
            <ComplainCard
              date={complaint.createdDate}
              type={complaint.type}
              dorm={complaint.dormType}
              location={`${complaint.building} ${complaint.floor} ${complaint.roomNumber} / ${complaint.bedNumber} 침대`}
              title={complaint.title}
              content={complaint.content}
              images={complaint.images}
              incidentDate={complaint.incidentDate}
              incidentTime={complaint.incidentTime}
              specificLocation={complaint.specificLocation}
              studentNumber={complaint.studentNumber}
            />
            {complaint.reply && (
              <ComplainAnswerCard
                date={complaint.reply.createdDate}
                type={t("complainDetailExtra.replyType")}
                managerName={complaint.reply.responderName}
                title={complaint.reply.replyTitle}
                content={complaint.reply.replyContent}
                images={complaint.reply.attachmentUrl}
              />
            )}
          </ComplainCardsContainer>
        </>
      ) : (
        <EmptyMessage message={t("complainDetailExtra.loadError")} />
      )}

      {showModal && (
        <ModalBackGround>
          <Modal>
            <ModalContentWrapper>
              <ModalHeader>
                <h2>{t("complainDetailExtra.assignTitle")}</h2>
                <span>{t("complainDetailExtra.assignSubtitle")}</span>
              </ModalHeader>

              <ModalScrollArea>
                <label
                  htmlFor="manager"
                  style={{
                    fontWeight: "bold",
                    marginBottom: "8px",
                    display: "block",
                  }}
                >
                  {t("complainDetailExtra.assigneeLabel")}
                </label>
                <input
                  type="text"
                  id="manager"
                  value={selectedManager}
                  onChange={(e) => setSelectedManager(e.target.value)}
                  placeholder={t("complainDetailExtra.assigneePlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px",
                    boxSizing: "border-box",
                    borderRadius: "8px",
                    border: "1px solid #ccc",
                  }}
                />
              </ModalScrollArea>
            </ModalContentWrapper>

            <ButtonGroupWrapper>
              <RoundSquareWhiteButton
                btnName={t("complainDetailExtra.cancel")}
                onClick={() => setShowModal(false)}
              />
              <RoundSquareButton btnName={t("complainDetailExtra.confirm")} onClick={handleAssign} />
            </ButtonGroupWrapper>
          </Modal>
        </ModalBackGround>
      )}

      {complaint && complaint?.status !== "대기중" && isAdmin && (
        <WriteButton
          onClick={() =>
            navigate(`/admin/complain/answer/${complainId}`, {
              state: {
                complain: complaint,
                manager: complaint.officer,
                Images: complaint?.reply?.attachmentUrl,
              },
            })
          }
        >
          ✏️ {complaint.reply ? t("complainDetailExtra.replyEdit") : t("complainDetailExtra.replyWrite")}
        </WriteButton>
      )}
    </ComplainListPageWrapper>
  );
};

export default ComplainDetailPage;

const ComplainListPageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;

  overflow-y: auto;

`;

const ComplainCardsContainer = styled.div`
  display: flex;
  flex-direction: column; /* 기본은 세로 배열 */
  gap: 16px;

  @media (min-width: 768px) {
    /* 화면 너비가 768px 이상일 때 가로 배열로 전환 */
    flex-direction: row;
    justify-content: start;
    align-items: flex-start;

    & > div {
      flex: 1; /* 각 카드가 동일한 너비를 갖도록 함 */
      min-width: 0;
    }
  }
`;

const ModalBackGround = styled.div`
  position: fixed;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.5);
  inset: 0 0 0 0;
  z-index: 9999;
`;

const Modal = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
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

  .title {
    width: 100%;
    flex: 1;
    overflow-y: auto;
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
  overflow-wrap: break-word;
  word-break: keep-all;
  text-align: center;

  h2 {
    margin: 0;
    box-sizing: border-box;
    font-size: 24px;
  }
  span {
    font-size: 14px;
    color: #6c6c74;
  }
`;

const ModalScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding-right: 8px;

  &::-webkit-scrollbar {
    display: block;
    width: 8px;
  }
  &::-webkit-scrollbar-thumb {
    background-color: #ccc;
    border-radius: 4px;
  }
  &::-webkit-scrollbar-track {
    background-color: transparent;
  }

  scrollbar-width: thin;
  scrollbar-color: #ccc transparent;
`;

const ButtonGroupWrapper = styled.div`
  display: flex;
  flex-direction: row;
  gap: 6px;
`;

const WriteButton = styled.button`
  position: fixed;
  bottom: calc(40px + var(--safe-area-bottom, 0px));
  right: 20px;
  background-color: #007bff;
  color: #f4f4f4;
  border-radius: 24px;
  padding: 12px 16px;
  font-weight: bold;
  border: none;
  cursor: pointer;
  box-shadow: 0px 2px 6px rgba(0, 0, 0, 0.2);
  z-index: 100;

  @media (min-width: 1024px) {
    bottom: 28px;
    right: max(28px, calc((100vw - 800px) / 2 + 28px));
  }
`;
