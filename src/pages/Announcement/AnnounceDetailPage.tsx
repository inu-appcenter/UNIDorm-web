import { useNavigate, useParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import styled from "styled-components";
import { deleteAnnouncement } from "@/apis/announcements";
import { useAnnouncementDetail } from "@/queries/announcements";
import AnnounceAttachment from "../../components/announce/AnnounceAttachment.tsx";
import GrayDivider from "../../components/common/GrayDivider.tsx";
import { useSwipeable } from "react-swipeable";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import EmptyMessage from "../../constants/EmptyMessage.tsx";
import { useUserRole } from "@/hooks/useUserRole";
import {
  NoticeTagWrapper,
  TypeBadge,
  UrgentBadge,
} from "@/styles/announcement";
import CommonBottomSheet from "src/components/modal/CommonBottomSheet.tsx";
import { getLabelByValue } from "@/utils/announceUtils";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";
import { appBridge } from "@/utils/appBridgeAdapter";
import RichTextViewer from "@/components/common/Viewer/RichTextViewer";

export default function AnnounceDetailPage() {
  const { t } = useTranslation("board");
  const { boardId } = useParams<{ boardId: string }>();
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data, isLoading, isError } = useAnnouncementDetail(
    boardId ? Number(boardId) : undefined,
  );
  const announce = data?.announce ?? null;
  const attachments = data?.attachments ?? [];
  const images = useMemo(() => data?.images ?? [], [data?.images]);

  const navigate = useNavigate();
  const { isAdmin } = useUserRole();

  // 알림 읽음 처리 및 iOS 네이티브 브릿지 호출
  useEffect(() => {
    if (!boardId) return;

    const markReadAndNotifyNative = async () => {
      try {
        appBridge.enterDetailView({
          type: "NOTICE",
          id: boardId,
        });
      } catch (err) {
        console.error("enterDetailView 브릿지 호출 실패:", err);
      }
    };

    markReadAndNotifyNative();
  }, [boardId]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [boardId]);

  useEffect(() => {
    if (isError) void dialog.alert(t("announcement.loadFailed"));
  }, [isError, t]);

  // 상세 조회 추적 (공지당 한 번)
  const trackedIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!announce || trackedIdRef.current === announce.id) return;
    trackedIdRef.current = announce.id;
    mixpanelTrack.postViewed("공지사항", announce.id, announce.title);
  }, [announce]);

  const handleDelete = useCallback(async () => {
    if (!boardId) return;
    const confirmed = await dialog.confirm({
      description: t("announcement.deleteConfirm"),
      confirmText: "삭제하기",
      confirmVariant: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteAnnouncement(Number(boardId));
      mixpanelTrack.featureClicked("공지사항 삭제 완료", "공지사항_상세");
      await dialog.alert(t("announcement.deletedAlert"));
      navigate(-1);
    } catch {
      mixpanelTrack.featureClicked("공지사항 삭제 실패", "공지사항_상세");
      void dialog.alert(t("announcement.deleteFailed"));
    }
  }, [boardId, navigate, t]);

  const headerConfig = useMemo(() => {
    // 기본 메뉴 (수정/삭제)
    const baseMenuItems = [
      {
        label: t("announcement.editMenu"),
        onClick: () => {
          navigate(`/announcements/write?id=${boardId}`, {
            state: { announce, announceFiles: images },
          });
        },
      },
      {
        label: t("announcement.deleteMenu"),
        onClick: handleDelete,
      },
    ];

    // 선택적 메뉴 (링크가 있을 경우)
    const optionalItems = announce?.link
      ? [
          {
            label: t("announcement.viewOnDormWeb"),
            onClick: () => {
              const targetUrl = announce.link ?? "";
              mixpanelTrack.externalLinkClicked(
                "생활원 공지 원문",
                targetUrl,
                "공지사항_상세",
              );
              if (targetUrl) window.open(targetUrl, "_blank", "noopener,noreferrer");
            },
          },
        ]
      : [];

    // 권한별 메뉴 최종 조립
    const menuItems = isAdmin
      ? [...baseMenuItems, ...optionalItems]
      : optionalItems;

    return {
      title: t("announcement.detailTitle"),
      menuItems: menuItems.length > 0 ? menuItems : null, // 메뉴가 없으면 null 처리
    };
  }, [announce, images, isAdmin, navigate, handleDelete, boardId, t]); // 의존성 배열에 모두 추가

  /* 3. 헤더 주입 */
  useSetHeader(headerConfig);

  const [currentImage, setCurrentImage] = useState(0);
  const handlers = useSwipeable({
    onSwipedLeft: () =>
      setCurrentImage((idx) => Math.min(images.length - 1, idx + 1)),
    onSwipedRight: () => setCurrentImage((idx) => Math.max(0, idx - 1)),
    trackMouse: true,
  });


  return (
    <Wrapper>
      {/*<ScrollArea>*/}
      <Content>
        {isLoading ? (
          <LoadingSpinner message={t("announcement.loadingDetail")} />
        ) : announce ? (
          <>
            <TitleArea>
              <Title>{announce.title}</Title>
              <NoticeTagWrapper>
                {announce.emergency && <UrgentBadge>{t("announcement.urgent")}</UrgentBadge>}
                <TypeBadge type={announce.announcementType}>
                  {getLabelByValue(announce.announcementType)}
                </TypeBadge>
              </NoticeTagWrapper>
            </TitleArea>

            <UserInfo>
              <UserText>
                <Nickname>{announce.writer}</Nickname>
                <Date>{announce?.createdDate || t("announcement.loadingDate")}</Date>
              </UserText>
            </UserInfo>
            <GrayDivider margin={"16px 0"} />

            {images.length > 0 && (
              <ImageSlider {...handlers} style={{ touchAction: "pan-y" }}>
                <SliderItem
                  onClick={() => {
                    setPreviewUrl(images[currentImage].filePath);
                    setShowInfoModal(true);
                  }}
                >
                  <img
                    src={images[currentImage].filePath}
                    alt={t("announcement.imageAlt", { index: currentImage + 1 })}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      borderRadius: "10px",
                      userSelect: "none",
                      pointerEvents: "none",
                    }}
                    draggable={false}
                  />
                </SliderItem>
                <SliderIndicator>
                  {images.map((_, idx) => (
                    <Dot key={idx} $active={idx === currentImage} />
                  ))}
                </SliderIndicator>
              </ImageSlider>
            )}
            {attachments.length > 0 && (
              <AnnounceAttachment attachments={attachments} />
            )}

            <RichTextViewer content={announce.content} />
          </>
        ) : (
          <EmptyMessage message={t("announcement.emptyDetail")} />
        )}
      </Content>
      {/*</ScrollArea>*/}

      <CommonBottomSheet
        id={"이미지보기"}
        isOpen={showInfoModal}
        setIsOpen={setShowInfoModal}
      >
        <div style={{ textAlign: "center" }}>
          <img
            src={previewUrl || undefined}
            style={{ maxWidth: "100%" }}
            alt={t("announcement.previewAlt")}
          />
        </div>
      </CommonBottomSheet>
    </Wrapper>
  );
}

const Wrapper = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;

  flex: 1;
  padding: 0 16px 100px;
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`;

const UserInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  position: relative;
  overflow: visible;
`;

const UserText = styled.div`
  display: flex;
  flex-direction: column;
`;

const Nickname = styled.div`
  font-weight: 600;
  font-size: 14px;
`;

const Date = styled.div`
  font-size: 12px;
  color: gray;
`;

const Title = styled.h2`
  font-size: 18px;
  font-weight: bold;
  margin: 8px 0;
`;


const ImageSlider = styled.div`
  width: 100%;
  max-width: 500px;
  height: 240px;
  background: #f0f0f0;
  position: relative;
  overflow: hidden;
  margin-bottom: 24px;
  border-radius: 10px;

  align-self: center;
`;

const SliderItem = styled.div`
  width: 100%;
  height: 100%;
  cursor: pointer;
`;

const SliderIndicator = styled.div`
  position: absolute;
  bottom: 8px;
  width: 100%;
  text-align: center;
`;

const Dot = styled.span<{ $active: boolean }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  margin: 0 4px;
  border-radius: 50%;
  background: ${({ $active }) => ($active ? "#222" : "#ddd")};
  transition: background 0.2s;
`;

const TitleArea = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;


