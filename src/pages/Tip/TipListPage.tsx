import styled from "styled-components";
import { useTranslation } from "react-i18next";
import TitleContentArea from "../../components/common/TitleContentArea.tsx";
import TipCard from "../../components/tip/TipCard";
import { useNavigate } from "react-router-dom";
import { useTips } from "@/queries/tips";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import EmptyMessage from "../../constants/EmptyMessage.tsx";
import { useUserRole } from "@/hooks/useUserRole";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";
import { CONTAINER_MAX_WIDTH, PAGE_GUTTER, PC_MEDIA, TABLET_MEDIA } from "@/styles/unidormResponsive";

export default function TipListPage() {
  const { t } = useTranslation(["board", "common"]);
  const navigate = useNavigate();
  const { isSupporters, isMainAdmin } = useUserRole();
  const canWriteTip = isSupporters || isMainAdmin;

  const { data: tips = [], isLoading } = useTips();

  useSetHeader({ title: t("board:tip.title") });

  return (
    <TipPageWrapper>
      <TitleContentArea
        description={t("board:tip.pageDesc")}
        margin={"0 0 16px 0"}
      >
        {isLoading ? (
          <LoadingSpinner message={t("common:states.loading")} />
        ) : tips.length > 0 ? (
          <CardList>
            {tips.map((tip) => {
              const createDate = new Date(tip.createDate);
              const today = new Date();
              const isToday =
                createDate.getFullYear() === today.getFullYear() &&
                createDate.getMonth() === today.getMonth() &&
                createDate.getDate() === today.getDate();

              const time = isToday
                ? createDate.toLocaleTimeString("ko-KR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : createDate.toLocaleDateString("ko-KR", {
                    month: "2-digit",
                    day: "2-digit",
                  });

              return (
                <TipCard
                  key={tip.boardId}
                  tip={{
                    boardId: tip.boardId,
                    title: tip.title,
                    content: tip.content,
                    time: time,
                    like: tip.tipLikeCount,
                    comment: tip.tipCommentCount,
                  }}
                  onClick={() => {
                    mixpanelTrack.itemClicked(
                      "꿀팁",
                      tip.boardId,
                      tip.title,
                      "꿀팁_리스트",
                    );
                    navigate(`/tips/${tip.boardId}`);
                  }}
                />
              );
            })}
          </CardList>
        ) : (
          <EmptyMessage message={t("board:tip.emptyList")} />
        )}
      </TitleContentArea>

      {canWriteTip && (
        <WriteButton
          onClick={() => {
            mixpanelTrack.postStarted("꿀팁", "꿀팁리스트");
            navigate("/tips/write");

          }}
        >
          {t("board:tip.writeFab")}
        </WriteButton>
      )}
    </TipPageWrapper>
  );
}

const TipPageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  width: 100%;
  overflow-x: hidden;
  overflow-y: auto;

  @media ${TABLET_MEDIA} {
    padding: 8px 0 80px;
  }
`;

const CardList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;

  @media ${TABLET_MEDIA} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
`;

const WriteButton = styled.button`
  position: fixed;
  bottom: calc(40px + var(--safe-area-bottom, 0px));
  right: 20px;
  background-color: #007bff;
  color: white;
  border-radius: 24px;
  padding: 12px 16px;
  font-weight: bold;
  border: none;
  cursor: pointer;
  box-shadow: 0px 2px 6px rgba(0, 0, 0, 0.2);
  z-index: 100;

  @media ${PC_MEDIA} {
    bottom: 28px;
    right: max(${PAGE_GUTTER.desktop}, calc((100vw - ${CONTAINER_MAX_WIDTH.wide}) / 2 + ${PAGE_GUTTER.desktop}));
  }
`;
