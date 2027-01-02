import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { dialog } from "@/utils/dialog";
import FormContent from "../../components/form/FormContent.tsx";
import FormField from "../../components/complain/FormField.tsx";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import arrowright from "../../assets/arrow-right.svg";
import { formatDeadlineDate } from "@/utils/dateUtils";
import { SurveyDetail } from "@/types/formTypes";
import {
  closeSurvey,
  deleteSurvey,
  submitSurveyResponse,
} from "@/apis/formApis";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import { Input } from "@/styles/common";
import { FormBoxGray } from "@/styles/form";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { useSurveyDetail } from "@/queries/surveys";
import { resolveFormSubmittedState } from "@/utils/formUtils";
import { useUserRole } from "@/hooks/useUserRole";
import { mixpanelTrack } from "@/utils/mixpanel";

const FormDetailPage = () => {
  const { t } = useTranslation("board");
  const navigate = useNavigate();

  const location = useLocation();
  const { formId } = useParams<{ formId: string }>();
  const { data: formData, isLoading } = useSurveyDetail(
    formId ? Number(formId) : undefined,
  );
  const form: SurveyDetail | null = formData ?? null;

  // 웹 라우터 state 우선, 없을 경우(앱 멀티 웹뷰, 새로고침 등) 서버 API 응답 데이터로 안전하게 폴백
  const isAlreadySubmitted = resolveFormSubmittedState(
    location.state?.hasSubmitted,
    form?.hasSubmitted,
  );
  const [isSubmitLoading, setIsSubmitLoading] = useState(false);
  const hasTrackedViewRef = useRef<number | null>(null);
  const hasTrackedStartRef = useRef(false);

  useEffect(() => {
    if (form?.id && hasTrackedViewRef.current !== form.id) {
      hasTrackedViewRef.current = form.id;
      mixpanelTrack.formViewed(form.id);
    }
  }, [form?.id]);

  const trackFormStartOnce = () => {
    if (form?.id && !hasTrackedStartRef.current) {
      hasTrackedStartRef.current = true;
      mixpanelTrack.formStarted(form.id);
    }
  };

  // 답변 상태 (문항 순서대로 관리)
  const [answers, setAnswers] = useState<(string | number | number[] | null)[]>(
    [],
  );

  // 텍스트 입력 변경 핸들러
  const handleTextChange = (questionIndex: number, value: string) => {
    trackFormStartOnce();
    setAnswers((prev) => {
      const newAnswers = [...prev];
      newAnswers[questionIndex] = value;
      return newAnswers;
    });
  };

  // 단일 선택 칩 핸들러
  const handleSingleChipSelect = (questionIndex: number, chipIndex: number) => {
    trackFormStartOnce();
    setAnswers((prev) => {
      const newAnswers = [...prev];
      newAnswers[questionIndex] = chipIndex;
      return newAnswers;
    });
  };

  // 다중 선택 칩 핸들러
  const handleMultiChipSelect = (
    questionIndex: number,
    selectedIndices: number[],
  ) => {
    trackFormStartOnce();
    setAnswers((prev) => {
      const newAnswers = [...prev];
      newAnswers[questionIndex] = selectedIndices;
      return newAnswers;
    });
  };

  // 질문 수만큼 빈 응답을 준비 (처음 한 번 — 다시 조회돼도 입력 중인 응답을 지우지 않도록)
  useInitFromQuery(
    formData,
    (survey) => {
      if (survey.questions) {
        setAnswers(new Array(survey.questions.length).fill(null));
      }
    },
    formId,
  );

  const handleSubmit = async () => {
    if (!form || !form.questions) return;
    if (isBlockSubmit()) {
      void dialog.alert(t("form.detail.notAvailable"));
      return;
    }

    const hasMissingRequired = form.questions.some((q, i) => {
      if (!q.required) return false;
      const ans = answers[i];
      return (
        ans === null || ans === "" || (Array.isArray(ans) && ans.length === 0)
      );
    });
    if (hasMissingRequired) {
      void dialog.alert(t("form.detail.requiredMissing"));
      return;
    }

    const confirmed = await dialog.confirm({
      description: t("form.detail.submitConfirm"),
      confirmText: "제출하기",
    });
    if (!confirmed) {
      return;
    }
    try {
      console.log("폼 제출 시도");
      setIsSubmitLoading(true);

      // 1️⃣ SurveyResponseRequest 구조에 맞게 변환
      const responseData = {
        surveyId: form.id, // 설문 ID
        answers: form.questions.map((question, index) => {
          const userAnswer = answers[index];

          // 기본 구조
          const answer: {
            questionId: number;
            optionIds: number[];
            answerText: string | null;
          } = {
            questionId: question.id,
            optionIds: [],
            answerText: null,
          };

          // 주관식
          if (question.questionType === "SHORT_ANSWER") {
            answer.answerText = (userAnswer as string) || null;
          }

          // 객관식 (단일 or 다중)
          if (question.questionType === "MULTIPLE_CHOICE") {
            if (question.allowMultipleSelection) {
              // 다중 선택
              answer.optionIds = Array.isArray(userAnswer)
                ? userAnswer
                    .map((idx: number) => question.options[idx]?.id)
                    .filter((id): id is number => !!id)
                : [];
            } else {
              // 단일 선택
              const optionIndex = userAnswer as number | null;
              if (
                typeof optionIndex === "number" &&
                question.options[optionIndex]
              ) {
                answer.optionIds = [question.options[optionIndex].id];
              }
            }
          }

          return answer;
        }),
      };

      console.log("제출 요청 데이터:", responseData);

      const res = await submitSurveyResponse(responseData);
      console.log("폼 제출 성공:", res.data); // res.data는 number (응답 ID)
      mixpanelTrack.formSubmitted(form.id);
      await dialog.alert(t("form.detail.submitSuccess"));
      navigate(-1);
    } catch (e) {
      console.error("폼 제출 실패", e);
      const httpErr = e as { status?: number; response?: { data?: { message?: string } } };
      if (httpErr.status === 409) {
        //이미 제출한 폼이거나, 마감된 경우
        void dialog.alert(httpErr.response?.data?.message || t("form.detail.submitFailed"));
        return;
      }
      void dialog.alert(t("form.detail.submitFailed"));
    } finally {
      setIsSubmitLoading(false);
    }
  };

  const handleFormClose = useCallback(async () => {
    if (!formId) return;
    const confirmed = await dialog.confirm({
      description: t("formDetailExtra.closeConfirm"),
      confirmText: "마감하기",
    });
    if (!confirmed) return;
    try {
      const res = await closeSurvey(Number(formId));
      console.log("폼 마감 처리 성공", res);
      void dialog.alert(t("formDetailExtra.closeSuccess"));
      // navigate(-1);
    } catch (err) {
      if (err instanceof Error) {
        void dialog.alert(t("formDetailExtra.closeFailWithMsg", { message: err.message }));
      } else {
        void dialog.alert(t("formDetailExtra.closeFail"));
      }
    }
  }, [formId, t]);

  const handleDelete = useCallback(async () => {
    if (!formId) return;
    const confirmed = await dialog.confirm({
      description: t("formDetailExtra.deleteConfirm"),
      confirmText: "삭제하기",
      confirmVariant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await deleteSurvey(Number(formId));
      console.log("폼 삭제 성공", res);
      await dialog.alert(t("formDetailExtra.deleteSuccess"));
      navigate(-1);
    } catch (err) {
      if (err instanceof Error) {
        void dialog.alert(t("formDetailExtra.deleteFailWithMsg", { message: err.message }));
      } else {
        void dialog.alert(t("formDetailExtra.deleteFail"));
      }
    }
  }, [formId, navigate, t]);

  const isBlockSubmit = () => {
    if (!form) {
      return true;
    }
    if (form.status === "진행전" || form.status === "마감") {
      return true;
    }
    if (isAlreadySubmitted) {
      return true;
    }

    return false;
  };

  const { isAdmin } = useUserRole();

  const headerConfig = useMemo(
    () => ({
      title: t("formDetailExtra.headerTitle"),
      menuItems: isAdmin
        ? [
            {
              label: t("formDetailExtra.menuViewResult"),
              onClick: () => {
                navigate(`/admin/form/${formId}/result`);
              },
            },
            {
              label: t("formDetailExtra.menuClose"),
              onClick: handleFormClose,
            },
            {
              label: t("formDetailExtra.menuEdit"),
              onClick: () => {
                navigate(`/admin/form/create?id=${formId}`, { state: { form } });
              },
            },
            {
              label: t("formDetailExtra.menuDelete"),
              onClick: handleDelete,
            },
          ]
        : [],
    }),
    [isAdmin, form, formId, handleDelete, handleFormClose, navigate, t],
  );
  useSetHeader(headerConfig);

  return (
    <PageWrapper>
      {isSubmitLoading && (
        <LoadingSpinner overlay={true} message={t("form.detail.submitting")} />
      )}
      <FormBoxGray>
        {isLoading ? (
          <LoadingSpinner message={t("form.detail.loading")} />
        ) : form ? (
          <>
            <FormContent
              status={form.status}
              duration={`${formatDeadlineDate(form.startDate)} ~ ${formatDeadlineDate(form.endDate)}`}
              title={form.title}
              description={form.description}
              miniView={false}
            />
            {form.status === "진행전" || form.status === "마감" ? (
              <EmptyMessage>{t("formDetailExtra.notInPeriod")}</EmptyMessage>
            ) : !isAlreadySubmitted ? ( //제출하지 않은 사용자인 경우에만 폼 필드 보여줌
              <>
                {/* 질문 리스트 */}
                {form.questions.map((question, index) => {
                  if (question.questionType === "SHORT_ANSWER") {
                    return (
                      <FormField
                        label={`${index + 1}. ${question.questionText}`}
                        descriptionGray={question.questionDescription}
                        required={question.required}
                        key={index}
                      >
                        <Input
                          placeholder={t("formDetailExtra.answerPlaceholder")}
                          value={(answers[index] as string) || ""}
                          onChange={(e) =>
                            handleTextChange(index, e.target.value)
                          }
                        />
                      </FormField>
                    );
                  }

                  if (question.questionType === "MULTIPLE_CHOICE") {
                    const options = question.options.map(
                      (opt) => opt.optionText,
                    );
                    if (question.allowMultipleSelection) {
                      // 다중 선택
                      return (
                        <FormField
                          label={`${index + 1}. ${question.questionText}`}
                          descriptionGray={question.questionDescription}
                          required={question.required}
                          key={index}
                        >
                          <SelectableChipGroup
                            Groups={options}
                            selectedIndices={(answers[index] as number[]) || []}
                            onSelect={(selectedIndices) =>
                              handleMultiChipSelect(index, selectedIndices)
                            }
                            multi={true}
                          />
                        </FormField>
                      );
                    } else {
                      // 단일 선택
                      return (
                        <FormField
                          label={`${index + 1}. ${question.questionText}`}
                          descriptionGray={question.questionDescription}
                          required={question.required}
                          key={index}
                        >
                          <SelectableChipGroup
                            Groups={options}
                            selectedIndex={answers[index] as number | null}
                            onSelect={(chipIndex) =>
                              handleSingleChipSelect(index, chipIndex)
                            }
                            multi={false}
                          />
                        </FormField>
                      );
                    }
                  }

                  return null;
                })}
              </>
            ) : (
              <EmptyMessage>{t("formDetailExtra.alreadySubmitted")}</EmptyMessage>
            )}
          </>
        ) : (
          <EmptyMessage>{t("formDetailExtra.loadError")}</EmptyMessage>
        )}

        <LastLine>
          <Button onClick={handleSubmit} disabled={isBlockSubmit()}>
            {t("formDetailExtra.submitBtn")} <img src={arrowright} />
          </Button>
        </LastLine>
      </FormBoxGray>
    </PageWrapper>
  );
};

export default FormDetailPage;

// ... (styled-components 코드는 동일)
const PageWrapper = styled.div`
  padding: 0 16px 100px;
  display: flex;
  flex-direction: column;
  gap: 32px;
  box-sizing: border-box;

  overflow-y: auto;

  flex: 1;
  align-items: center; // 🖥️ PC 레이아웃을 위해 중앙 정렬 추가

  .description {
    font-size: 14px;
  }
`;

const LastLine = styled.div`
  display: flex;
  flex-direction: row;
  width: 100%;
  justify-content: end;
`;
const Button = styled.button<{ disabled: boolean }>`
  display: flex;
  flex-direction: row;
  align-items: center;

  border-radius: 23px;
  background: ${({ disabled }) => (disabled ? "#cecece" : "#0a84ff")};
  padding: 4px 16px;
  box-sizing: border-box;

  color: #f4f4f4;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 24px; /* 171.429% */
  letter-spacing: 0.38px;
`;

const EmptyMessage = styled.div`
  padding: 24px;
  text-align: center;
  color: #aaa;
  font-size: 14px;
`;
