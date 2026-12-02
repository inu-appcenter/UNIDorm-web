import styled from "styled-components";
import { useTranslation } from "react-i18next";

const ModalContent = () => {
  const { t } = useTranslation("board");
  return (
    <ModalContentWrapper>
      {t("groupPurchase.keyword.modalPrefix")}
      <span className={"strong"}>
        <span className={"blue"}>{t("groupPurchase.keyword.modalHighlight")}</span>
      </span>
      {t("groupPurchase.keyword.modalSuffix")}
      <br />
      <span className={"secondLine"}>
        {t("groupPurchase.keyword.modalSubtitle", {
          defaultValue: "해당 단어가 들어간 게시글이 올라오면 알려드려요!",
        })}
      </span>
    </ModalContentWrapper>
  );
};

export default ModalContent;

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
`;
