import React from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { stripHtmlTags } from "@/utils/text";
import RichTextViewer from "@/components/common/Viewer/RichTextViewer";
import { translateComplainType, translateDormitory } from "@/utils/i18nMappings";

interface ComplainCardProps {
  miniView?: boolean;
  date: string;
  type: string;
  dorm: string;
  location: string;
  title: string;
  content: string;
  studentNumber: string;
  incidentDate: string;
  incidentTime: string;
  specificLocation: string;

  images?: string[];
}

const ComplainCard: React.FC<ComplainCardProps> = ({
  miniView,
  date,
  type,
  dorm,
  location,
  title,
  content,
  studentNumber,
  images,
  incidentDate,
  incidentTime,
  specificLocation,
}) => {
  const { t } = useTranslation("board");
  // 날짜 형식을 'YY.MM.DD HH:MM'으로 변경
  const formattedDate = (date || "").replace(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}).*$/,
    (_match, p1, p2, p3, p4, p5) =>
      `${p1.substring(2)}.${p2}.${p3} ${p4}:${p5}`,
  );

  return (
    <Card miniView={miniView ? miniView : false}>
      <Header>
        <Badge>{translateComplainType(type)}</Badge>
        <DateText>{formattedDate}</DateText>
      </Header>
      {miniView && <GotoDetail>{t("complain.card.gotoDetail")}</GotoDetail>}
      {!miniView && (
        <Info>
          <div>
            <strong>{t("complain.card.studentNumber")}</strong> {studentNumber}
          </div>
          <div>
            <strong>{t("complain.card.dorm")}</strong> {translateDormitory(dorm)}
          </div>
          <div>
            <strong>{t("complain.card.roomInfo")}</strong> {location}
          </div>
          <div>
            <strong>{t("complain.card.incidentDateTime")}</strong> {incidentDate}{" "}
            {incidentTime}
          </div>
          <div>
            <strong>{t("complain.card.specificLocation")}</strong>{" "}
            {specificLocation}
          </div>
        </Info>
      )}

      <Title>{title}</Title>
      {miniView ? (
        <Content miniView={true}>{stripHtmlTags(content)}</Content>
      ) : (
        <RichTextViewer content={content} />
      )}
      {!miniView &&
        images &&
        images.length > 0 &&
        images.map((image, index) => (
          <ImagePlaceholder key={index} src={image} />
        ))}
    </Card>
  );
};

export default ComplainCard;

const Card = styled.div<{ miniView: boolean }>`
  position: relative;
  width: 100%;

  border-radius: 12px;
  border: 1px solid rgba(0, 0, 0, 0.1);

  padding: 16px;
  box-sizing: border-box;
  background-color: #fff;

  box-shadow: 2px 4px 8px 0 rgba(0, 0, 0, 0.06);

  // @media (min-width: 768px) {
  //   ${({ miniView }) => !miniView && `max-width: 50%;`}
  // }
`;

const Header = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
`;

const Badge = styled.div`
  background-color: #ffd60a33;
  color: #1c1c1e;
  font-weight: bold;
  padding: 4px 8px;
  border-radius: 12px;
  font-size: 0.85rem;
`;

const DateText = styled.div`
  color: #48484a;
  font-size: 16px;
  font-style: normal;
  font-weight: 600;
  line-height: 24px; /* 150% */
  letter-spacing: 0.38px;
`;

const Info = styled.div`
  margin-bottom: 12px;
  font-size: 0.9rem;
  color: #1c1c1e;
`;

const Title = styled.div`
  font-weight: bold;
  margin-bottom: 8px;
  font-size: 1rem;
`;

const Content = styled.div.withConfig({
  shouldForwardProp: (prop) => prop !== "miniView",
})<{ miniView?: boolean }>`
  font-size: 0.9rem;
  color: #333;
  // white-space: ${({ miniView }) => (miniView ? "nowrap" : "pre-line")};
  overflow: hidden;
  text-overflow: ${({ miniView }) => (miniView ? "ellipsis" : "clip")};

  white-space: pre-line;
`;

const ImagePlaceholder = styled.img`
  width: 100%;
  height: auto;
  max-height: 400px;
  border-radius: 8px;
  margin-top: 12px;
  object-fit: contain;
`;

const GotoDetail = styled.div`
  position: absolute;
  top: 16px;
  right: 16px;

  color: #0a84ff;
  font-style: normal;
  font-weight: 400;
  font-size: 14px;
  line-height: 24px;
  letter-spacing: 0.38px;
`;
