import styled from "styled-components";
import { useTranslation } from "react-i18next";
import TitleContentArea from "../components/common/TitleContentArea.tsx";
import Calendar from "../components/calendar/Calendar.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import { colors } from "@/styles/tokens";
import { TABLET_MEDIA } from "@/styles/unidormResponsive";

const CalendarPage = () => {
  const { t } = useTranslation("home");
  useSetHeader({ title: t("calendarSection.pageTitle") });
  return (
    <CalendarPageWrapper>
      <TitleContentArea
        title={""}
        description={t("calendarSection.pageDescription")}
        children={
          <CalendarCard>
            <Calendar location="일정페이지" />
          </CalendarCard>
        }
      />
    </CalendarPageWrapper>
  );
};

export default CalendarPage;

const CalendarPageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 0 16px 100px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow-y: auto;

  @media ${TABLET_MEDIA} {
    padding: 12px 0 64px;
  }
`;

const CalendarCard = styled.div`
  width: 100%;
  box-sizing: border-box;

  @media ${TABLET_MEDIA} {
    background: ${colors.bg.bg1};
    border: 1px solid ${colors.gray.gray100};
    border-radius: 16px;
    padding: 20px;
  }
`;
