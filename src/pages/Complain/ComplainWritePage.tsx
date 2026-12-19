import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { complaintKeys, useComplaintDetail } from "@/queries/complaints";
import { useInitFromQuery } from "@/hooks/useInitFromQuery";
import type { ComplaintDetail } from "@/types/complain";
import { useEffect, useMemo, useState } from "react";
import SquareButton from "../../components/common/SquareButton.tsx";
import SelectableChipGroup from "../../components/roommate/checklist/SelectableChipGroup.tsx";
import {
  complainDormitory,
  ComplainType,
  dormitoryBlocks,
  dormStructure,
} from "@/constants/constants";
import { createComplaint, updateComplaint } from "@/apis/complain";
import { ComplaintCreateDto } from "@/types/complain";
import FormField from "../../components/complain/FormField.tsx";
import RichTextEditor from "../../components/common/Editor/RichTextEditor.tsx";
import FacilityComplaintModal from "../../components/complain/FacilityComplaintModal";
import { Dropdown, DropdownContainer, Input } from "@/styles/common";
import LoadingSpinner from "../../components/common/LoadingSpinner.tsx";
import { useFileHandler } from "@/hooks/useFileHandler";
import FileUploader from "../../components/common/FileUploader.tsx";
import { useSetHeader } from "@/hooks/useSetHeader";
import Box from "@/components/common/Box";
import TitleContentArea from "@/components/common/TitleContentArea";
import { PATHS } from "@/constants/paths";
import { mixpanelTrack } from "@/utils/mixpanel";
import { secureStorage } from "@/utils/secureStorage";
import {
  translateComplainType,
  translateDormBlock,
  translateDormitory,
} from "@/utils/i18nMappings";
import {
  extractDormitoryFormAutoFill,
  AutoFillStatus,
  getAutoFillNoticeMessage,
} from "@/utils/complainDormitoryAdapter";
import { useAcademyDormitoryCard } from "@/queries/koreanAcademy";
import useUserStore from "@/stores/useUserStore";
import {
  extractAcademyDormitoryAutoFill,
  isKoreanAcademyUser,
} from "@/utils/koreanAcademyUtils";

// 프론트 표시용 민원 유형 (가짜 선택지 '시설(고장 등)' 포함)
const DISPLAY_COMPLAIN_TYPES = [...ComplainType, "시설(고장 등)"];

// ---  옵션 배열 생성 헬퍼 함수 ---
const generateOptions = (min: number, max: number, suffix: string) => {
  return Array.from({ length: max - min + 1 }, (_, i) => `${min + i}${suffix}`);
};

export default function ComplainWritePage() {
  const { t } = useTranslation("board");
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get("id");
  const editId = queryId ? Number(queryId) : undefined;

  const { complain: stateComplain, complainImages: stateImages } =
    location.state || {}; // 수정할 민원 데이터
  const [complain, setComplain] = useState<ComplaintDetail | null>(
    stateComplain ?? null,
  );

  const [isEditMode, setIsEditMode] = useState(Boolean(stateComplain));
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [privacyAgreed, setPrivacyAgreed] = useState(false);
  const [autoFillStatus, setAutoFillStatus] = useState<AutoFillStatus>("idle");
  const [isFacilityModalOpen, setIsFacilityModalOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  const { data: detailData, isLoading: isDetailLoading } = useComplaintDetail(
    !stateComplain && editId ? editId : undefined,
  );

  // 이미지 상태 및 핸들러 커스텀 훅
  const initialImages = useMemo(() => {
    if (stateImages && stateImages.length > 0) return stateImages;
    if (detailData?.images && detailData.images.length > 0) {
      return detailData.images.map((url, idx) => ({
        imageUrl: url,
        imageName: `complain_${idx + 1}.jpg`,
      }));
    }
    return [];
  }, [stateImages, detailData?.images]);

  const { files, addFiles, deleteFile, isFileLoading } = useFileHandler({
    initialFiles: initialImages,
    mode: "image",
  });

  useInitFromQuery(
    detailData,
    (fetched) => {
      if (!stateComplain && fetched) {
        setComplain(fetched);
      }
    },
    editId,
  );

  // 선택 값 관련 상태
  const [selectedComplainTypeIndex, setSelectedComplainTypeIndex] = useState<
    number | null
  >(null);

  // 민원 유형 선택 핸들러 (가짜 선택지 '시설(고장 등)' 클릭 시 선택을 차단하고 안내 모달 표출)
  const handleSelectComplainType = (index: number | null) => {
    if (index === ComplainType.length) {
      setIsFacilityModalOpen(true);
      return;
    }
    setSelectedComplainTypeIndex(index);
  };
  const [selectedDormitoryIndex, setSelectedDormitoryIndex] = useState<
    number | null
  >(null);
  const [selectedDormitoryBlockIndex, setSelectedDormitoryBlockIndex] =
    useState<number | null>(null);
  const [selectedFloor, setSelectedFloor] = useState("");
  const [selectedRoom, setSelectedRoom] = useState("");
  const [selectedBed, setSelectedBed] = useState("");
  const [specificLocation, setSpecificLocation] = useState("");
  const [incidentDate, setIncidentDate] = useState("");
  const [incidentTime, setIncidentTime] = useState("");


  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // --- 기숙사/동 선택 시 옵션 동적 생성 (useMemo로 레이스 컨디션 제거) ---
  const { floorOptions, roomOptions, bedOptions } = useMemo(() => {
    const dormName =
      selectedDormitoryIndex !== null
        ? complainDormitory[selectedDormitoryIndex]
        : null;
    const blockName =
      selectedDormitoryBlockIndex !== null
        ? dormitoryBlocks[selectedDormitoryBlockIndex]
        : null;

    let floors: string[] = [];
    let rooms: string[] = [];
    let beds: string[] = [];

    // @ts-ignore
    if (dormName && blockName && dormStructure[dormName]?.[blockName]) {
      // @ts-ignore
      const rules = dormStructure[dormName][blockName];
      floors = generateOptions(rules.floors.min, rules.floors.max, "층");
      rooms = generateOptions(1, rules.rooms, "호");
      beds = generateOptions(1, rules.beds, "번");
    }

    return { floorOptions: floors, roomOptions: rooms, bedOptions: beds };
  }, [selectedDormitoryIndex, selectedDormitoryBlockIndex]);

  // 옵션 목록이 갱신되었을 때, 기존 선택 값이 새 옵션에 없으면 초기화
  useEffect(() => {
    if (selectedFloor && floorOptions.length > 0 && !floorOptions.includes(selectedFloor)) {
      setSelectedFloor("");
    }
    if (selectedRoom && roomOptions.length > 0 && !roomOptions.includes(selectedRoom)) {
      setSelectedRoom("");
    }
    if (selectedBed && bedOptions.length > 0 && !bedOptions.includes(selectedBed)) {
      setSelectedBed("");
    }
  }, [floorOptions, roomOptions, bedOptions, selectedFloor, selectedRoom, selectedBed]);

  const { tokenInfo, userInfo } = useUserStore();
  const isAcademy = isKoreanAcademyUser(userInfo, tokenInfo);
  const { data: academyDormCard } = useAcademyDormitoryCard(
    Boolean(tokenInfo.accessToken) && isAcademy && !isEditMode && !editId && !stateComplain,
  );

  // --- 신규 민원 작성 시 모바일 사생증 정보 기반 기본값 자동 선택 ---
  useEffect(() => {
    if (isEditMode || editId || stateComplain) return;

    if (isAcademy) {
      if (!academyDormCard) {
        setAutoFillStatus("not_found");
        return;
      }
      const autoFill = extractAcademyDormitoryAutoFill(academyDormCard);
      const hasAppliedValues =
        autoFill.dormitoryIndex !== null ||
        Boolean(autoFill.floor) ||
        Boolean(autoFill.room);

      if (!hasAppliedValues) {
        setAutoFillStatus("not_found");
        return;
      }
      if (autoFill.dormitoryIndex !== null) {
        setSelectedDormitoryIndex(autoFill.dormitoryIndex);
      }
      if (autoFill.floor) {
        setSelectedFloor(autoFill.floor);
      }
      if (autoFill.room) {
        setSelectedRoom(autoFill.room);
      }
      setAutoFillStatus("success");
      return;
    }

    let isMounted = true;
    (async () => {
      try {
        const cached = await secureStorage.getCacheWithTtl<any>("portal_dormitory_student_info");
        const dormData = cached?.data;
        if (!dormData) {
          if (isMounted) setAutoFillStatus("not_found");
          return;
        }

        const autoFill = extractDormitoryFormAutoFill(dormData);

        const hasAppliedValues =
          autoFill.dormitoryIndex !== null ||
          autoFill.dormitoryBlockIndex !== null ||
          Boolean(autoFill.floor) ||
          Boolean(autoFill.room) ||
          Boolean(autoFill.bed);

        if (!hasAppliedValues) {
          if (isMounted) setAutoFillStatus("not_found");
          return;
        }

        if (autoFill.dormitoryIndex !== null) {
          setSelectedDormitoryIndex(autoFill.dormitoryIndex);
        }
        if (autoFill.dormitoryBlockIndex !== null) {
          setSelectedDormitoryBlockIndex(autoFill.dormitoryBlockIndex);
        }
        if (autoFill.floor) {
          setSelectedFloor(autoFill.floor);
        }
        if (autoFill.room) {
          setSelectedRoom(autoFill.room);
        }
        if (autoFill.bed) {
          setSelectedBed(autoFill.bed);
        }

        if (isMounted) {
          setAutoFillStatus("success");
        }
      } catch (err) {
        console.warn("[ComplainWritePage] 사생 정보 자동 완성 실패:", err);
        if (isMounted) setAutoFillStatus("not_found");
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isEditMode, editId, stateComplain, isAcademy, academyDormCard]);

  const autoFillNotice = useMemo(
    () =>
      getAutoFillNoticeMessage(
        autoFillStatus,
        isEditMode || Boolean(editId) || Boolean(stateComplain)
      ),
    [autoFillStatus, isEditMode, editId, stateComplain]
  );

  useEffect(() => {
    if (complain) {
      setIsEditMode(true);
      setTitle(complain.title);
      setContent(complain.content ?? "");
      // setPrivacyAgreed(complain.privacyAgreed || false); //api에 없음

      const typeIndex = ComplainType.indexOf(complain.type);
      if (typeIndex !== -1) setSelectedComplainTypeIndex(typeIndex);

      const dormIndex = complainDormitory.indexOf(complain.dormType);
      if (dormIndex !== -1) setSelectedDormitoryIndex(dormIndex);

      const blockIndex = dormitoryBlocks.indexOf(complain.building);
      if (blockIndex !== -1) setSelectedDormitoryBlockIndex(blockIndex);

      // (수정 모드 진입 시)
      // 이 useEffect가 위의 동적 옵션 생성 useEffect보다 먼저 실행되거나 동시에 실행되더라도,
      // state 설정 후 re-render가 발생하면 동적 옵션 생성 useEffect가 올바른 옵션을 설정하고
      // 아래 값들은 유효성 검사를 통과하여 유지됩니다.
      setSelectedFloor(complain.floor || "");
      setSelectedRoom(complain.roomNumber || "");
      setSelectedBed(complain.bedNumber || "");
      setSpecificLocation(complain.specificLocation || "");
      setIncidentDate(complain.incidentDate || "");
      setIncidentTime(complain.incidentTime || "");
    }
  }, [complain]);

  useEffect(() => {
    if (isEditMode) {
      setPrivacyAgreed(true);
    }
  }, [isEditMode]);

  const handleSubmit = async () => {
    // 필수 값 검사 로직 업데이트
    if (
      selectedComplainTypeIndex === null ||
      selectedDormitoryIndex === null ||
      selectedDormitoryBlockIndex === null
    ) {
      alert(t("complain.write.missingGroup1"));
      return;
    }

    if (!selectedFloor || !selectedRoom || !selectedBed) {
      alert(t("complain.write.missingGroup2"));
      return;
    }

    if (!specificLocation.trim()) {
      alert(t("complain.write.missingDetailLoc"));
      return;
    }

    if (!incidentDate) {
      alert(t("complain.write.missingDate"));
      return;
    }

    if (!incidentTime) {
      alert(t("complain.write.missingTime"));
      return;
    }

    if (!title.trim()) {
      alert(t("complain.write.missingTitle"));
      return;
    }

    if (!content.trim()) {
      alert(t("complain.write.missingContent"));
      return;
    }

    if (!privacyAgreed) {
      alert(t("complain.write.missingPrivacy"));
      return;
    }

    try {
      setIsLoading(true);

      const dto: ComplaintCreateDto = {
        id: complain?.id || 0,
        title,
        content,
        type: ComplainType[selectedComplainTypeIndex],
        dormType: complainDormitory[selectedDormitoryIndex],
        building: dormitoryBlocks[selectedDormitoryBlockIndex],
        floor: selectedFloor,
        roomNumber: selectedRoom,
        bedNumber: selectedBed,
        status: complain?.status || "접수 대기",
        specificLocation,
        incidentDate,
        incidentTime,
        createdDate: complain?.createdDate || new Date().toISOString(),
        privacyAgreed,
      };

      console.log("전송할 DTO:", dto);

      let res;
      if (isEditMode && complain?.id) {
        res = await updateComplaint(complain.id, dto, files);
        await queryClient.invalidateQueries({ queryKey: complaintKeys.all });
        alert(t("complainWriteExtra.updateSuccess"));
        navigate(-1);
      } else {
        res = await createComplaint(dto, files);
        await queryClient.invalidateQueries({ queryKey: complaintKeys.all });
        mixpanelTrack.complainSubmitted(dto.type, files.length > 0);
        alert(t("complainWriteExtra.createSuccess"));
        navigate(PATHS.COMPLAIN.ROOT, { replace: true });
      }

      console.log("API 응답:", res.data);
    } catch (err: any) {
      console.error("API 요청 실패:", err);
      const errorMessage =
        err.response?.data?.message || t("complainWriteExtra.submitError");
      alert(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  useSetHeader({ title: isEditMode ? t("complainWriteExtra.headerEdit") : t("complainWriteExtra.headerCreate") });

  return (
    <Wrapper data-mp-mask="true">
      {(isLoading || isDetailLoading) && (
        <LoadingSpinner
          overlay
          message={
            isDetailLoading
              ? t("complainWriteExtra.loadingFetch")
              : isEditMode
              ? t("complainWriteExtra.loadingEdit")
              : t("complainWriteExtra.loadingCreate")
          }
        />
      )}

      <Content>
        <FormField label={t("complainWriteExtra.labelType")} required>
          <SelectableChipGroup
            Groups={DISPLAY_COMPLAIN_TYPES.map((type) =>
              type === "시설(고장 등)"
                ? t("complainWriteExtra.typeFacility")
                : translateComplainType(type),
            )}
            selectedIndex={selectedComplainTypeIndex}
            onSelect={handleSelectComplainType}
          />
        </FormField>

        <TitleContentArea title={t("complainWriteExtra.sectionUserInfo")} description={autoFillNotice}>
          <Box>
            <Content>
              <FormField label={t("complainWriteExtra.labelDorm")} required>
                <SelectableChipGroup
                  Groups={complainDormitory.map((dorm) =>
                    translateDormitory(dorm),
                  )}
                  selectedIndex={selectedDormitoryIndex}
                  onSelect={setSelectedDormitoryIndex}
                />
              </FormField>

              <FormField label={t("complainWriteExtra.labelBlock")} required>
                <SelectableChipGroup
                  Groups={dormitoryBlocks.map((block) =>
                    translateDormBlock(block),
                  )}
                  selectedIndex={selectedDormitoryBlockIndex}
                  onSelect={setSelectedDormitoryBlockIndex}
                />
              </FormField>

              {/* ---  동적 옵션(floorOptions) 사용 --- */}
              <FormField label={t("complainWriteExtra.labelRoomInfo")} required>
                <DropdownContainer>
                  <Dropdown
                    value={selectedFloor}
                    onChange={(e) => setSelectedFloor(e.target.value)}
                    hasValue={!!selectedFloor}
                    disabled={floorOptions.length === 0} // 옵션 없으면 비활성화
                  >
                    <option value="" disabled>
                      {t("complainWriteExtra.placeholderFloor")}
                    </option>
                    {floorOptions.map((floor) => (
                      <option key={floor} value={floor}>
                        {t("complainWriteExtra.floorOption", {
                          value: floor.replace(/층$/, ""),
                        })}
                      </option>
                    ))}
                  </Dropdown>

                  {/* ---  동적 옵션(roomOptions) 사용 --- */}
                  <Dropdown
                    value={selectedRoom}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    hasValue={!!selectedRoom}
                    disabled={roomOptions.length === 0} // 옵션 없으면 비활성화
                  >
                    <option value="" disabled>
                      {t("complainWriteExtra.placeholderRoom")}
                    </option>
                    {roomOptions.map((room) => (
                      <option key={room} value={room}>
                        {t("complainWriteExtra.roomOption", {
                          value: room.replace(/호$/, ""),
                        })}
                      </option>
                    ))}
                  </Dropdown>

                  {/* ---  동적 옵션(bedOptions) 사용 --- */}
                  <Dropdown
                    value={selectedBed}
                    onChange={(e) => setSelectedBed(e.target.value)}
                    hasValue={!!selectedBed}
                    disabled={bedOptions.length === 0} // 옵션 없으면 비활성화
                  >
                    <option value="" disabled>
                      {t("complainWriteExtra.placeholderBed")}
                    </option>
                    {bedOptions.map((bed) => (
                      <option key={bed} value={bed}>
                        {t("complainWriteExtra.bedOption", {
                          value: bed.replace(/번$/, ""),
                        })}
                      </option>
                    ))}
                  </Dropdown>
                </DropdownContainer>
              </FormField>
            </Content>
          </Box>
        </TitleContentArea>

        <TitleContentArea title={t("complainWriteExtra.sectionDetail")}>
          <Box>
            <Content>
              <FormField label={t("complainWriteExtra.labelLocation")} required>
                <Input
                  placeholder={t("complainWriteExtra.placeholderLocation")}
                  value={specificLocation}
                  onChange={(e) => setSpecificLocation(e.target.value)}
                />
              </FormField>

              <FormField label={t("complainWriteExtra.labelDate")} required>
                <Input
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                />
              </FormField>

              <FormField label={t("complainWriteExtra.labelTime")} required>
                <Input
                  type="time"
                  value={incidentTime}
                  onChange={(e) => setIncidentTime(e.target.value)}
                />
              </FormField>
            </Content>
          </Box>
        </TitleContentArea>

        <FormField label={t("complainWriteExtra.labelTitle")} required>
          <Input
            placeholder={t("complainWriteExtra.placeholderTitle")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </FormField>

        <FormField label={t("complainWriteExtra.labelContent")} required>
          <RichTextEditor
            content={content}
            onChange={(html) => setContent(html)}
            placeholder={t("complainWriteExtra.placeholderContent")}
            minHeight="220px"
          />
        </FormField>

        <FormField
          label={t("complainWriteExtra.labelImage")}
          description={t("complainWriteExtra.descImage")}
        >
          <FileUploader
            images={files}
            onAddImages={addFiles}
            onDeleteImage={deleteFile}
            isLoading={isFileLoading}
          />
        </FormField>

        <PrivacyAgreementContainer>
          <CheckboxLabel>
            <input
              type="checkbox"
              checked={privacyAgreed}
              onChange={(e) => setPrivacyAgreed(e.target.checked)}
            />
            <span>{t("complainWriteExtra.privacyAgree")}</span>
          </CheckboxLabel>
        </PrivacyAgreementContainer>
      </Content>

      <ButtonWrapper>
        <SquareButton
          text={isEditMode ? t("complainWriteExtra.submitEdit") : t("complainWriteExtra.submitCreate")}
          onClick={handleSubmit}
        />
      </ButtonWrapper>

      <FacilityComplaintModal
        show={isFacilityModalOpen}
        onClose={() => setIsFacilityModalOpen(false)}
      />
    </Wrapper>
  );
}

// --- Styled Components ---

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  padding: 16px 16px calc(120px + var(--safe-area-bottom, 0px));
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
`;


const ButtonWrapper = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  max-width: 768px; /* App 레이아웃과 동일한 너비 적용 */
  margin: 0 auto;
  padding: 16px 20px calc(24px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  background: white;
  border-top: 1px solid #f0f0f0;
`;

const PrivacyAgreementContainer = styled.div`
  padding: 10px 0;
  border-top: 1px solid #f0f0f0;
  margin-top: 8px;
`;

const CheckboxLabel = styled.label`
  display: flex;
  align-items: center;
  cursor: pointer;
  font-size: 14px;
  color: #555;

  input[type="checkbox"] {
    margin-right: 8px;
  }
`;
