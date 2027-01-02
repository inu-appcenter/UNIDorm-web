import styled from "styled-components";
import { dialog } from "@/utils/dialog";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { announcementKeys, useAnnouncementDetail } from "@/queries/announcements";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import type { AnnouncementDetail } from "@/types/announcements";
import { useEffect, useMemo, useState } from "react";
import SquareButton from "../../components/common/SquareButton.tsx";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import FileUploader from "../../components/common/FileUploader.tsx";
import FormField from "../../components/complain/FormField.tsx";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import {
  createAnnouncement,
  updateAnnouncementWithFiles,
} from "@/apis/announcements";
import { useFileHandler } from "@/hooks/useFileHandler";
import { Input } from "@/styles/common";
import RichTextEditor from "../../components/common/Editor/RichTextEditor.tsx";
import {
  ANNOUNCE_CATEGORY_LIST,
  ANNOUNCE_SUB_CATEGORY_LIST,
} from "@/constants/announcement";
import { useUserRole } from "@/hooks/useUserRole";
import { useSetHeader } from "@/hooks/useSetHeader";
import { RequestAnnouncementDto } from "@/types/announcements";

export default function AnnounceWritePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get("id");
  const editId = queryId ? Number(queryId) : undefined;

  const { announce: stateAnnounce, announceFiles: stateFiles } = location.state || {};
  const [announce, setAnnounce] = useState<AnnouncementDetail | null>(stateAnnounce ?? null);

  const announceCategoryOptions = ANNOUNCE_CATEGORY_LIST.slice(1);
  const announceSubCategoryOptions = ANNOUNCE_SUB_CATEGORY_LIST.slice(1);
  const { isDormAdmin, isSupporters } = useUserRole();

  const [title, setTitle] = useState(stateAnnounce?.title || "");
  const [content, setContent] = useState(stateAnnounce?.content || "");
  const [isEmergency, setIsEmergency] = useState(stateAnnounce?.emergency ?? false);
  const [isLoading, setIsLoading] = useState(false);

  const writerIndex = stateAnnounce
    ? announceCategoryOptions.findIndex(
        (item) =>
          item.value === stateAnnounce.announcementType ||
          item.label.ko === stateAnnounce.announcementType,
      )
    : -1;

  const [selectedAnnounceCategoryIndex, setSelectedAnnounceCategoryIndex] =
    useState<number>(
      writerIndex !== -1 ? writerIndex : isDormAdmin ? 0 : isSupporters ? 1 : 2,
    );

  const [
    selectedAnnounceSubCategoryIndex,
    setSelectedAnnounceSubCategoryIndex,
  ] = useState<number>(0);

  const { data: detailData, isLoading: isDetailLoading } = useAnnouncementDetail(
    !stateAnnounce && editId ? editId : undefined,
  );

  const initialFiles = useMemo(() => {
    if (stateFiles && stateFiles.length > 0) return stateFiles;
    if (detailData?.images && detailData.images.length > 0) return detailData.images;
    if (detailData?.attachments && detailData.attachments.length > 0) return detailData.attachments;
    return [];
  }, [stateFiles, detailData?.images, detailData?.attachments]);

  const { files, addFiles, deleteFile, isFileLoading } = useFileHandler({
    initialFiles,
    mode: "file",
  });

  useInitFromQuery(
    detailData,
    (fetched) => {
      if (!stateAnnounce && fetched?.announce) {
        setAnnounce(fetched.announce);
        setTitle(fetched.announce.title);
        setContent(fetched.announce.content);
        setIsEmergency(fetched.announce.emergency ?? false);
        const wIdx = announceCategoryOptions.findIndex(
          (item) =>
            item.value === fetched.announce.announcementType ||
            (item.label.ko as string) === fetched.announce.announcementType,
        );
        if (wIdx !== -1) setSelectedAnnounceCategoryIndex(wIdx);
      }
    },
    editId,
  );

  const selectedAnnounceCategory =
    announceCategoryOptions[selectedAnnounceCategoryIndex];
  const isDormitoryAnnouncement =
    selectedAnnounceCategory?.value === "DORMITORY";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleSubmit = async () => {
    if (!selectedAnnounceCategory) {
      void dialog.alert("공지 작성 주체를 확인해 주세요.");
      return;
    }

    const data: RequestAnnouncementDto = {
      category: isDormitoryAnnouncement
        ? (announceSubCategoryOptions[selectedAnnounceSubCategoryIndex]
            ?.value ?? ANNOUNCE_SUB_CATEGORY_LIST[0].value)
        : ANNOUNCE_SUB_CATEGORY_LIST[0].value,
      title,
      writer: selectedAnnounceCategory.label.ko,
      content,
      isEmergency,
    };

    try {
      setIsLoading(true);

      if (announce) {
        // 기존 파일이 있었거나 변경/삭제된 경우 항상 with-files로 동기화
        await updateAnnouncementWithFiles(announce.id, data, files);
        await queryClient.invalidateQueries({ queryKey: announcementKeys.all });
        await dialog.alert("공지사항을 수정했어요.");
      } else {
        await createAnnouncement(data, files);
        await queryClient.invalidateQueries({ queryKey: announcementKeys.all });
        await dialog.alert("공지사항을 등록했어요.");
      }

      navigate(-1);
    } catch (error) {
      console.error("공지사항 처리 실패:", error);
      void dialog.alert("공지사항을 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  useSetHeader({ title: "공지사항 작성/수정" });

  return (
    <Wrapper>
      {(isLoading || isDetailLoading) && (
        <LoadingSpinner
          overlay
          message={
            isDetailLoading
              ? "공지사항 불러오는 중..."
              : "글 올리는 중..."
          }
        />
      )}

      <Content>
        <FormField
          label="작성 주체"
          descriptionGray="로그인한 계정의 권한으로 자동 설정됩니다."
        >
          <SelectableChipGroup
            Groups={announceCategoryOptions.map((item) => item.label.ko)}
            selectedIndex={selectedAnnounceCategoryIndex}
            onSelect={setSelectedAnnounceCategoryIndex}
            disabled={true}
          />
        </FormField>

        {isDormitoryAnnouncement && (
          <FormField label="카테고리">
            <SelectableChipGroup
              Groups={announceSubCategoryOptions.map((item) => item.label.ko)}
              selectedIndex={selectedAnnounceSubCategoryIndex}
              onSelect={setSelectedAnnounceSubCategoryIndex}
            />
          </FormField>
        )}

        <FormField label="제목">
          <Input
            placeholder="글 제목을 입력해주세요"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </FormField>

        <FormField label="내용">
          <RichTextEditor
            content={content}
            onChange={(html) => setContent(html)}
            placeholder="내용을 입력해주세요"
            minHeight="220px"
          />
        </FormField>

        <FormField label="첨부파일">
          {announce && (
            <div className="description">
              이미지 또는 일반 파일을 첨부할 수 있습니다. 이미지를 첨부하면
              게시글에서 미리보기가 지원됩니다.
            </div>
          )}
          <FileUploader
            images={files}
            onAddImages={addFiles}
            onDeleteImage={deleteFile}
            isLoading={isFileLoading}
            mode="file"
          />
        </FormField>

        <FormField label="긴급 여부">
          <CheckBoxWrapper>
            <input
              type="checkbox"
              id="emergency"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
            />
            <label htmlFor="emergency">긴급 공지로 설정</label>
          </CheckBoxWrapper>
        </FormField>
      </Content>

      <ButtonWrapper>
        <SquareButton text="등록하기" onClick={handleSubmit} />
      </ButtonWrapper>
    </Wrapper>
  );
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
  flex: 1;
  padding: 0 16px calc(120px + var(--safe-area-bottom, 0px));
`;

const Content = styled.div`
  flex: 1;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;

  .description {
    font-size: 14px;
    color: #555;
  }
`;

const CheckBoxWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  input {
    width: 18px;
    height: 18px;
    accent-color: #ff5555;
  }

  label {
    font-size: 14px;
    color: #333;
  }
`;

const ButtonWrapper = styled.div`
  width: 100%;
  max-width: 800px;
  height: fit-content;
  position: fixed;
  padding: 12px 16px calc(12px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
`;
