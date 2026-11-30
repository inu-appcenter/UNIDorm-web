import HeartIcon from "../../assets/heart.svg";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { RoomMateCardProps } from "@/types/roommates";
import 매칭완료 from "../../assets/roommate/매칭완료2.svg";
import { mixpanelTrack } from "@/utils/mixpanel";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import { translateCollege, translateDay } from "@/utils/i18nMappings";

const RoomMateCard = ({
  boardId,
  title,
  dormType,
  mbti,
  college,
  isSmoker,
  isClean,
  stayDays,
  description,
  roommateBoardLike,
  percentage,
  matched,
  location,
}: RoomMateCardProps) => {
  const { t } = useTranslation("roommate");
  const navigate = useNavigate();

  return (
    <CardWrapper
      onClick={() => {
        if (!matched) {
          mixpanelTrack.itemClicked(
            "룸메이트",
            boardId,
            title,
            location || "룸메이트목록",
          );
          navigate(`/roommate/list/${boardId}`);
        }
      }}
      matched={matched}
    >
      {matched && <DisabledOverlay />}
      {percentage !== undefined && (
        <LeftCircle percentage={percentage}>
          <span>{percentage}%</span>
        </LeftCircle>
      )}
      <CardDormBadge dormType={dormType} />
      {matched && (
        <RightBottomBadge src={매칭완료} alt={t("card.matchedAlt")} />
      )}

      <ContentContainer>
        <span className="title">{title}</span>
        <Description>{description || "\u00a0"}</Description>
        <TagRow>
          <Tag category="mbti">{mbti}</Tag>
          <Tag category="college">{translateCollege(college)}</Tag>
          <Tag category="smoker">
            {isSmoker ? t("card.smokerYes") : t("card.smokerNo")}
          </Tag>
          <Tag category="clean">
            {isClean ? t("card.cleanYes") : t("card.cleanNo")}
          </Tag>
        </TagRow>
        <StayInfo>
          {t("card.stayDays", {
            days: stayDays.map((day) => translateDay(day)).join(", "),
          })}
        </StayInfo>
        <BottomLine>
          <img src={HeartIcon} alt={t("card.likeAlt")} />
          <span>{roommateBoardLike}</span>
        </BottomLine>
      </ContentContainer>
    </CardWrapper>
  );
};

export default RoomMateCard;

const CardWrapper = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== "matched",
})<{ matched?: boolean }>`
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 12px;
  padding: 16px;
  border: none;
  width: 100%;
  height: 154px;
  cursor: ${({ matched }) => (matched ? "not-allowed" : "pointer")};
  box-sizing: border-box;
  overflow: hidden;

  border-radius: 8px;
  background: var(--Gray-Gray0, #fff);
  box-shadow: 0 0 4px 0 rgba(0, 0, 0, 0.1);
  user-select: none;
  -webkit-tap-highlight-color: transparent;

  /* Apple & Toss 스타일 카드 탭 햅틱 */
  transition: transform 0.12s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.12s ease;

  &:active {
    transform: scale(0.985);
    box-shadow: 0 0 2px 0 rgba(0, 0, 0, 0.08);
  }

  ${({ matched }) =>
    matched &&
    `
    pointer-events: none;
    transform: none;
  `}
`;
const DisabledOverlay = styled.div`
  position: absolute;
  inset: 0;
  background-color: rgba(255, 255, 255, 0.6); /* 흐림 효과 */
  z-index: 1;
`;

// CardDormBadge (기숙사 타입)
const CardDormBadge = styled(DormitoryBadge)`
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 0;
`;


const RightBottomBadge = styled.img.attrs({
  className: "matched-stamp",
})`
  position: absolute;
  top: 25%;
  right: 12px;
  width: 80px;
  height: 80px;
  z-index: 2;
  pointer-events: none;
  opacity: 1;
  //transform: rotate(25deg);
`;

const LeftCircle = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== "percentage",
})<{ percentage: number }>`
  width: 48px;
  height: 48px;
  min-width: 48px;
  min-height: 48px;
  border-radius: 50%;
  align-self: flex-start;
  background: conic-gradient(
    #0a84ff ${({ percentage }) => percentage * 3.6}deg,
    #e0e0e0 0deg
  );
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  color: #0a84ff;
  font-size: 14px;
  position: relative;
  font-weight: 700;

  /* 원 안쪽에 하얀색 작은 원을 만들어서 비율 텍스트가 돋보이게 함 */
  &::before {
    content: "";
    position: absolute;
    width: 36px;
    height: 36px;
    background: #fff;
    border-radius: 50%;
    top: 6px;
    left: 6px;
    z-index: 1;
  }

  /* percentage 텍스트가 위에 표시되도록 */
  span {
    position: relative;
    z-index: 2;
  }
`;

const ContentContainer = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  width: 100%;
  height: 100%;
  gap: 6px;

  .title {
    display: block;
    padding-right: 72px;
    font-style: normal;
    font-weight: 700;
    font-size: 16px;
    line-height: 22px;
    letter-spacing: 0.38px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    color: #1c1c1e;
  }
`;

const TagRow = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  min-height: 24px;
  overflow: hidden;
`;

const Tag = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== "category",
})<{ category: string }>`
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;

  padding: 3px 8px;
  border-radius: 12px;

  color: var(--Gray-Gray800, #3d3d3d);
  text-align: center;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 18px */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  background: ${({ category }) => {
    switch (category) {
      case "mbti":
        return "#E1F7EE";
      case "college":
        return "#FFEDF3";
      case "smoker":
        return "#E6F0FE";
      case "clean":
        return "var(--Gray-Gray100, #EFEFEF)";
      default:
        return "#f1f1f1";
    }
  }};
`;

const StayInfo = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: #3a3a3c;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Description = styled.div`
  font-size: 13px;
  line-height: 18px;
  min-height: 18px;
  color: #1c1c1e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const BottomLine = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: auto;
  font-size: 12px;
  color: #1c1c1e;

  img {
    width: 18px;
    height: 18px;
    display: block;
  }

  span {
    display: inline-flex;
    align-items: center;
    line-height: 1;
  }
`;
