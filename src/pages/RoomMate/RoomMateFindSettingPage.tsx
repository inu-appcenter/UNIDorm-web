import { useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import SquareButton from "../../components/common/SquareButton";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import Step1BasicInfo from "../../components/roommate/FindSetting/steps/Step1BasicInfo";
import Step2LifeStyle from "../../components/roommate/FindSetting/steps/Step2LifeStyle";
import Step3LifeRhythm from "../../components/roommate/FindSetting/steps/Step3LifeRhythm";
import Step4Personality from "../../components/roommate/FindSetting/steps/Step4Personality";
import { CheckListForm, INITIAL_FORM_STATE } from "@/types/roommates";
import {
  updateNotificationFilter,
  deleteNotificationFilter,
} from "@/apis/roommate";
import { useNavigate } from "react-router-dom";
import { useRoommateNotificationFilter } from "@/queries/roommates";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import {
  bedtime,
  colleges,
  days,
  dormitory,
  isLightSleeper,
  organizationLevel,
  religion,
  showerDuration,
  showertime,
  smoking,
  snoring,
  toothgrinding,
} from "@/constants/constants";
import { useSetHeader } from "@/hooks/useSetHeader";
import { PATHS } from "@/constants/paths";
import ToggleLine from "@/components/common/ToggleLine";
import TitleContentArea from "@/components/common/TitleContentArea";
import { CATEGORY_LIST } from "@/constants/roommate";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";

export default function RoomMateFilterPage() {
  const { t } = useTranslation(["roommate", "common"]);
  const navigate = useNavigate();
  const { data: filterData } = useRoommateNotificationFilter();
  const [isLoading, setIsLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [isFilterActive, setIsFilterActive] = useState(true);
  const TOTAL_STEPS = 4;

  const [formData, setFormData] = useState<
    Omit<CheckListForm, "college" | "religion"> & {
      college: number[];
      religion: number[];
    }
  >({
    ...INITIAL_FORM_STATE,
    college: [],
    religion: [],
  });

  useSetHeader({ title: t("roommate:findSetting.title") });

  useInitFromQuery(filterData, (data) => {
    if (!data) return;

    const hasAnySetting = [
      data.dormPeriodDays?.length,
      data.colleges?.length,
      data.religions?.length,
      data.dormType,
      data.smoking,
      data.snoring,
      data.toothGrind,
      data.sleeper,
      data.showerHour,
      data.showerTime,
      data.bedTime,
      data.arrangement,
    ].some((value) => {
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === "number") return value > 0;
      return value !== null && value !== undefined;
    });

    setIsFilterActive(hasAnySetting);

    if (!hasAnySetting) {
      setTimeout(() => {
        void dialog.alert(t("roommate:findSettingExtra.guide"));
      }, 100);
    }

    setFormData({
      ...INITIAL_FORM_STATE,
      dormType: data.dormType ? dormitory.indexOf(data.dormType) : null,
      dormPeriod: data.dormPeriodDays
        ? data.dormPeriodDays
            .map((d) => days.indexOf(d.replace("요일", "")))
            .filter((i) => i !== -1)
        : [],
      college: data.colleges
        ? data.colleges
            .map((c) => colleges.indexOf(c))
            .filter((i) => i !== -1)
        : [],
      smoking: data.smoking ? smoking.indexOf(data.smoking) : null,
      snoring: data.snoring ? snoring.indexOf(data.snoring) : null,
      toothGrind: data.toothGrind
        ? toothgrinding.indexOf(data.toothGrind)
        : null,
      sleeper: data.sleeper ? isLightSleeper.indexOf(data.sleeper) : null,
      showerHour: data.showerHour
        ? showertime.indexOf(data.showerHour)
        : null,
      showerTime: data.showerTime
        ? showerDuration.indexOf(data.showerTime)
        : null,
      bedTime: data.bedTime ? bedtime.indexOf(data.bedTime) : null,
      arrangement: data.arrangement
        ? organizationLevel.indexOf(data.arrangement)
        : null,
      religion: data.religions
        ? data.religions
            .map((r) => religion.indexOf(r))
            .filter((i) => i !== -1)
        : [],
    });
  });

  const handleFormChange = (key: keyof CheckListForm, value: unknown) => {
    if (!isFilterActive) return;
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const processReset = async (silent = false) => {
    try {
      setIsLoading(true);
      await deleteNotificationFilter();

      setFormData({
        ...INITIAL_FORM_STATE,
        college: [],
        religion: [],
      });
      setCurrentStep(1);

      if (!silent) {
        mixpanelTrack.roommateFindSettingChanged({ action: "초기화", success: true });
        void dialog.alert(t("roommate:findSettingExtra.resetSuccess"));
      }
    } catch {
      if (!silent) {
        mixpanelTrack.roommateFindSettingChanged({ action: "초기화", success: false });
        void dialog.alert(t("roommate:findSettingExtra.actionFailed"));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async () => {
    const confirmed = await dialog.confirm({
      description: t("roommate:findSettingExtra.resetConfirm"),
      confirmText: "초기화하기",
      confirmVariant: "danger",
    });
    if (confirmed) {
      void processReset();
    }
  };

  const handleToggle = async (checked: boolean) => {
    if (!checked) {
      const confirmed = await dialog.confirm({
        description: t("roommate:findSettingExtra.disableConfirm"),
        confirmText: "끄기",
        confirmVariant: "danger",
      });
      if (confirmed) {
        await processReset(true);
        setIsFilterActive(false);
        mixpanelTrack.roommateFindSettingChanged({ action: "토글", isActive: false, success: true });
      }
    } else {
      setIsFilterActive(true);
      mixpanelTrack.roommateFindSettingChanged({ action: "토글", isActive: true, success: true });
    }
  };

  const handleSubmit = async () => {
    const f = formData;
    const filterBody = {
      isActive: isFilterActive,
      dormType: f.dormType !== null ? dormitory[f.dormType] : null,
      dormPeriodDays: f.dormPeriod.map((i) => days[i]),
      colleges: Array.isArray(f.college)
        ? f.college.map((i) => colleges[i])
        : [],
      smoking: f.smoking !== null ? smoking[f.smoking] : null,
      snoring: f.snoring !== null ? snoring[f.snoring] : null,
      toothGrind: f.toothGrind !== null ? toothgrinding[f.toothGrind] : null,
      sleeper: f.sleeper !== null ? isLightSleeper[f.sleeper] : null,
      showerHour: f.showerHour !== null ? showertime[f.showerHour] : null,
      showerTime: f.showerTime !== null ? showerDuration[f.showerTime] : null,
      bedTime: f.bedTime !== null ? bedtime[f.bedTime] : null,
      arrangement:
        f.arrangement !== null ? organizationLevel[f.arrangement] : null,
      religions: Array.isArray(f.religion)
        ? f.religion.map((i) => religion[i])
        : [],
    };

    try {
      setIsLoading(true);
      await updateNotificationFilter(
        filterBody as unknown as Parameters<typeof updateNotificationFilter>[0],
      );

      mixpanelTrack.roommateFindSettingChanged({
        action: "저장",
        isActive: isFilterActive,
        success: true,
      });
      await dialog.alert(t("roommate:findSettingExtra.saveSuccess"));
      navigate({
        pathname: PATHS.ROOMMATE.ROOT,
        search: `?tab=${encodeURIComponent(CATEGORY_LIST[0])}`,
      });
    } catch {
      mixpanelTrack.roommateFindSettingChanged({
        action: "저장",
        isActive: isFilterActive,
        success: false,
      });
      void dialog.alert(t("roommate:findSettingExtra.saveFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleNext = () => {
    if (!isFilterActive) return;
    if (currentStep < TOTAL_STEPS) setCurrentStep((prev) => prev + 1);
    else handleSubmit();
  };

  const handlePrev = () => {
    if (currentStep > 1) setCurrentStep((prev) => prev - 1);
  };

  const getHeaderInfo = () => {
    const headers = [
      {
        step: t("roommate:steps.step1Title"),
        desc: t("roommate:steps.find.step1Desc"),
      },
      {
        step: t("roommate:steps.step2Title"),
        desc: t("roommate:findSettingPage.step2Desc"),
      },
      {
        step: t("roommate:steps.step3Title"),
        desc: t("roommate:findSettingPage.step3Desc"),
      },
      {
        step: t("roommate:steps.step4Title"),
        desc: t("roommate:findSettingPage.step4Desc"),
      },
    ];
    return headers[currentStep - 1];
  };
  const header = getHeaderInfo();

  return (
    <Wrapper>
      {isLoading && (
        <LoadingSpinner
          overlay
          message={t("roommate:findSettingPage.processing")}
        />
      )}

      <ProgressBarContainer>
        <ProgressFill width={(currentStep / TOTAL_STEPS) * 100} />
      </ProgressBarContainer>

      {currentStep === 1 && (
        <StickyToggleArea>
          <ToggleLine checked={isFilterActive} onToggle={handleToggle} />
          <TitleContentArea
            description={t("roommate:findSettingPage.toggleGuide")}
            padding={"0 16px"}
          />
        </StickyToggleArea>
      )}

      <StepHeaderArea $disabled={!isFilterActive}>
        <StepLabel>{header.step}</StepLabel>
        <StepDesc>{header.desc}</StepDesc>
      </StepHeaderArea>

      <ContentArea $disabled={!isFilterActive}>
        {currentStep === 1 && (
          <Step1BasicInfo data={formData as unknown as CheckListForm} onChange={handleFormChange} />
        )}
        {currentStep === 2 && (
          <Step2LifeStyle data={formData as unknown as CheckListForm} onChange={handleFormChange} />
        )}
        {currentStep === 3 && (
          <Step3LifeRhythm data={formData as unknown as CheckListForm} onChange={handleFormChange} />
        )}
        {currentStep === 4 && (
          <Step4Personality data={formData as unknown as CheckListForm} onChange={handleFormChange} />
        )}
      </ContentArea>

      <BottomNav>
        <ButtonContainer $flex={1}>
          <SquareButton
            variant="secondary"
            text={
              currentStep === 1
                ? t("common:actions.reset")
                : t("roommate:findSettingPage.prevBtn")
            }
            onClick={currentStep === 1 ? handleReset : handlePrev}
            disabled={!isFilterActive}
          />
        </ButtonContainer>
        <ButtonContainer $flex={3}>
          <SquareButton
            variant="primary"
            text={
              currentStep === TOTAL_STEPS
                ? t("roommate:findSettingPage.completeBtn")
                : t("roommate:steps.next")
            }
            onClick={handleNext}
            disabled={!isFilterActive}
          />
        </ButtonContainer>
      </BottomNav>
    </Wrapper>
  );
}

const Wrapper = styled.div`
  padding-bottom: calc(100px + var(--safe-area-bottom, 0px));
  padding-top: 4px;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
`;

const ProgressBarContainer = styled.div`
  width: 100%;
  max-width: 800px;
  height: 4px;
  background-color: #eee;
  position: fixed;
  top: calc(70px + var(--safe-area-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000;
  display: flex;
  align-items: center;
`;

const ProgressFill = styled.div<{ width: number }>`
  height: 6px;
  width: ${(props) => props.width}%;
  background-color: #ffc107;
  border-radius: 4px;
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
`;

const StickyToggleArea = styled.div`
  padding: 16px 16px 0;
  background: #fafafa;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const StepHeaderArea = styled.div<{ $disabled?: boolean }>`
  padding: 24px 16px 0;
  opacity: ${(props) => (props.$disabled ? 0.5 : 1)};
`;

const StepLabel = styled.div`
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 8px;
`;

const StepDesc = styled.div`
  font-size: 14px;
  color: #3a3a3c;
  line-height: 1.4;
  white-space: pre-wrap;
`;

const ContentArea = styled.div<{ $disabled?: boolean }>`
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  ${(props) =>
    props.$disabled &&
    `
    pointer-events: none;
    opacity: 0.5;
    filter: grayscale(1);
  `}
`;

const BottomNav = styled.div`
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 800px;
  height: calc(80px + var(--safe-area-bottom, 0px));
  background: #fff;
  border-top: 1px solid #eee;
  display: flex;
  align-items: center;
  padding: 0 16px var(--safe-area-bottom, 0px);
  gap: 12px;
  z-index: 10;
  box-sizing: border-box;
`;

const ButtonContainer = styled.div<{ $flex: number }>`
  flex: ${(props) => props.$flex};
`;
