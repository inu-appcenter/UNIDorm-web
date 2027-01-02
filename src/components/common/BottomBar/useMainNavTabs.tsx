import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import useUserStore from "@/stores/useUserStore";
import { getAllRoommateChatUnreadCount } from "@/apis/chat";
import { getOpenChatRooms } from "@/apis/openchat";
import { useMyRoommateInfo } from "@/queries/roommates";
import { useRoommateMatchingStatus } from "@/hooks/useRoommateMatchingStatus";
import { formatSemesterName } from "@/utils/semester";
import { mixpanelTrack } from "@/utils/mixpanel";
import { dialog } from "@/utils/dialog";
import complaintIcon from "@/assets/bottombar/Complaint.svg";
import complaintClickedIcon from "@/assets/bottombar/complaint-clicked.svg";

export interface MainNavTabItem {
  id: "home" | "roommate" | "chat" | "complain" | "mypage";
  label: string;
  isActive: boolean;
  icon: (isActive: boolean) => ReactNode;
  onClick: () => void;
  hasBadge?: boolean;
  showTooltip?: boolean;
  tooltipMessage?: string;
  onTooltipClose?: () => void;
}

const HomeIcon = ({ isActive }: { isActive: boolean }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M12 18V15M10.07 2.82L3.14 8.37C2.36 8.99 1.86 10.3 2.03 11.28L3.36 19.24C3.6 20.66 4.96 21.81 6.4 21.81H17.6C19.03 21.81 20.4 20.65 20.64 19.24L21.97 11.28C22.13 10.3 21.63 8.99 20.86 8.37L13.93 2.83C12.86 1.97 11.13 1.97 10.07 2.82Z"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const RoommateIcon = ({ isActive }: { isActive: boolean }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M12.62 20.81C12.28 20.93 11.72 20.93 11.38 20.81C8.48 19.82 2 15.69 2 8.68999C2 5.59999 4.49 3.09999 7.56 3.09999C9.38 3.09999 10.99 3.97999 12 5.33999C13.01 3.97999 14.63 3.09999 16.44 3.09999C19.51 3.09999 22 5.59999 22 8.68999C22 15.69 15.52 19.82 12.62 20.81Z"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ChatIcon = ({ isActive }: { isActive: boolean }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M8.5 19H8C4 19 2 18 2 13V8C2 4 4 2 9 2H15C19 2 21 4 21 8V13C21 17 19 19 15 19H14.5C14.19 19 13.89 19.15 13.7 19.4L12.2 21.4C11.54 22.28 10.46 22.28 9.8 21.4L8.3 19.4C8.11 19.15 7.81 19 7.5 19H8.5Z"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
      strokeMiterlimit="10"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15.9965 11H16.0055M11.9955 11H12.0045M7.99451 11H8.00351"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ComplainIcon = ({ isActive }: { isActive: boolean }) => (
  <img
    src={isActive ? complaintClickedIcon : complaintIcon}
    width={24}
    height={24}
    alt=""
    aria-hidden="true"
  />
);

const MyPageIcon = ({ isActive }: { isActive: boolean }) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M12 12C14.2091 12 16 10.2091 16 8C16 5.79086 14.2091 4 12 4C9.79086 4 8 5.79086 8 8C8 10.2091 9.79086 12 12 12Z"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4.09998 19.33C4.09998 16.39 7.63998 14 12 14C16.36 14 19.9 16.39 19.9 19.33"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle
      cx="12"
      cy="12"
      r="10"
      stroke={isActive ? "#1677FF" : "#6F6F6F"}
      strokeWidth="1.5"
    />
  </svg>
);

export function useMainNavTabs(sourceLabel: "BottomBar" | "SideNav") {
  const { t } = useTranslation("common");
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const { tokenInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo.accessToken);
  const { data: matchingStatus, isOpen: isMatchingOpen } =
    useRoommateMatchingStatus();
  const { data: roommateInfo } = useMyRoommateInfo({
    enabled: isLoggedIn,
  });

  const formattedTooltipMessage = matchingStatus
    ? t("bottomBar.roommateMatchingTooltipWithSemester", {
        year: matchingStatus.year % 100,
        semester: formatSemesterName(matchingStatus.semester),
      })
    : t("bottomBar.roommateMatchingTooltip");

  const currentSemesterKey = matchingStatus
    ? `${matchingStatus.year}_${matchingStatus.semester}`
    : null;

  const [showTooltip, setShowTooltip] = useState(true);

  useEffect(() => {
    if (currentSemesterKey) {
      const closedSemester = localStorage.getItem(
        "roommateTooltipClosedSemester",
      );
      if (closedSemester === currentSemesterKey) {
        setShowTooltip(false);
      } else {
        setShowTooltip(true);
      }
    }
  }, [currentSemesterKey]);

  const hideTooltip = () => {
    setShowTooltip(false);
    if (currentSemesterKey) {
      localStorage.setItem(
        "roommateTooltipClosedSemester",
        currentSemesterKey,
      );
    } else {
      localStorage.setItem("showRoommateTooltip", "false");
    }
  };

  const { data: totalUnreadCount = 0 } = useQuery({
    queryKey: ["chat", "bottomBarUnread"],
    queryFn: async () => {
      const [roommateUnreadRes, myOpenChatRes] = await Promise.all([
        getAllRoommateChatUnreadCount(),
        getOpenChatRooms("MY", 0, 50),
      ]);

      const roommateUnread = roommateUnreadRes.data || 0;
      const openChatUnread = (myOpenChatRes.data?.content || []).reduce(
        (acc, room) => acc + (room.unreadCount || 0),
        0,
      );

      return roommateUnread + openChatUnread;
    },
    enabled: isLoggedIn,
    staleTime: 1000 * 30,
  });

  const unreadCount = isLoggedIn ? totalUnreadCount : 0;

  const isHiddenRoute =
    pathname.includes("/chat/roommate") ||
    pathname.includes("/chat/groupPurchase");

  const items: MainNavTabItem[] = [
    {
      id: "home",
      label: t("bottomBar.home"),
      isActive: pathname === "/home" || pathname === "/",
      icon: (active) => <HomeIcon isActive={active} />,
      onClick: () => {
        mixpanelTrack.featureClicked("홈", sourceLabel);
        navigate("/home");
      },
    },
    {
      id: "roommate",
      label: t("bottomBar.roommate"),
      isActive: pathname === "/roommate" || pathname.startsWith("/roommate"),
      icon: (active) => <RoommateIcon isActive={active} />,
      onClick: () => {
        mixpanelTrack.featureClicked("룸메이트", sourceLabel);
        if (!isLoggedIn) {
          navigate("/roommate");
          return;
        }
        if (isMatchingOpen) {
          navigate("/roommate");
        } else if (roommateInfo) {
          navigate("/roommate/my");
        } else {
          navigate("/roommate");
        }
      },
      showTooltip: showTooltip && isMatchingOpen === true,
      tooltipMessage: formattedTooltipMessage,
      onTooltipClose: hideTooltip,
    },
    {
      id: "chat",
      label: t("bottomBar.chat"),
      isActive: pathname === "/chat" || pathname.startsWith("/chat"),
      icon: (active) => <ChatIcon isActive={active} />,
      onClick: () => {
        mixpanelTrack.featureClicked("채팅", sourceLabel);
        navigate("/chat");
      },
      hasBadge: unreadCount > 0,
    },
    {
      id: "complain",
      label: t("bottomBar.complain"),
      isActive: pathname === "/complain" || pathname.startsWith("/complain"),
      icon: (active) => <ComplainIcon isActive={active} />,
      onClick: async () => {
        mixpanelTrack.featureClicked("민원", sourceLabel);
        if (!isLoggedIn) {
          await dialog.alert(t("states.loginRequired"));
          navigate("/login");
          return;
        }
        navigate("/complain");
      },
    },
    {
      id: "mypage",
      label: t("bottomBar.mypage"),
      isActive: pathname === "/mypage",
      icon: (active) => <MyPageIcon isActive={active} />,
      onClick: () => {
        mixpanelTrack.featureClicked("마이페이지", sourceLabel);
        navigate("/mypage");
      },
    },
  ];

  return { items, isHiddenRoute };
}
