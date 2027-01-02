import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { User } from "lucide-react";
import { useSetHeader } from "@/hooks/useSetHeader";
import { unblockUser } from "@/apis/block";
import { useBlockedUsers } from "@/queries/chat";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { motion } from "framer-motion";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

export default function BlockListPage() {
  const { t } = useTranslation("chat");
  const { data: serverBlockedUsers, isLoading } = useBlockedUsers();
  const [unblockedIds, setUnblockedIds] = useState<Set<number>>(() => new Set());

  const blockedUsers = useMemo(
    () =>
      (serverBlockedUsers ?? []).filter(
        (user) => !unblockedIds.has(user.blockedUserId),
      ),
    [serverBlockedUsers, unblockedIds],
  );

  const handleUnblock = async (blockedUserId: number) => {
    try {
      await unblockUser(blockedUserId);
      mixpanelTrack.chatMemberAction({ roomId: 0, action: "차단 해제", success: true });
      setUnblockedIds((prev) => {
        const next = new Set(prev);
        next.add(blockedUserId);
        return next;
      });
    } catch (err) {
      mixpanelTrack.chatMemberAction({ roomId: 0, action: "차단 해제", success: false });
      console.error("차단 해제 실패", err);
      void dialog.alert(t("blockList.unblockError"));
    }
  };

  useSetHeader({
    title: t("blockList.title"),
    showAlarm: false,
    headerRightElement: (
      <HeaderRightCount>
        <User size={16} color="#8b8b8b" />
        <span>{blockedUsers.length}</span>
      </HeaderRightCount>
    ),
  });

  return (
    <PageWrapper
      as={motion.div}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {isLoading ? (
        <LoadingSpinner message={t("blockList.loading")} />
      ) : blockedUsers.length > 0 ? (
        <CardList>
          {blockedUsers.map((user) => (
            <UserCard key={user.blockedUserId}>
              <UserName>{user.blockedUserName || t("common.anonymous")}</UserName>
              <UnblockButton
                type="button"
                onClick={() => handleUnblock(user.blockedUserId)}
              >
                {t("blockList.unblockBtn")}
              </UnblockButton>
            </UserCard>
          ))}
        </CardList>
      ) : (
        <EmptyMessage>{t("blockList.empty")}</EmptyMessage>
      )}
    </PageWrapper>
  );
}

const PageWrapper = styled.div`
  width: 100%;
  padding: 16px 20px 100px;
  box-sizing: border-box;

  @media (min-width: 1024px) {
    max-width: 1200px;
    margin: 0 auto;
  }
`;

const HeaderRightCount = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  color: #8b8b8b;
  line-height: 1.5;
`;

const CardList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const UserCard = styled.div`
  background-color: #ffffff;
  border: 1px solid #dfdfdf;
  border-radius: 16px;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
  width: 100%;
`;

const UserName = styled.span`
  font-family: "Pretendard", sans-serif;
  font-size: 16px;
  font-weight: 600;
  color: #3d3d3d;
  line-height: 1.5;
`;

const UnblockButton = styled.button`
  font-family: "Pretendard", sans-serif;
  font-size: 14px;
  font-weight: 400;
  color: #ff4242;
  line-height: 1.5;
  cursor: pointer;
  border: none;
  background: transparent;
  padding: 0;
`;

const EmptyMessage = styled.div`
  padding: 40px 24px;
  text-align: center;
  color: #8b8b8b;
  font-family: "Pretendard", sans-serif;
  font-size: 15px;
  line-height: 1.5;
`;
