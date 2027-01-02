import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import { updateOpenChatRoom } from "@/apis/openchat";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useOpenChatRoomsInfinite } from "@/queries/chat";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";
import {
  OpenChatRoom,
  OpenChatScope,
  UpdateOpenChatRoomRequest,
} from "@/types/openchat";

type EditRouteState = {
  room?: OpenChatRoom;
};

export default function OpenChatEditPage() {
  const { t } = useTranslation("chat");
  const { id } = useParams();
  const roomId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = location.state as EditRouteState | null;

  const [room, setRoom] = useState<OpenChatRoom | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<OpenChatScope>("DORMITORY");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useSetHeader({
    title: t("edit.title"),
    showAlarm: false,
  });

  const applyRoom = useCallback((nextRoom: OpenChatRoom) => {
    setRoom(nextRoom);
    setName(nextRoom.name ?? "");
    setDescription(nextRoom.description ?? "");
    setScope(nextRoom.scope ?? "DORMITORY");
  }, []);

  useEffect(() => {
    if (!Number.isInteger(roomId) || roomId <= 0) {
      void (async () => {
        await dialog.alert(t("edit.invalidRoom"));
        navigate("/chat", { replace: true });
      })();
      return;
    }

    const routeRoom = routeState?.room;
    if (routeRoom?.roomId === roomId) {
      applyRoom(routeRoom);
      setIsLoading(false);
      return;
    }
  }, [applyRoom, navigate, roomId, routeState?.room, t]);

  const { data: myRoomsData } = useOpenChatRoomsInfinite("MY", undefined, undefined, {
    enabled: !routeState?.room,
  });

  useInitFromQuery(myRoomsData, (data) => {
    if (routeState?.room?.roomId === roomId) return;
    const allRooms = data.pages.flatMap((page) => page.content);
    const foundRoom = allRooms.find((candidate) => candidate.roomId === roomId);
    if (foundRoom) {
      applyRoom(foundRoom);
      setIsLoading(false);
    }
  }, roomId);

  const isValid = Boolean(name.trim()) && description.trim().length <= 100;

  const handleSubmit = async () => {
    if (!room || !isValid || isSubmitting) return;

    const request: UpdateOpenChatRoomRequest = {
      name: name.trim(),
      description: description.trim(),
      scope,
    };

    setIsSubmitting(true);
    try {
      await updateOpenChatRoom(roomId, request);
      mixpanelTrack.chatRoomUpdated({ roomId, success: true });

      const updatedRoom: OpenChatRoom = {
        ...room,
        name: request.name ?? room.name,
        description: request.description ?? room.description,
        scope: request.scope ?? room.scope,
      };

      await dialog.alert(t("edit.success"));
      navigate(`/chat/open/${roomId}`, {
        replace: true,
        state: {
          roomName: updatedRoom.name,
          roomDescription: updatedRoom.description,
          room: updatedRoom,
        },
      });
    } catch (error) {
      mixpanelTrack.chatRoomUpdated({
        roomId,
        success: false,
        httpStatus: isAxiosError(error) ? error.response?.status : undefined,
      });
      console.error("채팅방 수정 실패:", error);
      if (isAxiosError(error) && error.response?.status === 403) {
        void dialog.alert(t("edit.ownerOnly"));
      } else if (isAxiosError(error) && error.response?.status === 400) {
        void dialog.alert(t("edit.checkInput"));
      } else {
        void dialog.alert(t("edit.failed"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <LoadingSpinner message={t("editExtra.loading")} />;
  }

  if (!room) return null;

  return (
    <Page>
      <Content>
        <NoticeBox>
          <NoticeTitle>{t("editExtra.warningTitle")}</NoticeTitle>
          <NoticeText>
            {t("editExtra.warningText")}
          </NoticeText>
        </NoticeBox>

        <FormGroup>
          <Label htmlFor="edit-room-name">{t("createExtra.roomName")}</Label>
          <TextInput
            id="edit-room-name"
            value={name}
            maxLength={30}
            onChange={(event) => setName(event.target.value)}
          />
          <Helper $align="right">{name.length}/30</Helper>
        </FormGroup>

        <FormGroup>
          <Label htmlFor="edit-room-description">{t("createExtra.roomDesc")}</Label>
          <TextArea
            id="edit-room-description"
            value={description}
            maxLength={100}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Helper $align="right">{description.length}/100</Helper>
        </FormGroup>

        <FormGroup>
          <Label>{t("createExtra.scope")}</Label>
          <ChoiceRow>
            <ChoiceButton
              type="button"
              $active={scope === "DORMITORY"}
              onClick={() => setScope("DORMITORY")}
            >
              {t("createExtra.myDorm")}
            </ChoiceButton>
            <ChoiceButton
              type="button"
              $active={scope === "ALL"}
              onClick={() => setScope("ALL")}
            >
              {t("createExtra.all")}
            </ChoiceButton>
          </ChoiceRow>
        </FormGroup>

      </Content>

      <SubmitArea>
        <SubmitButton
          type="button"
          disabled={!isValid || isSubmitting}
          onClick={handleSubmit}
        >
          {isSubmitting ? t("editExtra.saving") : t("editExtra.saveBtn")}
        </SubmitButton>
      </SubmitArea>
    </Page>
  );
}

const Page = styled.div`
  min-height: 100vh;
  box-sizing: border-box;
`;

const Content = styled.main`
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  padding: 16px 20px calc(112px + var(--safe-area-bottom, 0px));

  @media (min-width: 769px) {
    max-width: 800px;
    margin: 0 auto;
  }
`;

const NoticeBox = styled.section`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px;
  border-radius: 8px;
  background: #fffbe6;
`;

const NoticeTitle = styled.strong`
  margin: 0;
  color: #ad6800;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
`;

const NoticeText = styled.p`
  margin: 0;
  color: #613400;
  font:
    400 12px/1.5 Pretendard,
    sans-serif;
  word-break: keep-all;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Label = styled.label`
  color: #3d3d3d;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
`;

const TextInput = styled.input`
  width: 100%;
  height: 40px;
  box-sizing: border-box;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  outline: none;
  background: #f7f7f7;
  color: #3d3d3d;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;

  &:focus {
    border-color: #91caff;
    background: #fff;
  }

  &:disabled {
    color: #8b8b8b;
    cursor: not-allowed;
  }
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 72px;
  box-sizing: border-box;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  outline: none;
  resize: vertical;
  background: #f7f7f7;
  color: #3d3d3d;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;

  &:focus {
    border-color: #91caff;
    background: #fff;
  }
`;

const Helper = styled.p<{ $align?: "left" | "right" }>`
  margin: 0;
  color: #8b8b8b;
  font:
    400 12px/1.5 Pretendard,
    sans-serif;
  text-align: ${({ $align = "left" }) => $align};
`;

const ChoiceRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ChoiceButton = styled.button<{ $active: boolean }>`
  min-height: 37px;
  padding: 8px 12px;
  border: 0;
  border-radius: 32px;
  background: ${({ $active }) => ($active ? "#1677ff" : "#f7f7f7")};
  color: ${({ $active }) => ($active ? "#fff" : "#3d3d3d")};
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
`;

const SubmitArea = styled.div`
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  box-sizing: border-box;
  padding: 16px 20px calc(16px + var(--safe-area-bottom, 0px));
  border-top: 1px solid #efefef;
  background: #fff;

  @media (min-width: 769px) {
    max-width: 800px;
    margin: 0 auto;
  }
`;

const SubmitButton = styled.button`
  width: 100%;
  height: 48px;
  border: 0;
  border-radius: 8px;
  background: #1677ff;
  color: #fff;
  font:
    600 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;

  &:disabled {
    background: #91caff;
    cursor: not-allowed;
  }
`;
