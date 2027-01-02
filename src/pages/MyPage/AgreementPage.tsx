import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import SquareButton from "../../components/common/SquareButton.tsx";
import { putUserAgreement } from "@/apis/members";
import { useNavigate } from "react-router-dom";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

// --- React Component ---
const AgreementPage: React.FC = () => {
  const { t } = useTranslation("mypage");
  const navigate = useNavigate();

  const agreementItems = [
    {
      id: "terms",
      label: t("agreement.termsRequired"),
      url: "https://unidorm.inuappcenter.kr/terms-of-use.html",
      required: true,
    },
    {
      id: "privacy",
      label: t("agreement.privacyRequired"),
      url: "https://unidorm.inuappcenter.kr/privacy-policy.html",
      required: true,
    },
  ];

  const [agreementsState, setAgreementsState] = useState<{
    [key: string]: boolean;
  }>(
    agreementItems.reduce(
      (acc, agreement) => ({ ...acc, [agreement.id]: false }),
      {},
    ),
  );

  const [allAgreed, setAllAgreed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  const allRequiredAgreed = agreementItems
    .filter((a) => a.required)
    .every((a) => agreementsState[a.id]);

  const handleAllAgreeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { checked } = e.target;
    setAllAgreed(checked);
    const newState = Object.keys(agreementsState).reduce(
      (acc, key) => ({ ...acc, [key]: checked }),
      {},
    );
    setAgreementsState(newState);
  };

  const handleAgreementChange =
    (id: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
      const { checked } = e.target;
      setAgreementsState((prevState) => ({
        ...prevState,
        [id]: checked,
      }));
    };

  useEffect(() => {
    const allChecked = Object.values(agreementsState).every(Boolean);
    setAllAgreed(allChecked);
  }, [agreementsState]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allRequiredAgreed) {
      void dialog.alert(t("agreement.requiredAlert"));
      return;
    }

    try {
      setLoading(true);
      // ✅ 서버에 PUT 요청 보내기
      const response = await putUserAgreement(
        agreementsState["terms"],
        agreementsState["privacy"],
      );
      console.log("서버 응답:", response);
      mixpanelTrack.agreementSubmitted(allAgreed);
      navigate("/home");
    } catch (error) {
      const maybeStatus = (error as { response?: { status?: number } })?.response?.status;
      mixpanelTrack.agreementFailed(maybeStatus);
      console.error("동의 처리 중 오류 발생:", error);
      void dialog.alert(t("agreement.errorAlert"));
    } finally {
      setLoading(false);
    }
  };

  const handleRowClick = (id: string, url: string) => {
    mixpanelTrack.agreementDocumentOpened(id === "terms" ? "이용약관" : "개인정보처리방침");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <Container>
      <span className="description">{t("agreement.description")}</span>
      <form onSubmit={handleSubmit}>
        <AllAgreeContainer>
          <CheckboxLabel>
            <CheckboxInput
              type="checkbox"
              checked={allAgreed}
              onChange={handleAllAgreeChange}
            />
            {t("agreement.agreeAll")}
          </CheckboxLabel>
        </AllAgreeContainer>

        <AgreementList>
          {agreementItems.map(({ id, label, url }) => (
            <AgreementRow key={id} onClick={() => handleRowClick(id, url)}>
              <CheckboxLabel onClick={(e) => e.stopPropagation()}>
                <CheckboxInput
                  type="checkbox"
                  checked={agreementsState[id]}
                  onChange={handleAgreementChange(id)}
                />
                {label}
              </CheckboxLabel>
              <Chevron>&gt;</Chevron>
            </AgreementRow>
          ))}
        </AgreementList>

        <ButtonWrapper>
          <SquareButton
            text={loading ? t("agreement.submitting") : t("agreement.submit")}
            type="submit"
            disabled={!allRequiredAgreed || loading}
          />
        </ButtonWrapper>
      </form>
    </Container>
  );
};

export default AgreementPage;

// --- Styled Components 정의 ---
const Container = styled.div`
  padding: 100px 16px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-sizing: border-box;
  flex: 1;

  width: 100%;
  height: 100%;
  overflow-y: auto;


  .description {
    font-size: 14px;
  }
`;

const AgreementList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const AgreementRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 0;
  cursor: pointer;
`;

const CheckboxLabel = styled.label`
  display: flex;
  align-items: center;
  cursor: pointer;
  font-size: 16px;
`;

const CheckboxInput = styled.input`
  margin-right: 10px;
  width: 18px;
  height: 18px;
`;

const AllAgreeContainer = styled.div`
  border-bottom: 1px solid #eee;
  padding-bottom: 10px;
  margin-bottom: 20px;

  ${CheckboxLabel} {
    font-weight: bold;
    font-size: 18px;
  }
`;

const Chevron = styled.span`
  color: #888;
  font-size: 18px;
  font-weight: bold;
`;

const ButtonWrapper = styled.div`
  width: 100%;
  max-width: 480px;
  height: fit-content;
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  padding: 16px 16px calc(16px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  background: rgba(244, 244, 244, 0.6);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
`;
