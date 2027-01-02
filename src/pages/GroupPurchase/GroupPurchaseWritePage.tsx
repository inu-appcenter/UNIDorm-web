import { useMemo, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { groupPurchaseKeys, useGroupPurchaseDetail } from "@/queries/groupPurchases";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import CommonBottomSheet from "src/components/modal/CommonBottomSheet";
import useUserStore from "../../stores/useUserStore";
import { createGroupPurchase, updateGroupPurchase } from "@/apis/groupPurchase";
import { CreateGroupOrderRequest } from "@/types/grouporder";
import { useGroupPurchaseForm } from "@/utils/useGroupPurchaseForm";
import CategorySelector from "../../components/GroupPurchase/CategorySelector.tsx";
import DeadlineSelector from "../../components/GroupPurchase/DeadlineSelector.tsx";
import HowToCreateOpenChat from "../../components/GroupPurchase/HowToCreateOpenChat.tsx";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import { useFileHandler } from "@/hooks/useFileHandler";
import FileUploader from "../../components/common/FileUploader.tsx";
import Modal from "../../components/modal/Modal.tsx";
import { CheckBeforeDeal2 } from "@/constants/CheckBeforeDeal2";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";

export default function GroupPurchaseWritePage() {
  const { t } = useTranslation("board");
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get("id");
  const editId = queryId ? Number(queryId) : undefined;

  const { post: statePost, curImages: stateImages } = (location.state as {
    post?: NonNullable<typeof detailData>["post"];
    curImages?: NonNullable<typeof detailData>["images"];
  } | null) || {};
  const [post, setPost] = useState<NonNullable<typeof detailData>["post"] | null>(
    statePost ?? null,
  );

  const { data: detailData, isLoading: isDetailLoading } = useGroupPurchaseDetail(
    !statePost && editId ? editId : undefined,
  );

  const initialImages = useMemo(() => {
    if (stateImages && stateImages.length > 0) return stateImages;
    if (detailData?.images && detailData.images.length > 0) return detailData.images;
    return [];
  }, [stateImages, detailData?.images]);

  // 이미지 상태 및 핸들러 커스텀 훅
  const { files, addFiles, deleteFile, isFileLoading, fileLoadError } = useFileHandler({
    initialFiles: initialImages,
    mode: "image",
    maxCount: 5,
  });

  useInitFromQuery(
    detailData,
    (fetched: typeof detailData) => {
      if (!statePost && fetched) {
        const item = fetched.post;
        setPost(item);
      }
    },
    editId,
  );

  const {
    isEditMode,
    formData,
    formHandlers,
    getDeadlineString,
    validateForm,
  } = useGroupPurchaseForm(post);

  const {
    title,
    price,
    description,
    purchaseLink,
    openchatLink,
    category,
    deadline,
  } = formData;

  const {
    setTitle,
    setPrice,
    setDescription,
    setPurchaseLink,
    setOpenchatLink,
    setCategory,
    setDeadline,
  } = formHandlers;

  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);
  // const [isModalOpen, setIsModalOpen] = useState(true);
  const [isHowtoModalOpen, setIsHowToModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);

  const handleSubmit = async () => {
    if (isLoading || isFileLoading || isDetailLoading) return;
    if (isEditMode && fileLoadError) {
      void dialog.alert("기존 이미지를 불러오지 못해 저장할 수 없어요. 새로고침 후 다시 시도해 주세요.");
      return;
    }
    if (!validateForm()) return;

    // DeadlineSelector에서 선택한 값 기반으로 문자열 생성
    const deadlineString = getDeadlineString();

    const requestDto: CreateGroupOrderRequest = {
      title,
      description,
      price: Number(price),
      link: purchaseLink,
      openChatLink: openchatLink,
      groupOrderType: category,
      deadline: deadlineString,
    };

    try {
      setIsLoading(true);
      if (isEditMode && post?.id) {
        await updateGroupPurchase(post.id, requestDto, files);
        await queryClient.invalidateQueries({ queryKey: groupPurchaseKeys.all });
        mixpanelTrack.gpPostSubmitted({
          isEdit: true,
          category,
          imageCount: files.length,
          hasOpenChatLink: Boolean(openchatLink.trim()),
          hasPurchaseLink: Boolean(purchaseLink.trim()),
        });
        await dialog.alert(t("groupPurchase.write.updatedAlert"));
      } else {
        await createGroupPurchase(requestDto, files);
        await queryClient.invalidateQueries({ queryKey: groupPurchaseKeys.all });
        mixpanelTrack.gpPostSubmitted({
          isEdit: false,
          category,
          imageCount: files.length,
          hasOpenChatLink: Boolean(openchatLink.trim()),
          hasPurchaseLink: Boolean(purchaseLink.trim()),
        });
        await dialog.alert(t("groupPurchase.write.createdAlert"));
      }
      navigate(-1);
    } catch (error) {
      const err = error as { response?: { data?: { errors?: string[] } } };
      const errors = err.response?.data?.errors ?? [];
      mixpanelTrack.gpPostSubmitFailed({
        isEdit: Boolean(isEditMode),
        category,
        errorCount: errors.length,
      });

      console.error("게시글 등록/수정 실패:", errors);
      void dialog.alert(t("groupPurchase.write.errorPrefix") + errors.join("\n"));
    } finally {
      setIsLoading(false);
    }
  };

  useSetHeader({
    title: isEditMode ? t("groupPurchase.write.headerEdit") : t("groupPurchase.write.headerCreate"),
  });

  return (
    <Wrapper>
      {(isLoading || isDetailLoading) && (
        <LoadingSpinner
          overlay
          message={
            isDetailLoading ? t("groupPurchase.write.loading") : t("groupPurchase.write.submitting")
          }
        />
      )}
      {/*거래 전 확인하세요 모달*/}
      {/*<CommonBottomSheet*/}
      {/*  id={"checkbefore"}*/}
      {/*  isOpen={isModalOpen}*/}
      {/*  setIsOpen={setIsModalOpen}*/}
      {/*  children={<CheckBeforeContent />}*/}
      {/*/>*/}
      <CommonBottomSheet
        id={"howToCreateOpenChat"}
        title={t("groupPurchase.write.openChatManual")}
        isOpen={isHowtoModalOpen}
        setIsOpen={setIsHowToModalOpen}
        children={<HowToCreateOpenChat />}
      />
      <SectionTitle>
        {t("groupPurchase.write.titleLabel")} <span className="required"> *</span>
      </SectionTitle>
      <InputField
        placeholder={t("groupPurchase.write.titlePlaceholder")}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <SectionTitle>
        {t("groupPurchase.write.categoryLabel")} <span className="required"> *</span>
      </SectionTitle>
      <CategorySelector
        selectedCategory={category}
        onSelectCategory={setCategory}
      />
      <SectionTitle>
        {t("groupPurchase.write.priceLabel")} <span className="required"> *</span>
      </SectionTitle>
      <InputField
        type="number"
        placeholder={t("groupPurchase.write.pricePlaceholder")}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <SectionTitle>
        {t("groupPurchase.write.contentLabel")} <span className="required"> *</span>
      </SectionTitle>
      <TextArea
        placeholder="내용을 입력해주세요"
        rows={4}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <SectionTitle>구매 링크</SectionTitle>
      <Description>상품의 필요 여부를 판단하는데 도움이 됩니다.</Description>
      <InputField
        placeholder="구매 링크를 입력해주세요"
        value={purchaseLink}
        onChange={(e) => setPurchaseLink(e.target.value)}
      />
      <SectionTitle>
        오픈채팅방 링크{" "}
        <a
          onClick={() => {
            mixpanelTrack.gpOpenChatGuideOpened();
            setIsHowToModalOpen(true);
          }}
        >
          <span className="underline">어떻게 만드나요?</span>
          {" >"}
        </a>
      </SectionTitle>
      <Description>같이 구매할 사람이 생겼을 때 추가해도 돼요.</Description>
      <InputField
        placeholder="오픈채팅방 링크를 입력해주세요"
        value={openchatLink}
        onChange={(e) => setOpenchatLink(e.target.value)}
      />
      <SectionTitle>
        마감 시간 <span className="required"> *</span>
      </SectionTitle>
      <DeadlineSelector
        deadline={deadline}
        onDeadlineChange={setDeadline}
        category={category}
      />
      <SectionTitle>이미지</SectionTitle>
      <Description>
        상품 이미지를 업로드하면 공동구매가 성사될 확률이 높아져요!
      </Description>
      <FileUploader
        images={files}
        onAddImages={addFiles}
        onDeleteImage={deleteFile}
        isLoading={isFileLoading}
      />

      <Modal
        onClose={() => setShowModal(false)}
        show={showModal}
        title={"거래 전 확인하세요!"}
        content={CheckBeforeDeal2()}
        headerImageId={2}
        closeButtonText={"확인했어요"}
        onCloseClick={() => {
          handleSubmit();
          // window.open(post.openChatLink, "_blank");
        }}
      />

      {isLoggedIn && (
        <BottomFixed>
          <SubmitButton
            disabled={isLoading || isFileLoading || isDetailLoading}
            onClick={() => {
              setShowModal(true);
            }}
          >
            {isEditMode ? "수정하기" : "등록하기"}
          </SubmitButton>
        </BottomFixed>
      )}
    </Wrapper>
  );
}

// --- styles ---
const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 0 16px calc(100px + var(--safe-area-bottom, 0px));
  .required {
    color: red;
  }
`;

const InputField = styled.input`
  width: 92%;
  padding: 12px;
  border: none;
  border-radius: 6px;
  background: #fff;
  margin-bottom: 12px;
  font-size: 14px;
`;

const TextArea = styled.textarea`
  width: 92%;
  padding: 12px;
  border: none;
  border-radius: 8px;
  background: #fff;
  margin-bottom: 12px;
  font-size: 14px;
  resize: none;
`;

const SectionTitle = styled.div`
  font-weight: 600;
  margin: 16px 0 8px;

  a {
    color: #0a84ff;
    font-size: 14px;
    font-style: normal;
    font-weight: 500;
    cursor: pointer;
    .underline {
      text-decoration-line: underline;
    }
  }
`;

const Description = styled.div`
  font-size: 12px;
  color: #888;
  margin-bottom: 8px;
`;

const BottomFixed = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  max-width: 800px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: 16px 16px calc(16px + var(--safe-area-bottom, 0px));
  background: rgba(244, 244, 244, 0.6);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
`;

const SubmitButton = styled.button`
  width: 100%;
  background-color: #007bff;
  color: white;
  padding: 14px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: bold;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;
