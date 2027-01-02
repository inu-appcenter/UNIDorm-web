import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import styled from "styled-components";
import RichTextViewer from "@/components/common/Viewer/RichTextViewer";
import { FaRegHeart } from "react-icons/fa";
import { useSwipeable } from "react-swipeable";
import useUserStore from "../../stores/useUserStore.ts";
import UserInfo from "../../components/common/UserInfo.tsx";
import CommentSection from "../../components/comment/CommentSection.tsx";
import CommentInputBox from "../../components/comment/CommentInputBox.tsx";
import { ReplyProps } from "@/types/comment";
import {
  createTipComment,
  deleteTip,
  deleteTipComment,
  setTipLiked,
} from "@/apis/tips";
import { useQueryClient } from "@tanstack/react-query";
import { tipKeys, useTipDetail } from "@/queries/tips";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import EmptyMessage from "../../constants/EmptyMessage.tsx";
import CommonBottomSheet from "src/components/modal/CommonBottomSheet.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "src/hooks/useUserRole";
import { mixpanelTrack } from "@/utils/mixpanel";

export default function TipDetailPage() {
  const { t } = useTranslation("board");
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();

  const [showInfoModal, setShowInfoModal] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState("");
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);

  // 꿀팁 작성·수정·삭제 권한 확인 (서버 SecurityConfig와 동일: SUPPORTERS 또는 ADMIN)
  const { isSupporters, isMainAdmin } = useUserRole();
  const canManageTip = isSupporters || isMainAdmin;

  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [isLikePending, setIsLikePending] = useState(false);
  const [isCommentPending, setIsCommentPending] = useState(false);
  const [isReplyPending, setIsReplyPending] = useState(false);

  const queryClient = useQueryClient();
  const { data, isLoading } = useTipDetail(boardId ? Number(boardId) : undefined);
  const tip = data?.tip ?? null;
  const images = data?.images ?? [];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [boardId]);

  // 좋아요는 누르는 즉시 반영하고, 다시 조회된 서버 값으로 맞춥니다.
  useEffect(() => {
    if (!tip) return;
    setLikeCount(tip.tipLikeCount);
    setLiked(tip.checkLikeCurrentUser ?? false);
  }, [tip]);

  // 상세 조회 추적 (글당 한 번)
  const trackedIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!tip || trackedIdRef.current === tip.boardId) return;
    trackedIdRef.current = tip.boardId;
    mixpanelTrack.postViewed("꿀팁", tip.boardId, tip.title);
  }, [tip]);

  const handleDelete = async () => {
    if (!boardId) return;
    const confirmed = await dialog.confirm({
      description: t("tip.deleteConfirm"),
      confirmText: "삭제하기",
      confirmVariant: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteTip(Number(boardId));
      await queryClient.invalidateQueries({ queryKey: tipKeys.all });
      await dialog.alert(t("tip.deletedAlert"));
      navigate(-1);
    } catch {
      void dialog.alert(t("tip.deleteFailed"));
    }
  };

  const handleDeleteComment = async (tipCommentId: number) => {
    await deleteTipComment(tipCommentId);
    await queryClient.invalidateQueries({ queryKey: tipKeys.all });
  };

  const handleLike = async () => {
    if (!boardId || isLikePending) return;
    if (!isLoggedIn) {
      void dialog.alert(t("tip.loginRequired"));
      return;
    }
    try {
      setIsLikePending(true);
      await setTipLiked(Number(boardId), !liked);

      if (!liked) {
        mixpanelTrack.likeClicked("꿀팁", boardId, "꿀팁상세");
      }

      setLiked((prev) => !prev);
      setLikeCount((prev) => prev + (liked ? -1 : 1));
      await queryClient.invalidateQueries({ queryKey: tipKeys.all });
    } catch {
      void dialog.alert(t("tip.likeFailed"));
    } finally {
      setIsLikePending(false);
    }
  };

  const handleCommentSubmit = async () => {
    if (isCommentPending || !commentInput.trim()) return;
    if (!isLoggedIn) {
      void dialog.alert(t("tip.commentLoginRequired"));
      return;
    }
    try {
      setIsCommentPending(true);
      await createTipComment({
        parentCommentId: null,
        tipId: Number(boardId),
        reply: commentInput,
      });
      await queryClient.invalidateQueries({ queryKey: tipKeys.all });
      mixpanelTrack.commentCreated("꿀팁", "꿀팁상세");
      setCommentInput("");
    } catch {
      void dialog.alert(t("tip.commentFailed"));
    } finally {
      setIsCommentPending(false);
    }
  };

  const handleReplySubmit = async ({
    parentCommentId,
    replyInputs,
    setReplyInputs,
    setReplyInputOpen,
  }: ReplyProps) => {
    if (isReplyPending) return;
    if (!isLoggedIn) {
      void dialog.alert(t("tip.commentLoginRequired"));
      return;
    }
    const replyInput = replyInputs[parentCommentId];
    if (!replyInput?.trim()) return;
    try {
      setIsReplyPending(true);
      await createTipComment({
        parentCommentId: parentCommentId,
        tipId: Number(boardId),
        reply: replyInput,
      });
      await queryClient.invalidateQueries({ queryKey: tipKeys.all });
      mixpanelTrack.commentCreated("꿀팁_답글", "꿀팁상세");
      setReplyInputs((prev) => ({ ...prev, [parentCommentId]: "" }));
      setReplyInputOpen((prev) => ({ ...prev, [parentCommentId]: false }));
    } catch {
      void dialog.alert(t("tip.replyFailed"));
    } finally {
      setIsReplyPending(false);
    }
  };

  const [currentImage, setCurrentImage] = useState(0);
  const handlers = useSwipeable({
    onSwipedLeft: () =>
      setCurrentImage((idx) => Math.min(images.length - 1, idx + 1)),
    onSwipedRight: () => setCurrentImage((idx) => Math.max(0, idx - 1)),
    trackMouse: true,
  });

  // 관리자 권한이 있는 경우에만 헤더 메뉴 노출
  useSetHeader({
    title: t("tip.detailTitle"),
    menuItems:
      isLoggedIn && canManageTip
        ? [
            {
              label: t("tip.editMenu"),
              onClick: () => navigate(`/tips/write?id=${boardId}`),
            },
            {
              label: t("tip.deleteMenu"),
              onClick: handleDelete,
            },
          ]
        : undefined,
  });

  return (
    <Wrapper>
      <Content>
        {isLoading ? (
          <LoadingSpinner message={t("tip.loadingDetail")} />
        ) : tip ? (
          <>
            <UserInfo
              username={tip.name}
              createDate={tip.createDate}
              authorImagePath={tip.writerImageFile}
            />

            {images.length > 0 && (
              <ImageSlider {...handlers} style={{ touchAction: "pan-y" }}>
                <SliderItem
                  onClick={() => {
                    setPreviewUrl(images[currentImage].imageUrl);
                    setShowInfoModal(true);
                  }}
                >
                  <img
                    src={images[currentImage].imageUrl}
                    alt={t("tip.imageAlt", { index: currentImage + 1 })}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain", // 원본 비율 유지하며 전체 노출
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

            <Title>{tip.title}</Title>
            <RichTextViewer content={tip.content} />
            <Divider />

            <LikeBox onClick={handleLike} style={{ cursor: "pointer" }}>
              <FaRegHeart
                style={{ color: liked ? "#e25555" : "#bbb" }}
                size={18}
              />
              {t("tip.likeCount", { count: likeCount })}
            </LikeBox>
            <Divider />
            <CommentSection
              CommentDtoList={tip.tipCommentDtoList}
              handleReplySubmit={handleReplySubmit}
              handleDeleteComment={handleDeleteComment}
            />
          </>
        ) : (
          <EmptyMessage message={t("tip.emptyDetail")} />
        )}
      </Content>
      <CommentInputBox
        commentInput={commentInput}
        setCommentInput={setCommentInput}
        handleCommentSubmit={handleCommentSubmit}
      />

      <CommonBottomSheet
        id={"이미지보기"}
        isOpen={showInfoModal}
        setIsOpen={setShowInfoModal}
      >
        <div style={{ textAlign: "center" }}>
          <img
            src={previewUrl || undefined}
            style={{ maxWidth: "100%" }}
            alt={t("tip.previewAlt")}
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
  padding: 16px 16px 100px;
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
`;

const ImageSlider = styled.div`
  width: 100%;
  height: 250px;
  background: #f8f8f8; // 배경색을 살짝 조정하여 이미지 경계 구분
  position: relative;
  overflow: hidden;
  margin-bottom: 24px;
  border-radius: 10px;
`;

const SliderItem = styled.div`
  width: 100%;
  height: 100%;
  cursor: pointer;
  display: flex;
  justify-content: center;
  align-items: center;
`;

const SliderIndicator = styled.div`
  position: absolute;
  bottom: 8px;
  width: 100%;
  text-align: center;
`;

const Title = styled.h2`
  font-size: 16px;
  font-weight: bold;
  margin: 8px 0;
`;

const LikeBox = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0;
  color: #555;
`;

const Divider = styled.div`
  height: 1px;
  background-color: #eee;
  margin: 16px 0;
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
