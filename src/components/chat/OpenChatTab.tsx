import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { OpenChatTab as OpenChatTabType } from "@/types/openchat";
import useUserStore from "@/stores/useUserStore.ts";
import { translateDormitory } from "@/utils/i18nMappings";
import { CONTAINER_MAX_WIDTH, TABLET_MEDIA } from "@/styles/unidormResponsive";

interface Props {
  selectedTab: OpenChatTabType;
  onChangeTab: (tab: OpenChatTabType) => void;
  unreadCount?: number;
}

export default function OpenChatTab({
  selectedTab,
  onChangeTab,
  unreadCount = 0,
}: Props) {
  const { t } = useTranslation(["chat", "common"]);
  const dormType = useUserStore((state) => state.userInfo.dormType);

  const tabs: { label: string; value: OpenChatTabType }[] = [
    { label: t("chat:tabs.my"), value: "MY" },
    { label: dormType ? translateDormitory(dormType) : t("chat:openChatExtra.dormFallback"), value: "DORMITORY" },
    { label: t("chat:tabs.open"), value: "ALL" },
  ];

  return (
    <TabWrapper>
      {tabs.map((tab) => (
        <TabButton
          key={tab.value}
          type="button"
          $active={selectedTab === tab.value}
          onClick={() => onChangeTab(tab.value)}
        >
          {tab.label}
          {tab.value === "MY" && unreadCount > 0 && (
            <Badge>{unreadCount > 99 ? "99+" : unreadCount}</Badge>
          )}
        </TabButton>
      ))}
    </TabWrapper>
  );
}

const TabWrapper = styled.div`
  width: 100%;
  display: flex;
  background-color: transparent;
  border-bottom: 1px solid var(--Gray-Gray200, #dfdfdf);

  @media ${TABLET_MEDIA} {
    max-width: ${CONTAINER_MAX_WIDTH.reading};
    margin: 0 auto;
  }
`;

const TabButton = styled.button<{ $active: boolean }>`
  flex: 1;
  height: 40px;
  border: none;
  border-bottom: ${({ $active }) =>
    $active ? "2px solid var(--CTA-Default, #0958d9)" : "none"};
  margin-bottom: -1px; /* Overlaps TabWrapper's border-bottom */
  background-color: transparent;
  color: ${({ $active }) =>
    $active ? "var(--CTA-Default, #0958d9)" : "var(--Text-Text2, #6f6f6f)"};
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  padding: 10px;
`;

const Badge = styled.span`
  position: absolute;
  top: 4px;
  left: calc(50% + 28px);
  background-color: #ff5a3d;
  color: #ffffff;
  font-size: 10px;
  font-weight: 500;
  min-width: 14px;
  height: 14px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
  box-sizing: border-box;
`;
