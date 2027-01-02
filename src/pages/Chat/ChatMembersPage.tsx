import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { Ban, ChevronRight, User } from "lucide-react";
import { Drawer } from "vaul";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "@/stores/useUserStore";
import { deleteRoommateChatRoom } from "@/apis/roommate";
import {
  createPersonalOpenChatRoom,
  getOpenChatParticipants,
  getOpenChatRooms,
  kickOpenChatParticipant,
  leaveOpenChatRoom,
  transferOpenChatHost,
  updateOpenChatRecruitmentStatus,
} from "@/apis/openchat";
import { OpenChatParticipant, OpenChatRoom } from "@/types/openchat";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { blockUser } from "@/apis/block";
import { useBlockedUsers, useOpenChatParticipants, useRoommateChatRooms } from "@/queries/chat";
import { requestStudentIdDisclosure } from "@/apis/studentIdDisclosure";
import { isAxiosError } from "axios";
import RecruitmentReopenModal from "@/components/modal/RecruitmentReopenModal";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

type Sheet = "profile" | "create" | null;

export default function ChatMembersPage() {
  const { t } = useTranslation("chat");
  const { chatType, id } = useParams();
  const roomId = Number(id);
  const navigate = useNavigate();
  const location = useLocation();
  const partnerName = location.state?.partnerName ?? t("common.partner");
  const routeRoom = location.state?.room as OpenChatRoom | undefined;
  const partnerProfileImageUrl =
    location.state?.partnerProfileImageUrl ?? undefined;
  const routePartnerId = Number(location.state?.partnerId) || null;
  const { userInfo } = useUserStore();
  const isOpenChatRoom = chatType === "open" || chatType === "personal";

  const [participants, setParticipants] = useState<OpenChatParticipant[]>([]);
  const [directChatPartner, setDirectChatPartner] =
    useState<OpenChatParticipant | null>(
      routePartnerId
        ? {
            userId: routePartnerId,
            nickname: partnerName,
            joinedAt: "",
            isHost: false,
            isAdmin: false,
          }
        : null,
    );

  const [activeSheet, setActiveSheet] = useState<Sheet>(null);
  const [selectedUser, setSelectedUser] = useState<OpenChatParticipant | null>(
    null,
  );
  const [leavePromptOpen, setLeavePromptOpen] = useState(false);
  const [selectingNewHost, setSelectingNewHost] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [blockedUserIds, setBlockedUserIds] = useState<Set<number>>(new Set());

  const [recruitmentStatus, setRecruitmentStatus] = useState<"OPEN" | "CLOSED">(
    routeRoom?.recruitmentStatus ?? "OPEN",
  );
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [roomType, setRoomType] = useState<string | undefined>(
    routeRoom?.roomType,
  );

  useEffect(() => {
    if (chatType !== "open") return;
    const fetchRoomInfo = async () => {
      try {
        const myRes = await getOpenChatRooms("MY", 0, 100);
        let found = myRes.data.content.find((r) => r.roomId === roomId);
        if (!found) {
          const allRes = await getOpenChatRooms("ALL", 0, 100);
          found = allRes.data.content.find((r) => r.roomId === roomId);
        }
        if (found) {
          if (found.recruitmentStatus) {
            setRecruitmentStatus(found.recruitmentStatus);
          }
          if (found.roomType) {
            setRoomType(found.roomType);
          }
        }
      } catch (e) {
        console.error("채팅방 정보 조회 실패:", e);
      }
    };
    void fetchRoomInfo();
  }, [chatType, roomId]);

  const effectiveRoomType = roomType ?? routeRoom?.roomType;
  const isRecruitmentSupportedRoom =
    chatType === "open" &&
    effectiveRoomType !== "PERSONAL" &&
    (effectiveRoomType === "OPEN" ||
      effectiveRoomType === "DERIVED" ||
      Boolean((routeRoom as { originRoomId?: unknown } | undefined)?.originRoomId) ||
      effectiveRoomType === undefined);

  const [reopenConfirmModalOpen, setReopenConfirmModalOpen] = useState(false);

  const handleToggleRecruitmentStatus = async (
    targetStatus: "OPEN" | "CLOSED",
  ) => {
    if (
      !isRecruitmentSupportedRoom ||
      isUpdatingStatus ||
      targetStatus === recruitmentStatus
    ) {
      return;
    }

    if (targetStatus === "OPEN") {
      setReopenConfirmModalOpen(true);
      return;
    }

    await executeRecruitmentStatusChange("CLOSED");
  };

  const executeRecruitmentStatusChange = async (
    targetStatus: "OPEN" | "CLOSED",
  ) => {
    const prevStatus = recruitmentStatus;
    setRecruitmentStatus(targetStatus);
    setIsUpdatingStatus(true);
    try {
      await updateOpenChatRecruitmentStatus(roomId, targetStatus);
      mixpanelTrack.chatRecruitmentStatusChanged({ roomId, status: targetStatus, success: true });
    } catch (error) {
      mixpanelTrack.chatRecruitmentStatusChanged({ roomId, status: targetStatus, success: false });
      console.error("모집 상태 변경 실패:", error);
      setRecruitmentStatus(prevStatus);
      void dialog.alert(t("members.statusChangeFailed"));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const { data: openChatParticipantsData, isLoading: isOpenChatLoading } =
    useOpenChatParticipants(isOpenChatRoom ? roomId : undefined);
  const { data: roommateRoomsData, isLoading: isRoommateLoading } =
    useRoommateChatRooms({
      enabled: chatType === "roommate",
    });
  const { data: blockedUsersData } = useBlockedUsers();
  const loading = chatType === "roommate" ? isRoommateLoading : isOpenChatLoading;

  useEffect(() => {
    if (openChatParticipantsData) {
      setParticipants(openChatParticipantsData.participants);
    }
  }, [openChatParticipantsData]);

  useEffect(() => {
    if (roommateRoomsData && chatType === "roommate") {
      const currentRoom = roommateRoomsData.find(
        (room) => room.chatRoomId === roomId,
      );
      if (currentRoom) {
        setDirectChatPartner({
          userId: currentRoom.partnerId,
          nickname:
            currentRoom.partnerName ||
            currentRoom.opponentNickname ||
            partnerName,
          joinedAt: "",
          isHost: false,
          isAdmin: false,
        });
      }
    }
  }, [roommateRoomsData, chatType, roomId, partnerName]);

  useEffect(() => {
    if (blockedUsersData) {
      setBlockedUserIds(
        new Set(blockedUsersData.map((user) => user.blockedUserId)),
      );
    }
  }, [blockedUsersData]);

  const me = useMemo(
    () =>
      participants.find((participant) => participant.userId === userInfo.id),
    [participants, userInfo.id],
  );
  const others = useMemo(
    () =>
      participants.filter((participant) => participant.userId !== userInfo.id),
    [participants, userInfo.id],
  );

  useSetHeader({
    title: t("membersExtra.pageTitle"),
    headerRightElement: (
      <HeaderRight>
        <User size={16} color="#8b8b8b" />
        <span>{isOpenChatRoom ? participants.length : 2}</span>
      </HeaderRight>
    ),
  });

  const handleUserClick = async (participant: OpenChatParticipant) => {
    if (participant.userId === userInfo.id) return;
    if (blockedUserIds.has(participant.userId)) return;
    if (selectingNewHost) {
      const confirmed = await dialog.confirm({
        description: t("membersExtra.delegateAndLeaveConfirm", {
          name: participant.nickname,
        }),
        confirmText: "위임하고 나가기",
        confirmVariant: "danger",
      });
      if (!confirmed) return;
      setSubmitting(true);
      try {
        await leaveOpenChatRoom(roomId, participant.userId);
        mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: true });
        navigate("/chat");
      } catch (error) {
        mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: false });
        console.error("방장 위임 후 나가기 실패:", error);
        void dialog.alert(t("members.delegateAndLeaveFailed"));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    setSelectedUser(participant);
    setActiveSheet("profile");
  };

  const handleCreatePersonalChat = async () => {
    if (!selectedUser || submitting) return;
    setSubmitting(true);

    const navigateToPersonalChat = (personalRoomId: number) => {
      navigate(`/chat/personal/${personalRoomId}`, {
        state: {
          partnerName: selectedUser.nickname,
          partnerId: selectedUser.userId,
        },
      });
    };

    const findExistingPersonalRoomId = async () => {
      let page = 0;
      let totalPages = 1;

      while (page < totalPages) {
        const roomsResponse = await getOpenChatRooms("MY", page, 50);
        totalPages = roomsResponse.data.totalPages;
        const personalRooms = roomsResponse.data.content.filter(
          (room) => room.roomType === "PERSONAL" && room.joined,
        );

        const participantResults = await Promise.all(
          personalRooms.map(async (room) => {
            try {
              const participantsResponse = await getOpenChatParticipants(
                room.roomId,
              );
              const hasTargetUser =
                participantsResponse.data.participants.some(
                  (participant) =>
                    participant.userId === selectedUser.userId,
                );

              return hasTargetUser ? room.roomId : null;
            } catch {
              return null;
            }
          }),
        );
        const existingRoomId = participantResults.find(
          (candidate): candidate is number => candidate !== null,
        );

        if (existingRoomId) return existingRoomId;
        page += 1;
      }

      return null;
    };

    try {
      const response = await createPersonalOpenChatRoom({
        name: selectedUser.nickname.trim() || t("membersExtra.directChatDefault"),
        targetUserId: selectedUser.userId,
      });
      mixpanelTrack.chatMemberAction({ roomId, action: "1:1 채팅 생성", success: true });
      navigateToPersonalChat(response.data.roomId);
    } catch (error) {
      mixpanelTrack.chatMemberAction({
        roomId,
        action: "1:1 채팅 생성",
        success: false,
        httpStatus: isAxiosError(error) ? error.response?.status : undefined,
      });
      console.error("1:1 채팅 생성 실패:", error);

      if (isAxiosError(error) && error.response?.status === 409) {
        const responseData = error.response.data as
          | { roomId?: number; data?: { roomId?: number } }
          | undefined;
        const conflictRoomId = Number(
          responseData?.roomId ?? responseData?.data?.roomId,
        );

        if (Number.isInteger(conflictRoomId) && conflictRoomId > 0) {
          navigateToPersonalChat(conflictRoomId);
          return;
        }

        try {
          const existingRoomId = await findExistingPersonalRoomId();
          if (existingRoomId) {
            navigateToPersonalChat(existingRoomId);
            return;
          }
        } catch (findError) {
          console.error("기존 1:1 채팅방 조회 실패:", findError);
        }
      }

      void dialog.alert(t("members.directChatFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlockUser = async () => {
    if (!selectedUser || submitting) return;

    const targetUser = selectedUser;
    if (blockedUserIds.has(targetUser.userId)) return;
    const confirmedBlock = await dialog.confirm({
      description: t("membersExtra.blockConfirm", { name: targetUser.nickname }),
      confirmText: "차단하기",
      confirmVariant: "danger",
    });
    if (!confirmedBlock) {
      return;
    }

    setSubmitting(true);
    try {
      await blockUser(targetUser.userId);
      mixpanelTrack.chatMemberAction({ roomId, action: "사용자 차단", success: true });
      setBlockedUserIds((current) => {
        const next = new Set(current);
        next.add(targetUser.userId);
        return next;
      });
      setActiveSheet(null);
      setSelectedUser(null);
      void dialog.alert(t("members.blockedSuccess", { name: targetUser.nickname }));
    } catch (error) {
      console.error("사용자 차단 실패:", error);

      if (isAxiosError(error)) {
        if (error.response?.status === 401) {
          await dialog.alert(t("members.loginRequired"));
          navigate("/login");
        } else if (error.response?.status === 404) {
          void dialog.alert(t("members.userNotFound"));
        } else if (error.response?.status === 409) {
          void dialog.alert(t("members.alreadyBlocked"));
        } else {
          void dialog.alert(t("members.blockFailed"));
        }
      } else {
        void dialog.alert(t("members.blockError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestStudentIdDisclosure = async () => {
    if (
      !selectedUser ||
      submitting ||
      (chatType !== "personal" && chatType !== "roommate")
    ) {
      return;
    }

    const confirmedShare = await dialog.confirm({
      description: t("members.requestStudentIdConfirm", {
        name: selectedUser.nickname,
      }),
      confirmText: "요청하기",
    });
    if (!confirmedShare) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await requestStudentIdDisclosure(
        roomId,
        selectedUser.userId,
      );
      mixpanelTrack.chatMemberAction({ roomId, action: "학번 공유 요청", success: true });

      navigate(`/chat/${chatType}/${roomId}`, {
        replace: true,
        state: {
          partnerName: selectedUser.nickname,
          partnerId: selectedUser.userId,
          partnerProfileImageUrl,
          disclosureRequestId: response.data.requestId,
        },
      });
    } catch (error) {
      console.error("학번 공유 요청 실패:", error);
      void dialog.alert(t("membersExtra.studentIdRequestFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferHost = async () => {
    if (!selectedUser || submitting) return;
    const confirmedTransfer = await dialog.confirm({
      description: t("members.delegateConfirm", { name: selectedUser.nickname }),
      confirmText: "위임하기",
    });
    if (!confirmedTransfer) return;
    setSubmitting(true);
    try {
      await transferOpenChatHost(roomId, selectedUser.userId);
      mixpanelTrack.chatMemberAction({ roomId, action: "방장 위임", success: true });
      setActiveSheet(null);
    } catch (error) {
      mixpanelTrack.chatMemberAction({ roomId, action: "방장 위임", success: false });
      console.error("방장 위임 실패:", error);
      void dialog.alert(t("members.delegateFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleKickUser = async () => {
    if (!selectedUser || submitting || !me?.isHost || selectedUser.isHost)
      return;
    const confirmedKick = await dialog.confirm({
      description: t("members.kickConfirm", { name: selectedUser.nickname }),
      confirmText: "내보내기",
      confirmVariant: "danger",
    });
    if (!confirmedKick) {
      return;
    }

    setSubmitting(true);
    try {
      await kickOpenChatParticipant(roomId, selectedUser.userId, "OTHER");
      mixpanelTrack.chatMemberAction({ roomId, action: "참여자 강퇴", success: true });
      setActiveSheet(null);
      setSelectedUser(null);
      void dialog.alert(t("members.kickSuccess"));
    } catch (error) {
      mixpanelTrack.chatMemberAction({ roomId, action: "참여자 강퇴", success: false });
      console.error("참여자 강퇴 실패:", error);
      void dialog.alert(t("members.kickFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (chatType === "roommate") {
      const confirmedLeave = await dialog.confirm({
        description: t("members.leaveConfirm"),
        confirmText: "나가기",
        confirmVariant: "danger",
      });
      if (!confirmedLeave) return;
      try {
        await deleteRoommateChatRoom(roomId);
        mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: true });
        navigate("/chat", { replace: true });
      } catch (error) {
        mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: false });
        console.error("채팅방 나가기 실패:", error);
        void dialog.alert(t("members.leaveFailed"));
      }
      return;
    }

    if (!isOpenChatRoom) {
      navigate("/chat");
      return;
    }

    if (chatType === "open" && me?.isHost && others.length > 0) {
      setLeavePromptOpen(true);
      return;
    }

    const confirmedLeave = await dialog.confirm({
      description: t("members.leaveConfirm"),
      confirmText: "나가기",
      confirmVariant: "danger",
    });
    if (!confirmedLeave) return;
    try {
      await leaveOpenChatRoom(roomId);
      mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: true });
      navigate("/chat");
    } catch (error) {
      mixpanelTrack.chatMemberAction({ roomId, action: "방 나가기", success: false });
      console.error("오픈채팅방 나가기 실패:", error);
      void dialog.alert(t("members.leaveFailed"));
    }
  };

  return (
    <Page>
      {selectingNewHost && (
        <Guide>{t("membersExtra.selectNewHostGuide")}</Guide>
      )}
      <Scroll>
        {loading ? (
          <LoadingSpinner message={t("membersExtra.loadingParticipants")} />
        ) : isOpenChatRoom ? (
          <>
            {isRecruitmentSupportedRoom && (
              <Section>
                <SectionTitle>{t("membersExtra.recruitmentStatus")}</SectionTitle>
                {me?.isHost ? (
                  <StatusToggleGroup>
                    <StatusToggleButton
                      type="button"
                      $active={recruitmentStatus === "OPEN"}
                      disabled={isUpdatingStatus}
                      onClick={() => handleToggleRecruitmentStatus("OPEN")}
                    >
                      {t("membersExtra.recruiting")}
                    </StatusToggleButton>
                    <StatusToggleButton
                      type="button"
                      $active={recruitmentStatus === "CLOSED"}
                      disabled={isUpdatingStatus}
                      onClick={() => handleToggleRecruitmentStatus("CLOSED")}
                    >
                      {t("membersExtra.recruitmentClosed")}
                    </StatusToggleButton>
                  </StatusToggleGroup>
                ) : (
                  <ReadOnlyStatusCard>
                    <StatusLabel>{t("membersExtra.currentRecruitmentStatus")}</StatusLabel>
                    <ReadOnlyBadge $status={recruitmentStatus}>
                      {recruitmentStatus === "OPEN"
                        ? t("membersExtra.recruiting")
                        : t("membersExtra.recruitmentClosed")}
                    </ReadOnlyBadge>
                  </ReadOnlyStatusCard>
                )}
              </Section>
            )}
            {me && (
              <Section>
                <SectionTitle>{t("common.me")}</SectionTitle>
                <ParticipantCard $selectable={false}>
                  <NameArea>
                    <ParticipantName>{me.nickname}</ParticipantName>
                    {me.isHost && <HostBadge>{t("membersExtra.hostBadge")}</HostBadge>}
                  </NameArea>
                </ParticipantCard>
              </Section>
            )}
            <Section>
              <SectionTitle>{t("membersExtra.otherParticipants")}</SectionTitle>
              <ParticipantList>
                {others.map((participant) => {
                  const isBlocked = blockedUserIds.has(participant.userId);

                  return (
                    <ParticipantCard
                      as="button"
                      type="button"
                      key={participant.userId}
                      $selectable={!isBlocked}
                      disabled={submitting || isBlocked}
                      onClick={() => handleUserClick(participant)}
                    >
                      <NameArea>
                        <ParticipantName>{participant.nickname}</ParticipantName>
                        {participant.isHost && <HostBadge>{t("membersExtra.hostBadge")}</HostBadge>}
                      </NameArea>
                      {isBlocked ? (
                        <Ban size={20} color="#bfbfbf" aria-label={t("membersExtra.blockedUserAria")} />
                      ) : (
                        <ChevronRight size={18} color="#555" />
                      )}
                    </ParticipantCard>
                  );
                })}
              </ParticipantList>
            </Section>
          </>
        ) : (
          <Section>
            <SectionTitle>{t("membersExtra.participants")}</SectionTitle>
            <ParticipantList>
              <ParticipantCard $selectable={false}>
                <ParticipantName>{t("common.me")}</ParticipantName>
              </ParticipantCard>
              <ParticipantCard
                as="button"
                type="button"
                $selectable={Boolean(
                  directChatPartner &&
                    !blockedUserIds.has(directChatPartner.userId),
                )}
                disabled={
                  !directChatPartner ||
                  submitting ||
                  blockedUserIds.has(directChatPartner.userId)
                }
                onClick={() =>
                  directChatPartner && handleUserClick(directChatPartner)
                }
              >
                <ParticipantName>
                  {directChatPartner?.nickname || partnerName}
                </ParticipantName>
                {directChatPartner &&
                  (blockedUserIds.has(directChatPartner.userId) ? (
                    <Ban
                      size={20}
                      color="#bfbfbf"
                      aria-label={t("membersExtra.blockedUserAria")}
                    />
                  ) : (
                    <ChevronRight size={18} color="#555" />
                  ))}
              </ParticipantCard>
            </ParticipantList>
          </Section>
        )}
      </Scroll>

      <BottomActions>
        {chatType === "open" && me?.isHost && (
          <EditRoomAction
            type="button"
            onClick={() =>
              navigate(`/chat/open/${roomId}/edit`, {
                state: { room: routeRoom },
              })
            }
          >
            {t("membersExtra.editRoom")}
          </EditRoomAction>
        )}
        <TextAction
          onClick={() =>
            navigate(`/chat/${chatType}/${roomId}/notifications`, {
              state: { partnerName },
            })
          }
        >
          {t("membersExtra.notiSettings")}
        </TextAction>
        <LeaveAction onClick={handleLeaveRoom}>{t("membersExtra.leaveRoom")}</LeaveAction>
      </BottomActions>

      <Drawer.Root
        open={activeSheet === "profile"}
        onOpenChange={(open) => !open && setActiveSheet(null)}
      >
        <Drawer.Portal>
          <Overlay />
          <Sheet>
            <Handle />
            {selectedUser && (
              <SheetBody>
                <Drawer.Title>{selectedUser.nickname}</Drawer.Title>
                <Drawer.Description>
                  {chatType === "open"
                    ? t("membersExtra.inDormOpenChat")
                    : chatType === "roommate"
                      ? t("membersExtra.inRoommateChat")
                      : t("membersExtra.inDirectChat")}
                </Drawer.Description>
                <SheetButtons>
                  {chatType === "open" ? (
                    <>
                      <OpenChatPrimaryActions
                        $single={!me?.isHost || selectedUser.isHost}
                      >
                        <PrimaryButton
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            setActiveSheet("create");
                          }}
                        >
                          {t("membersExtra.startDirectChat")}
                        </PrimaryButton>
                        {me?.isHost && !selectedUser.isHost && (
                          <DarkButton
                            type="button"
                            disabled={submitting}
                            onClick={handleTransferHost}
                          >
                            {t("membersExtra.delegateHost")}
                          </DarkButton>
                        )}
                      </OpenChatPrimaryActions>
                      <DangerActionList>
                        {me?.isHost && !selectedUser.isHost && (
                          <DangerActionButton
                            type="button"
                            disabled={submitting}
                            onClick={handleKickUser}
                          >
                            {t("membersExtra.kickUser")}
                          </DangerActionButton>
                        )}
                        <DangerActionButton
                          type="button"
                          disabled={
                            submitting ||
                            blockedUserIds.has(selectedUser.userId)
                          }
                          onClick={handleBlockUser}
                        >
                          {blockedUserIds.has(selectedUser.userId)
                            ? t("membersExtra.blocked")
                            : submitting
                              ? t("common.processing")
                              : t("membersExtra.blockUser")}
                        </DangerActionButton>
                      </DangerActionList>
                    </>
                  ) : (
                    <ProfileActionRow>
                      <BlockButton
                        type="button"
                        disabled={
                          submitting || blockedUserIds.has(selectedUser.userId)
                        }
                        onClick={handleBlockUser}
                      >
                        {blockedUserIds.has(selectedUser.userId)
                          ? t("membersExtra.blocked")
                          : submitting
                            ? t("common.processing")
                            : t("membersExtra.blockUser")}
                      </BlockButton>
                      <PrimaryButton
                        type="button"
                        disabled={submitting}
                        onClick={handleRequestStudentIdDisclosure}
                      >
                        {submitting ? t("common.processing") : t("membersExtra.shareStudentId")}
                      </PrimaryButton>
                    </ProfileActionRow>
                  )}
                </SheetButtons>
              </SheetBody>
            )}
          </Sheet>
        </Drawer.Portal>
      </Drawer.Root>

      <Drawer.Root
        open={activeSheet === "create"}
        onOpenChange={(open) => !open && setActiveSheet(null)}
        repositionInputs={false}
      >
        <Drawer.Portal>
          <Overlay />
          <Sheet>
            <Handle />
            <SheetBody>
              <Drawer.Title>{t("membersExtra.createDirectChatTitle")}</Drawer.Title>
              <Drawer.Description>
                {t("membersExtra.createDirectChatDesc", { name: selectedUser?.nickname })}
              </Drawer.Description>
              <PrimaryButton
                disabled={submitting}
                onClick={handleCreatePersonalChat}
              >
                {t("common.create")}
              </PrimaryButton>
            </SheetBody>
          </Sheet>
        </Drawer.Portal>
      </Drawer.Root>

      {leavePromptOpen && (
        <ModalOverlay role="presentation">
          <Modal role="dialog" aria-modal="true" aria-labelledby="leave-title">
            <h2 id="leave-title">{t("membersExtra.delegateRequiredTitle")}</h2>
            <p>
              {t("membersExtra.delegateRequiredDesc1")}
              <br />
              {t("membersExtra.delegateRequiredDesc2")}
            </p>
            <ModalButtons>
              <ModalCancel onClick={() => setLeavePromptOpen(false)}>
                {t("common.cancel")}
              </ModalCancel>
              <ModalConfirm
                onClick={() => {
                  setLeavePromptOpen(false);
                  setSelectingNewHost(true);
                }}
              >
                {t("common.confirm")}
              </ModalConfirm>
            </ModalButtons>
          </Modal>
        </ModalOverlay>
      )}

      <RecruitmentReopenModal
        open={reopenConfirmModalOpen}
        onCancel={() => setReopenConfirmModalOpen(false)}
        onConfirm={async () => {
          setReopenConfirmModalOpen(false);
          await executeRecruitmentStatusChange("OPEN");
        }}
      />
    </Page>
  );
}

const Page = styled.div`
  width: 100%;
  height: calc(100dvh - 70px - var(--safe-area-top, 0px));
  @supports not (height: 100dvh) {
    height: calc(100vh - 70px - var(--safe-area-top, 0px));
  }
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  box-sizing: border-box;
`;
const Guide = styled.div`
  padding: 10px 20px;
  background: #e6f4ff;
  color: #0958d9;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
`;
const Scroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 24px;
  -webkit-overflow-scrolling: touch;
`;
const Section = styled.section`
  padding: 16px 20px 0;
`;
const SectionTitle = styled.h2`
  margin: 0 0 8px;
  color: #3d3d3d;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
`;
const ParticipantList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;
const ParticipantCard = styled.div<{ $selectable: boolean }>`
  width: 100%;
  min-height: 56px;
  box-sizing: border-box;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #dfdfdf;
  border-radius: 16px;
  background: white;
  color: #3d3d3d;
  text-align: left;
  cursor: ${({ $selectable }) => ($selectable ? "pointer" : "default")};
`;
const NameArea = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;
const ParticipantName = styled.span`
  font:
    600 16px/1.5 Pretendard,
    sans-serif;
`;
const HostBadge = styled.span`
  padding: 2px 8px;
  border-radius: 16px;
  background: #1677ff;
  color: #fff;
  font:
    400 12px/1.5 Pretendard,
    sans-serif;
`;
const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  padding-right: 8px;
  color: #8b8b8b;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
`;
const BottomActions = styled.div`
  flex-shrink: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 16px 20px calc(24px + max(var(--safe-area-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  padding-left: max(20px, env(safe-area-inset-left, 0px));
  padding-right: max(20px, env(safe-area-inset-right, 0px));
  border-top: 1px solid #efefef;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;
const TextAction = styled.button`
  padding: 0;
  border: 0;
  background: transparent;
  color: #3d3d3d;
  text-align: left;
  font:
    400 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
`;
const LeaveAction = styled(TextAction)`
  color: #f5222d;
`;
const EditRoomAction = styled(TextAction)`
  color: #1677ff;
  font-weight: 600;
`;
const Overlay = styled(Drawer.Overlay)`
  position: fixed;
  inset: 0;
  z-index: 20000;
  background: rgba(0, 0, 0, 0.4);
`;
const Sheet = styled(Drawer.Content)`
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
const SheetBody = styled.div`
  padding: 0 20px 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  h2 {
    margin: 0;
    color: #3d3d3d;
    font:
      600 20px/1.5 Pretendard,
      sans-serif;
  }
  p {
    margin: -12px 0 16px;
    color: #8b8b8b;
    font:
      400 12px/1.5 Pretendard,
      sans-serif;
  }
`;
const SheetButtons = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;
const ProfileActionRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 0.7fr) minmax(0, 1.4fr);
  gap: 10px;
`;
const OpenChatPrimaryActions = styled.div<{ $single: boolean }>`
  display: grid;
  grid-template-columns: ${({ $single }) =>
    $single ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))"};
  gap: 8px;
`;
const PrimaryButton = styled.button`
  width: 100%;
  height: 48px;
  border: 0;
  border-radius: 8px;
  background: #1677ff;
  color: white;
  font:
    600 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
  }
`;
const BlockButton = styled.button`
  width: 100%;
  height: 48px;
  border: 0;
  border-radius: 8px;
  background: #f7f7f7;
  color: #ff4242;
  font:
    600 16px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;

  &:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;
const DarkButton = styled(PrimaryButton)`
  background: #0958d9;
`;
const DangerActionList = styled.div`
  display: flex;
  flex-direction: column;
  border-top: 1px solid #efefef;
`;
const DangerActionButton = styled.button`
  display: flex;
  width: 100%;
  align-items: center;
  padding: 8px;
  border: 0;
  background: transparent;
  color: #eb0000;
  font:
    400 16px/1.6 Pretendard,
    sans-serif;
  text-align: left;
  cursor: pointer;

  &:first-child {
    padding-top: 16px;
  }

  &:last-child {
    padding-bottom: calc(16px + var(--safe-area-bottom, 0px));
  }

  &:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;
const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 21000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.4);
`;
const Modal = styled.div`
  width: min(320px, 100%);
  box-sizing: border-box;
  padding: 16px;
  border-radius: 16px;
  background: white;
  h2 {
    margin: 0;
    color: #3d3d3d;
    font:
      600 20px/1.5 Pretendard,
      sans-serif;
  }
  p {
    margin: 16px 0 24px;
    color: #8b8b8b;
    font:
      400 12px/1.75 Pretendard,
      sans-serif;
  }
`;
const ModalButtons = styled.div`
  display: flex;
  gap: 8px;
`;
const ModalButton = styled.button`
  flex: 1;
  height: 37px;
  border: 0;
  border-radius: 20px;
  font:
    400 14px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
`;
const ModalCancel = styled(ModalButton)`
  background: #f7f7f7;
  color: #8b8b8b;
`;
const ModalConfirm = styled(ModalButton)`
  background: #1677ff;
  color: white;
`;

const StatusToggleGroup = styled.div`
  display: flex;
  gap: 8px;
  width: 100%;
`;

const StatusToggleButton = styled.button<{ $active: boolean }>`
  flex: 1;
  height: 44px;
  border: 1px solid ${({ $active }) => ($active ? "#1677ff" : "#dfdfdf")};
  border-radius: 12px;
  background-color: ${({ $active }) => ($active ? "#1677ff" : "#ffffff")};
  color: ${({ $active }) => ($active ? "#ffffff" : "#667085")};
  font:
    600 15px/1.5 Pretendard,
    sans-serif;
  cursor: pointer;
  transition: all 0.2s ease-in-out;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

const ReadOnlyStatusCard = styled.div`
  width: 100%;
  min-height: 52px;
  box-sizing: border-box;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #dfdfdf;
  border-radius: 16px;
  background: #ffffff;
`;

const StatusLabel = styled.span`
  color: #3d3d3d;
  font:
    500 15px/1.5 Pretendard,
    sans-serif;
`;

const ReadOnlyBadge = styled.span<{ $status: "OPEN" | "CLOSED" }>`
  padding: 4px 10px;
  border-radius: 12px;
  font:
    600 13px/1.5 Pretendard,
    sans-serif;
  background-color: ${({ $status }) =>
    $status === "OPEN" ? "#e6f4ff" : "#fee4e2"};
  color: ${({ $status }) => ($status === "OPEN" ? "#1677ff" : "#f04438")};
`;
