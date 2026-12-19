import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import styled from "styled-components";
import i18n from "@/i18n";
import { useMyRoommateInfo } from "@/queries/roommates";
import TitleContentArea from "../components/common/TitleContentArea.tsx";
import MenuGroup from "../components/mypage/MenuGroup.tsx";
import MyInfoArea from "../components/mypage/MyInfoArea.tsx";
import RoomMateInfoArea from "../components/roommate/RoomMateInfoArea.tsx";
import HomeDormitoryCardButton from "@/components/home/HomeDormitoryCardButton";
import AcademyPledgeEntryCard from "@/components/portal/AcademyPledgeEntryCard";
import { PATHS } from "@/constants/paths";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "../stores/useUserStore.ts";
import { createMyPageMenuGroups } from "@/stores/menuGroupsFactory";
import { mixpanelTrack } from "@/utils/mixpanel";
import { secureStorage } from "@/utils/secureStorage";
import { parseDormitoryStudentInfo } from "@/utils/ssvParser";
import { evaluateDormitoryResidentStatus } from "@/pages/Dormitory/DormitoryCardPage";
import { isDormitorySemesterExpired } from "@/utils/semesterGuard";
import { parseDormRoomAndBed } from "@/components/portal/MobileDormitoryCard";
import { useAcademyDormitoryCard } from "@/queries/koreanAcademy";
import {
  evaluateAcademyCardValidity,
  isKoreanAcademyUser,
} from "@/utils/koreanAcademyUtils";

interface DormitoryCardSummary {
  isIssued: boolean;
  isExpired: boolean;
  buildingName: string | null;
  roomNumber: string | null;
  studentName: string | null;
}

const EMPTY_DORM_SUMMARY: DormitoryCardSummary = {
  isIssued: false,
  isExpired: false,
  buildingName: null,
  roomNumber: null,
  studentName: null,
};

const MyPage = () => {
  const { t } = useTranslation(["mypage", "common"]);
  const overlayText = t("mypage:loginRequiredOverlay");
  const { tokenInfo, userInfo } = useUserStore();
  const isLoggedIn = Boolean(tokenInfo?.accessToken ?? "");
  const isAcademy = isKoreanAcademyUser(userInfo, tokenInfo);
  const navigate = useNavigate();
  const { data: roommateInfo = null, isSuccess } = useMyRoommateInfo({
    enabled: isLoggedIn,
  });
  const { data: academyDormCard } = useAcademyDormitoryCard(
    isLoggedIn && isAcademy,
  );
  const notFound = Boolean(isLoggedIn && isSuccess && !roommateInfo);
  const hasTrackedRoommate = useRef(false);
  const [dormSummary, setDormSummary] = useState<DormitoryCardSummary>(
    EMPTY_DORM_SUMMARY,
  );

  const menuGroups = createMyPageMenuGroups(
    isLoggedIn,
    navigate,
    t,
    isAcademy,
  );

  //마이페이지 진입 (믹스패널)
  useEffect(() => {
    // 페이지 조회는 공통 라우터(ScrollToTop)에서 1회 기록하므로 중복 호출하지 않음
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setDormSummary(EMPTY_DORM_SUMMARY);
      return;
    }

    if (isAcademy) {
      if (!academyDormCard) {
        setDormSummary(EMPTY_DORM_SUMMARY);
        return;
      }
      const validity = evaluateAcademyCardValidity(academyDormCard);
      setDormSummary({
        isIssued: validity.isValid,
        isExpired: !validity.isValid,
        buildingName: academyDormCard.dormitoryType || null,
        roomNumber: academyDormCard.roomNumber || null,
        studentName: academyDormCard.name || userInfo.name || null,
      });
      return;
    }

    let isMounted = true;
    const loadDormSummary = async () => {
      try {
        const cached = await secureStorage.getCacheWithTtl<unknown>(
          "portal_dormitory_student_info",
        );
        if (!isMounted) return;
        if (!cached?.data) {
          setDormSummary(EMPTY_DORM_SUMMARY);
          return;
        }

        const parsed = parseDormitoryStudentInfo(cached.data);
        const evalResult = evaluateDormitoryResidentStatus(parsed);
        const isExpired = isDormitorySemesterExpired({
          dormYear: evalResult.year,
          dormTerm: evalResult.term,
        });
        const buildingName =
          evalResult.resolvedDormBuilding ||
          (evalResult.resolvedDormType !== "-"
            ? evalResult.resolvedDormType
            : null);
        const parsedRoom = parseDormRoomAndBed(evalResult.studentDormNo);
        const roomNumber =
          parsedRoom?.room ||
          (evalResult.roomNumber
            ? (i18n.t("dormitory:card.roomUnit", {
                room: evalResult.roomNumber.replace(/호$/, ""),
              }) as string)
            : null);
        const studentName =
          parsed.studentName || parsed.profile?.name || userInfo.name || null;

        setDormSummary({
          isIssued: evalResult.isCurrentlyResident,
          isExpired,
          buildingName,
          roomNumber,
          studentName,
        });
      } catch {
        // 캐시 조회 실패 시 기본 미발급 상태 유지
      }
    };

    void loadDormSummary();

    const handleFocus = () => {
      void loadDormSummary();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadDormSummary();
      }
    };
    const handleStorage = () => {
      void loadDormSummary();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [isLoggedIn, isAcademy, academyDormCard, userInfo.name]);

  useEffect(() => {
    if (!isLoggedIn || hasTrackedRoommate.current) return;
    if (isSuccess) {
      hasTrackedRoommate.current = true;
      if (roommateInfo) {
        mixpanelTrack.myRoommateInfoLoaded();
      } else {
        mixpanelTrack.myRoommateInfoNotFound();
      }
    }
  }, [isLoggedIn, isSuccess, roommateInfo]);

  const isProtected = !isLoggedIn;

  useSetHeader({
    title: t("mypage:title"),
    showAlarm: true,
    settingOnClick: () => {
      mixpanelTrack.myPageSettingClicked(); //마이페이지 설정
      navigate("/settings");
    },
  });

  const handleLoginClick = () => {
    mixpanelTrack.myPageLoginClicked();
    navigate(PATHS.LOGIN); //원래 있던 이동 여기로
  }; //로그인 버튼 클릭

  const handleDormitoryCardClick = () => {
    mixpanelTrack.dormitoryCardEntryClicked("마이페이지");
    navigate(PATHS.DORMITORY_CARD);
  };

  const handleDormitoryInfoClick = () => {
    mixpanelTrack.featureClicked("사생정보조회", "마이페이지");
    navigate(PATHS.DORMITORY_INFO);
  };

  const handleDormitoryPassClick = () => {
    mixpanelTrack.dormitoryPassEntryClicked("마이페이지_사생증카드");
    navigate(PATHS.DORMITORY_PASS);
  };

  return (
    <MyPageWrapper>
      <InfoAreaWrapper>
        {isLoggedIn ? (
          <>
            <MyInfoArea />
            <HomeDormitoryCardButton
              isLoggedIn={isLoggedIn}
              isIssued={dormSummary.isIssued}
              isExpired={dormSummary.isExpired}
              buildingName={dormSummary.buildingName}
              roomNumber={dormSummary.roomNumber}
              studentName={dormSummary.studentName}
              onClick={handleDormitoryCardClick}
              onInfoClick={isAcademy ? undefined : handleDormitoryInfoClick}
              onPassClick={isAcademy ? undefined : handleDormitoryPassClick}
            />
            {isAcademy && <AcademyPledgeEntryCard enabled={isLoggedIn} />}
          </>
        ) : (
          <LoginButton
            onClick={handleLoginClick}
            as={motion.button}
            whileTap={{ scale: 0.98 }}
          >
            <Trans
              i18nKey="loginPrompt"
              ns="mypage"
              defaults="{{prefix}}<1>{{highlight}}</1>{{suffix}}"
              values={{
                prefix: t("mypage:loginPrompt.prefix"),
                highlight: t("mypage:loginPrompt.highlight"),
                suffix: t("mypage:loginPrompt.suffix"),
              }}
              components={{ 1: <span className="login" /> }}
            />
            <span className="go">{">"}</span>
          </LoginButton>
        )}
      </InfoAreaWrapper>

      <MenuGroupsWrapper>
        <ProtectedMenuWrapper disabled={isProtected}>
          <ProtectedContent disabled={isProtected}>
            <TitleContentArea
              title={t("mypage:myRoommate")}
              children={
                <RoomMateInfoArea
                  roommateInfo={roommateInfo}
                  notFound={notFound}
                />
              }
            />
          </ProtectedContent>
          {isProtected && (
            <OverlayMessage
              as={motion.div}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.15 }}
            >
              <OverlayChip>{overlayText}</OverlayChip>
            </OverlayMessage>
          )}
        </ProtectedMenuWrapper>
        {menuGroups.slice(0, -1).map((group, idx) => (
          <div key={group.title || idx} style={{ display: "contents" }}>
            <ProtectedMenuWrapper disabled={isProtected}>
              <ProtectedContent disabled={isProtected}>
                <MenuGroup
                  title={group.title}
                  menus={group.menus}
                />
              </ProtectedContent>
              {isProtected && (
                <OverlayMessage
                  as={motion.div}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15 }}
                >
                  <OverlayChip>{overlayText}</OverlayChip>
                </OverlayMessage>
              )}
            </ProtectedMenuWrapper>
            <Divider />
          </div>
        ))}

        {/* 고객지원 섹션 */}
        {menuGroups.length > 0 && (
          <MenuGroup
            title={menuGroups[menuGroups.length - 1].title}
            menus={menuGroups[menuGroups.length - 1].menus}
          />
        )}
      </MenuGroupsWrapper>
    </MyPageWrapper>
  );
};

export default MyPage;

const MyPageWrapper = styled.div`
  padding: 24px 16px 100px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  flex: 1;
  overflow-y: auto;

  @media (min-width: 1024px) {
    max-width: 1200px;
    margin: 0 auto;
  }
`;

const MenuGroupsWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Divider = styled.div`
  height: 1px;
  margin: 0 -16px;
  background: #0000001a;
`;

const LoginButton = styled.button`
  text-align: start;
  font-size: 18px;
  color: #333;
  height: fit-content;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;

  .go {
    font-size: 16px;
    margin-left: 5px;
    font-weight: 300;
  }

  .login {
    font-weight: 600;
  }
`;

const InfoAreaWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-bottom: 24px;
`;

const ProtectedMenuWrapper = styled.div<{ disabled: boolean }>`
  position: relative;
  pointer-events: ${(props) => (props.disabled ? "none" : "auto")};
`;

const ProtectedContent = styled.div<{ disabled: boolean }>`
  width: 100%;
  filter: ${(props) => (props.disabled ? "blur(1px)" : "none")};
  opacity: ${(props) => (props.disabled ? 0.64 : 1)};
  transition:
    filter 0.2s ease,
    opacity 0.2s ease;
`;

const OverlayMessage = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.03);
  backdrop-filter: blur(0.5px);
  -webkit-backdrop-filter: blur(0.5px);
  pointer-events: none;
  z-index: 2;
`;

const OverlayChip = styled.div`
  font-size: 15px;
  font-weight: 600;
  color: #333;
  background: rgba(255, 255, 255, 0.9);
  padding: 8px 14px;
  border-radius: 10px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
  white-space: nowrap;
`;
