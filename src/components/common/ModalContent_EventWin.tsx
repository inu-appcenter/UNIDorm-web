import styled from "styled-components";
import { useTranslation } from "react-i18next";

const ModalContent_EventWin = () => {
  const { t } = useTranslation("common");

  return (
    <ModalContentWrapper>
      <span className="strong">
        <span className="blue">{t("modal.eventWin.highlight")}</span>
      </span>{" "}
      {t("modal.eventWin.titleSuffix")}
      <br />
      <span className="secondLine">
        {t("modal.eventWin.line1")}
        <br />
        {t("modal.eventWin.line2")}
        <br />
        {t("modal.eventWin.line3")}
        <br />
        <span style={{ fontSize: "12px" }}>{t("modal.eventWin.line4")}</span>
      </span>
    </ModalContentWrapper>
  );
};

export default ModalContent_EventWin;

const ModalContentWrapper = styled.div`
  color: #6c6c74;
  text-align: center;
  font-size: 19px;
  font-style: normal;
  font-weight: 500;

  .strong {
    font-weight: 600;
  }
  .blue {
    color: #0a84ff;
  }
  .secondLine {
    font-size: 14px;
  }

  button {
    border: 1px solid #0a84ff;
    border-radius: 20px;
    padding: 4px 8px;
    box-sizing: border-box;
    background: #0a84ff;
    color: #fff;
    font-weight: 600;
    font-size: 12px;
  }
`;
