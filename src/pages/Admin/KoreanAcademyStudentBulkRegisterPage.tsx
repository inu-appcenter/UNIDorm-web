import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import styled from "styled-components";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import {
  downloadAdminAcademyBulkTemplate,
  uploadAdminAcademyStudentsExcel,
} from "@/apis/koreanAcademy";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import { useUserRole } from "@/hooks/useUserRole";
import useUserStore from "@/stores/useUserStore";
import type { AdminAcademyBulkRegisterResponse } from "@/types/koreanAcademy";
import {
  AdminActionRow,
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminCardDescription,
  AdminCardHeader,
  AdminCardTitle,
  AdminCardTitleGroup,
  AdminNotice,
  AdminPage,
} from "@/pages/Admin/adminPageStyles";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"];

const TEMPLATE_COLUMNS = [
  { col: "A", name: "개인번호*", required: true, example: "00202614", note: "텍스트 서식(@) 권장, 앞자리 0 유지" },
  { col: "B", name: "이름*", required: true, example: "김유니", note: "학생 실명" },
  { col: "C", name: "기숙사*", required: true, example: "1기숙사", note: "1기숙사 / 2기숙사 / 3기숙사" },
  { col: "D", name: "호실*", required: true, example: "301호", note: "배정 호실" },
  { col: "E", name: "입사 시작일*", required: true, example: "2026-03-01", note: "YYYY-MM-DD" },
  { col: "F", name: "입사 종료일*", required: true, example: "2026-06-20", note: "YYYY-MM-DD (시작일 이후)" },
  { col: "G", name: "부서", required: false, example: "한국어학당", note: "선택 입력" },
  { col: "H", name: "성별", required: false, example: "여", note: "선택 입력" },
  { col: "I", name: "국적", required: false, example: "일본", note: "선택 입력" },
  { col: "J", name: "전화번호", required: false, example: "010-1111-2222", note: "선택 입력" },
] as const;

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function KoreanAcademyStudentBulkRegisterPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { tokenInfo, isLoading: isAuthLoading } = useUserStore();
  const { isAdmin, isSupporters } = useUserRole();
  const canAccess = Boolean(tokenInfo.accessToken && isAdmin && !isSupporters);

  useSetHeader({ title: "엑셀 파일로 학생 일괄 등록" });

  useEffect(() => {
    if (!isAuthLoading && !canAccess) {
      navigate(PATHS.HOME, { replace: true });
    }
  }, [isAuthLoading, canAccess, navigate]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<AdminAcademyBulkRegisterResponse | null>(
    null,
  );

  if (isAuthLoading || !canAccess) {
    return null;
  }

  const handleDownloadTemplate = async () => {
    if (isDownloadingTemplate) return;
    setIsDownloadingTemplate(true);
    try {
      const response = await downloadAdminAcademyBulkTemplate();
      triggerBlobDownload(
        response.data,
        "korean-academy-student-template.xlsx",
      );
    } catch {
      // 서버 템플릿 API 연동 전에는 표준 헤더가 담긴 UTF-8 BOM CSV 양식을 즉시 제공
      const headers = TEMPLATE_COLUMNS.map((c) => c.name).join(",");
      const sampleRow = TEMPLATE_COLUMNS.map((c) => `"${c.example}"`).join(",");
      const csvContent = `\uFEFF${headers}\n${sampleRow}\n`;
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      triggerBlobDownload(blob, "korean-academy-student-template.csv");
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext),
    );
    if (!hasValidExt) {
      setFileError(".xlsx, .xls, .csv 파일만 업로드할 수 있어요.");
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError("파일 크기는 5MB 이하여야 해요.");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    if (!selectedFile) {
      setFileError("업로드할 엑셀 파일을 먼저 선택해 주세요.");
      return;
    }

    setIsUploading(true);
    setFileError(null);
    try {
      const response = await uploadAdminAcademyStudentsExcel(selectedFile);
      setResult(response.data);
    } catch (error) {
      if (isAxiosError(error) && error.response) {
        const payload = error.response.data as { message?: string };
        setFileError(
          payload?.message || "엑셀 일괄 등록을 처리하지 못했어요.",
        );
      } else {
        setFileError("연결이 고르지 않아요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadCreatedPasswords = () => {
    if (!result || result.created.length === 0) return;
    const header = "행 번호,개인번호(아이디),이름,기숙사,호실,초기 비밀번호";
    const rows = result.created.map((item) =>
      [
        item.rowNumber,
        `"${item.student.personalNumber}"`,
        `"${item.student.name}"`,
        `"${item.student.dormitoryType}"`,
        `"${item.student.roomNumber}"`,
        `"${item.temporaryPassword}"`,
      ].join(","),
    );
    const csv = `\uFEFF${header}\n${rows.join("\n")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerBlobDownload(blob, "korean-academy-created-accounts.csv");
  };

  if (result) {
    return (
      <AdminPage>
        <AdminCard>
          <ResultHeader>
            <CheckCircle2 size={32} color="#3182f6" aria-hidden="true" />
            <div>
              <AdminCardTitle>엑셀 일괄 등록이 끝났어요</AdminCardTitle>
              <AdminCardDescription>
                생성된 계정의 초기 비밀번호는 지금 화면에서 확인하거나 CSV로 저장해 서면 안내해 주세요.
              </AdminCardDescription>
            </div>
          </ResultHeader>

          <SummaryRow>
            <SummaryChip>
              전체 <strong>{result.totalCount}건</strong>
            </SummaryChip>
            <SummaryChip>
              등록 성공 <strong>{result.successCount}건</strong>
            </SummaryChip>
            <SummaryChip>
              실패 <strong>{result.failureCount}건</strong>
            </SummaryChip>
          </SummaryRow>

          {result.created.length > 0 && (
            <SectionBlock>
              <SectionTop>
                <SectionTitle>등록 완료 계정 ({result.created.length}명)</SectionTitle>
                <AdminButton
                  type="button"
                  $tone="secondary"
                  onClick={handleDownloadCreatedPasswords}
                >
                  <Download size={15} aria-hidden="true" />
                  초기 비밀번호 CSV 저장
                </AdminButton>
              </SectionTop>

              <TableScroll>
                <ResultTable>
                  <thead>
                    <tr>
                      <th>행</th>
                      <th>개인번호 (아이디)</th>
                      <th>이름</th>
                      <th>기숙사·호실</th>
                      <th>초기 비밀번호</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.created.map((item) => (
                      <tr key={`${item.rowNumber}-${item.student.personalNumber}`}>
                        <td>{item.rowNumber}</td>
                        <td>{item.student.personalNumber}</td>
                        <td>{item.student.name}</td>
                        <td>
                          <DormCell>
                            <DormitoryBadge
                              dormType={item.student.dormitoryType}
                              variant="subtle"
                              size="sm"
                            />
                            <span>{item.student.roomNumber}</span>
                          </DormCell>
                        </td>
                        <td>
                          <MonoPassword>{item.temporaryPassword}</MonoPassword>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ResultTable>
              </TableScroll>
            </SectionBlock>
          )}

          {result.failed.length > 0 && (
            <SectionBlock>
              <SectionTitle>등록 실패 내역 ({result.failed.length}건)</SectionTitle>
              <TableScroll>
                <ResultTable>
                  <thead>
                    <tr>
                      <th>행</th>
                      <th>개인번호</th>
                      <th>이름</th>
                      <th>사유</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.failed.map((item, idx) => (
                      <tr key={`${item.rowNumber}-${idx}`}>
                        <td>{item.rowNumber}</td>
                        <td>{item.personalNumber || "—"}</td>
                        <td>{item.name || "—"}</td>
                        <td>
                          <AdminBadge $tone="red">{item.message}</AdminBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ResultTable>
              </TableScroll>
            </SectionBlock>
          )}

          <AdminActionRow>
            <AdminButton
              type="button"
              $tone="secondary"
              onClick={() => {
                setResult(null);
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            >
              추가 파일 업로드
            </AdminButton>
            <AdminButton
              type="button"
              $tone="primary"
              onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
            >
              학생 목록으로 이동
            </AdminButton>
          </AdminActionRow>
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminCard>
        <AdminCardHeader>
          <AdminCardTitleGroup>
            <AdminCardTitle>엑셀 표준 양식 안내</AdminCardTitle>
            <AdminCardDescription>
              1행 헤더를 유지하고 2행부터 학생 정보를 입력해 주세요. 앞자리 0이 지워지지 않도록 개인번호 열은 텍스트 서식을 권장해요.
            </AdminCardDescription>
          </AdminCardTitleGroup>

          <AdminButton
            type="button"
            $tone="secondary"
            disabled={isDownloadingTemplate}
            onClick={() => void handleDownloadTemplate()}
          >
            <Download size={16} aria-hidden="true" />
            {isDownloadingTemplate ? "다운로드 중..." : "양식 다운로드"}
          </AdminButton>
        </AdminCardHeader>

        <TableScroll>
          <TemplateTable>
            <thead>
              <tr>
                <th>열</th>
                <th>헤더명</th>
                <th>구분</th>
                <th>입력 예시</th>
                <th>설명</th>
              </tr>
            </thead>
            <tbody>
              {TEMPLATE_COLUMNS.map((col) => (
                <tr key={col.col}>
                  <td>{col.col}</td>
                  <td>
                    <strong>{col.name}</strong>
                  </td>
                  <td>
                    <AdminBadge $tone={col.required ? "blue" : "slate"}>
                      {col.required ? "필수" : "선택"}
                    </AdminBadge>
                  </td>
                  <td>{col.example}</td>
                  <td>{col.note}</td>
                </tr>
              ))}
            </tbody>
          </TemplateTable>
        </TableScroll>
      </AdminCard>

      <AdminCard as="form" onSubmit={handleUpload} noValidate>
        <AdminCardHeader>
          <AdminCardTitleGroup>
            <AdminCardTitle>엑셀 파일 업로드</AdminCardTitle>
            <AdminCardDescription>
              .xlsx, .xls, .csv 형식을 지원하며 한 번에 최대 500명(5MB 이하)까지 등록할 수 있어요.
            </AdminCardDescription>
          </AdminCardTitleGroup>
        </AdminCardHeader>

        <UploadArea>
          <HiddenFileInput
            ref={fileInputRef}
            id="academy-excel-input"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            disabled={isUploading}
          />
          <FileSelectButton htmlFor="academy-excel-input">
            <FileSpreadsheet size={20} color="#3182f6" aria-hidden="true" />
            <span>
              {selectedFile
                ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))}KB)`
                : "여기를 눌러 엑셀 파일을 선택해 주세요"}
            </span>
          </FileSelectButton>
        </UploadArea>

        {fileError && <AdminNotice $tone="error">{fileError}</AdminNotice>}

        <AdminActionRow>
          <AdminButton
            type="button"
            $tone="secondary"
            disabled={isUploading}
            onClick={() => navigate(PATHS.ADMIN.KOREAN_ACADEMY)}
          >
            취소
          </AdminButton>
          <AdminButton
            type="submit"
            $tone="primary"
            disabled={!selectedFile || isUploading}
          >
            <Upload size={16} aria-hidden="true" />
            {isUploading ? "등록 중..." : "일괄 등록하기"}
          </AdminButton>
        </AdminActionRow>
      </AdminCard>
    </AdminPage>
  );
}

const TableScroll = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const TemplateTable = styled.table`
  width: 100%;
  min-width: 600px;
  border-collapse: collapse;
  font-size: 13px;
  text-align: left;

  th,
  td {
    padding: 10px;
    border-bottom: 1px solid #eef1f5;
    white-space: nowrap;
  }

  th {
    background: #f9fafb;
    color: #6b7684;
    font-weight: 600;
  }
`;

const UploadArea = styled.div`
  width: 100%;
`;

const HiddenFileInput = styled.input`
  display: none;
`;

const FileSelectButton = styled.label`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 84px;
  padding: 16px;
  box-sizing: border-box;
  border-radius: 16px;
  border: 1.5px dashed #c8d2de;
  background: #f9fafb;
  color: #333d4b;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;

  &:hover {
    background: #f1f6ff;
    border-color: #3182f6;
  }
`;

const ResultHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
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

const SectionBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const SectionTop = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const SectionTitle = styled.h3`
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #191f28;
`;

const ResultTable = styled(TemplateTable)`
  font-size: 14px;
`;

const DormCell = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const MonoPassword = styled.span`
  font-family: monospace;
  font-size: 14px;
  font-weight: 700;
  color: #0958d9;
`;
