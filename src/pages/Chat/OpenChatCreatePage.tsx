import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { createDerivedOpenChatRoom, createOpenChatRoom } from "@/apis/openchat";
import { OpenChatScope } from "@/types/openchat";
import { useSetHeader } from "@/hooks/useSetHeader";
import ChipButton from "@/components/button/ChipButton";
import { mixpanelTrack } from "@/utils/mixpanel";

export default function OpenChatCreatePage() {
  const { t } = useTranslation("chat");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const originRoomId = Number(searchParams.get("originRoomId"));
  const isDerivedRoom = Number.isInteger(originRoomId) && originRoomId > 0;

  useSetHeader({
    title: t("create.title"),
    showAlarm: false,
  });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<OpenChatScope>("DORMITORY");
  const [isPublic, setIsPublic] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isValid =
    Boolean(name.trim()) &&
    (isDerivedRoom || Boolean(description.trim()));

  const handleSubmit = async () => {
    if (!isValid || isSubmitting) return;

    try {
      setIsSubmitting(true);

      if (isDerivedRoom) {
        const response = await createDerivedOpenChatRoom({
          originRoomId,
          name: name.trim(),
          description: description.trim() || undefined,
          maxParticipants: 100,
          isPublic,
        });
        mixpanelTrack.chatRoomCreated({
          roomType: "파생",
          isPublic,
          success: true,
        });

        navigate(`/chat/open/${response.data.roomId}`, {
          replace: true,
          state: {
            roomName: name.trim(),
            roomDescription: description.trim(),
          },
        });
        return;
      }

      const response = await createOpenChatRoom({
        name: name.trim(),
        description: description.trim(),
        scope,
        maxParticipants: 100,
        isPublic: true,
      });
      mixpanelTrack.chatRoomCreated({
        roomType: "일반",
        scope,
        isPublic: true,
        success: true,
      });

      navigate(`/chat/open/${response.data.roomId}`, {
        replace: true,
        state: {
          roomName: response.data.name,
          roomDescription: response.data.description,
        },
      });
    } catch (error) {
      mixpanelTrack.chatRoomCreated({
        roomType: isDerivedRoom ? "파생" : "일반",
        scope: isDerivedRoom ? undefined : scope,
        isPublic: isDerivedRoom ? isPublic : true,
        success: false,
      });
      console.error("오픈채팅방 생성 실패", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageWrapper>
      <Content>
        <GuideText>
          {t("createExtra.guide")}
        </GuideText>

        <FormGroup>
          <Label>{t("createExtra.roomName")}</Label>
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("create.namePlaceholder")}
            maxLength={30}
          />
        </FormGroup>

        <FormGroup>
          <Label>{t("createExtra.roomDesc")}</Label>
          <TextArea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("create.descPlaceholder")}
            maxLength={100}
          />
        </FormGroup>

        {isDerivedRoom ? (
          <FormGroup>
            <Label>{t("createExtra.visibility")}</Label>
            <ScopeButtonRow>
              <ChipButton active={isPublic} onClick={() => setIsPublic(true)}>
                {t("createExtra.visible")}
              </ChipButton>
              <ChipButton
                active={!isPublic}
                onClick={() => setIsPublic(false)}
              >
                {t("createExtra.hidden")}
              </ChipButton>
            </ScopeButtonRow>
            <ScopeDescription>
              {t("createExtra.visibilityDesc")}
            </ScopeDescription>
          </FormGroup>
        ) : (
          <FormGroup>
            <Label>{t("createExtra.scope")}</Label>

            <ScopeButtonRow>
              <ScopeButton
                type="button"
                $active={scope === "DORMITORY"}
                onClick={() => setScope("DORMITORY")}
              >
                {t("createExtra.myDorm")}
              </ScopeButton>

              <ScopeButton
                type="button"
                $active={scope === "ALL"}
                onClick={() => setScope("ALL")}
              >
                {t("createExtra.all")}
              </ScopeButton>
            </ScopeButtonRow>

            <ScopeDescription>
              {t("createExtra.scopeDesc")}
            </ScopeDescription>
          </FormGroup>
        )}

        <NoticeBox>
          <NoticeTitle>{t("createExtra.noticeTitle")}</NoticeTitle>
          <NoticeText>
            {t("createExtra.noticeText")}
          </NoticeText>
        </NoticeBox>
      </Content>

      <SubmitArea>
        <SubmitButton
          type="button"
          disabled={!isValid || isSubmitting}
          onClick={handleSubmit}
        >
          {isSubmitting
            ? t("createExtra.submitting")
            : isDerivedRoom
              ? t("createExtra.submitDerived")
              : t("createExtra.submit")}
        </SubmitButton>
      </SubmitArea>
    </PageWrapper>
  );
}

const PageWrapper = styled.div`
  width: 100%;
  min-height: 100vh;
  box-sizing: border-box;
`;

const Content = styled.main`
  padding: 24px 20px calc(100px + var(--safe-area-bottom, 0px)) 20px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;

  @media (min-width: 769px) {
    max-width: 480px;
    margin: 0 auto;
  }
`;

const GuideText = styled.p`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  color: #8b8b8b;
  word-break: keep-all;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const Label = styled.label`
  display: block;
  font-family: "Pretendard", sans-serif;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
  color: #3d3d3d;
`;

const TextInput = styled.input`
  width: 100%;
  height: 38px;
  padding: 8px 12px;
  background: #f7f7f7;
  border: none;
  border-radius: 4px;
  color: #3d3d3d;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;

  &::placeholder {
    color: #8b8b8b;
  }

  &:focus {
    background: #f0f0f0;
  }
`;

const TextArea = styled.textarea`
  width: 100%;
  height: 114px;
  padding: 8px 12px;
  background: #f7f7f7;
  border: none;
  border-radius: 4px;
  color: #3d3d3d;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  outline: none;
  resize: none;
  box-sizing: border-box;

  &::placeholder {
    color: #8b8b8b;
  }

  &:focus {
    background: #f0f0f0;
  }
`;

const ScopeButtonRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ScopeButton = styled.button<{ $active: boolean }>`
  height: 36px;
  padding: 6px 14px;
  border: none;
  border-radius: 32px;
  background: ${({ $active }) => ($active ? "#1677ff" : "#f7f7f7")};
  color: ${({ $active }) => ($active ? "#ffffff" : "#3d3d3d")};
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  cursor: pointer;
  transition: all 0.2s ease;
`;

const ScopeDescription = styled.p`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  color: #8b8b8b;
  word-break: keep-all;
`;

const NoticeBox = styled.div`
  padding: 16px;
  border: none;
  border-radius: 8px;
  background: #fffbe6;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const NoticeTitle = styled.p`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.5;
  color: #ad6800;
`;

const NoticeText = styled.p`
  margin: 0;
  font-family: "Pretendard", sans-serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  color: #613400;
  word-break: keep-all;
`;

const SubmitArea = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16px 20px calc(16px + var(--safe-area-bottom, 0px));
  background: #ffffff;
  box-sizing: border-box;

  @media (min-width: 769px) {
    max-width: 480px;
    margin: 0 auto;
  }
`;

const SubmitButton = styled.button`
  width: 100%;
  height: 48px;
  border: none;
  border-radius: 8px;
  background: #1677ff;
  color: #ffffff;
  font-family: "Pretendard", sans-serif;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
  cursor: pointer;
  transition: background 0.2s ease;

  &:disabled {
    background: #91caff;
    cursor: not-allowed;
  }
`;
