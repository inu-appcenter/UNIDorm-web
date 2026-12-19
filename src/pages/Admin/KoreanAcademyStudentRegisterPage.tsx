import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { CheckCircle2 } from "lucide-react";
import { createAdminAcademyStudent } from "@/apis/koreanAcademy";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "@/hooks/useUserRole";
import useUserStore from "@/stores/useUserStore";
import type { AdminAcademyStudentCreateResponse } from "@/types/koreanAcademy";
import {
  AdminActionRow,
  AdminButton,
  AdminCard,
  AdminCardDescription,
  AdminCardHeader,
  AdminCardTitle,
  AdminCardTitleGroup,
  AdminField,
  AdminInput,
  AdminLabel,
  AdminNotice,
  AdminPage,
  AdminSelect,
} from "@/pages/Admin/adminPageStyles";

const DORM_OPTIONS = ["1기숙사", "2기숙사", "3기숙사"] as const;

export default function KoreanAcademyStudentRegisterPage() {
  const navigate = useNavigate();
  const { tokenInfo, isLoading: isAuthLoading } = useUserStore();
  const { isAdmin, isSupporters } = useUserRole();
  const canAccess = Boolean(tokenInfo.accessToken && isAdmin && !isSupporters);

  useSetHeader({ title: "한국어학당 학생 등록" });

  useEffect(() => {
    if (!isAuthLoading && !canAccess) {
      navigate(PATHS.HOME, { replace: true });
    }
  }, [isAuthLoading, canAccess, navigate]);

  // 앞자리 0 보존을 위해 반드시 string으로만 관리
  const [personalNumber, setPersonalNumber] = useState("");
  const [name, setName] = useState("");
  const [dormitoryType, setDormitoryType] = useState<string>(DORM_OPTIONS[0]);
  const [roomNumber, setRoomNumber] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [department, setDepartment] = useState("");
  const [gender, setGender] = useState("");
  const [nationality, setNationality] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdResult, setCreatedResult] =
    useState<AdminAcademyStudentCreateResponse | null>(null);

  if (isAuthLoading || !canAccess) {
    return null;
  }

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!personalNumber.trim()) {
      errors.personalNumber = "개인번호를 입력해 주세요.";
    }
    if (!name.trim()) {
      errors.name = "이름을 입력해 주세요.";
    }
    if (!dormitoryType) {
      errors.dormitoryType = "기숙사를 선택해 주세요.";
    }
    if (!roomNumber.trim()) {
      errors.roomNumber = "호실을 입력해 주세요.";
    }
    if (!checkInDate) {
      errors.checkInDate = "입사 시작일을 선택해 주세요.";
    }
    if (!checkOutDate) {
      errors.checkOutDate = "입사 종료일을 선택해 주세요.";
    } else if (checkInDate && checkInDate > checkOutDate) {
      errors.checkOutDate = "입사 종료일은 시작일 이후여야 해요.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const response = await createAdminAcademyStudent({
        personalNumber: personalNumber.trim(),
        name: name.trim(),
        dormitoryType,
        roomNumber: roomNumber.trim(),
        checkInDate,
        checkOutDate,
        department: department.trim() || undefined,
        gender: gender.trim() || undefined,
        nationality: nationality.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
      });
      setCreatedResult(response.data);
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const data = error.response.data as {
          code?: string;
          message?: string;
          fieldErrors?: Record<string, string>;
        };
        if (data?.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, ...data.fieldErrors }));
        }
        if (error.response.status === 409 || data?.code === "DUPLICATE_PERSONAL_NUMBER") {
          setFieldErrors((prev) => ({
            ...prev,
            personalNumber:
              data?.fieldErrors?.personalNumber ||
              "이미 등록된 개인번호예요.",
          }));
        }
        setSubmitError(data?.message || "학생 등록을 완료하지 못했어요.");
      } else {
        setSubmitError("연결이 고르지 않아 등록 여부를 확인해 주세요.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // KA-23: 계정 등록 완료 화면
  if (createdResult) {
    return (
      <AdminPage>
        <AdminCard>
          <CompletedBox>
            <CheckCircle2 size={36} color="#3182f6" aria-hidden="true" />
            <AdminCardTitle>학생 계정이 등록됐어요</AdminCardTitle>
            <AdminCardDescription>
              아래 아이디와 초기 비밀번호를 생활원 서면 안내로 학생에게 전달해 주세요.
            </AdminCardDescription>

            <CredentialBox>
              <CredentialRow>
                <span>로그인 아이디 (개인번호)</span>
                <strong>{createdResult.student.personalNumber}</strong>
              </CredentialRow>
              <CredentialRow>
                <span>초기 비밀번호</span>
                <MonoValue>{createdResult.temporaryPassword}</MonoValue>
              </CredentialRow>
            </CredentialBox>

            <AdminButton
              type="button"
              $tone="primary"
              onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
            >
              학생 목록으로 이동
            </AdminButton>
          </CompletedBox>
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminCard as="form" onSubmit={handleSubmit} noValidate>
        <AdminCardHeader>
          <AdminCardTitleGroup>
            <AdminCardTitle>학생 정보 입력</AdminCardTitle>
            <AdminCardDescription>
              앞자리 0을 포함한 개인번호가 로그인 아이디로 그대로 저장돼요.
            </AdminCardDescription>
          </AdminCardTitleGroup>
        </AdminCardHeader>

        <FormGrid>
          <AdminField>
            <AdminLabel htmlFor="reg-personal-number">개인번호 *</AdminLabel>
            <AdminInput
              id="reg-personal-number"
              type="text"
              inputMode="text"
              value={personalNumber}
              onChange={(e) => {
                setPersonalNumber(e.target.value);
                if (fieldErrors.personalNumber) {
                  setFieldErrors((p) => ({ ...p, personalNumber: "" }));
                }
              }}
              placeholder="예: 00202612"
            />
            {fieldErrors.personalNumber && (
              <FieldError role="alert">{fieldErrors.personalNumber}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-name">이름 *</AdminLabel>
            <AdminInput
              id="reg-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((p) => ({ ...p, name: "" }));
                }
              }}
              placeholder="학생 이름 입력"
            />
            {fieldErrors.name && (
              <FieldError role="alert">{fieldErrors.name}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-dorm">기숙사 *</AdminLabel>
            <AdminSelect
              id="reg-dorm"
              value={dormitoryType}
              onChange={(e) => setDormitoryType(e.target.value)}
            >
              {DORM_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-room">호실 *</AdminLabel>
            <AdminInput
              id="reg-room"
              value={roomNumber}
              onChange={(e) => {
                setRoomNumber(e.target.value);
                if (fieldErrors.roomNumber) {
                  setFieldErrors((p) => ({ ...p, roomNumber: "" }));
                }
              }}
              placeholder="예: 301호"
            />
            {fieldErrors.roomNumber && (
              <FieldError role="alert">{fieldErrors.roomNumber}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-start">입사 시작일 *</AdminLabel>
            <AdminInput
              id="reg-start"
              type="date"
              value={checkInDate}
              onChange={(e) => {
                setCheckInDate(e.target.value);
                if (fieldErrors.checkInDate) {
                  setFieldErrors((p) => ({ ...p, checkInDate: "" }));
                }
              }}
            />
            {fieldErrors.checkInDate && (
              <FieldError role="alert">{fieldErrors.checkInDate}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-end">입사 종료일 *</AdminLabel>
            <AdminInput
              id="reg-end"
              type="date"
              value={checkOutDate}
              onChange={(e) => {
                setCheckOutDate(e.target.value);
                if (fieldErrors.checkOutDate) {
                  setFieldErrors((p) => ({ ...p, checkOutDate: "" }));
                }
              }}
            />
            {fieldErrors.checkOutDate && (
              <FieldError role="alert">{fieldErrors.checkOutDate}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-dept">부서 (선택)</AdminLabel>
            <AdminInput
              id="reg-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="예: 한국어학당"
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-gender">성별 (선택)</AdminLabel>
            <AdminInput
              id="reg-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              placeholder="예: 남 / 여"
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-nation">국적 (선택)</AdminLabel>
            <AdminInput
              id="reg-nation"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
              placeholder="국적 입력"
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="reg-phone">전화번호 (선택)</AdminLabel>
            <AdminInput
              id="reg-phone"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="010-0000-0000"
            />
          </AdminField>
        </FormGrid>

        {submitError && <AdminNotice $tone="error">{submitError}</AdminNotice>}

        <AdminActionRow>
          <AdminButton
            type="button"
            $tone="secondary"
            disabled={isSubmitting}
            onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
          >
            취소
          </AdminButton>
          <AdminButton type="submit" $tone="primary" disabled={isSubmitting}>
            {isSubmitting ? "등록 중..." : "계정 등록"}
          </AdminButton>
        </AdminActionRow>
      </AdminCard>
    </AdminPage>
  );
}

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;

  @media (min-width: 768px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const FieldError = styled.span`
  color: #f04452;
  font-size: 12px;
`;

const CompletedBox = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
  padding: 16px 8px;
`;

const CredentialBox = styled.div`
  width: 100%;
  max-width: 420px;
  padding: 16px;
  border-radius: 14px;
  background: #f9fafb;
  border: 1px solid #e5e8eb;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const CredentialRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 14px;
  color: #4e5968;

  strong {
    color: #191f28;
  }
`;

const MonoValue = styled.strong`
  font-family: monospace;
  font-size: 16px;
  color: #0958d9;
`;
