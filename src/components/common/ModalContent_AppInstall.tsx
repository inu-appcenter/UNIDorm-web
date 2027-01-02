import { useEffect } from "react";
import styled from "styled-components";
import { Trans, useTranslation } from "react-i18next";
import { mixpanelTrack } from "@/utils/mixpanel";

const ModalContent_AppInstall = () => {
  const { t } = useTranslation("common");

  useEffect(() => {
    mixpanelTrack.appInstallImpression("앱 설치 안내 모달");
  }, []);

  return (
    <ModalContentWrapper>
      <span className="strong">
        <span className="blue">{t("modal.appInstall.highlight")}</span>
      </span>{" "}
      {t("modal.appInstall.titleSuffix")}
      <br />
      {t("modal.appInstall.subtitle")}
      <br />
      <span className="secondLine">
        <Trans i18nKey="modal.appInstall.description" ns="common" />
      </span>
    </ModalContentWrapper>
  );
};

export default ModalContent_AppInstall;

const ModalContentWrapper = styled.div`
  color: #6c6c74;
  text-align: center;
  font-size: 19px;
  font-style: normal;
  font-weight: 500;
  padding: 0 16px;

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
