import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { saveAdminAcademyPledgeSetting } from "@/apis/koreanAcademy";
import ChipButton from "@/components/button/ChipButton";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "@/hooks/useUserRole";
import {
  useAdminAcademyPledgeProgress,
  useAdminAcademyPledgeSetting,
} from "@/queries/koreanAcademy";
import useUserStore from "@/stores/useUserStore";
import {
  AdminActionRow,
  AdminBadge,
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
  AdminTextarea,
} from "@/pages/Admin/adminPageStyles";
import { formatKstDateTime } from "@/utils/koreanAcademyUtils";

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR + 1, CURRENT_YEAR, CURRENT_YEAR - 1];
const SEMESTER_OPTIONS = [
  { value: 1, label: "1학기" },
  { value: 2, label: "2학기" },
  { value: 3, label: "여름계절" },
  { value: 4, label: "겨울계절" },
] as const;

export default function KoreanAcademyPledgeAdminPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab =
    searchParams.get("tab") === "progress" ? "progress" : "settings";

  const { tokenInfo, isLoading: isAuthLoading } = useUserStore();
  const { isAdmin, isSupporters } = useUserRole();
  const canAccess = Boolean(tokenInfo.accessToken && isAdmin && !isSupporters);

  useSetHeader({
    title: activeTab === "progress" ? "서약서 제출 현황" : "입사서약서 설정",
  });

  useEffect(() => {
    if (!isAuthLoading && !canAccess) {
      navigate(PATHS.HOME, { replace: true });
    }
  }, [isAuthLoading, canAccess, navigate]);

  const [year, setYear] = useState<number>(CURRENT_YEAR);
  const [semester, setSemester] = useState<number>(1);

  const settingQuery = useAdminAcademyPledgeSetting(
    year,
    semester,
    canAccess && activeTab === "settings",
  );
  const progressQuery = useAdminAcademyPledgeProgress(
    year,
    semester,
    canAccess && activeTab === "progress",
  );

  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [content, setContent] = useState("");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setSaveMessage(null);
    setSaveError(null);
  }, [year, semester]);

  useInitFromQuery(
    settingQuery.data,
    (fetched) => {
      setTitle(fetched.title || "");
      setStartDate(fetched.startDate || "");
      setEndDate(fetched.endDate || "");
      setContent(fetched.content || "");
    },
    `${year}-${semester}`,
  );

  if (isAuthLoading || !canAccess) {
    return null;
  }

  const handleSaveSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setSaveError(null);
    setSaveMessage(null);

    if (!title.trim() || !content.trim() || !startDate || !endDate) {
      setSaveError("서약서명, 제출 기간, 공식 본문을 모두 입력해 주세요.");
      return;
    }
    if (startDate > endDate) {
      setSaveError("제출 종료일은 시작일 이후여야 해요.");
      return;
    }

    setIsSaving(true);
    try {
      await saveAdminAcademyPledgeSetting({
        year,
        semester,
        title: title.trim(),
        content: content.trim(),
        startDate,
        endDate,
      });
      setSaveMessage("한국어학당 입사서약서 설정을 저장했어요.");
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const payload = error.response.data as { message?: string };
        setSaveError(payload?.message || "서약서 설정을 저장하지 못했어요.");
      } else {
        setSaveError("연결 오류로 저장하지 못했어요. 입력값은 유지됩니다.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminPage>
      <TabRow>
        <ChipButton
          active={activeTab === "settings"}
          onClick={() => setSearchParams({ tab: "settings" })}
        >
          서약서 설정
        </ChipButton>
        <ChipButton
          active={activeTab === "progress"}
          onClick={() => setSearchParams({ tab: "progress" })}
        >
          제출 현황
        </ChipButton>
      </TabRow>

      <AdminCard>
        <FilterGrid>
          <AdminField>
            <AdminLabel htmlFor="pledge-year">학년도</AdminLabel>
            <AdminSelect
              id="pledge-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {y}학년도
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField>
            <AdminLabel htmlFor="pledge-semester">학기</AdminLabel>
            <AdminSelect
              id="pledge-semester"
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value))}
            >
              {SEMESTER_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField>
            <AdminLabel>학생 구분</AdminLabel>
            <AdminInput value="한국어학당" disabled />
          </AdminField>
        </FilterGrid>
      </AdminCard>

      {activeTab === "settings" ? (
        <AdminCard as="form" onSubmit={handleSaveSetting} noValidate>
          <AdminCardHeader>
            <AdminCardTitleGroup>
              <AdminCardTitle>서약서 내용 · 기간 등록</AdminCardTitle>
              <AdminCardDescription>
                해당 학기의 입사 기간과 연결된 한국어학당 학생에게 제공되며, 이미 제출된 원문은 유지돼요.
              </AdminCardDescription>
            </AdminCardTitleGroup>
          </AdminCardHeader>

          {settingQuery.isLoading ? (
            <Skeleton variant="card" width="100%" height="220px" />
          ) : settingQuery.isError ? (
            <AdminEmptyState role="alert">
              <AdminEmptyTitle>서약서 설정을 불러오지 못했어요</AdminEmptyTitle>
              <AdminButton
                type="button"
                $tone="primary"
                onClick={() => void settingQuery.refetch()}
              >
                다시 불러오기
              </AdminButton>
            </AdminEmptyState>
          ) : (
            <>
              <AdminField>
                <AdminLabel htmlFor="pledge-title">서약서명 *</AdminLabel>
                <AdminInput
                  id="pledge-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 2026년 1학기 한국어학당 기숙사 입사서약서"
                />
              </AdminField>

              <DateGrid>
                <AdminField>
                  <AdminLabel htmlFor="pledge-start">제출 시작일 *</AdminLabel>
                  <AdminInput
                    id="pledge-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </AdminField>
                <AdminField>
                  <AdminLabel htmlFor="pledge-end">제출 종료일 *</AdminLabel>
                  <AdminInput
                    id="pledge-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </AdminField>
              </DateGrid>

              <AdminField>
                <AdminLabel htmlFor="pledge-content">서약서 공식 본문 *</AdminLabel>
                <AdminTextarea
                  id="pledge-content"
                  rows={10}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="생활원 공식 입사서약서 원문을 입력해 주세요."
                />
              </AdminField>

              {saveError && (
                <AdminNotice $tone="error">{saveError}</AdminNotice>
              )}
              {saveMessage && (
                <AdminNotice $tone="success">{saveMessage}</AdminNotice>
              )}

              <AdminActionRow>
                <AdminButton type="submit" $tone="primary" disabled={isSaving}>
                  {isSaving ? "저장 중..." : "서약서 설정 저장"}
                </AdminButton>
              </AdminActionRow>
            </>
          )}
        </AdminCard>
      ) : (
        <AdminCard>
          <AdminCardHeader>
            <AdminCardTitleGroup>
              <AdminCardTitle>학생별 제출 현황</AdminCardTitle>
              <AdminCardDescription>
                선택한 학년도와 학기의 한국어학당 학생 제출 상태를 확인해요.
              </AdminCardDescription>
            </AdminCardTitleGroup>
          </AdminCardHeader>

          {progressQuery.isLoading ? (
            <Skeleton variant="card" width="100%" height="200px" />
          ) : progressQuery.isError || !progressQuery.data ? (
            <AdminEmptyState role="alert">
              <AdminEmptyTitle>제출 현황을 불러오지 못했어요</AdminEmptyTitle>
              <AdminEmptyDescription>
                조회 실패를 미제출 또는 0건으로 표시하지 않습니다. 다시 시도해 주세요.
              </AdminEmptyDescription>
              <AdminButton
                type="button"
                $tone="primary"
                disabled={progressQuery.isFetching}
                onClick={() => void progressQuery.refetch()}
              >
                {progressQuery.isFetching ? "불러오는 중..." : "다시 불러오기"}
              </AdminButton>
            </AdminEmptyState>
          ) : (
            <>
              <SummaryRow>
                <SummaryChip>
                  전체 <strong>{progressQuery.data.summary.totalCount}건</strong>
                </SummaryChip>
                <SummaryChip>
                  제출 완료{" "}
                  <strong>{progressQuery.data.summary.submittedCount}건</strong>
                </SummaryChip>
                <SummaryChip>
                  미제출{" "}
                  <strong>
                    {progressQuery.data.summary.notSubmittedCount}건
                  </strong>
                </SummaryChip>
              </SummaryRow>

              {progressQuery.data.items.length === 0 ? (
                <AdminEmptyState>
                  <AdminEmptyTitle>조회 대상 학생이 없어요</AdminEmptyTitle>
                </AdminEmptyState>
              ) : (
                <TableScroll>
                  <ProgressTable>
                    <thead>
                      <tr>
                        <th>개인번호</th>
                        <th>이름</th>
                        <th>기숙사·호실</th>
                        <th>서약서명</th>
                        <th>제출 상태</th>
                        <th>제출 일시</th>
                      </tr>
                    </thead>
                    <tbody>
                      {progressQuery.data.items.map((row) => {
                        const isSubmitted = row.status === "SUBMITTED";
                        return (
                          <tr key={row.studentId}>
                            <td>{row.personalNumber}</td>
                            <td>{row.name}</td>
                            <td>
                              <DormCell>
                                <DormitoryBadge
                                  dormType={row.dormitoryType}
                                  variant="subtle"
                                  size="sm"
                                />
                                <span>{row.roomNumber}</span>
                              </DormCell>
                            </td>
                            <td>{row.pledgeTitle}</td>
                            <td>
                              <AdminBadge $tone={isSubmitted ? "green" : "amber"}>
                                {isSubmitted ? "제출 완료" : "미제출"}
                              </AdminBadge>
                            </td>
                            <td>
                              {isSubmitted
                                ? formatKstDateTime(row.submittedAt)
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </ProgressTable>
                </TableScroll>
              )}
            </>
          )}
        </AdminCard>
      )}
    </AdminPage>
  );
}

const TabRow = styled.div`
  display: flex;
  gap: 8px;
`;

const FilterGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const DateGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;

  @media (min-width: 768px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const SummaryRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;

const SummaryChip = styled.div`
  padding: 10px 14px;
  border-radius: 12px;
  background: #f9fafb;
  border: 1px solid #e5e8eb;
  font-size: 14px;
  color: #4e5968;

  strong {
    margin-left: 4px;
    color: #191f28;
  }
`;

const TableScroll = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const ProgressTable = styled.table`
  width: 100%;
  min-width: 640px;
  border-collapse: collapse;
  font-size: 14px;
  text-align: left;

  th,
  td {
    padding: 12px 10px;
    border-bottom: 1px solid #eef1f5;
    white-space: nowrap;
    vertical-align: middle;
  }

  th {
    color: #6b7684;
    font-weight: 600;
    background: #f9fafb;
  }
`;

const DormCell = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;
