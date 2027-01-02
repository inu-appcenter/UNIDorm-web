import styled from "styled-components";
import { useTranslation } from "react-i18next";
import TitleContentArea from "../components/common/TitleContentArea.tsx";
import MyPostLikeCard from "../components/mypage/MyPostLikeCard.tsx";
import { useMemberLikePosts } from "@/queries/members";
import { colors } from "@/styles/tokens";
import { TABLET_MEDIA } from "@/styles/unidormResponsive";

export default function MyLikesPage() {
  const { t } = useTranslation("mypage");
  const { data: posts = [] } = useMemberLikePosts();

  return (
    <MyScrapPageWrapper>
      <TitleContentArea title="">
        {posts.length > 0 ? (
          <CardList>
            {posts.map((post) => (
              <CardItem key={post.boardId}>
                <MyPostLikeCard post={post} isLike={true} />
              </CardItem>
            ))}
          </CardList>
        ) : (
          <EmptyMessage>{t("myLikes.empty")}</EmptyMessage>
        )}
      </TitleContentArea>
    </MyScrapPageWrapper>
  );
}

const MyScrapPageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow-y: auto;

  @media ${TABLET_MEDIA} {
    padding: 8px 0 64px;
  }
`;

const CardList = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;

  @media ${TABLET_MEDIA} {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 12px;
  }
`;

const CardItem = styled.div`
  border-bottom: 1px solid #0000001a;
  padding: 8px 0;

  @media ${TABLET_MEDIA} {
    border: 1px solid ${colors.gray.gray100};
    border-radius: 14px;
    background: ${colors.bg.bg1};
    padding: 12px 16px;
  }
`;

const EmptyMessage = styled.div`
  padding: 24px;
  text-align: center;
  color: #aaa;
  font-size: 14px;
`;
