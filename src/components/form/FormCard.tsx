import styled from "styled-components";
import { useTranslation } from "react-i18next";
import arrowright from "../../assets/arrow-right.svg";
import FormContent from "./FormContent.tsx";
import { useNavigate } from "react-router-dom";
import { SurveySummary } from "@/types/formTypes";
import { formatDeadlineDate } from "@/utils/dateUtils";
import { statusText } from "@/utils/formUtils";
import { PATHS } from "@/constants/paths";
import useUserStore from "../../stores/useUserStore.ts";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

interface FormCardProps {
  SurveySummary: SurveySummary;
  miniView?: boolean;
  buttonText?: string;
}

const FormCard = ({
  SurveySummary,
  miniView = true,
  buttonText,
}: FormCardProps) => {
  const { t } = useTranslation("board");
  const navigate = useNavigate();
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);

  const currentStatus = statusText(SurveySummary.status);

  const ButtonText = () => {
    if (currentStatus === "진행 중") {
      if (SurveySummary.hasSubmitted) {
        return t("form.card.submitted");
      }
      return t("form.card.viewDetail");
    }
    return buttonText ?? t("form.card.viewDetail");
  };

  const handleCardClick = async () => {
    mixpanelTrack.itemClicked("폼", SurveySummary.id, SurveySummary.title, "폼목록");
    if (!isLoggedIn) {
      await dialog.alert(t("form.card.loginRequired"));
      navigate("/login");
      return;
    }
    navigate(PATHS.FORM.DETAIL(SurveySummary.id), {
      state: { hasSubmitted: SurveySummary.hasSubmitted },
    });
  };

  return (
    <FormBox onClick={handleCardClick}>
      <FormContent
        status={SurveySummary.status}
        duration={`${formatDeadlineDate(SurveySummary.startDate)} ~ ${formatDeadlineDate(SurveySummary.endDate)}`}
        title={SurveySummary.title}
        description={SurveySummary.description}
        miniView={miniView}
      />
      <LastLine>
        <Button status={currentStatus}>
          {ButtonText()}
          <img src={arrowright} />
        </Button>
      </LastLine>
    </FormBox>
  );
};

export default FormCard;

const FormBox = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: fit-content;
  gap: 4px;

  padding: 16px;
  box-sizing: border-box;

  border-radius: 16px;
  background: #fff;
  box-shadow: 0 0 10px 0 rgba(0, 0, 0, 0.25);
`;

const LastLine = styled.div`
  display: flex;
  flex-direction: row;
  width: 100%;
  //justify-content: end;
`;

const Button = styled.button<{ status: string }>`
  display: flex;
  flex-direction: row;
  align-items: center;

  border-radius: 23px;
  padding: 4px 16px;
  box-sizing: border-box;

  color: var(--7, #f4f4f4);
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 24px;
  letter-spacing: 0.38px;

  background: ${({ status }) =>
    status === "진행 중" ? "var(--m-1, #0a84ff)" : "#CECECE"};

  background: #0a84ff;

  img {
    margin-left: 4px;
  }

  cursor: ${({ status }) => (status === "진행 중" ? "pointer" : "not-allowed")};
`;
