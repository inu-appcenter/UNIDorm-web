import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import styled, { css } from "styled-components";
import {
  BookOpen,
  Building2,
  Check,
  ChevronRight,
  ExternalLink,
  FileText,
  GraduationCap,
  Info,
  LucideIcon,
  MessageSquare,
  Phone,
  RotateCcw,
  SlidersHorizontal,
  Utensils,
  WashingMachine,
  Wrench,
} from "lucide-react";
import chatbuliLogo from "@/assets/ai-chat/챗불이로고.svg";
import intipIcon from "@/assets/dormitory-guide/intip-icon.webp";
import inuSymbol from "@/assets/dormitory-guide/inu-symbol.webp";
import metaclubLogo from "@/assets/dormitory-guide/metaclub-logo.webp";
import unidormLogo from "@/assets/unidorm-logo.webp";
import DormitoryBadge from "@/components/common/DormitoryBadge";
import EmptyState from "@/components/common/EmptyState";
import FloatingSearchBar from "@/components/common/FloatingSearchBar";
import {
  FLOATING_SEARCH_BAR_CLEARANCE,
  normalizeSearchQuery,
} from "@/components/common/floatingSearchBarUtils";
import SquareButton from "@/components/common/SquareButton";
import TitleContentArea from "@/components/common/TitleContentArea";
import CommonBottomSheet from "@/components/modal/CommonBottomSheet";
import Modal from "@/components/modal/Modal";
import { useSetHeader } from "@/hooks/useSetHeader";
import useUserStore from "@/stores/useUserStore";
import useAIChatStore from "@/stores/useAIChatStore";
import { PATHS } from "@/constants/paths";
import {
  DORMITORY_FILTER_OPTIONS,
  DORMITORY_GUIDE_CATEGORIES,
  DORMITORY_GUIDE_CATEGORY_TABS,
  DormitoryFilter,
  DormitoryGuideCategory,
  DormitoryGuideItem,
  GuideSourceChipKind,
  GuideTileTone,
  GuideVisualKey,
  HelpCardItem,
  MAX_CUSTOM_SHORTCUT_COUNT,
  clearCustomShortcutIds,
  filterGuideItemsByCategory,
  getEditableShortcutCandidates,
  getHelpCardItems,
  getShortcutsForDorm,
  loadCustomShortcutIds,
  resolveAppStoreUrl,
  resolveDormitoryFilter,
  saveCustomShortcutIds,
  searchGuideItems,
} from "@/constants/dormitoryGuide";
import { getMobilePlatform } from "@/utils/getMobilePlatform";
import { mixpanelTrack } from "@/utils/mixpanel";
import { colors, typography } from "@/styles/tokens";

const FUNCTION_ICONS: Partial<Record<GuideVisualKey, LucideIcon>> = {
  metaclub: WashingMachine,
  washing: WashingMachine,
  wrench: Wrench,
  intip: Utensils,
  inu: Building2,
  unidorm: MessageSquare,
  chatbuli: MessageSquare,
  lecture: GraduationCap,
  rules: BookOpen,
  facilities: Building2,
  archive: FileText,
  qna: MessageSquare,
  phone: Phone,
};

const TILE_SOLID_BG: Record<GuideTileTone, string> = {
  blue: colors.main.main1,
  orange: colors.status.cautionary,
  red: colors.status.destructive,
  gold: colors.gold.gold600,
  teal: "#14b8a6",
  green: colors.status.positive,
};

const TILE_TINT_BG: Record<GuideTileTone, string> = {
  blue: "rgba(22, 119, 255, 0.12)",
  orange: "rgba(255, 146, 0, 0.12)",
  red: "rgba(255, 66, 66, 0.12)",
  gold: "rgba(250, 173, 20, 0.14)",
  teal: "rgba(20, 184, 166, 0.12)",
  green: "rgba(0, 191, 64, 0.12)",
};

const TILE_TINT_FG: Record<GuideTileTone, string> = {
  blue: colors.main.main1,
  orange: colors.status.cautionary,
  red: colors.status.destructive,
  gold: colors.gold.gold700,
  teal: "#0d9488",
  green: colors.status.positive,
};

const SOURCE_CHIP_LOGOS: Partial<Record<GuideSourceChipKind, string>> = {
  metaclub: metaclubLogo,
  unidorm: unidormLogo,
  intip: intipIcon,
  inu: inuSymbol,
  chatbuli: chatbuliLogo,
};

const renderSourceChipIcon = (kind: GuideSourceChipKind) => {
  const logoSrc = SOURCE_CHIP_LOGOS[kind];
  return logoSrc ? (
    <SourceChipLogoBox>
      <SourceChipLogoImg src={logoSrc} alt="" aria-hidden="true" />
    </SourceChipLogoBox>
  ) : kind === "tel" ? (
    <Phone size={12} strokeWidth={2.1} aria-hidden="true" />
  ) : kind === "info" ? (
    <Info size={12} strokeWidth={2.1} aria-hidden="true" />
  ) : (
    <ExternalLink size={12} strokeWidth={2.1} aria-hidden="true" />
  );
};

const parseDormParam = (raw: string | null): DormitoryFilter | null => {
  if (!raw) return null;
  const matched = DORMITORY_FILTER_OPTIONS.find((opt) => opt.value === raw);
  return matched ? matched.value : null;
};

const parseCategoryParam = (
  raw: string | null,
): DormitoryGuideCategory | null => {
  if (!raw) return null;
  return DORMITORY_GUIDE_CATEGORIES.includes(raw as DormitoryGuideCategory)
    ? (raw as DormitoryGuideCategory)
    : null;
};

export default function DormitoryGuidePage() {
  const { t, i18n } = useTranslation("dormitory");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialDormParam = parseDormParam(searchParams.get("dorm"));
  const initialTabParam = parseCategoryParam(searchParams.get("tab"));
  const dormType = useUserStore((state) => state.userInfo?.dormType);

  const [selectedFilter, setSelectedFilter] = useState<DormitoryFilter>(
    () => initialDormParam ?? resolveDormitoryFilter(dormType),
  );
  const [selectedCategory, setSelectedCategory] =
    useState<DormitoryGuideCategory>(initialTabParam ?? "생활·시설");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeInfoItem, setActiveInfoItem] =
    useState<DormitoryGuideItem | null>(null);
  const [isFacilityModalOpen, setIsFacilityModalOpen] = useState(false);
  const [isDormSheetOpen, setIsDormSheetOpen] = useState(false);

  const [customShortcutIds, setCustomShortcutIds] = useState<string[] | null>(
    () => loadCustomShortcutIds(),
  );
  const [isShortcutSheetOpen, setIsShortcutSheetOpen] = useState(false);
  const [draftShortcutIds, setDraftShortcutIds] = useState<string[]>([]);

  const hasManualFilterChange = useRef(Boolean(initialDormParam));

  useEffect(() => {
    const nextQuery = searchParams.get("q") ?? "";
    setSearchQuery(nextQuery);

    const nextTab = parseCategoryParam(searchParams.get("tab"));
    if (nextTab) {
      setSelectedCategory(nextTab);
    }

    const nextDorm = parseDormParam(searchParams.get("dorm"));
    if (nextDorm) {
      hasManualFilterChange.current = true;
      setSelectedFilter(nextDorm);
    }
  }, [searchParams]);

  useEffect(() => {
    if (hasManualFilterChange.current) return;
    const resolved = resolveDormitoryFilter(dormType);
    setSelectedFilter(resolved);
  }, [dormType]);

  const selectedDormLabel =
    selectedFilter === "all"
      ? t("guide.filters.all", { defaultValue: "전체" })
      : t(`guide.filters.${selectedFilter}`, { defaultValue: selectedFilter });

  const headerConfig = useMemo(() => {
    const title =
      selectedFilter === "all"
        ? t("guide.pageTitle")
        : t("guide.pageTitleWithDorm", { dorm: selectedDormLabel });

    return {
      title,
      menuItems: [
        {
          label: t("guide.changeDormMenu", { dorm: selectedDormLabel }),
          onClick: () => setIsDormSheetOpen(true),
        },
      ],
    };
  }, [t, selectedFilter, selectedDormLabel]);
  useSetHeader(headerConfig);

  const normalizedQuery = normalizeSearchQuery(searchQuery);
  const isSearching = normalizedQuery.length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    const baseResults = searchGuideItems(selectedFilter, normalizedQuery);
    if (i18n.language === "ko") return baseResults;

    const q = normalizedQuery.toLowerCase();
    const matchedIds = new Set(baseResults.map((item) => item.id));
    const localizedExtras = searchGuideItems(selectedFilter, "").filter((item) => {
      if (matchedIds.has(item.id)) return false;
      const localizedTitle = t(`guide.items.${item.id}.title`).toLowerCase();
      const localizedDesc = t(`guide.items.${item.id}.description`).toLowerCase();
      return localizedTitle.includes(q) || localizedDesc.includes(q);
    });
    return [...baseResults, ...localizedExtras];
  }, [isSearching, selectedFilter, normalizedQuery, i18n.language, t]);

  const categoryItems = useMemo(
    () =>
      isSearching
        ? []
        : filterGuideItemsByCategory(selectedFilter, selectedCategory),
    [isSearching, selectedFilter, selectedCategory],
  );

  const shortcuts = useMemo(
    () => getShortcutsForDorm(selectedFilter, customShortcutIds),
    [selectedFilter, customShortcutIds],
  );

  const shortcutCandidates = useMemo(
    () => getEditableShortcutCandidates(selectedFilter),
    [selectedFilter],
  );

  const helpCardItems = useMemo(
    () => getHelpCardItems(selectedFilter),
    [selectedFilter],
  );

  const handleFilterSelect = (filter: DormitoryFilter) => {
    hasManualFilterChange.current = true;
    setSelectedFilter(filter);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("dorm", filter);
        return next;
      },
      { replace: true },
    );
    mixpanelTrack.categoryFiltered("기숙사_생활안내", filter, "기숙사_생활안내");
  };

  const handleCategorySelect = (category: DormitoryGuideCategory) => {
    setSelectedCategory(category);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", category);
        return next;
      },
      { replace: true },
    );
  };

  const openExternalUrl = (label: string, url: string) => {
    mixpanelTrack.externalLinkClicked(label, url, "기숙사_생활안내");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleItemClick = (item: DormitoryGuideItem) => {
    if (item.type === "info") {
      if (item.infoModal) {
        mixpanelTrack.featureClicked(item.title, "기숙사_생활안내");
        setActiveInfoItem(item);
      }
      return;
    }

    if (item.type === "iframe") {
      mixpanelTrack.featureClicked(item.title, "기숙사_생활안내");
      navigate(`${PATHS.DORMITORY_VIEWER}?id=${encodeURIComponent(item.id)}`);
      return;
    }

    if (item.type === "internal" && item.path) {
      mixpanelTrack.featureClicked(item.title, "기숙사_생활안내");
      navigate(item.path);
      return;
    }

    if (item.type === "aichat") {
      mixpanelTrack.featureClicked("챗불이", PATHS.DORMITORY_GUIDE);
      useAIChatStore.getState().openChat();
      return;
    }

    if (item.type === "external" && item.url) {
      openExternalUrl(item.title, item.url);
      return;
    }

    if (item.type === "app" && item.appLinks) {
      const storeUrl = resolveAppStoreUrl(item.appLinks, getMobilePlatform());
      openExternalUrl(item.title, storeUrl);
      return;
    }

    if (item.type === "tel" && item.tel) {
      mixpanelTrack.featureClicked(item.title, "기숙사_생활안내");
      window.location.href = `tel:${item.tel}`;
    }
  };

  const handleSecondaryAppClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: DormitoryGuideItem,
  ) => {
    event.stopPropagation();
    if (!item.secondaryApp) return;

    const storeUrl = resolveAppStoreUrl(
      item.secondaryApp.appLinks,
      getMobilePlatform(),
    );
    openExternalUrl(item.secondaryApp.label, storeUrl);
  };

  const handleOpenChatBuli = () => {
    mixpanelTrack.featureClicked("챗불이", "기숙사_생활안내_히어로");
    useAIChatStore.getState().openChat();
  };

  const handleOpenShortcutEdit = () => {
    setDraftShortcutIds(shortcuts.map((item) => item.id));
    setIsShortcutSheetOpen(true);
  };

  const handleToggleDraftShortcut = (id: string) => {
    setDraftShortcutIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((entry) => entry !== id);
      }
      if (prev.length >= MAX_CUSTOM_SHORTCUT_COUNT) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSaveShortcuts = () => {
    if (draftShortcutIds.length === 0) return;
    saveCustomShortcutIds(draftShortcutIds);
    setCustomShortcutIds(draftShortcutIds);
    mixpanelTrack.featureClicked("바로가기_편집저장", "기숙사_생활안내");
  };

  const handleResetShortcuts = () => {
    clearCustomShortcutIds();
    setCustomShortcutIds(null);
    const defaultIds = getShortcutsForDorm(selectedFilter, null).map(
      (item) => item.id,
    );
    setDraftShortcutIds(defaultIds);
  };

  const handleHelpCardClick = (item: HelpCardItem) => {
    if (item.action.type === "tel") {
      mixpanelTrack.featureClicked(item.title, "기숙사_생활안내_도움카드");
      window.location.href = `tel:${item.action.tel}`;
      return;
    }
    if (item.action.type === "external") {
      openExternalUrl(item.title, item.action.url);
      return;
    }
    mixpanelTrack.featureClicked(item.title, "기숙사_생활안내_도움카드");
    setIsFacilityModalOpen(true);
  };

  const renderGuideRow = (
    item: DormitoryGuideItem,
    index: number,
    totalCount: number,
  ) => {
    const isInteractive = item.type !== "info" || Boolean(item.infoModal);
    const dormBadges = item.dorms.filter(
      (dorm): dorm is Exclude<DormitoryFilter, "all"> => dorm !== "all",
    );
    const IconComponent = FUNCTION_ICONS[item.visual] ?? FileText;

    return (
      <GuideRow
        key={item.id}
        $interactive={isInteractive}
        $hasBorder={index < totalCount - 1}
        role={isInteractive ? "button" : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        onClick={isInteractive ? () => handleItemClick(item) : undefined}
        onKeyDown={
          isInteractive
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleItemClick(item);
                }
              }
            : undefined
        }
      >
        <ListIconTile $tone={item.tileTone}>
          <IconComponent size={24} strokeWidth={1.9} aria-hidden="true" />
        </ListIconTile>

        <RowBody>
          <TitleRow>
            <RowTitle>
              {t(`guide.items.${item.id}.title`, { defaultValue: item.title })}
            </RowTitle>
            {dormBadges.map((dorm) => (
              <DormitoryBadge
                key={dorm}
                dormType={dorm}
                variant="subtle"
                size="sm"
              />
            ))}
          </TitleRow>
          <RowDescription>
            {t(`guide.items.${item.id}.description`, {
              defaultValue: item.description,
            })}
          </RowDescription>
          <ChipActionRow>
            <SourceChip>
              {renderSourceChipIcon(item.sourceChip.kind)}
              <span>{item.sourceChip.label}</span>
            </SourceChip>
            {item.secondaryApp && (
              <SecondaryButton
                type="button"
                onClick={(event) => handleSecondaryAppClick(event, item)}
              >
                <span>
                  {t("guide.installApp", {
                    label: t(`guide.items.${item.id}.secondaryAppLabel`, {
                      defaultValue: item.secondaryApp.label,
                    }),
                  })}
                </span>
                <ExternalLink size={11} strokeWidth={2.2} />
              </SecondaryButton>
            )}
          </ChipActionRow>
        </RowBody>

        {isInteractive && (
          <RowChevron size={18} strokeWidth={2} aria-hidden="true" />
        )}
      </GuideRow>
    );
  };

  const shortcutHeading =
    selectedFilter === "all"
      ? t("guide.ui.frequentAll")
      : t("guide.ui.frequentDorm", { dorm: selectedDormLabel });

  const filterCountLabel = t("guide.ui.itemCount", {
    filter: selectedDormLabel,
    count: categoryItems.length,
  });

  const activeInfoPoints = useMemo(() => {
    if (!activeInfoItem?.infoModal) return [];
    const translated = t(`guide.items.${activeInfoItem.id}.modalPoints`, {
      returnObjects: true,
      defaultValue: activeInfoItem.infoModal.points,
    });
    return Array.isArray(translated)
      ? translated.map(String)
      : activeInfoItem.infoModal.points;
  }, [activeInfoItem, t]);

  return (
    <PageWrapper>
      {!isSearching && (
        <>
          <HeroSection>
            <ChatbotHero
              role="button"
              tabIndex={0}
              onClick={handleOpenChatBuli}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleOpenChatBuli();
                }
              }}
            >
              <HeroContent>
                <HeroPill>{t("guide.ui.aiPill")}</HeroPill>
                <HeroTitle>{t("guide.ui.aiTitle")}</HeroTitle>
                <HeroSubtitle>{t("guide.ui.aiSubtitle")}</HeroSubtitle>
                <HeroAskButton
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleOpenChatBuli();
                  }}
                >
                  <span>{t("guide.ui.askBtn")}</span>
                  <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
                </HeroAskButton>
              </HeroContent>
              <HeroMascotFrame>
                <HeroMascotImage src={chatbuliLogo} alt={t("guide.items.chatbuli.shortLabel1")} />
              </HeroMascotFrame>
            </ChatbotHero>
          </HeroSection>

          <ShortcutSection>
            <ShortcutHeader>
              <ShortcutHeading>{shortcutHeading}</ShortcutHeading>
              <EditShortcutButton type="button" onClick={handleOpenShortcutEdit}>
                {t("guide.ui.editBtn")}
              </EditShortcutButton>
            </ShortcutHeader>
            <ShortcutCarousel aria-label={shortcutHeading}>
              {shortcuts.map((item) => {
                const IconComponent = FUNCTION_ICONS[item.visual] ?? FileText;
                return (
                  <ShortcutCard
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                  >
                    <ShortcutIconTile $tone={item.tileTone}>
                      <IconComponent
                        size={21}
                        strokeWidth={2}
                        color="#ffffff"
                        aria-hidden="true"
                      />
                    </ShortcutIconTile>
                    <ShortcutLabel>
                      <span>
                        {t(`guide.items.${item.id}.shortLabel1`, {
                          defaultValue: item.shortLabel[0],
                        })}
                      </span>
                      <span>
                        {t(`guide.items.${item.id}.shortLabel2`, {
                          defaultValue: item.shortLabel[1],
                        })}
                      </span>
                    </ShortcutLabel>
                  </ShortcutCard>
                );
              })}
            </ShortcutCarousel>
          </ShortcutSection>

          <CategoryTabsBar role="tablist" aria-label={t("guide.ui.tabBarAria")}>
            {DORMITORY_GUIDE_CATEGORY_TABS.map((tab) => {
              const isActive = selectedCategory === tab.category;
              return (
                <CategoryTabButton
                  key={tab.category}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  $active={isActive}
                  onClick={() => handleCategorySelect(tab.category)}
                >
                  <CategoryTabLabel $active={isActive}>
                    {t(`guide.categoryTabs.${tab.category}`, {
                      defaultValue: tab.label,
                    })}
                  </CategoryTabLabel>
                  <CategoryTabIndicator $active={isActive} />
                </CategoryTabButton>
              );
            })}
          </CategoryTabsBar>

          <FilterCountRow>
            <SlidersHorizontal size={13} strokeWidth={2} aria-hidden="true" />
            <span>{filterCountLabel}</span>
          </FilterCountRow>
        </>
      )}

      <ListSection>
        {isSearching ? (
          searchResults.length === 0 ? (
            <EmptyResultContainer>
              <EmptyState padding="24px 0 8px">
                <EmptyResultText>
                  <EmptyResultTitle>{t("guide.emptyTitle")}</EmptyResultTitle>
                  <EmptyResultDescription>
                    {t("guide.emptyDescription")}
                  </EmptyResultDescription>
                </EmptyResultText>
              </EmptyState>
              <EmptyResultActions>
                <SquareButton
                  variant="primary"
                  text={t("guide.askChatbuli")}
                  onClick={handleOpenChatBuli}
                />
                {selectedFilter !== "all" && (
                  <SquareButton
                    variant="secondary"
                    text={t("guide.showAllDorms")}
                    onClick={() => handleFilterSelect("all")}
                  />
                )}
                <SquareButton
                  variant="secondary"
                  text={t("guide.clearSearch")}
                  onClick={() => setSearchQuery("")}
                />
              </EmptyResultActions>
            </EmptyResultContainer>
          ) : (
            <TitleContentArea
              title={t("guide.searchResultTitle", {
                count: searchResults.length,
              })}
              gap="6px"
            >
              <FlatList>
                {searchResults.map((item, idx) =>
                  renderGuideRow(item, idx, searchResults.length),
                )}
              </FlatList>
            </TitleContentArea>
          )
        ) : categoryItems.length === 0 ? (
          <EmptyResultContainer>
            <EmptyState padding="16px 0">
              <EmptyResultText>
                <EmptyResultTitle>{t("guide.ui.emptyTitle")}</EmptyResultTitle>
                <EmptyResultDescription>
                  {t("guide.ui.emptyDesc")}
                </EmptyResultDescription>
              </EmptyResultText>
            </EmptyState>
            {selectedFilter !== "all" && (
              <EmptyResultActions>
                <SquareButton
                  variant="secondary"
                  text={t("guide.showAllDorms")}
                  onClick={() => handleFilterSelect("all")}
                />
              </EmptyResultActions>
            )}
          </EmptyResultContainer>
        ) : (
          <FlatList>
            {categoryItems.map((item, idx) =>
              renderGuideRow(item, idx, categoryItems.length),
            )}
          </FlatList>
        )}
      </ListSection>

      {!isSearching && (
        <HelpCardSection>
          <HelpCard>
            <HelpCardTitle>{t("guide.ui.helpTitle")}</HelpCardTitle>
            <HelpCardGrid>
              {helpCardItems.map((helpItem) => (
                <HelpCardButton
                  key={helpItem.id}
                  type="button"
                  onClick={() => handleHelpCardClick(helpItem)}
                >
                  <HelpIconCircle $tone={helpItem.tone}>
                    {helpItem.icon === "phone" ? (
                      <Phone size={20} strokeWidth={1.9} aria-hidden="true" />
                    ) : helpItem.icon === "wrench" ? (
                      <Wrench size={20} strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <MessageSquare
                        size={20}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    )}
                  </HelpIconCircle>
                  <HelpButtonTitle>
                    {t(`guide.helpCards.${helpItem.id}.title`, {
                      defaultValue: helpItem.title,
                    })}
                  </HelpButtonTitle>
                  <HelpButtonSubtitle>
                    {t(`guide.helpCards.${helpItem.id}.subtitle`, {
                      defaultValue: helpItem.subtitle,
                    })}
                  </HelpButtonSubtitle>
                </HelpCardButton>
              ))}
            </HelpCardGrid>
          </HelpCard>
        </HelpCardSection>
      )}

      <FloatingSearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        onSearch={(query) => {
          setSearchQuery(query);
          const normalized = normalizeSearchQuery(query);
          if (normalized) {
            const matchedCount = searchGuideItems(
              selectedFilter,
              normalized,
            ).length;
            mixpanelTrack.searchPerformed({
              location: "기숙사_생활안내",
              resultCount: matchedCount,
            });
          }
        }}
        onClear={() => setSearchQuery("")}
        placeholder={t("guide.searchPlaceholder")}
        ariaLabel={t("guide.searchAriaLabel")}
      />

      <CommonBottomSheet
        id="dormitory-guide-dorm-select"
        isOpen={isDormSheetOpen}
        setIsOpen={setIsDormSheetOpen}
        title={t("guide.ui.selectDormTitle")}
        subtitle={t("guide.ui.selectDormSubtitle")}
        closeButtonText={t("guide.ui.closeBtn")}
      >
        <SheetBody>
          <CandidateList>
            {DORMITORY_FILTER_OPTIONS.map((option) => {
              const isSelected = selectedFilter === option.value;
              const optionLabel = t(`guide.filters.${option.value}`, {
                defaultValue: option.label,
              });
              const optionDesc =
                option.value === "all"
                  ? t("guide.filters.allDesc")
                  : option.value === "1기숙사"
                    ? t("guide.filters.dorm1Desc")
                    : option.value === "2기숙사"
                      ? t("guide.filters.dorm2Desc")
                      : t("guide.filters.dorm3Desc");

              return (
                <CandidateButton
                  key={option.value}
                  type="button"
                  $checked={isSelected}
                  onClick={() => {
                    handleFilterSelect(option.value);
                    setIsDormSheetOpen(false);
                  }}
                >
                  <CandidateLeft>
                    <CandidateText>
                      <DormOptionTitleRow>
                        <CandidateTitle>{optionLabel}</CandidateTitle>
                        {option.value !== "all" && (
                          <DormitoryBadge
                            dormType={option.value}
                            variant="subtle"
                            size="sm"
                          />
                        )}
                      </DormOptionTitleRow>
                      <CandidateCategory>{optionDesc}</CandidateCategory>
                    </CandidateText>
                  </CandidateLeft>
                  <CheckCircle $checked={isSelected}>
                    {isSelected && <Check size={14} strokeWidth={2.6} />}
                  </CheckCircle>
                </CandidateButton>
              );
            })}
          </CandidateList>
        </SheetBody>
      </CommonBottomSheet>

      <CommonBottomSheet
        id="dormitory-guide-shortcut-edit"
        isOpen={isShortcutSheetOpen}
        setIsOpen={setIsShortcutSheetOpen}
        title={t("guide.ui.editShortcutTitle")}
        subtitle={t("guide.ui.editShortcutSubtitle", {
          max: MAX_CUSTOM_SHORTCUT_COUNT,
        })}
        closeButtonText={t("guide.ui.saveBtn")}
        onCloseClick={handleSaveShortcuts}
      >
        <SheetBody>
          <SheetToolbar>
            <SheetCountText>
              {t("guide.ui.selectedCount", {
                count: draftShortcutIds.length,
                max: MAX_CUSTOM_SHORTCUT_COUNT,
              })}
            </SheetCountText>
            <ResetButton type="button" onClick={handleResetShortcuts}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
              <span>{t("guide.ui.resetBtn")}</span>
            </ResetButton>
          </SheetToolbar>
          <CandidateList>
            {shortcutCandidates.map((item) => {
              const checked = draftShortcutIds.includes(item.id);
              const disabled =
                !checked &&
                draftShortcutIds.length >= MAX_CUSTOM_SHORTCUT_COUNT;
              const IconComponent = FUNCTION_ICONS[item.visual] ?? FileText;
              return (
                <CandidateButton
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  $checked={checked}
                  onClick={() => handleToggleDraftShortcut(item.id)}
                >
                  <CandidateLeft>
                    <CandidateIconTile $tone={item.tileTone}>
                      <IconComponent
                        size={18}
                        strokeWidth={2}
                        color="#ffffff"
                        aria-hidden="true"
                      />
                    </CandidateIconTile>
                    <CandidateText>
                      <CandidateTitle>
                        {t(`guide.items.${item.id}.title`, {
                          defaultValue: item.title,
                        })}
                      </CandidateTitle>
                      <CandidateCategory>
                        {t(`guide.categories.${item.category}`, {
                          defaultValue: item.category,
                        })}
                      </CandidateCategory>
                    </CandidateText>
                  </CandidateLeft>
                  <CheckCircle $checked={checked}>
                    {checked && <Check size={14} strokeWidth={2.6} />}
                  </CheckCircle>
                </CandidateButton>
              );
            })}
          </CandidateList>
        </SheetBody>
      </CommonBottomSheet>

      <Modal
        show={Boolean(activeInfoItem?.infoModal)}
        onClose={() => setActiveInfoItem(null)}
        title={
          activeInfoItem?.infoModal
            ? t(`guide.items.${activeInfoItem.id}.modalTitle`, {
                defaultValue: activeInfoItem.infoModal.title,
              })
            : ""
        }
        subtitle={
          activeInfoItem?.infoModal?.subtitle
            ? t(`guide.items.${activeInfoItem.id}.modalSubtitle`, {
                defaultValue: activeInfoItem.infoModal.subtitle,
              })
            : undefined
        }
        closeButtonText={t("guide.infoConfirm")}
        content={
          <InfoModalList>
            {activeInfoPoints.map((point) => (
              <InfoModalItem key={point}>{point}</InfoModalItem>
            ))}
          </InfoModalList>
        }
      />

      <Modal
        show={isFacilityModalOpen}
        onClose={() => setIsFacilityModalOpen(false)}
        title={t("guide.ui.facilityModalTitle")}
        subtitle={t("guide.ui.facilityModalSubtitle")}
        closeButtonText={t("guide.ui.closeBtn")}
        content={
          <FacilityModalActions>
            <SquareButton
              variant="secondary"
              text={t("guide.ui.facilityDorm1Btn")}
              onClick={() => {
                setIsFacilityModalOpen(false);
                openExternalUrl(
                  t("guide.ui.facilityDorm1UrlTitle"),
                  "https://portal.inu.ac.kr:444/enview/",
                );
              }}
            />
            <SquareButton
              variant="primary"
              text={t("guide.ui.facilityDorm23Btn")}
              onClick={() => {
                setIsFacilityModalOpen(false);
                openExternalUrl(
                  t("guide.ui.facilityDorm23UrlTitle"),
                  "https://edumac.kr/mon/index.do?schlType=Univ",
                );
              }}
            />
          </FacilityModalActions>
        }
      />
    </PageWrapper>
  );
}

const PageWrapper = styled.div`
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 12px 20px
    calc(${FLOATING_SEARCH_BAR_CLEARANCE} + 24px + var(--safe-area-bottom, 0px));
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
`;

const HeroSection = styled.div`
  padding-bottom: 24px;
`;

const ChatbotHero = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 16px 20px 20px;
  border-radius: 20px;
  background: ${colors.main.main1};
  cursor: pointer;
  transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.985);
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main2};
    outline-offset: 2px;
  }
`;

const HeroContent = styled.div`
  flex: 1 0 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
`;

const HeroPill = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  color: ${colors.gray.gray0};
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
`;

const HeroTitle = styled.h2`
  margin: 0;
  color: ${colors.gray.gray0};
  font-size: 18px;
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
`;

const HeroSubtitle = styled.p`
  margin: 0;
  color: ${colors.gray.gray0};
  opacity: 0.85;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  word-break: keep-all;
`;

const HeroAskButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 7px 8px 7px 12px;
  border-radius: 10px;
  background: ${colors.bg.bg1};
  color: ${colors.main.main2};
  font-size: 13px;
  font-weight: 700;
  line-height: 1.5;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.97);
  }
`;

const HeroMascotFrame = styled.div`
  width: 76px;
  height: 76px;
  border-radius: 48px;
  background: ${colors.gray.gray0};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  padding: 6px;
  box-sizing: border-box;
`;

const HeroMascotImage = styled.img`
  width: 100%;
  height: 100%;
  object-fit: contain;
`;

const ShortcutSection = styled.section`
  padding-bottom: 24px;
`;

const ShortcutHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
`;

const ShortcutHeading = styled.h3`
  margin: 0;
  color: ${colors.text.text1};
  font-size: 17px;
  font-weight: 700;
  line-height: 1.5;
  word-break: keep-all;
`;

const EditShortcutButton = styled.button`
  min-height: 36px;
  padding: 4px 6px;
  margin-right: -6px;
  color: ${colors.gray.gray500};
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  cursor: pointer;

  &:active {
    opacity: 0.7;
  }
`;

const ShortcutCarousel = styled.div`
  display: flex;
  gap: 10px;
  margin: 0 -20px;
  padding: 0 20px;
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const ShortcutCard = styled.button`
  width: 108px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  padding: 14px;
  border-radius: 16px;
  background: #f7f7f7;
  text-align: left;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.97);
  }
`;

const ShortcutIconTile = styled.div<{ $tone: GuideTileTone }>`
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: ${({ $tone }) => TILE_SOLID_BG[$tone]};
  display: flex;
  align-items: center;
  justify-content: center;
`;

const ShortcutLabel = styled.div`
  display: flex;
  flex-direction: column;
  color: ${colors.gray.gray800};
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
`;

const CategoryTabsBar = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 20px;
  margin: 0 -20px;
  padding: 0 20px;
  border-bottom: 1px solid ${colors.gray.gray200};
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const CategoryTabButton = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-top: 4px;
  flex-shrink: 0;
  cursor: pointer;
`;

const CategoryTabLabel = styled.span<{ $active: boolean }>`
  font-size: 15px;
  line-height: 1.5;
  white-space: nowrap;
  color: ${({ $active }) =>
    $active ? colors.text.text1 : colors.gray.gray500};
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
`;

const CategoryTabIndicator = styled.span<{ $active: boolean }>`
  width: 100%;
  height: 2px;
  background: ${({ $active }) => ($active ? colors.text.text1 : "transparent")};
  transition: background-color 0.16s ease;
`;

const FilterCountRow = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 14px 0 4px;
  color: ${colors.gray.gray500};
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
`;

const ListSection = styled.section`
  padding-bottom: 16px;
`;

const FlatList = styled.div`
  display: flex;
  flex-direction: column;
`;

const GuideRow = styled.div<{ $interactive: boolean; $hasBorder: boolean }>`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 0;
  border-bottom: ${({ $hasBorder }) =>
    $hasBorder ? `1px solid ${colors.gray.gray100}` : "none"};

  ${({ $interactive }) =>
    $interactive &&
    css`
      cursor: pointer;
      transition: opacity 0.12s ease;

      &:active {
        opacity: 0.72;
      }

      &:focus-visible {
        outline: 2px solid ${colors.main.main1};
        outline-offset: 2px;
        border-radius: 10px;
      }
    `}
`;

const ListIconTile = styled.div<{ $tone: GuideTileTone }>`
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: ${({ $tone }) => TILE_TINT_BG[$tone]};
  color: ${({ $tone }) => TILE_TINT_FG[$tone]};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const RowBody = styled.div`
  flex: 1 0 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  min-width: 0;
`;

const RowTitle = styled.span`
  color: ${colors.text.text1};
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

const RowDescription = styled.p`
  margin: 0;
  color: ${colors.gray.gray500};
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  word-break: keep-all;
  overflow-wrap: anywhere;
`;

const ChipActionRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`;

const SourceChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px 4px 6px;
  border-radius: 6px;
  background: ${colors.bg.bg3};
  color: ${colors.gray.gray800};
  font-size: 11px;
  font-weight: 400;
  line-height: 1.5;
`;

const SourceChipLogoBox = styled.span`
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: ${colors.bg.bg1};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
`;

const SourceChipLogoImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: contain;
`;

const SecondaryButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 6px;
  background: ${colors.gray.gray100};
  color: ${colors.gray.gray800};
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  cursor: pointer;

  &:active {
    transform: scale(0.97);
  }
`;

const RowChevron = styled(ChevronRight)`
  flex-shrink: 0;
  color: ${colors.gray.gray400};
`;

const HelpCardSection = styled.section`
  padding-bottom: 12px;
`;

const HelpCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 16px;
  border-radius: 20px;
  background: #f7f7f7;
`;

const HelpCardTitle = styled.h3`
  margin: 0;
  color: ${colors.text.text1};
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
`;

const HelpCardGrid = styled.div`
  display: flex;
  align-items: stretch;
  gap: 8px;
`;

const HelpCardButton = styled.button`
  flex: 1 0 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 6px 12px;
  border-radius: 14px;
  background: ${colors.bg.bg1};
  text-align: center;
  cursor: pointer;
  transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.97);
  }
`;

const HelpIconCircle = styled.div<{ $tone: HelpCardItem["tone"] }>`
  width: 40px;
  height: 40px;
  border-radius: 20px;
  background: ${({ $tone }) => TILE_TINT_BG[$tone]};
  color: ${({ $tone }) => TILE_TINT_FG[$tone]};
  display: flex;
  align-items: center;
  justify-content: center;
`;

const HelpButtonTitle = styled.span`
  color: ${colors.gray.gray800};
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
`;

const HelpButtonSubtitle = styled.span`
  color: ${colors.gray.gray500};
  font-size: 11px;
  font-weight: 400;
  line-height: 1.5;
  word-break: keep-all;
`;

const EmptyResultContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 20px 16px;
  background: ${colors.bg.bg2};
  border: 1px solid ${colors.gray.gray200};
  border-radius: 16px;
`;

const EmptyResultText = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
`;

const EmptyResultTitle = styled.p`
  ${typography.body1Normal}
  color: ${colors.text.text1};
  margin: 0;
  word-break: keep-all;
`;

const EmptyResultDescription = styled.p`
  ${typography.label1Normal}
  color: ${colors.text.text2};
  margin: 0;
  word-break: keep-all;
`;

const EmptyResultActions = styled.div`
  width: 100%;
  max-width: 280px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SheetBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 20px 16px;
  box-sizing: border-box;
`;

const SheetToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const SheetCountText = styled.span`
  color: ${colors.gray.gray600};
  font-size: 13px;
  font-weight: 600;
`;

const ResetButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 8px;
  color: ${colors.gray.gray600};
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    background: ${colors.gray.gray100};
  }
`;

const CandidateList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const CandidateButton = styled.button<{ $checked: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 14px 16px;
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid
    ${({ $checked }) =>
      $checked ? colors.main.main1 : colors.gray.gray200};
  background: ${({ $checked }) =>
    $checked ? colors.blue.blue100 : colors.bg.bg1};
  text-align: left;
  cursor: pointer;
  opacity: ${({ disabled }) => (disabled ? 0.45 : 1)};
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease,
    transform 0.12s cubic-bezier(0.16, 1, 0.3, 1);

  &:active:not(:disabled) {
    transform: scale(0.985);
  }
`;

const CandidateLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
`;

const CandidateIconTile = styled.div<{ $tone: GuideTileTone }>`
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: ${({ $tone }) => TILE_SOLID_BG[$tone]};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const CandidateText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const DormOptionTitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const CandidateTitle = styled.span`
  color: ${colors.text.text1};
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  word-break: keep-all;
`;

const CandidateCategory = styled.span`
  color: ${colors.gray.gray500};
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
`;

const CheckCircle = styled.span<{ $checked: boolean }>`
  width: 22px;
  height: 22px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ $checked }) =>
    $checked ? colors.main.main1 : colors.bg.bg1};
  border: 1.5px solid
    ${({ $checked }) => ($checked ? colors.main.main1 : colors.gray.gray300)};
  color: ${colors.gray.gray0};
`;

const InfoModalList = styled.ul`
  margin: 0;
  padding: 6px 0 4px 18px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 10px;
  list-style: disc;
`;

const InfoModalItem = styled.li`
  ${typography.body2Normal}
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const FacilityModalActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
`;
