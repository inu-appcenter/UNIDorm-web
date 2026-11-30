import React from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import Modal from "@/components/modal/Modal";
import { colors } from "@/styles/tokens";

interface FacilityComplaintModalProps {
  show: boolean;
  onClose: () => void;
}

export const FacilityComplaintModal: React.FC<FacilityComplaintModalProps> = ({
  show,
  onClose,
}) => {
  const { t } = useTranslation(["board", "common"]);

  return (
    <Modal
      show={show}
      onClose={onClose}
      title={t("board:complain.facilityModal.title")}
      closeButtonText={t("common:actions.confirm")}
      content={
        <ModalBody>
          <WarningBanner>
            {t("board:complain.facilityModal.line1")}
          </WarningBanner>

          <InstructionText>
            {t("board:complain.facilityModal.line2")}
          </InstructionText>

          <LinkSection>
            <ExternalLinkButton
              href="https://portal.inu.ac.kr"
              target="_blank"
              rel="noopener noreferrer"
            >
              <LinkContent>
                <LinkTitle>{t("board:complain.facilityModal.dorm1Title")}</LinkTitle>
                <LinkSub>{t("board:complain.facilityModal.dorm1Sub")}</LinkSub>
              </LinkContent>
              <LinkArrow aria-hidden="true">›</LinkArrow>
            </ExternalLinkButton>

            <ExternalLinkButton
              href="https://edumac.kr/mon/index.do?schlType=Univ"
              target="_blank"
              rel="noopener noreferrer"
            >
              <LinkContent>
                <LinkTitle>{t("board:complain.facilityModal.dorm23Title")}</LinkTitle>
                <LinkSub>{t("board:complain.facilityModal.dorm23Sub")}</LinkSub>
              </LinkContent>
              <LinkArrow aria-hidden="true">›</LinkArrow>
            </ExternalLinkButton>
          </LinkSection>
        </ModalBody>
      }
    />
  );
};

export default FacilityComplaintModal;

const ModalBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  padding-top: 4px;
`;

const WarningBanner = styled.div`
  background: #fff5f5;
  border: 1px solid #ffe3e3;
  border-radius: 12px;
  padding: 12px 14px;
  color: #eb0000;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  word-break: keep-all;
  text-align: center;
`;

const InstructionText = styled.p`
  font-size: 13.5px;
  color: ${colors.gray.gray700 || "#4e5968"};
  line-height: 1.5;
  text-align: center;
  margin: 0;
  word-break: keep-all;
`;

const LinkSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const ExternalLinkButton = styled.a`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 12px;
  text-decoration: none;
  transition: background-color 0.15s ease;

  &:hover {
    background: #f1f3f5;
  }

  &:active {
    background: #e9ecef;
  }
`;

const LinkContent = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
`;

const LinkTitle = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: #191f28;
`;

const LinkSub = styled.span`
  font-size: 12px;
  color: #3182f6;
`;

const LinkArrow = styled.span`
  font-size: 18px;
  font-weight: 300;
  color: #8b95a1;
  line-height: 1;
`;
