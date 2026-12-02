// 📄 components/complain/ComplainFilter.tsx

import styled from "styled-components";
import { useTranslation } from "react-i18next";
import FormField from "./FormField.tsx";
import SelectableChipGroup from "../roommate/checklist/SelectableChipGroup.tsx";
import {
  complainDormitory,
  complainStatus,
  ComplainType,
  dormitoryBlocks,
  dormStructure,
  formatBuildingForServer,
  formatBuildingFromServer,
} from "@/constants/constants";
import { Dropdown, DropdownContainer, Input } from "@/styles/common";
import { ComplaintSearchDto } from "@/types/complain";
import { useEffect, useState } from "react";
import { X } from "lucide-react";

const generateOptions = (min: number, max: number, suffix: string) => {
  return Array.from({ length: max - min + 1 }, (_, i) => `${min + i}${suffix}`);
};

interface ComplainFilterProps {
  /** 현재 적용된 상세 필터 조건 (초기값으로 사용) */
  initialFilters: ComplaintSearchDto | null;
  /** 필터 적용 핸들러 */
  onApply: (filters: ComplaintSearchDto | null) => void;
  /** 필터 초기화 핸들러 */
  onReset: () => void;
  /** 닫기 핸들러 (선택) */
  onClose?: () => void;
}

type DormName = keyof typeof dormStructure;

const ComplainFilter = ({
  initialFilters,
  onApply,
  onReset,
  onClose,
}: ComplainFilterProps) => {
  const { t } = useTranslation("board");
  // initialFilters로부터 인덱스 및 필드 값 복원
  const getInitialDormIndex = () => {
    if (!initialFilters?.dormType) return null;
    const idx = (complainDormitory as readonly string[]).indexOf(
      initialFilters.dormType,
    );
    return idx >= 0 ? idx : null;
  };

  const getInitialTypeIndex = () => {
    if (!initialFilters?.type) return null;
    const idx = (ComplainType as readonly string[]).indexOf(
      initialFilters.type,
    );
    return idx >= 0 ? idx : null;
  };

  const getInitialStatusIndex = () => {
    if (!initialFilters?.status) return null;
    const idx = (complainStatus as readonly string[]).indexOf(
      initialFilters.status,
    );
    return idx >= 0 ? idx : null;
  };

  const getInitialBlockIndex = () => {
    if (!initialFilters?.building) return null;
    const formatted = formatBuildingFromServer(initialFilters.building);
    const idx = (dormitoryBlocks as readonly string[]).indexOf(formatted);
    return idx >= 0 ? idx : null;
  };

  // 내부 폼 상태 (Draft State: 적용 전까지 부모 상태를 오염시키지 않음)
  const [dormitoryIndex, setDormitoryIndex] = useState<number | null>(
    getInitialDormIndex,
  );
  const [typeIndex, setTypeIndex] = useState<number | null>(getInitialTypeIndex);
  const [statusIndex, setStatusIndex] = useState<number | null>(
    getInitialStatusIndex,
  );
  const [blockIndex, setBlockIndex] = useState<number | null>(
    getInitialBlockIndex,
  );
  const [manager, setManager] = useState(initialFilters?.officer || "");
  const [floor, setFloor] = useState(initialFilters?.floor || "");
  const [room, setRoom] = useState(initialFilters?.roomNumber || "");
  const [bed, setBed] = useState(initialFilters?.bedNumber || "");
  const [startDate, setStartDate] = useState(initialFilters?.startDate || "");
  const [endDate, setEndDate] = useState(initialFilters?.endDate || "");

  // 동적 옵션 목록
  const [floorOptions, setFloorOptions] = useState<string[]>([]);
  const [roomOptions, setRoomOptions] = useState<string[]>([]);
  const [bedOptions, setBedOptions] = useState<string[]>([]);

  // 기숙사/동 선택 시 층/호수/침대 옵션 동적 생성
  useEffect(() => {
    const dormName =
      dormitoryIndex !== null ? complainDormitory[dormitoryIndex] : null;
    const blockName =
      blockIndex !== null ? dormitoryBlocks[blockIndex] : null;

    let floors: string[] = [];
    let rooms: string[] = [];
    let beds: string[] = [];

    if (dormName && blockName && dormName in dormStructure) {
      const dorm = dormStructure[dormName as DormName];
      const rules =
        blockName in dorm
          ? (dorm as Record<string, { floors: { min: number; max: number }; rooms: number; beds: number }>)[
              blockName
            ]
          : null;

      if (rules) {
        floors = generateOptions(rules.floors.min, rules.floors.max, "층");
        rooms = generateOptions(1, rules.rooms, "호");
        beds = generateOptions(1, rules.beds, "번");
      }
    }

    setFloorOptions(floors);
    setRoomOptions(rooms);
    setBedOptions(beds);

    if (floor && !floors.includes(floor)) {
      setFloor("");
    }
    if (room && !rooms.includes(room)) {
      setRoom("");
    }
    if (bed && !beds.includes(bed)) {
      setBed("");
    }
  }, [dormitoryIndex, blockIndex, floor, room, bed]);

  // 필터 적용
  const handleApply = () => {
    const selectedBlock =
      blockIndex !== null ? dormitoryBlocks[blockIndex] : null;
    const serverBuilding = formatBuildingForServer(selectedBlock);

    const filters: ComplaintSearchDto = {
      ...(dormitoryIndex !== null && {
        dormType: complainDormitory[dormitoryIndex],
      }),
      ...(manager.trim() && { officer: manager.trim() }),
      ...(typeIndex !== null && { type: ComplainType[typeIndex] }),
      ...(statusIndex !== null && { status: complainStatus[statusIndex] }),
      ...(serverBuilding && { building: serverBuilding }),
      ...(floor && { floor }),
      ...(room && { roomNumber: room }),
      ...(bed && { bedNumber: bed }),
      ...(startDate && { startDate }),
      ...(endDate && { endDate }),
    };

    const hasAnyFilter = Object.keys(filters).length > 0;
    onApply(hasAnyFilter ? filters : null);
  };

  // 필터 초기화
  const handleReset = () => {
    setDormitoryIndex(null);
    setTypeIndex(null);
    setStatusIndex(null);
    setBlockIndex(null);
    setManager("");
    setFloor("");
    setRoom("");
    setBed("");
    setStartDate("");
    setEndDate("");
    onReset();
  };

  return (
    <Wrapper>
      {/* 1. 고정 헤더 영역 */}
      <HeaderRow>
        <FilterTitle>{t("complain.filter.title")}</FilterTitle>
        {onClose && (
          <CloseButton type="button" onClick={onClose} aria-label={t("complain.filter.closeAria")}>
            <X size={18} />
          </CloseButton>
        )}
      </HeaderRow>

      {/* 2. 내부 스크롤 가능한 본문 영역 */}
      <ScrollableContent>
        <FormField label={t("complain.filter.dorm")}>
          <SelectableChipGroup
            Groups={complainDormitory}
            selectedIndex={dormitoryIndex}
            onSelect={setDormitoryIndex}
          />
        </FormField>

        <FormField label={t("complain.filter.manager")}>
          <Input
            placeholder={t("complain.filter.managerPlaceholder")}
            value={manager}
            onChange={(e) => setManager(e.target.value)}
          />
        </FormField>

        <FormField label={t("complain.filter.type")}>
          <SelectableChipGroup
            Groups={ComplainType}
            selectedIndex={typeIndex}
            onSelect={setTypeIndex}
          />
        </FormField>

        <FormField label={t("complain.filter.status")}>
          <SelectableChipGroup
            Groups={complainStatus}
            selectedIndex={statusIndex}
            onSelect={setStatusIndex}
          />
        </FormField>

        <FormField label={t("complain.filter.building")}>
          <SelectableChipGroup
            Groups={dormitoryBlocks}
            selectedIndex={blockIndex}
            onSelect={setBlockIndex}
          />
        </FormField>

        <FormField label={t("complain.filter.location")}>
          <DropdownContainer>
            <Dropdown
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              hasValue={!!floor}
              disabled={floorOptions.length === 0}
            >
              <option value="" disabled>
                {t("complain.filter.floor")}
              </option>
              {floorOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Dropdown>
            <Dropdown
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              hasValue={!!room}
              disabled={roomOptions.length === 0}
            >
              <option value="" disabled>
                {t("complain.filter.room")}
              </option>
              {roomOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Dropdown>
            <Dropdown
              value={bed}
              onChange={(e) => setBed(e.target.value)}
              hasValue={!!bed}
              disabled={bedOptions.length === 0}
            >
              <option value="" disabled>
                {t("complain.filter.bed")}
              </option>
              {bedOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Dropdown>
          </DropdownContainer>
        </FormField>

        <FormField label={t("complain.filter.period")}>
          <DateRangeContainer>
            <DateInput
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label={t("complain.filter.startDateAria")}
            />
            <DateSeparator>~</DateSeparator>
            <DateInput
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label={t("complain.filter.endDateAria")}
            />
          </DateRangeContainer>
        </FormField>

        <GuideText>
          {t("complain.filter.csvNotice")}
        </GuideText>
      </ScrollableContent>

      {/* 3. 고정 하단 액션 버튼 영역 (스크롤 영향받지 않음) */}
      <FooterRow>
        <ResetButton type="button" onClick={handleReset}>
          {t("complain.filter.reset")}
        </ResetButton>
        <ApplyButton type="button" onClick={handleApply}>
          {t("complain.filter.apply")}
        </ApplyButton>
      </FooterRow>
    </Wrapper>
  );
};

export default ComplainFilter;

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  background: #ffffff;
  box-sizing: border-box;
  width: 100%;
  max-height: min(80vh, 700px);
  overflow: hidden;

  @media (max-width: 640px) {
    max-height: 82vh;
  }
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 14px;
  border-bottom: 1px solid #f2f4f6;
  flex-shrink: 0;
  background: #ffffff;
`;

const FilterTitle = styled.h3`
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #191f28;
`;

const CloseButton = styled.button`
  border: none;
  background: none;
  padding: 4px;
  color: #8b95a1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.15s ease;

  &:hover {
    color: #191f28;
    background-color: #f2f4f6;
  }
`;

const ScrollableContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px 20px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-thumb {
    background-color: #e5e8eb;
    border-radius: 3px;
  }
  &::-webkit-scrollbar-thumb:hover {
    background-color: #d1d6db;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
`;

const DateRangeContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

const DateInput = styled.input`
  flex: 1;
  min-width: 0;
  height: 40px;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid #e5e8eb;
  background-color: #ffffff;
  font-size: 13px;
  color: #191f28;
  outline: none;
  box-sizing: border-box;

  &:focus {
    border-color: #3182f6;
  }
`;

const DateSeparator = styled.span`
  color: #8b95a1;
  font-size: 14px;
  font-weight: 500;
`;

const GuideText = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  color: #8b95a1;
`;

const FooterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 20px calc(14px + max(var(--safe-area-bottom, 0px), env(safe-area-inset-bottom, 0px)));
  padding-left: max(20px, env(safe-area-inset-left, 0px));
  padding-right: max(20px, env(safe-area-inset-right, 0px));
  border-top: 1px solid #f2f4f6;
  background: #ffffff;
  flex-shrink: 0;
  box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.03);
`;

const ResetButton = styled.button`
  padding: 8px 16px;
  border-radius: 10px;
  border: 1px solid #e5e8eb;
  background-color: #f2f4f6;
  color: #4e5968;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease-in-out;

  &:hover {
    background-color: #e5e8eb;
  }

  &:active {
    transform: scale(0.98);
  }
`;

const ApplyButton = styled.button`
  padding: 8px 18px;
  border-radius: 10px;
  border: none;
  background-color: #3182f6;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease-in-out;

  &:hover {
    background-color: #1b64da;
  }

  &:active {
    transform: scale(0.98);
  }
`;
