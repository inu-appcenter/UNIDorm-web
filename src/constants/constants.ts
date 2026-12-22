export const colleges = [
  "사범대",
  "예체대",
  "공과대",
  "자연과학대",
  "법학부",
  "계약학과",
  "사회과학대",
  "글로벌정경대",
  "경영대",
  "생명과학기술대",
  "융합자유전공대",
  "동북아국제통상물류학부",
  "도시과학대",
  "정보기술대",
  "인문대",
];

export const dormitory = ["1기숙사", "2기숙사", "3기숙사", "해당없음"];

export const days = ["월", "화", "수", "목", "금", "토", "일"];

export const mbti1 = ["E", "I"];
export const mbti2 = ["N", "S"];
export const mbti3 = ["F", "T"];
export const mbti4 = ["P", "J"];

export const smoking = ["안피워요", "피워요"];
export const snoring = ["안골아요", "골아요"];
export const toothgrinding = ["안갈아요", "갈아요"];

export const smokingDisplay = ["안 피워요", "피워요"];
export const snoringDisplay = ["안 골아요", "골아요"];
export const toothgrindingDisplay = ["안 갈아요", "갈아요"];

export const isLightSleeper = ["밝아요", "어두워요", "몰라요"];
export const showertime = ["아침", "저녁", "둘다"];
export const showerDuration = ["10분 이내", "30분 이내", "1시간 이내"];
export const bedtime = ["일찍 자요", "늦게 자요", "때마다 달라요"];
export const organizationLevel = ["깔끔해요", "개방적이에요", "애매해요"];
export const religion = [
  "기독교",
  "불교",
  "천주교",
  "이슬람교",
  "힌두교",
  "유대교",
  "무교",
  "기타",
];

export const ComplainType = [
  "소음",
  "흡연",
  "음주",
  "호실변경신청",
  "공용공간",
];

export const complainDormitory = ["1기숙사", "2기숙사", "3기숙사"];
export const dormitoryBlocks = ["A동", "B동", "C동"];
export interface DormStructureRule {
  floors: { min: number; max: number };
  rooms: number;
  beds: number;
}

// --- 요청사항 반영: 기숙사/동별 데이터 구조 정의 ---
export const dormStructure: Record<string, Record<string, DormStructureRule>> = {
  "1기숙사": {
    A동: { floors: { min: 3, max: 13 }, rooms: 10, beds: 3 },
    B동: { floors: { min: 2, max: 9 }, rooms: 11, beds: 3 },
    C동: { floors: { min: 2, max: 9 }, rooms: 11, beds: 3 },
  },
  "2기숙사": {
    A동: { floors: { min: 2, max: 11 }, rooms: 33, beds: 2 },
    B동: { floors: { min: 2, max: 15 }, rooms: 23, beds: 2 },
  },
  "3기숙사": {
    A동: { floors: { min: 2, max: 12 }, rooms: 28, beds: 2 },
    B동: { floors: { min: 2, max: 12 }, rooms: 23, beds: 2 },
  },
};

// export const floors = Array.from({ length: 10 }, (_, i) => `${i + 1}층`);
// export const rooms = Array.from({ length: 20 }, (_, i) => `${i + 1}호`);
// export const beds = ["A", "B", "C", "D"];

export const complainStatus = [
  "대기중",
  "담당자 배정",
  "처리중",
  "처리완료",
  "반려",
];

/**
 * 프론트엔드의 'A동' 형식을 백엔드 DormBuilding enum 상수('A')로 변환합니다.
 * 백엔드 검색 API(GET /admin/complaints/search)에서 DormBuilding.valueOf를 호출하므로
 * 'A동'을 넘기면 IllegalArgumentException(500 에러)이 발생합니다.
 */
export const formatBuildingForServer = (
  building?: string | null,
): string | undefined => {
  if (!building) return undefined;
  if (building.startsWith("A")) return "A";
  if (building.startsWith("B")) return "B";
  if (building.startsWith("C")) return "C";
  return building;
};

/**
 * 백엔드 DormBuilding enum 상수('A')를 프론트엔드 표시 형식('A동')으로 복원합니다.
 */
export const formatBuildingFromServer = (building?: string | null): string => {
  if (!building) return "";
  if (building === "A") return "A동";
  if (building === "B") return "B동";
  if (building === "C") return "C동";
  return building;
};
