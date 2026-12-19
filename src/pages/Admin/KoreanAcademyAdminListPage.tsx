import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import { ChevronDown, FileSpreadsheet, Plus, Search, UserPlus } from "lucide-react";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import Skeleton from "@/components/common/Skeleton";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "@/hooks/useUserRole";
import { useAdminAcademyStudents } from "@/queries/koreanAcademy";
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
  AdminInput,
  AdminPage,
} from "@/pages/Admin/adminPageStyles";
import { evaluateAcademyCardValidity } from "@/utils/koreanAcademyUtils";

export default function KoreanAcademyAdminListPage() {
  const navigate = useNavigate();
  const { tokenInfo, isLoading: isAuthLoading } = useUserStore();
  const { isAdmin, isSupporters } = useUserRole();
  const canAccess = Boolean(tokenInfo.accessToken && isAdmin && !isSupporters);

  const [keyword, setKeyword] = useState("");
  const [submittedKeyword, setSubmittedKeyword] = useState("");
  const [isRegisterMenuOpen, setIsRegisterMenuOpen] = useState(false);
  const registerMenuRef = useRef<HTMLDivElement>(null);

  useSetHeader({ title: "한국어학당 학생 관리" });

  useEffect(() => {
    if (!isRegisterMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        registerMenuRef.current &&
        !registerMenuRef.current.contains(event.target as Node)
      ) {
        setIsRegisterMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsRegisterMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isRegisterMenuOpen]);

  useEffect(() => {
    if (!isAuthLoading && !canAccess) {
      navigate(PATHS.HOME, { replace: true });
    }
  }, [isAuthLoading, canAccess, navigate]);

  const { data, isLoading, isError, isFetching, refetch } =
    useAdminAcademyStudents(
      { keyword: submittedKeyword || undefined, page: 0, size: 50 },
      canAccess,
    );

  if (isAuthLoading || !canAccess) {
    return null;
  }

  const items = data?.items ?? [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedKeyword(keyword.trim());
  };

  return (
    <AdminPage>
      <ToolbarRow>
        <AdminActionRow>
          <AdminButton
            type="button"
            $tone="secondary"
            onClick={() =>
              navigate(`${PATHS.ADMIN.KOREAN_ACADEMY_PLEDGES}?tab=settings`)
            }
          >
            서약서 설정
          </AdminButton>
          <AdminButton
            type="button"
            $tone="secondary"
            onClick={() =>
              navigate(`${PATHS.ADMIN.KOREAN_ACADEMY_PLEDGES}?tab=progress`)
            }
          >
            제출 현황
          </AdminButton>
        </AdminActionRow>

        <RegisterMenuWrapper ref={registerMenuRef}>
          <AdminButton
            type="button"
            $tone="primary"
            aria-haspopup="menu"
            aria-expanded={isRegisterMenuOpen}
            onClick={() => setIsRegisterMenuOpen((prev) => !prev)}
          >
            <Plus size={16} aria-hidden="true" />
            학생 등록
            <ChevronDown size={15} aria-hidden="true" />
          </AdminButton>

          {isRegisterMenuOpen && (
            <RegisterDropdown role="menu" aria-label="학생 등록 방식 선택">
              <DropdownItem
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsRegisterMenuOpen(false);
                  navigate(PATHS.ADMIN.KOREAN_ACADEMY_REGISTER);
                }}
              >
                <UserPlus size={16} aria-hidden="true" />
                <span>1명만 등록</span>
              </DropdownItem>
              <DropdownItem
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsRegisterMenuOpen(false);
                  navigate(PATHS.ADMIN.KOREAN_ACADEMY_BULK_REGISTER);
                }}
              >
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>엑셀 파일로 등록</span>
              </DropdownItem>
            </RegisterDropdown>
          )}
        </RegisterMenuWrapper>
      </ToolbarRow>

      <AdminCard>
        <AdminCardHeader>
          <AdminCardTitleGroup>
            <AdminCardTitle>등록 학생 목록</AdminCardTitle>
            <AdminCardDescription>
              국제지원과에서 부여한 개인번호와 이름, 입사 상태를 확인하고 관리해요.
            </AdminCardDescription>
          </AdminCardTitleGroup>
        </AdminCardHeader>

        <SearchForm onSubmit={handleSearchSubmit}>
          <SearchInputWrap>
            <Search size={16} color="#8b95a1" aria-hidden="true" />
            <SearchInputField
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="이름 또는 개인번호로 검색"
              aria-label="이름 또는 개인번호 검색"
            />
          </SearchInputWrap>
          <AdminButton type="submit" $tone="secondary">
            검색
          </AdminButton>
        </SearchForm>

        {isLoading ? (
          <SkeletonStack aria-busy="true">
            <Skeleton variant="card" width="100%" height="52px" />
            <Skeleton variant="card" width="100%" height="52px" />
            <Skeleton variant="card" width="100%" height="52px" />
          </SkeletonStack>
        ) : isError || !data ? (
          <AdminEmptyState role="alert">
            <AdminEmptyTitle>학생 목록을 불러오지 못했어요</AdminEmptyTitle>
            <AdminEmptyDescription>
              잠시 후 다시 시도해 주세요.
            </AdminEmptyDescription>
            <AdminButton
              type="button"
              $tone="primary"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {isFetching ? "불러오는 중..." : "다시 불러오기"}
            </AdminButton>
          </AdminEmptyState>
        ) : items.length === 0 ? (
          <AdminEmptyState>
            <AdminEmptyTitle>
              {submittedKeyword
                ? "검색 조건에 맞는 학생이 없어요"
                : "등록된 한국어학당 학생이 없어요"}
            </AdminEmptyTitle>
            <AdminEmptyDescription>
              {submittedKeyword
                ? "검색어를 바꾸거나 초기화해 보세요."
                : "오른쪽 상단 학생 등록 버튼으로 첫 학생을 추가해 보세요."}
            </AdminEmptyDescription>
            {submittedKeyword && (
              <AdminButton
                type="button"
                $tone="secondary"
                onClick={() => {
                  setKeyword("");
                  setSubmittedKeyword("");
                }}
              >
                검색 초기화
              </AdminButton>
            )}
          </AdminEmptyState>
        ) : (
          <TableScroll>
            <StudentTable>
              <thead>
                <tr>
                  <th>개인번호</th>
                  <th>이름</th>
                  <th>기숙사·호실</th>
                  <th>입사 기간</th>
                  <th>상태</th>
                  <th>상세</th>
                </tr>
              </thead>
              <tbody>
                {items.map((student) => {
                  const validity = evaluateAcademyCardValidity(student);
                  const statusTone =
                    validity.status === "ACTIVE"
                      ? "green"
                      : validity.status === "WITHDRAWN"
                        ? "red"
                        : "amber";
                  const statusLabel =
                    validity.status === "ACTIVE"
                      ? "입사 중"
                      : validity.status === "WITHDRAWN"
                        ? "퇴사"
                        : "기간 종료";

                  return (
                    <tr key={student.studentId}>
                      <td>{student.personalNumber}</td>
                      <td>{student.name}</td>
                      <td>
                        <DormCell>
                          <DormitoryBadge
                            dormType={student.dormitoryType}
                            variant="subtle"
                            size="sm"
                          />
                          <span>{student.roomNumber}</span>
                        </DormCell>
                      </td>
                      <td>
                        {student.checkInDate} ~ {student.checkOutDate}
                      </td>
                      <td>
                        <AdminBadge $tone={statusTone}>
                          {statusLabel}
                        </AdminBadge>
                      </td>
                      <td>
                        <AdminButton
                          type="button"
                          $tone="ghost"
                          onClick={() =>
                            navigate(
                              PATHS.ADMIN.KOREAN_ACADEMY_STUDENT(
                                student.studentId,
                              ),
                            )
                          }
                        >
                          상세
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </StudentTable>
          </TableScroll>
        )}
      </AdminCard>
    </AdminPage>
  );
}

const ToolbarRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const SearchForm = styled.form`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const SearchInputWrap = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid #e5e8eb;
  background: #ffffff;
`;

const SearchInputField = styled(AdminInput)`
  border: none;
  padding: 10px 0;
  &:focus {
    box-shadow: none;
  }
`;

const SkeletonStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const TableScroll = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const StudentTable = styled.table`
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

const RegisterMenuWrapper = styled.div`
  position: relative;
  display: inline-flex;
`;

const RegisterDropdown = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  min-width: 184px;
  padding: 6px;
  border-radius: 14px;
  background: #ffffff;
  border: 1px solid #e5e8eb;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: 30;
`;

const DropdownItem = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #191f28;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #f2f4f6;
  }

  &:active {
    background: #e8f3ff;
    color: #0958d9;
  }
`;
