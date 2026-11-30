// 공지사항 작성 주체 (type)
//리스트 순서 바뀌면 안됩니더.. (공지작성 페이지에서 인덱스로 확인 중임)
export const ANNOUNCE_CATEGORY_LIST = [
  {
    value: "ALL",
    label: {
      ko: "전체",
      en: "All",
      zh: "全部",
      vi: "Tất cả",
    },
  },
  {
    value: "DORMITORY",
    label: {
      ko: "생활원",
      en: "Dormitory",
      zh: "宿舍管理处",
      vi: "KTX",
    },
  },
  {
    value: "SUPPORTERS",
    label: {
      ko: "서포터즈",
      en: "Supporters",
      zh: "支持团",
      vi: "Supporters",
    },
  },
  {
    value: "UNI_DORM",
    label: {
      ko: "유니돔",
      en: "UniDorm",
      zh: "UNIDorm",
      vi: "UNIDorm",
    },
  },
] as const;

// 공지사항 카테고리 (category)
export const ANNOUNCE_SUB_CATEGORY_LIST = [
  {
    value: "ALL",
    label: {
      ko: "전체",
      en: "All",
      zh: "全部",
      vi: "Tất cả",
    },
  },
  {
    value: "LIFE_GUIDANCE",
    label: {
      ko: "생활지도",
      en: "Life Guidance",
      zh: "生活指导",
      vi: "Hướng dẫn",
    },
  },
  {
    value: "FACILITY",
    label: {
      ko: "시설",
      en: "Facility",
      zh: "设施",
      vi: "Cơ sở vật chất",
    },
  },
  {
    value: "EVENT_LECTURE",
    label: {
      ko: "행사/강좌",
      en: "Event/Lecture",
      zh: "活动/讲座",
      vi: "Sự kiện/Khóa học",
    },
  },
  {
    value: "BTL_DORMITORY",
    label: {
      ko: "BTL 기숙사",
      en: "BTL Dormitory",
      zh: "BTL宿舍",
      vi: "KTX BTL",
    },
  },
  {
    value: "MOVE_IN_OUT",
    label: {
      ko: "입퇴사 공지",
      en: "Move-in/out Notice",
      zh: "入住/退宿公告",
      vi: "Thông báo nhận/trả phòng",
    },
  },
  {
    value: "ETC",
    label: {
      ko: "기타",
      en: "Others",
      zh: "其他",
      vi: "Khác",
    },
  },
] as const;

export type AnnounceType = (typeof ANNOUNCE_CATEGORY_LIST)[number]["value"];

export type AnnounceSubCategory =
  (typeof ANNOUNCE_SUB_CATEGORY_LIST)[number]["value"];
