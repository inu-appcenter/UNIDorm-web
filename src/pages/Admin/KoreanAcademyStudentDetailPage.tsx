import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { CheckCircle2 } from "lucide-react";
import {
  resetAdminAcademyStudentPassword,
  updateAdminAcademyStudent,
} from "@/apis/koreanAcademy";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import PortalConfirmModal from "@/components/portal/PortalConfirmModal";
import { PATHS } from "@/constants/paths";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "@/hooks/useUserRole";
import { useAdminAcademyStudentDetail } from "@/queries/koreanAcademy";
import useUserStore from "@/stores/useUserStore";
import type { AdminAcademyTempPasswordResponse } from "@/types/koreanAcademy";
import {
  AdminActionRow,
  AdminButton,
  AdminCard,
  AdminCardDescription,
  AdminCardHeader,
  AdminCardTitle,
  AdminCardTitleGroup,
  AdminEmptyDescription,
  AdminEmptyState,
  AdminEmptyTitle,
  AdminField,
  AdminInput,
  AdminLabel,
  AdminNotice,
  AdminPage,
  AdminSelect,
} from "@/pages/Admin/adminPageStyles";

const DORM_OPTIONS = ["1기숙사", "2기숙사", "3기숙사"] as const;

export default function KoreanAcademyStudentDetailPage() {
  const navigate = useNavigate();
  const { studentId } = useParams<{ studentId: string }>();
  const numericId = Number(studentId);
  const isValidId = Number.isInteger(numericId) && numericId > 0;

  const { tokenInfo, isLoading: isAuthLoading } = useUserStore();
  const { isAdmin, isSupporters } = useUserRole();
  const canAccess = Boolean(tokenInfo.accessToken && isAdmin && !isSupporters);

  useSetHeader({ title: "학생 상세 · 정보 수정" });

  useEffect(() => {
    if (!isAuthLoading && !canAccess) {
      navigate(PATHS.HOME, { replace: true });
    }
  }, [isAuthLoading, canAccess, navigate]);

  const { data, isLoading, isError, isFetching, refetch } =
    useAdminAcademyStudentDetail(
      isValidId ? numericId : undefined,
      canAccess && isValidId,
    );

  const [name, setName] = useState("");
  const [dormitoryType, setDormitoryType] = useState<string>(DORM_OPTIONS[0]);
  const [roomNumber, setRoomNumber] = useState("");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [residencyStatus, setResidencyStatus] = useState<"ACTIVE" | "WITHDRAWN">(
    "ACTIVE",
  );
  const [department, setDepartment] = useState("");
  const [gender, setGender] = useState("");
  const [nationality, setNationality] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  useInitFromQuery(data, (student) => {
    setName(student.name);
    setDormitoryType(student.dormitoryType || DORM_OPTIONS[0]);
    setRoomNumber(student.roomNumber);
    setCheckInDate(student.checkInDate);
    setCheckOutDate(student.checkOutDate);
    setResidencyStatus(
      student.residencyStatus === "WITHDRAWN" ? "WITHDRAWN" : "ACTIVE",
    );
    setDepartment(student.department || "");
    setGender(student.gender || "");
    setNationality(student.nationality || "");
    setPhoneNumber(student.phoneNumber || "");
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetResult, setResetResult] =
    useState<AdminAcademyTempPasswordResponse | null>(null);

  if (isAuthLoading || !canAccess) {
    return null;
  }

  if (isLoading) {
    return (
      <AdminPage>
        <AdminCard aria-busy="true">
          <Skeleton variant="text" width="40%" height="24px" />
          <Skeleton variant="card" width="100%" height="260px" />
        </AdminCard>
      </AdminPage>
    );
  }

  if (isError || !data) {
    return (
      <AdminPage>
        <AdminCard>
          <AdminEmptyState role="alert">
            <AdminEmptyTitle>학생 정보를 불러오지 못했어요</AdminEmptyTitle>
            <AdminEmptyDescription>
              잠시 후 다시 시도하거나 목록으로 돌아가 주세요.
            </AdminEmptyDescription>
            <AdminActionRow>
              <AdminButton
                type="button"
                $tone="primary"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                다시 불러오기
              </AdminButton>
              <AdminButton
                type="button"
                $tone="secondary"
                onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
              >
                목록으로
              </AdminButton>
            </AdminActionRow>
          </AdminEmptyState>
        </AdminCard>
      </AdminPage>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = "이름을 입력해 주세요.";
    if (!roomNumber.trim()) errors.roomNumber = "호실을 입력해 주세요.";
    if (!checkInDate) errors.checkInDate = "입사 시작일을 선택해 주세요.";
    if (!checkOutDate) {
      errors.checkOutDate = "입사 종료일을 선택해 주세요.";
    } else if (checkInDate && checkInDate > checkOutDate) {
      errors.checkOutDate = "입사 종료일은 시작일 이후여야 해요.";
    }

    setFieldErrors(errors);
    setSaveError(null);
    setSaveMessage(null);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      await updateAdminAcademyStudent(data.studentId, {
        name: name.trim(),
        dormitoryType,
        roomNumber: roomNumber.trim(),
        checkInDate,
        checkOutDate,
        residencyStatus,
        department: department.trim() || undefined,
        gender: gender.trim() || undefined,
        nationality: nationality.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
      });
      setSaveMessage("학생 정보를 저장했어요.");
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const payload = error.response.data as {
          message?: string;
          fieldErrors?: Record<string, string>;
        };
        if (payload?.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, ...payload.fieldErrors }));
        }
        setSaveError(payload?.message || "저장에 실패했어요. 입력값을 유지합니다.");
      } else {
        setSaveError("연결 오류로 저장하지 못했어요. 다시 시도해 주세요.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (isResetting) return;
    setIsResetting(true);
    setResetError(null);
    try {
      const response = await resetAdminAcademyStudentPassword(data.studentId);
      setIsResetModalOpen(false);
      setResetResult(response.data);
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const payload = error.response.data as { message?: string };
        setResetError(
          payload?.message || "임시 비밀번호를 생성하지 못했어요.",
        );
      } else {
        setResetError(
          "응답을 확인하지 못했어요. 다시 시도 전 상태를 확인해 주세요.",
        );
      }
    } finally {
      setIsResetting(false);
    }
  };

  // KA-27: 임시 비밀번호 생성 완료 화면
  if (resetResult) {
    return (
      <AdminPage>
        <AdminCard>
          <CompletedBox>
            <CheckCircle2 size={36} color="#3182f6" aria-hidden="true" />
            <AdminCardTitle>새 임시 비밀번호가 생성됐어요</AdminCardTitle>
            <AdminCardDescription>
              기존 비밀번호는 사용할 수 없으며, 학생은 다음 로그인 시 새 비밀번호를 설정해야 해요.
            </AdminCardDescription>

            <CredentialBox>
              <CredentialRow>
                <span>대상 학생</span>
                <strong>
                  {resetResult.name} ({resetResult.personalNumber})
                </strong>
              </CredentialRow>
              <CredentialRow>
                <span>새 임시 비밀번호</span>
                <MonoValue>{resetResult.temporaryPassword}</MonoValue>
              </CredentialRow>
            </CredentialBox>

            <AdminButton
              type="button"
              $tone="primary"
              onClick={() => setResetResult(null)}
            >
              학생 상세로 이동
            </AdminButton>
          </CompletedBox>
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminCard as="form" onSubmit={handleSave} noValidate>
        <AdminCardHeader>
          <AdminCardTitleGroup>
            <TitleWithBadge>
              <AdminCardTitle>{data.name}</AdminCardTitle>
              <DormitoryBadge
                dormType={dormitoryType}
                variant="subtle"
                size="sm"
              />
            </TitleWithBadge>
            <AdminCardDescription>
              개인번호 {data.personalNumber} · 퇴사·재입사 및 배정 정보를 수정할 수 있어요.
            </AdminCardDescription>
          </AdminCardTitleGroup>

          <AdminButton
            type="button"
            $tone="danger"
            onClick={() => {
              setResetError(null);
              setIsResetModalOpen(true);
            }}
          >
            임시 비밀번호 재발급
          </AdminButton>
        </AdminCardHeader>

        <FormGrid>
          <AdminField>
            <AdminLabel>개인번호 (로그인 아이디)</AdminLabel>
            <AdminInput value={data.personalNumber} disabled />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-status">입사 상태 *</AdminLabel>
            <AdminSelect
              id="det-status"
              value={residencyStatus}
              onChange={(e) =>
                setResidencyStatus(e.target.value as "ACTIVE" | "WITHDRAWN")
              }
            >
              <option value="ACTIVE">입사 중 (재입사 포함)</option>
              <option value="WITHDRAWN">퇴사</option>
            </AdminSelect>
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-name">이름 *</AdminLabel>
            <AdminInput
              id="det-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {fieldErrors.name && <FieldError>{fieldErrors.name}</FieldError>}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-dorm">기숙사 *</AdminLabel>
            <AdminSelect
              id="det-dorm"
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
            <AdminLabel htmlFor="det-room">호실 *</AdminLabel>
            <AdminInput
              id="det-room"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
            />
            {fieldErrors.roomNumber && (
              <FieldError>{fieldErrors.roomNumber}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-start">입사 시작일 *</AdminLabel>
            <AdminInput
              id="det-start"
              type="date"
              value={checkInDate}
              onChange={(e) => setCheckInDate(e.target.value)}
            />
            {fieldErrors.checkInDate && (
              <FieldError>{fieldErrors.checkInDate}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-end">입사 종료일 *</AdminLabel>
            <AdminInput
              id="det-end"
              type="date"
              value={checkOutDate}
              onChange={(e) => setCheckOutDate(e.target.value)}
            />
            {fieldErrors.checkOutDate && (
              <FieldError>{fieldErrors.checkOutDate}</FieldError>
            )}
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-dept">부서 (선택)</AdminLabel>
            <AdminInput
              id="det-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-gender">성별 (선택)</AdminLabel>
            <AdminInput
              id="det-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-nation">국적 (선택)</AdminLabel>
            <AdminInput
              id="det-nation"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
            />
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="det-phone">전화번호 (선택)</AdminLabel>
            <AdminInput
              id="det-phone"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </AdminField>
        </FormGrid>

        {saveError && <AdminNotice $tone="error">{saveError}</AdminNotice>}
        {saveMessage && <AdminNotice $tone="success">{saveMessage}</AdminNotice>}

        <AdminActionRow>
          <AdminButton
            type="button"
            $tone="secondary"
            onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
          >
            목록으로
          </AdminButton>
          <AdminButton type="submit" $tone="primary" disabled={isSaving}>
            {isSaving ? "저장 중..." : "수정 저장"}
          </AdminButton>
        </AdminActionRow>
      </AdminCard>

      {/* KA-26: 기존 비밀번호 무효화 및 임시 비밀번호 재발급 확인 모달 */}
      <PortalConfirmModal
        isOpen={isResetModalOpen}
        onClose={() => {
          if (!isResetting) setIsResetModalOpen(false);
        }}
        title="임시 비밀번호를 새로 만들까요?"
        description={`대상: ${data.name} (${data.personalNumber})\n기존 비밀번호는 더 이상 사용할 수 없게 되며, 새 임시 비밀번호가 생성돼요.`}
        primaryButton={{
          text: isResetting ? "생성 중..." : "새로 만들기",
          variant: "danger",
          loading: isResetting,
          disabled: isResetting,
          onClick: () => void handleConfirmResetPassword(),
        }}
        secondaryButton={{
          text: "취소",
          disabled: isResetting,
          onClick: () => setIsResetModalOpen(false),
        }}
      >
        {resetError ? (
          <AdminNotice $tone="error">{resetError}</AdminNotice>
        ) : null}
      </PortalConfirmModal>
    </AdminPage>
  );
}

const TitleWithBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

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
