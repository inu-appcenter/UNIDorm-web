import { useEffect, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import SquareButton from "../../components/common/SquareButton";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import Step1BasicInfo from "../../components/roommate/checklist/steps/Step1BasicInfo";
import Step2LifeStyle from "../../components/roommate/checklist/steps/Step2LifeStyle";
import Step3LifeRhythm from "../../components/roommate/checklist/steps/Step3LifeRhythm";
import Step4Personality from "../../components/roommate/checklist/steps/Step4Personality";
import { CheckListForm, INITIAL_FORM_STATE } from "@/types/roommates";
import {
  createRoommatePost,
  getPreviousRoommateChecklist,
  putRoommatePost,
} from "@/apis/roommate";
import { colors } from "@/styles/tokens";
import type { RoommatePost } from "@/types/roommates";
import { isAxiosError } from "axios";
import { useMyChecklist } from "@/queries/roommates";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { getMemberInfo } from "@/apis/members";
import useUserStore from "../../stores/useUserStore";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { roommateKeys } from "@/queries/roommates";
import { flushServerDataSync } from "@/utils/serverDataSync";
import {
  bedtime,
  colleges,
  days,
  dormitory,
  isLightSleeper,
  mbti1,
  mbti2,
  mbti3,
  mbti4,
  organizationLevel,
  religion,
  showerDuration,
  showertime,
  smoking,
  snoring,
  toothgrinding,
} from "@/constants/constants";
import { useSetHeader } from "@/hooks/useSetHeader";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";



// Apple & Toss 스타일 0.18초 감속 좌우 슬라이드
const stepSlideVariants: Variants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 20 : -20,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      duration: 0.18,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -20 : 20,
    opacity: 0,
    transition: {
      duration: 0.12,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  }),
};

export default function RoomMateChecklistPage() { const { t } = useTranslation(["roommate", "common"]);
  const { setUserInfo, userInfo } = useUserStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingPrevious, setIsLoadingPrevious] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const TOTAL_STEPS = 4;

  const [formData, setFormData] = useState<CheckListForm>(INITIAL_FORM_STATE);
  const [randomTitles, setRandomTitles] = useState<string[]>([]);
  const isEditMode =
    location.state?.mode === "edit" || searchParams.get("mode") === "edit";
  const editingBoardId =
    location.state?.boardId ??
    (searchParams.get("boardId")
      ? Number(searchParams.get("boardId"))
      : undefined);

  // State 변경 핸들러
  const handleFormChange = <K extends keyof CheckListForm>(key: K, value: CheckListForm[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  // 초기 랜덤 제목 설정
  useEffect(() => {
    setRandomTitles(
      [
        ...(Array.isArray(
          t("roommate:checklistExtra.recommendedTitles", { returnObjects: true }),
        )
          ? (t("roommate:checklistExtra.recommendedTitles", {
              returnObjects: true,
            }) as string[])
          : []),
      ]
        .sort(() => 0.5 - Math.random())
        .slice(0, 6),
    );
  }, [t]);

  const { data: myChecklistData } = useMyChecklist({ enabled: isEditMode });

  useEffect(() => {
    if (!isEditMode) {
      setFormData((prev) => ({
        ...prev,
        dormType:
          dormitory.indexOf(userInfo.dormType) !== -1
            ? dormitory.indexOf(userInfo.dormType)
            : null,
        college:
          colleges.indexOf(userInfo.college) !== -1
            ? colleges.indexOf(userInfo.college)
            : null,
      }));
    }
  }, [isEditMode, userInfo.college, userInfo.dormType]);

  const mapChecklistToForm = (data: RoommatePost): CheckListForm => {

    const mbtiIndices =
      data.mbti && data.mbti.length === 4
        ? [
            mbti1.indexOf(data.mbti[0]),
            mbti2.indexOf(data.mbti[1]),
            mbti3.indexOf(data.mbti[2]),
            mbti4.indexOf(data.mbti[3]),
          ]
        : [null, null, null, null];

    const findIndexOrNull = (arr: readonly string[], val?: string) => {
      if (!val) return null;
      const idx = arr.indexOf(val);
      return idx !== -1 ? idx : null;
    };

    const dormIndex = dormitory.findIndex(
      (d) =>
        d.replace(/제|\s/g, "") ===
        (data.dormType || "").replace(/제|\s/g, ""),
    );

    const collegeIndex = colleges.indexOf(data.college);

    return {
      title: data.title || "",
      comment: data.comment || "",
      dormType:
        dormIndex !== -1
          ? dormIndex
          : dormitory.indexOf(userInfo.dormType) !== -1
            ? dormitory.indexOf(userInfo.dormType)
            : null,
      college:
        collegeIndex !== -1
          ? collegeIndex
          : colleges.indexOf(userInfo.college) !== -1
            ? colleges.indexOf(userInfo.college)
            : null,
      dormPeriod: Array.isArray(data.dormPeriod)
        ? data.dormPeriod
            .map((d: string) =>
              days.indexOf(d.replace("요일", "").trim()),
            )
            .filter((i: number) => i !== -1)
        : [],
      smoking: findIndexOrNull(smoking, data.smoking),
      snoring: findIndexOrNull(snoring, data.snoring),
      toothGrind: findIndexOrNull(toothgrinding, data.toothGrind),
      arrangement: findIndexOrNull(organizationLevel, data.arrangement),
      religion: findIndexOrNull(religion, data.religion),
      sleeper: findIndexOrNull(isLightSleeper, data.sleeper),
      showerHour: findIndexOrNull(showertime, data.showerHour),
      showerTime: findIndexOrNull(showerDuration, data.showerTime),
      bedTime: findIndexOrNull(bedtime, data.bedTime),
      mbti: mbtiIndices.map((i) =>
        i !== undefined && i !== -1 ? i : null,
      ),
    };
  };

  useInitFromQuery(myChecklistData, (data) => {
    if (!data) return;
    setFormData(mapChecklistToForm(data));
  });

  const handleLoadPreviousChecklist = async () => {
    if (isLoadingPrevious || isLoading) return;
    try {
      setIsLoadingPrevious(true);
      const { data } = await getPreviousRoommateChecklist();
      if (!data) {
        mixpanelTrack.roommatePreviousChecklistLoaded(false);
        void dialog.alert("이전 학기 체크리스트가 없어요.");
        return;
      }
      mixpanelTrack.roommatePreviousChecklistLoaded(true);
      setFormData(mapChecklistToForm(data));
      void dialog.alert("이전 학기 체크리스트를 불러왔어요. 내용을 확인한 뒤 저장해 주세요.");
    } catch (err) {
      mixpanelTrack.roommatePreviousChecklistLoaded(false);
      if (isAxiosError(err) && err.response?.status === 404) {
        void dialog.alert("이전 학기 체크리스트가 없어요.");
      } else {
        void dialog.alert("이전 학기 체크리스트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setIsLoadingPrevious(false);
    }
  };

  // 유효성 검사
  const validateStep = (step: number) => {
    const f = formData;
    switch (step) {
      case 1:
        return (
          f.dormType !== null && f.college !== null && f.dormPeriod.length > 0
        );
      case 2:
        return (
          f.smoking !== null &&
          f.snoring !== null &&
          f.toothGrind !== null &&
          f.arrangement !== null &&
          f.religion !== null
        );
      case 3:
        return (
          f.sleeper !== null &&
          f.showerHour !== null &&
          f.showerTime !== null &&
          f.bedTime !== null
        );
      case 4:
        return f.title.trim() !== "" && f.mbti.every((val) => val !== null);
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) {
      const msgs = [
        t("roommate:checklistPage.validation1"),
        t("roommate:checklistPage.validation2"),
        t("roommate:checklistPage.validation3"),
        t("roommate:checklistPage.validation4"),
      ];
      void dialog.alert(msgs[currentStep - 1]);
      return;
    }
    setDirection(1);
    if (currentStep < TOTAL_STEPS) {
      mixpanelTrack.roommateChecklistStepChanged({
        mode: isEditMode ? "수정" : "신규",
        fromStep: currentStep,
        toStep: currentStep + 1,
      });
      setCurrentStep((prev) => prev + 1);
    } else handleSubmit();
  };

  const handlePrev = () => {
    setDirection(-1);
    if (currentStep > 1) {
      mixpanelTrack.roommateChecklistStepChanged({
        mode: isEditMode ? "수정" : "신규",
        fromStep: currentStep,
        toStep: currentStep - 1,
      });
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleReset = async () => {
    const confirmed = await dialog.confirm({
      description: t("roommate:checklistExtra.resetConfirm"),
      confirmText: "초기화하기",
      confirmVariant: "danger",
    });
    if (confirmed) {
      setFormData((prev) => ({
        ...INITIAL_FORM_STATE,
        dormType: prev.dormType,
        college: prev.college,
      }));
    }
  };

  const handleSubmit = async () => {
    if (isLoading) return;
    const f = formData;
    if (f.dormType === null || f.college === null) return;

    const mbtiStr =
      mbti1[f.mbti[0]!] +
      mbti2[f.mbti[1]!] +
      mbti3[f.mbti[2]!] +
      mbti4[f.mbti[3]!];

    const body = {
      title: f.title,
      dormPeriod: f.dormPeriod.map((i) => days[i]),
      dormType: dormitory[f.dormType],
      college: colleges[f.college],
      mbti: mbtiStr,
      smoking: smoking[f.smoking!],
      snoring: snoring[f.snoring!],
      toothGrind: toothgrinding[f.toothGrind!],
      sleeper: isLightSleeper[f.sleeper!],
      showerHour: showertime[f.showerHour!],
      showerTime: showerDuration[f.showerTime!],
      bedTime: bedtime[f.bedTime!],
      arrangement: organizationLevel[f.arrangement!],
      religion: religion[f.religion!],
      comment: f.comment,
    };

    try {
      setIsLoading(true);

      if (isEditMode) {
        if (!editingBoardId) {
          void dialog.alert(t("roommate:checklistExtra.missingEditId"));
          return;
        }
        await putRoommatePost(editingBoardId, body);
      } else {
        await createRoommatePost(body);
      }

      const { data } = await getMemberInfo();
      setUserInfo(data);

      await queryClient.invalidateQueries({
        queryKey: roommateKeys.all,
        refetchType: "all",
      });
      flushServerDataSync();

      mixpanelTrack.roommateChecklistSaved({
        mode: isEditMode ? "수정" : "신규",
        success: true,
      });
      await dialog.alert(isEditMode ? t("roommate:checklistExtra.editSuccess") : t("roommate:checklistExtra.createSuccess"));
      navigate("/roommate");
    } catch (err) {
      mixpanelTrack.roommateChecklistSaved({
        mode: isEditMode ? "수정" : "신규",
        success: false,
      });
      void dialog.alert(t("roommate:checklistExtra.saveFailed"));
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // UI 렌더링 헬퍼
  const getStepHeader = () => {
    const name = userInfo.name || "OO";
    const headers = [
      {
        step: t("roommate:steps.step1Title"),
        desc: t("roommate:checklistExtra.step1Desc", { name }),
      },
      {
        step: t("roommate:steps.step2Title"),
        desc: t("roommate:checklistExtra.step2Desc", { name }),
      },
      {
        step: t("roommate:steps.step3Title"),
        desc: t("roommate:checklistExtra.step3Desc", { name }),
      },
      { step: t("roommate:steps.step4Title"), desc: t("roommate:checklistExtra.step4Desc", { name }) },
    ];
    return headers[currentStep - 1];
  };

  const headerInfo = getStepHeader();

  useSetHeader({ title: t("roommate:checklist.title") });

  return (
    <Wrapper>
      {isLoading && <LoadingSpinner overlay message={t("common:states.processing")} />}

      <ProgressBarContainer>
        <ProgressFill width={(currentStep / TOTAL_STEPS) * 100} />
      </ProgressBarContainer>

      <StepHeader>
        <StepLabel>{headerInfo.step}</StepLabel>
        <StepDesc>{headerInfo.desc}</StepDesc>
        {!isEditMode && currentStep === 1 && (
          <LoadPreviousButton
            type="button"
            onClick={handleLoadPreviousChecklist}
            disabled={isLoadingPrevious || isLoading}
          >
            {isLoadingPrevious
              ? "불러오는 중..."
              : "이전 학기 체크리스트 불러오기"}
          </LoadPreviousButton>
        )}
      </StepHeader>

      <ContentArea>
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={currentStep}
            custom={direction}
            variants={stepSlideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            style={{ width: "100%" }}
          >
            {currentStep === 1 && (
              <Step1BasicInfo data={formData} onChange={handleFormChange} />
            )}
            {currentStep === 2 && (
              <Step2LifeStyle data={formData} onChange={handleFormChange} />
            )}
            {currentStep === 3 && (
              <Step3LifeRhythm data={formData} onChange={handleFormChange} />
            )}
            {currentStep === 4 && (
              <Step4Personality
                data={formData}
                onChange={handleFormChange}
                randomTitles={randomTitles}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </ContentArea>

      <BottomNav>
        <ButtonContainer $flex={1}>
          <SquareButton
            variant="secondary"
            text={currentStep === 1 ? t("common:actions.reset") : t("roommate:findSettingPage.prevBtn")}
            onClick={currentStep === 1 ? handleReset : handlePrev}
          />
        </ButtonContainer>
        <ButtonContainer $flex={3}>
          <SquareButton
            variant="primary"
            text={
              currentStep === TOTAL_STEPS
                ? isEditMode
                  ? t("roommate:checklistPage.editComplete")
                  : t("roommate:checklistPage.createComplete")
                : t("roommate:steps.next")
            }
            onClick={handleNext}
            disabled={isLoading || isLoadingPrevious}
          />
        </ButtonContainer>
      </BottomNav>
    </Wrapper>
  );
}

// Styled Components
const Wrapper = styled.div`
  padding-bottom: calc(100px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  box-sizing: border-box;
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

const StepHeader = styled.div`
  padding: 24px 16px 0;
  box-sizing: border-box;
`;

const StepLabel = styled.div`
  color: #000;
  font-size: 20px;
  font-weight: 600;
  line-height: 130%;
  margin-bottom: 8px;
`;

const StepDesc = styled.div`
  color: #3a3a3c;
  font-size: 14px;
  font-weight: 500;
  line-height: 130%;
  white-space: pre-wrap;
`;

const ContentArea = styled.div`
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  overflow-x: hidden;
  width: 100%;
  box-sizing: border-box;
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
  box-sizing: border-box;
  gap: 12px;
  z-index: 10;
`;

const ButtonContainer = styled.div<{ $flex: number }>`
  flex: ${(props) => props.$flex};
`;

const LoadPreviousButton = styled.button`
  margin-top: 12px;
  padding: 10px 14px;
  min-height: 44px;
  border-radius: 10px;
  border: 1px solid ${colors.gray.gray200};
  background-color: ${colors.bg.bg1};
  color: ${colors.text.text1};
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.12s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.12s ease;

  &:active:not(:disabled) {
    transform: scale(0.98);
    background-color: ${colors.gray.gray50};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;
