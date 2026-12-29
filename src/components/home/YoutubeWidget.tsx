import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import styled from "styled-components";
import Divider from "@/components/common/Divider";
import Skeleton from "@/components/common/Skeleton";
import SortDropBox from "@/components/common/SortDropBox";
import { mixpanelTrack } from "@/utils/mixpanel";

interface VideoData {
  id: string;
  title: string;
  thumbnailUrl: string;
  publishedAt: string;
  viewCount: string;
}

const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;
// 대상 채널 ID
const CHANNEL_ID = "UCrpqEmMWCOg6P8FSk6mN5Hw";
// 업로드 플레이리스트 ID
const UPLOADS_PLAYLIST_ID = "UUrpqEmMWCOg6P8FSk6mN5Hw";

// 유튜브 영상 데이터 페칭 함수
const fetchYoutubeVideos = async (sort: string): Promise<VideoData[]> => {
  let videoIds = "";

  if (sort === "date") {
    // 최신순 조회
    const playlistResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?key=${API_KEY}&playlistId=${UPLOADS_PLAYLIST_ID}&part=snippet&maxResults=3`,
    );

    // 응답 상태 확인
    if (!playlistResponse.ok) throw new Error("플레이리스트 호출 실패");

    const playlistData = await playlistResponse.json();

    if (!playlistData.items || playlistData.items.length === 0) {
      return [];
    }

    const targetItems = playlistData.items.slice(0, 3);
    videoIds = targetItems
      .map((item: { snippet: { resourceId: { videoId: string } } }) => item.snippet.resourceId.videoId)
      .join(",");
  } else {
    // 조회수순 조회
    const searchResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/search?key=${API_KEY}&channelId=${CHANNEL_ID}&part=id&order=viewCount&maxResults=3&type=video`,
    );

    // 응답 상태 확인
    if (!searchResponse.ok) throw new Error("검색 호출 실패");

    const searchData = await searchResponse.json();

    if (!searchData.items || searchData.items.length === 0) {
      return [];
    }

    const targetItems = searchData.items.slice(0, 3);
    videoIds = targetItems.map((item: { id: { videoId: string } }) => item.id.videoId).join(",");
  }

  // 영상 통계 데이터 조회
  const videosResponse = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?key=${API_KEY}&id=${videoIds}&part=snippet,statistics`,
  );

  // 응답 상태 확인
  if (!videosResponse.ok) throw new Error("상세 데이터 호출 실패");

  const videosData = await videosResponse.json();

  const formattedVideos = videosData.items.map(
    (item: {
      id: string;
      snippet: {
        title: string;
        thumbnails: { medium: { url: string } };
        publishedAt: string;
      };
      statistics: { viewCount: string };
    }) => ({
      id: item.id,
      title: item.snippet.title,
      thumbnailUrl: item.snippet.thumbnails.medium.url,
      publishedAt: item.snippet.publishedAt,
      viewCount: item.statistics.viewCount,
    }),
  );

  return formattedVideos.slice(0, 3);
};

const YoutubeListWidget = () => {
  const { t } = useTranslation("home");
  const [sort, setSort] = useState("date");

  // 리액트 쿼리 설정 및 에러 상태 추출
  const {
    data: videos = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["youtubeVideos", sort],
    queryFn: () => fetchYoutubeVideos(sort),
    staleTime: 1000 * 60 * 60,
    retry: 1, // 에러 시 1회 재시도
    meta: { sync: "none" }, // 앱 안에서 바뀌지 않는 외부 데이터
  });

  const formatViewCount = (count: string) => {
    const num = parseInt(count, 10);
    if (num >= 10000) {
      return t("youtubeSection.viewsTenThousand", {
        count: (num / 10000).toFixed(1),
      });
    }
    return t("youtubeSection.viewsCount", { count: num.toLocaleString() });
  };

  const decodeHtmlEntities = (html: string): string => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    return doc.documentElement.textContent ?? "";
  };

  const handleVideoClick = (videoId: string, order: number) => {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    mixpanelTrack.youtubeVideoClicked(
      videoId,
      order,
      sort as "date" | "viewCount",
    );
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSortChange = (newSort: string) => {
    setSort(newSort);
    mixpanelTrack.youtubeTabClicked(newSort === "date" ? "최신순" : "인기순");
  };

  return (
    <>
      <SortDropBox sort={sort} setSort={handleSortChange} />

      {/* 로딩 혹은 에러 발생 시 스켈레톤 유지 */}
      {isLoading || isError ? (
        <ListContainer>
          {[...Array(3)].map((_, i) => (
            <div key={i}>
              <VideoItem style={{ cursor: "default" }}>
                {/* 썸네일 스켈레톤 */}
                <Skeleton width={120} height={68} />

                <InfoWrapper>
                  <TitleSkeletonWrapper>
                    {/* 제목 스켈레톤 */}
                    <Skeleton width="100%" height={15} />
                    <Skeleton width="70%" height={15} />
                  </TitleSkeletonWrapper>

                  {/* 날짜 조회수 스켈레톤 */}
                  <Skeleton width="40%" height={12} />
                </InfoWrapper>
              </VideoItem>
              {/* 구분선 */}
              {i < 2 && <Divider margin={"16px 0"} />}
            </div>
          ))}
        </ListContainer>
      ) : (
        // 데이터 영역
        <ListContainer>
          {videos.map((video, i) => (
            <div key={video.id}>
              <VideoItem onClick={() => handleVideoClick(video.id, i)}>
                <Thumbnail src={video.thumbnailUrl} alt={video.title} />
                <InfoWrapper>
                  <VideoTitle>{decodeHtmlEntities(video.title)}</VideoTitle>
                  <MetaInfo>
                    <InfoText>
                      {t("youtubeSection.views", {
                        count: formatViewCount(video.viewCount),
                      })}
                    </InfoText>
                    <DividerDot>•</DividerDot>
                    <InfoText className="date">
                      {new Date(video.publishedAt).toLocaleDateString()}
                    </InfoText>
                  </MetaInfo>
                </InfoWrapper>
              </VideoItem>
              {videos.length - 1 > i && <Divider margin={"16px 0"} />}
            </div>
          ))}
        </ListContainer>
      )}
    </>
  );
};

export default YoutubeListWidget;

const ListContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`;

const VideoItem = styled.div`
  display: flex;
  width: 100%;
  cursor: pointer;
  transition: opacity 0.2s;

  &:hover {
    opacity: 0.7;
  }
`;

const Thumbnail = styled.img`
  width: 120px;
  height: 68px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background-color: #eee;
`;

const InfoWrapper = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  margin-left: 12px;
  padding: 2px 0;
  flex: 1;
`;

// 스켈레톤 래퍼
const TitleSkeletonWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const VideoTitle = styled.h3`
  font-size: 14px;
  font-weight: 600;
  color: #333;
  margin: 0;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const MetaInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const InfoText = styled.span`
  font-size: 11px;
  color: #888;
  &.date {
    color: #4071b9;
    font-weight: 500;
  }
`;

const DividerDot = styled.span`
  font-size: 10px;
  color: #ccc;
`;
