import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ChatBulButtonImg from "@/assets/ai-chat/챗불이버튼.webp";
import TooltipMessage from "@/components/common/TooltipMessage";
import useAIChatStore from "@/stores/useAIChatStore";
import { mixpanelTrack } from "@/utils/mixpanel";
import {
  CONTAINER_MAX_WIDTH,
  FAB_BOTTOM_DESKTOP,
  PC_MEDIA,
  getDesktopFabRight,
} from "@/styles/unidormResponsive";

const AIChatFloatingButton = () => {
  const { t } = useTranslation(["home", "common"]);
  const isOpen = useAIChatStore((state) => state.isOpen);
  const isVisible = useAIChatStore((state) => state.isVisible);
  const shouldAnimate = useAIChatStore((state) => state.shouldAnimate);

  const toggleChat = useAIChatStore((state) => state.toggleChat);
  const closeChat = useAIChatStore((state) => state.closeChat);
  const location = useLocation();

  const [showTooltip, setShowTooltip] = useState(() => {
    const stored = localStorage.getItem("showAIChatTooltip");
    return stored !== "false";
  });

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      if (showTooltip) {
        setShowTooltip(false);
        localStorage.setItem("showAIChatTooltip", "false");
      }
    } else {
      document.body.style.overflow = "auto";
    }
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [isOpen, showTooltip]);

  const handleCloseTooltip = () => {
    setShowTooltip(false);
    localStorage.setItem("showAIChatTooltip", "false");
  };

  const handleToggleChat = () => {
    if (!isOpen) {
      mixpanelTrack.featureClicked("챗불이", location.pathname);
      mixpanelTrack.chatBuliOpened(location.pathname);
    }
    toggleChat();
  };

  const isHomePage = location.pathname === "/home" || location.pathname === "/";

  if (!isOpen && (!isVisible || !isHomePage)) return null;

  const modalVariants: Variants = {
    hidden: { scale: 0, opacity: 0 },
    visible: {
      scale: 1,
      opacity: 1,
      transition: {
        type: "spring",
        stiffness: 450,
        damping: 35,
        mass: 1,
        staggerChildren: 0.1,
        delayChildren: 0.05,
      },
    },
    exit: {
      scale: 0,
      opacity: 0,
      transition: {
        type: "spring",
        stiffness: 500,
        damping: 45,
        opacity: { duration: 0.15 },
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 15 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" },
    },
  };

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <>
              <Backdrop
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeChat}
              />
              <ModalContainer
                role="dialog"
                aria-modal="true"
                aria-label={t("home:aiChatButton.openAria")}
                variants={modalVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <FloatingCloseButton
                  type="button"
                  aria-label={t("common:actions.close", "닫기")}
                  onClick={closeChat}
                  variants={itemVariants}
                >
                  <X size={20} />
                </FloatingCloseButton>

                <IframeContainer variants={itemVariants}>
                  {import.meta.env.VITE_INUCHAT_URL ? (
                    <iframe
                      src={`${import.meta.env.VITE_INUCHAT_URL}/?service=unidorm`}
                      title="AI Chat"
                      width="100%"
                      height="100%"
                      allow="clipboard-write"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  ) : null}
                </IframeContainer>
              </ModalContainer>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}

      {isHomePage && isVisible && (
        <FloatingButtonAnchor>
          <AnimatePresence>
            {showTooltip && (
              <TooltipWrapper
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ delay: 0.5 }}
              >
                <TooltipMessage
                  message={t("home:aiChatButton.tooltip")}
                  onClose={handleCloseTooltip}
                  position="top"
                  align="right"
                  width="max-content"
                />
              </TooltipWrapper>
            )}
          </AnimatePresence>
          <FloatingButton
            key={location.pathname} // 페이지 변경 시 애니메이션 초기화
            // 애니메이션이 꺼져있을 때는 명시적으로 y: 0으로 고정
            animate={shouldAnimate ? { y: [0, -8, 0] } : { y: 0 }}
            transition={
              shouldAnimate
                ? {
                    duration: 3,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
                : { duration: 0 }
            }
            onClick={handleToggleChat}
            aria-label={t("home:aiChatButton.openAria")}
          >
            <img src={ChatBulButtonImg} alt={t("home:aiChatButton.alt")} />
          </FloatingButton>
        </FloatingButtonAnchor>
      )}
    </>
  );
};

const FloatingButtonAnchor = styled.div`
  position: fixed;
  bottom: calc(85px + var(--safe-area-bottom, 0px));
  right: 15px;
  z-index: 1002; /* FAB 계층: BottomBar(1000) 위, Header(10000) 및 모달/바텀시트(10010+) 아래 */
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  pointer-events: none;

  @media ${PC_MEDIA} {
    bottom: ${FAB_BOTTOM_DESKTOP};
    right: ${getDesktopFabRight(CONTAINER_MAX_WIDTH.wide)};
  }
`;

const TooltipWrapper = styled(motion.div)`
  position: absolute;
  bottom: 100%;
  right: 0;
  width: max-content;
  pointer-events: auto;
  margin-bottom: -10px;
`;

const Backdrop = styled(motion.div)`
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.25);
  z-index: 10001;
`;

const FloatingButton = styled(motion.button)`
  position: relative;
  width: 75px;
  height: 75px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  cursor: pointer;
  pointer-events: auto;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.25));

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

const ModalContainer = styled(motion.div)`
  position: fixed;
  background: white;
  display: flex;
  flex-direction: column;
  z-index: 10003;
  border-radius: 32px;
  overflow: hidden;

  /* 강력하고 명확한 다층 그림자 */
  box-shadow:
    0 25px 50px -12px rgba(0, 0, 0, 0.35),
    0 10px 15px -3px rgba(0, 0, 0, 0.1);

  /* 더욱 선명한 테두리 */
  border: 1px solid rgba(0, 0, 0, 0.08);

  /* 하드웨어 가속 및 레이어 최적화 */
  transform: translateZ(0);
  will-change: transform, opacity;
  isolation: isolate;

  /* Mobile (Default): Origin centered on the floating button */
  top: calc(20px + var(--safe-area-top, 0px));
  bottom: calc(20px + var(--safe-area-bottom, 0px));
  left: 12px;
  right: 12px;
  transform-origin: calc(100% - 42px) calc(100% - 104px);

  /* Tablet & Desktop: Origin centered on the floating button */
  @media (min-width: 451px) {
    top: auto;
    left: auto;
    width: 380px;
    height: 600px;
    bottom: 90px;
    right: 20px;
    max-height: calc(100dvh - 170px);
    transform-origin: calc(100% - 30px) calc(100% - 30px);
  }

  /* PC (Large Screens): Origin at button (button is to the right of modal) */
  @media ${PC_MEDIA} {
    right: calc(${getDesktopFabRight(CONTAINER_MAX_WIDTH.wide)} + 80px);
    bottom: ${FAB_BOTTOM_DESKTOP};
    height: 600px;
    transform-origin: calc(100% + 45px) calc(100% - 30px);
  }
`;

const FloatingCloseButton = styled(motion.button)`
  position: absolute;
  top: 12px;
  right: 12px;
  background: rgba(0, 0, 0, 0.05);
  border: none;
  color: #333;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 16px;
  transition: background 0.2s;
  z-index: 10;

  &:hover {
    background: rgba(0, 0, 0, 0.12);
  }
`;

const IframeContainer = styled(motion.div)`
  flex: 1;
  width: 100%;
  background: #f8f9fa;
  position: relative;

  /* 내부 애니메이션 성능 확보를 위한 독립 레이어 분리 */
  transform: translate3d(0, 0, 0);
  -webkit-transform: translate3d(0, 0, 0);

  iframe {
    width: 100%;
    height: 100%;
    border: none;
    display: block;
  }
`;

export default AIChatFloatingButton;
