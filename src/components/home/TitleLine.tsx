import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { colors, typography } from "@/styles/tokens";
import { useNavigate } from "react-router-dom";
import FaRight from "../../assets/FaRight.svg";
import { mixpanelTrack } from "@/utils/mixpanel";

interface TitleLineProps {
  title?: string;
  link?: string;
  externalLink?: string;
  location?: string;
}

const TitleLine = ({ title, link, externalLink, location }: TitleLineProps) => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();

  const handleClickMore = () => {
    if (title) mixpanelTrack.moreClicked(title, location || "알수없음");
    if (link) {
      navigate(link);
    } else if (externalLink) {
      window.open(externalLink, "_blank");
    }
  };

  return (
    <TitleLineWrapper>
      <div className="title" onClick={handleClickMore}>
        {title}
      </div>
      {(link || externalLink) && (
        <div className="more" onClick={handleClickMore}>
          {t("actions.more")} <img src={FaRight} alt="" aria-hidden="true" />
        </div>
      )}
    </TitleLineWrapper>
  );
};

export default TitleLine;

const TitleLineWrapper = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  gap: 8px;

  width: 100%;
  height: fit-content;

  .title {
    ${typography.heading2}
    flex: 1;
    min-width: 0;
    color: ${colors.gray.gray800};
    word-break: keep-all;
    cursor: pointer;
  }

  .more {
    ${typography.label1Normal}
    flex-shrink: 0;
    white-space: nowrap;
    color: ${colors.gray.gray500};
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: start;
    height: fit-content;
    gap: 6px;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: opacity 0.12s ease, transform 0.12s cubic-bezier(0.16, 1, 0.3, 1);

    &:active {
      opacity: 0.6;
      transform: scale(0.96);
    }
  }

  img {
    height: 12px;
  }
`;
