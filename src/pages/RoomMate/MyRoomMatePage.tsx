import styled from "styled-components";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import IconTextButton from "../../components/button/IconTextButton.tsx";
import StyledTextArea from "../../components/roommate/StyledTextArea.tsx";
import RoomMateInfoArea from "../../components/roommate/RoomMateInfoArea.tsx";
import {
  cancelRoommateMatching,
  deleteMyRoommateRules,
  sendQuickMessage,
  updateMyRoommateRules,
} from "@/apis/roommate";
import RoundSquareButton from "../../components/button/RoundSquareButton.tsx";
import QuickMessageModal from "../../components/roommate/QuickMessageModal.tsx";
import { putUserTimetableImage } from "@/apis/members";
import RoundSquareWhiteButton from "../../components/button/RoundSquareWhiteButton.tsx";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useSetHeader } from "@/hooks/useSetHeader";
import {
  CONTAINER_MAX_WIDTH,
  PAGE_GUTTER,
  PC_MEDIA,
  TABLET_MEDIA,
} from "@/styles/unidormResponsive";
import CommonBottomSheet from "../../components/modal/CommonBottomSheet.tsx";
import {
  roommateKeys,
  useMyRoommateInfo,
  useMyRoommateRules,
  useMyRoommateTimetableImage,
  useUserTimetableImage,
} from "@/queries/roommates";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

export default function MyRoomMatePage() {
  const { t } = useTranslation("roommate");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: roommateInfo = null, isSuccess: isRoommateSuccess } =
    useMyRoommateInfo();
  const notFound = Boolean(isRoommateSuccess && !roommateInfo);
  const hasAlerted404 = useRef(false);

  useEffect(() => {
    if (notFound && !hasAlerted404.current) {
      hasAlerted404.current = true;
      void dialog.alert(t("myExtra.notFoundAlert"));
    }
  }, [notFound, t]);

  const { data: rulesData, isLoading: isRulesLoading } = useMyRoommateRules();
  const [text, setText] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  useInitFromQuery(rulesData, (data) => {
    const initialRules = data.rules ?? [];
    setText(initialRules.join("\n"));
  });

  const { data: myTimetable } = useUserTimetableImage();
  const { data: roommateTimetable } = useMyRoommateTimetableImage({
    enabled: !notFound,
  });

  const myTimetableImageUrl = myTimetable?.imageUrl;
  const roommateTimetableImageUrl = roommateTimetable?.imageUrl;
  const loading = isRulesLoading;

  const [showQuickModal, setShowQuickModal] = useState(false);
  const [showImgConfirmModal, setShowImgConfirmModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>("");

  const isDisabled = notFound;

  const menuItems = [
    {
      label: t("myExtra.disconnectMenu"),
      onClick: async () => {
        const confirmed = await dialog.confirm({
          description: t("myExtra.disconnectConfirm", {
            name: roommateInfo?.name,
          }),
          confirmText: "끊기",
          confirmVariant: "danger",
        });
        if (!confirmed) return;

        const matchingId = roommateInfo?.matchingId;
        if (!matchingId) {
          void dialog.alert(t("myExtra.disconnectFailed"));
          return;
        }

        try {
          await cancelRoommateMatching(matchingId);
          mixpanelTrack.roommateMatchingCancelled(true);
          queryClient.invalidateQueries({ queryKey: roommateKeys.myInfo() });
          await dialog.alert(
            t("myExtra.disconnectSuccess", { name: roommateInfo?.name }),
          );
          navigate("/home");
        } catch (error) {
          mixpanelTrack.roommateMatchingCancelled(false);
          void dialog.alert(t("myExtra.disconnectFailed"));
          console.error(error);
        }
      },
    },
  ];

  const ruleMenuItems = notFound
    ? []
    : [
        {
          label: t("myExtra.editRulesMenu"),
          onClick: () => {
            setIsEditing(true);
          },
        },
        {
          label: t("myExtra.deleteRulesMenu"),
          onClick: async () => {
            const confirmed = await dialog.confirm({
              description: t("myExtra.deleteRulesConfirm"),
              confirmText: "삭제하기",
              confirmVariant: "danger",
            });
            if (!confirmed) return;
            try {
              await deleteMyRoommateRules();
              mixpanelTrack.roommateRulesChanged("삭제", true);
              setText("");
              await queryClient.invalidateQueries({
                queryKey: roommateKeys.rules(),
              });
              void dialog.alert(t("myExtra.deleteRulesSuccess"));
              setIsEditing(false);
            } catch (error) {
              mixpanelTrack.roommateRulesChanged("삭제", false);
              void dialog.alert(t("myExtra.deleteRulesFailed"));
              console.error(error);
            }
          },
        },
      ];

  const timetableMenuItems = [
    {
      label: t("myExtra.addMyTimetableMenu"),
      onClick: () => {
        if (isDisabled) return;
        document.getElementById("timetable-upload")?.click();
      },
    },
  ];



  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);

  // 슬라이드 요소 참조 배열
  const sliderRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const indexRef = useRef(0);
  const totalSlides = 2;

  // 동적 높이 상태
  const [sliderHeight, setSliderHeight] = useState<number | string>("auto");

  // 슬라이더 높이 업데이트
  const updateSliderHeight = useCallback(() => {
    if (slideRefs.current[currentIndex]) {
      setSliderHeight(slideRefs.current[currentIndex]?.offsetHeight || "auto");
    }
  }, [currentIndex]);

  useEffect(() => {
    updateSliderHeight();
    window.addEventListener("resize", updateSliderHeight);
    return () => window.removeEventListener("resize", updateSliderHeight);
  }, [updateSliderHeight, myTimetableImageUrl, roommateTimetableImageUrl]);

  const handleUploadImage = async () => {
    if (!imageFile) return;

    try {
      const response = await putUserTimetableImage(imageFile);

      if (response.status === 200) {
        mixpanelTrack.roommateTimetableUploaded(true);
        await queryClient.invalidateQueries({
          queryKey: roommateKeys.myTimetable(),
        });
        void dialog.alert(t("myExtra.timetableUploadedAlert"));
        setShowImgConfirmModal(false);

        if (sliderRef.current) {
          sliderRef.current.scrollTo({
            left: sliderRef.current.clientWidth,
            behavior: "smooth",
          });
        }
      } else {
        mixpanelTrack.roommateTimetableUploaded(false);
        void dialog.alert(t("myExtra.timetableUploadFailed"));
      }
    } catch (error) {
      mixpanelTrack.roommateTimetableUploaded(false);
      void dialog.alert(t("myExtra.timetableUploadError"));
      console.error(error);
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setShowImgConfirmModal(true);
    }
  };

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    const handleManualScroll = () => {
      if (!slider) return;
      const newIndex = Math.round(slider.scrollLeft / slider.clientWidth);
      indexRef.current = newIndex;
      setCurrentIndex(newIndex);
    };

    slider.addEventListener("scroll", handleManualScroll);

    return () => {
      slider.removeEventListener("scroll", handleManualScroll);
    };
  }, []);

  useSetHeader({ title: t("myExtra.pageTitle"), menuItems });

  return (
    <MyRoomMatePageWrapper>
      {showImgConfirmModal && previewUrl && (
        <ModalBackGround>
          <Modal>
            {t("myExtra.uploadTimetableConfirm")}
            <img src={previewUrl} />
            <ButtonGroupWrapper>
              <RoundSquareWhiteButton
                btnName={t("myExtra.cancel")}
                onClick={() => setShowImgConfirmModal(false)}
              />
              <RoundSquareButton
                btnName={t("myExtra.upload")}
                onClick={handleUploadImage}
              />
            </ButtonGroupWrapper>
          </Modal>
        </ModalBackGround>
      )}

      <RoomMateInfoArea roommateInfo={roommateInfo} notFound={notFound} />

      <DisabledWrapper disabled={isDisabled}>
        <DisabledWrapper disabled={isDisabled}>
          <IconTextButton
            type="quickmessage"
            onClick={() => {
              if (isDisabled) return;
              setShowQuickModal(true);
            }}
          />
        </DisabledWrapper>

        {showQuickModal && (
          <QuickMessageModal
            onClose={() => setShowQuickModal(false)}
            onSelect={async (message) => {
              try {
                console.log("선택된 메시지:", message);
                const confirmed = await dialog.confirm({
                  description: t("myExtra.quickMessageConfirm", {
                    name: roommateInfo?.name,
                  }),
                  confirmText: "보내기",
                });
                if (!confirmed) return;

                await sendQuickMessage(message);
                mixpanelTrack.roommateQuickMessageSent(true);
                void dialog.alert(t("myExtra.sentAlert"));
              } catch (error) {
                mixpanelTrack.roommateQuickMessageSent(false);
                console.log(error);
                void dialog.alert(t("myExtra.sendFailedAlert"));
              }

              setShowQuickModal(false);
            }}
          />
        )}

        <input
          type="file"
          accept="image/*"
          id="timetable-upload"
          style={{ display: "none" }}
          onChange={(e) => {
            handleImageChange(e);
            e.target.value = "";
          }}
        />

        <IconTextButton type="addtimetable" menuItems={timetableMenuItems} />

        <div
          style={{ position: "relative", width: "100%", overflow: "hidden" }}
        >
          <FullWidthSlider ref={sliderRef} style={{ height: sliderHeight }}>
            {/* ref 할당 변경 */}
            <FullWidthSlide
              ref={(el) => {
                slideRefs.current[0] = el;
              }}
            >
              <div className="timetableTitle">{t("myExtra.partnerTimetableTitle")}</div>
              {roommateTimetableImageUrl ? (
                <img
                  src={roommateTimetableImageUrl}
                  alt={t("myExtra.partnerTimetableTitle")}
                  onLoad={updateSliderHeight}
                  onClick={() => {
                    setSelectedImageUrl(roommateTimetableImageUrl);
                    setShowImageModal(true);
                  }}
                  style={{
                    width: "100%",
                    height: "auto",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                />
              ) : (
                <Placeholder style={{ whiteSpace: "pre-line" }}>
                  {t("myExtra.partnerTimetableEmpty")}
                </Placeholder>
              )}
            </FullWidthSlide>

            {/* ref 할당 변경 */}
            <FullWidthSlide
              ref={(el) => {
                slideRefs.current[1] = el;
              }}
            >
              <div className="timetableTitle">{t("myExtra.myTimetableTitle")}</div>
              {myTimetableImageUrl ? (
                <img
                  src={myTimetableImageUrl}
                  alt={t("myExtra.myTimetableTitle")}
                  onLoad={updateSliderHeight}
                  onClick={() => {
                    setSelectedImageUrl(myTimetableImageUrl);
                    setShowImageModal(true);
                  }}
                  style={{
                    width: "100%",
                    height: "auto",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                />
              ) : (
                <Placeholder style={{ whiteSpace: "pre-line" }}>
                  {t("myExtra.myTimetableEmpty")}
                </Placeholder>
              )}
            </FullWidthSlide>
          </FullWidthSlider>

          <IndicatorWrapper>
            {Array.from({ length: totalSlides }).map((_, idx) => (
              <Dot key={idx} active={idx === currentIndex} />
            ))}
          </IndicatorWrapper>
        </div>

        <IconTextButton
          type="createrules"
          onClick={() => {
            if (isDisabled) return;
          }}
          menuItems={ruleMenuItems}
        />

        <StyledTextArea
          value={text}
          onChange={(e) => {
            if (isDisabled) return;
            setText(e.target.value);
          }}
          readOnly={!isEditing || isDisabled}
          placeholder={
            loading
              ? t("myExtra.loadingRules")
              : t("myExtra.emptyRulesPlaceholder")
          }
        />
        {isEditing && !isDisabled && (
          <div>
            <RoundSquareButton
              btnName={t("myExtra.saveBtn")}
              onClick={async () => {
                try {
                  const newRules = text
                    .split("\n")
                    .map((line) => line.trim())
                    .filter((line) => line !== "");

                  await updateMyRoommateRules({ rules: newRules });
                  mixpanelTrack.roommateRulesChanged("저장", true);
                  await queryClient.invalidateQueries({
                    queryKey: roommateKeys.rules(),
                  });
                  void dialog.alert(t("myExtra.rulesSavedAlert"));
                  setIsEditing(false);
                } catch (error) {
                  mixpanelTrack.roommateRulesChanged("저장", false);
                  void dialog.alert(t("myExtra.rulesSaveFailedAlert") + error);
                }
              }}
            />
          </div>
        )}
      </DisabledWrapper>

      <CommonBottomSheet
        id={"이미지보기"}
        isOpen={showImageModal}
        setIsOpen={setShowImageModal}
      >
        <div style={{ textAlign: "center" }}>
          <img
            src={selectedImageUrl}
            style={{ maxWidth: "100%" }}
            alt={t("detailExtra.timetableAlt")}
          />
        </div>
      </CommonBottomSheet>
    </MyRoomMatePageWrapper>
  );
}

const MyRoomMatePageWrapper = styled.div`
  padding: 0 16px 100px;

  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;

  width: 100%;
  max-width: ${CONTAINER_MAX_WIDTH.reading};
  margin: 0 auto;
  height: 100%;

  overflow-y: auto;

  @media ${TABLET_MEDIA} {
    padding: 16px ${PAGE_GUTTER.tablet} 100px;
  }

  @media ${PC_MEDIA} {
    padding: 20px ${PAGE_GUTTER.desktop} 64px;
  }
`;

const DisabledWrapper = styled.div<{ disabled: boolean }>`
  position: relative;

  display: flex;
  flex-direction: column;
  gap: 16px;

  ${({ disabled }) =>
    disabled
      ? `
    pointer-events: none;
    opacity: 0.5;
  `
      : `
    pointer-events: auto;
    opacity: 1;
  `}
`;

// 높이 전환 애니메이션, 수직 스크롤 방지 추가
const FullWidthSlider = styled.div`
  display: flex;
  align-items: flex-start;
  overflow-x: scroll;
  overflow-y: hidden;
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  width: 100%;
  position: relative;
  -ms-overflow-style: none;
  scrollbar-width: none;
  transition: height 0.3s ease-in-out;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const FullWidthSlide = styled.div`
  flex: 0 0 100%;
  scroll-snap-align: start;
  width: 100%;
  box-sizing: border-box;

  .timetableTitle {
    font-weight: 500;
    font-size: 14px;
    margin-bottom: 8px;
  }
`;

const IndicatorWrapper = styled.div`
  width: 100%;
  display: flex;
  pointer-events: none;
  margin-top: 8px;
`;

const Dot = styled.div<{ active: boolean }>`
  height: 4px;
  flex: 1;
  background-color: ${({ active }) => (active ? "#FFD600" : "#ccc")};
  transition: background-color 0.3s ease;
  border-radius: 2px;
  &:not(:last-child) {
    margin-right: 6px;
  }
`;

const Placeholder = styled.div`
  width: 100%;
  height: auto;
  min-height: 250px;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: #f0f0f0;
  color: #888;
  border-radius: 8px;
  font-size: 16px;
  text-align: center;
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

  img {
    width: 100%;
    height: auto;
    max-height: 300px;
    object-fit: contain;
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

const ButtonGroupWrapper = styled.div`
  display: flex;
  flex-direction: row;
  gap: 6px;
`;
