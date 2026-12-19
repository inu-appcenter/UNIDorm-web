export const PATHS = {
  ROOT: "/",
  LOGIN: "/login",
  PASSWORD_SETUP: "/password/setup",
  FRESHMAN_LOGIN: "/login/freshman",
  FRESHMAN_SIGNUP: "/login/freshman/signup",
  LOGOUT: "/logout",
  ONBOARDING: "/onboarding",
  HOME: "/home",
  MYPAGE: "/mypage",
  MYPAGE_PASSWORD: "/mypage/password",
  SETTINGS: "/settings",
  SETTINGS_LOGS: "/settings/logs",
  MYINFO_EDIT: "/myinfoedit",
  FRESHMAN_MIGRATION: "/myinfoedit/freshman-migration",
  AGREEMENT: "/agreement",
  NOTI_SETTING: "/notification-setting",
  MY_POSTS: "/myposts",
  MY_LIKES: "/liked",
  DORMITORY_INFO: "/dormitory/info",
  DORMITORY_CARD: "/dormitory/card",
  DORMITORY_PASS: "/dormitory/pass",
  DORMITORY_GUIDE: "/dormitory/guide",
  DORMITORY_VIEWER: "/dormitory/viewer",
  DORMITORY_PLEDGE_WRITE: "/dormitory/pledge/write",
  DORMITORY_PLEDGE_HISTORY: "/dormitory/pledge/history",
  DORMITORY_PLEDGE_DETAIL: (id: string | number = ":submissionId") =>
    `/dormitory/pledge/history/${id}`,
  PORTAL_ACCOUNT: "/mypage/portal",
  ROOMMATE: {
    ROOT: "/roommate",
    MY: "/roommate/my",
    LIST: "/roommate/list",
    DETAIL: (id: string | number = ":boardId") => `/roommate/list/${id}`,
    FILTER: "/roommate/filter",
    CHECKLIST: "/roommate/checklist",
    ADD: "/roommate/add",
    FIND_SETTING: "/roommate/find/settings",
  },
  CHAT: {
    ROOT: "/chat",
    DETAIL: (chatType = ":chatType", id = ":id") => `/chat/${chatType}/${id}`,
  },
  GROUP_PURCHASE: {
    ROOT: "/groupPurchase",
    COMING_SOON: "/groupPurchase/comingsoon",
    DETAIL: (id: string | number = ":boardId") => `/groupPurchase/${id}`,
    WRITE: "/groupPurchase/write",
    KEYWORD_SETTING: "/groupPurchase/keywordSetting",
  },
  ANNOUNCEMENTS: {
    ROOT: "/announcements",
    DETAIL: (id: string | number = ":boardId") => `/announcements/${id}`,
    WRITE: "/announcements/write",
  },
  NOTIFICATION: "/notification",
  TIPS: {
    ROOT: "/tips",
    WRITE: "/tips/write",
    DETAIL: (id: string | number = ":boardId") => `/tips/${id}`,
  },
  CALENDAR: "/calendar",
  COMPLAIN: {
    ROOT: "/complain",
    DETAIL: (id: string | number = ":complainId") => `/complain/${id}`,
    WRITE: "/complain/write",
  },
  FORM: {
    ROOT: "/form",
    DETAIL: (id: string | number = ":formId") => `/form/${id}`,
  },
  ADMIN: {
    ROOT: "/admin",
    CALENDAR: "/admin/calendar",
    COMPLAIN: "/admin/complain",
    COMPLAIN_ANSWER: (id: string | number = ":complainId") =>
      `/admin/complain/answer/${id}`,
    POPUP_NOTI: "/admin/popup-notifications",
    POPUP_CREATE: "/admin/popup-notifications/create",
    POPUP_EDIT: (id: string | number = ":popupNotificationId") =>
      `/admin/popup-notifications/edit/${id}`,
    NOTI_CREATE: "/admin/notification/create",
    FORM_CREATE: "/admin/form/create",
    FORM_RESULT: (id: string | number = ":formId") =>
      `/admin/form/${id}/result`,
    FCM: "/admin/fcm",
    STATISTICS: "/admin/statistics",
    OPEN_CHAT_REPORTS: "/admin/open-chat-reports",
    OPEN_CHAT_ROOMS: "/admin/open-chat-rooms",
    OPEN_CHAT_BOT: "/admin/open-chat-bot",
    DORMITORY_RESIDENTS: "/admin/dormitory-residents",
    KOREAN_ACADEMY: "/admin/korean-academy",
    KOREAN_ACADEMY_REGISTER: "/admin/korean-academy/register",
    KOREAN_ACADEMY_BULK_REGISTER: "/admin/korean-academy/register/bulk",
    KOREAN_ACADEMY_STUDENT: (id: string | number = ":studentId") =>
      `/admin/korean-academy/students/${id}`,
    KOREAN_ACADEMY_PLEDGES: "/admin/korean-academy/pledges",
  },
} as const;

export const MAIN_TAB_PATHS = [
  "/",
  "/home",
  "/roommate",
  "/roommate/my",
  "/groupPurchase",
  "/groupPurchase/comingsoon",
  "/chat",
  "/mypage",
  "/complain",
  "/onboarding",
] as const;

export function isMainTabPath(pathname: string): boolean {
  const path = pathname.split("?")[0].split("#")[0];
  return (MAIN_TAB_PATHS as readonly string[]).includes(path);
}

