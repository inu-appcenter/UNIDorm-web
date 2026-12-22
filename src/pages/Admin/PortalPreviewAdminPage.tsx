import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import styled from "styled-components";
import useUserStore from "@/stores/useUserStore";
import { useUserRole } from "@/hooks/useUserRole";
import { useSetHeader } from "@/hooks/useSetHeader";
import { colors, typography } from "@/styles/tokens";
import { PATHS } from "@/constants/paths";
import ArrowRight from "@/assets/arrow-right.svg";

type PreviewCategory =
  | "ALL"
  | "입사서약서 · 사생정보조회"
  | "홈 시즌 포털 유도 카드"
  | "기숙사 합격조회"
  | "모바일 사생증";

interface PortalPreviewItem {
  label: string;
  description: string;
  path: string;
  category: Exclude<PreviewCategory, "ALL">;
}

const PREVIEW_CATEGORIES: Array<{ key: PreviewCategory; label: string }> = [
  { key: "ALL", label: "전체" },
  { key: "입사서약서 · 사생정보조회", label: "서약서·사생정보" },
  { key: "홈 시즌 포털 유도 카드", label: "홈 시즌 카드" },
  { key: "기숙사 합격조회", label: "합격조회" },
  { key: "모바일 사생증", label: "모바일 사생증" },
];

const PREVIEW_ITEMS: PortalPreviewItem[] = [
  // 입사서약서 · 사생정보조회
  {
    label: "입사서약서 미제출",
    description: "서약서 원문과 동의·제출 버튼 전환 흐름을 확인해요.",
    path: `${PATHS.DORMITORY_INFO}?preview_dorm=pledge_unsubmitted&tab=pledge`,
    category: "입사서약서 · 사생정보조회",
  },
  {
    label: "입사서약서 제출 완료",
    description: "제출 완료 배지와 동의 일시 표시를 확인해요.",
    path: `${PATHS.DORMITORY_INFO}?preview_dorm=pledge_submitted&tab=pledge`,
    category: "입사서약서 · 사생정보조회",
  },
  {
    label: "사생정보 전체 탭",
    description: "상벌점·입퇴사·공공요금·납부·신청·학적·주소 탭을 확인해요.",
    path: `${PATHS.DORMITORY_INFO}?preview_dorm=resident&tab=reward`,
    category: "입사서약서 · 사생정보조회",
  },
  {
    label: "비사생 (학적 정보만)",
    description: "사생 이력이 없는 학생의 안내 화면을 확인해요.",
    path: `${PATHS.DORMITORY_INFO}?preview_dorm=non_resident`,
    category: "입사서약서 · 사생정보조회",
  },

  // 홈 시즌 포털 유도 카드
  {
    label: "합격 결과 확인 카드",
    description: "합격 발표 공지 감지 시 홈 상단에 뜨는 카드를 확인해요.",
    path: `${PATHS.HOME}?preview_season_prompt=pass`,
    category: "홈 시즌 포털 유도 카드",
  },
  {
    label: "입사서약서 제출 여부 확인 카드 (미확인)",
    description: "서약서 조회 전 학생에게 보이는 확인형 문구예요.",
    path: `${PATHS.HOME}?preview_season_prompt=pledge`,
    category: "홈 시즌 포털 유도 카드",
  },
  {
    label: "입사서약서 제출 카드 (미제출 확정)",
    description: "캐시에서 미동의가 확인된 학생에게 보이는 문구예요.",
    path: `${PATHS.HOME}?preview_season_prompt=pledge_unsubmitted`,
    category: "홈 시즌 포털 유도 카드",
  },
  {
    label: "모바일 사생증 확인 카드",
    description: "서약서 제출 완료 후 사생증으로 이어지는 카드를 확인해요.",
    path: `${PATHS.HOME}?preview_season_prompt=card`,
    category: "홈 시즌 포털 유도 카드",
  },
  {
    label: "사생증 발급·갱신 모달",
    description: "홈 진입 시 뜨는 사생증 발급·갱신 모달을 확인해요.",
    path: `${PATHS.HOME}?preview_dorm_prompt=true`,
    category: "홈 시즌 포털 유도 카드",
  },

  // 기숙사 합격조회
  {
    label: "합격",
    description: "배정 호실, 기숙사비 납부, 룸메이트 매칭 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=passed`,
    category: "기숙사 합격조회",
  },
  {
    label: "불합격",
    description: "불합격 판정 안내와 신청 내역 요약 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=failed`,
    category: "기숙사 합격조회",
  },
  {
    label: "조회 기간 외",
    description: "조회 기간이 아닐 때 ERP 안내 문구 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=out_of_term`,
    category: "기숙사 합격조회",
  },
  {
    label: "정보 없음",
    description: "합격 정보가 없을 때 포털 확인 가이드 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=empty`,
    category: "기숙사 합격조회",
  },
  {
    label: "입사 취소",
    description: "입사 취소 상태 표시 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=cancelled`,
    category: "기숙사 합격조회",
  },
  {
    label: "중도 퇴사",
    description: "중도 퇴사 상태 표시 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=withdrawn`,
    category: "기숙사 합격조회",
  },
  {
    label: "웹 브라우저 미지원 안내",
    description: "일반 웹 브라우저에서 앱 유도 안내 화면을 확인해요.",
    path: `${PATHS.DORMITORY_PASS}?preview_pass=web_only`,
    category: "기숙사 합격조회",
  },

  // 모바일 사생증
  {
    label: "정상 사생증",
    description: "활성 모바일 사생증 카드와 동기화 화면을 확인해요.",
    path: `${PATHS.DORMITORY_CARD}?preview=true`,
    category: "모바일 사생증",
  },
  {
    label: "과거 학기 만료",
    description: "과거 학기 이력으로 만료 차단된 화면을 확인해요.",
    path: `${PATHS.DORMITORY_CARD}?preview=true&status=past_record`,
    category: "모바일 사생증",
  },
  {
    label: "퇴사 처리 차단",
    description: "퇴사 처리된 사생의 차단 안내 화면을 확인해요.",
    path: `${PATHS.DORMITORY_CARD}?preview=true&status=terminated`,
    category: "모바일 사생증",
  },
  {
    label: "호실 미배정 · 비사생",
    description: "호실이 없거나 비사생인 상태의 안내 화면을 확인해요.",
    path: `${PATHS.DORMITORY_CARD}?preview=true&status=unassigned`,
    category: "모바일 사생증",
  },
];

export default function PortalPreviewAdminPage() {
  const navigate = useNavigate();
  const { tokenInfo, isLoading } = useUserStore();
  const { isAdmin } = useUserRole();
  const [selectedCategory, setSelectedCategory] = useState<PreviewCategory>("ALL");

  useEffect(() => {
    if (!isLoading && (!tokenInfo.accessToken || !isAdmin)) {
      navigate(PATHS.HOME);
    }
  }, [isAdmin, isLoading, navigate, tokenInfo.accessToken]);

  useSetHeader({ title: "포털 화면 목업" });

  const groupedSections = useMemo(() => {
    const filtered =
      selectedCategory === "ALL"
        ? PREVIEW_ITEMS
        : PREVIEW_ITEMS.filter((item) => item.category === selectedCategory);

    const groups = new Map<Exclude<PreviewCategory, "ALL">, PortalPreviewItem[]>();
    for (const item of filtered) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [selectedCategory]);

  return (
    <PageRoot>
      <Container>
        <IntroBox>
          <IntroTitle>포털 데이터 없이 화면 상태 확인</IntroTitle>
          <IntroDescription>
            실제 학교 포털 요청을 보내지 않고 입사서약서, 사생정보, 합격조회, 모바일 사생증, 홈 시즌 카드를 목업 데이터로 열어볼 수 있어요.
          </IntroDescription>
        </IntroBox>

        <FilterRow role="tablist" aria-label="목업 화면 카테고리">
          {PREVIEW_CATEGORIES.map((category) => (
            <FilterChip
              key={category.key}
              type="button"
              role="tab"
              aria-selected={selectedCategory === category.key}
              $active={selectedCategory === category.key}
              onClick={() => setSelectedCategory(category.key)}
            >
              {category.label}
            </FilterChip>
          ))}
        </FilterRow>

        <SectionStack>
          {groupedSections.map(([category, items]) => (
            <SectionBlock key={category}>
              <SectionHeader>
                <SectionTitle>{category}</SectionTitle>
                <SectionCount>{items.length}개</SectionCount>
              </SectionHeader>
              <CardGrid>
                {items.map((item) => (
                  <PreviewCard
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                  >
                    <CardText>
                      <CardTitle>{item.label}</CardTitle>
                      <CardDescription>{item.description}</CardDescription>
                    </CardText>
                    <ArrowIcon src={ArrowRight} alt="" aria-hidden="true" />
                  </PreviewCard>
                ))}
              </CardGrid>
            </SectionBlock>
          ))}
        </SectionStack>
      </Container>
    </PageRoot>
  );
}

const PageRoot = styled.div`
  width: 100%;
  box-sizing: border-box;
`;

const Container = styled.div`
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 16px 16px calc(40px + var(--safe-area-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-sizing: border-box;
`;

const IntroBox = styled.section`
  padding: 18px 20px;
  border-radius: 16px;
  background: ${colors.bg.bg1};
  border: 1px solid ${colors.gray.gray100};
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const IntroTitle = styled.h2`
  ${typography.headline1}
  color: ${colors.text.text1};
  margin: 0;
  word-break: keep-all;
`;

const IntroDescription = styled.p`
  ${typography.label1Normal}
  color: ${colors.text.text2};
  margin: 0;
  word-break: keep-all;
`;

const FilterRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const FilterChip = styled.button<{ $active: boolean }>`
  ${typography.label2}
  font-weight: 600;
  flex-shrink: 0;
  min-height: 36px;
  padding: 8px 14px;
  border-radius: 18px;
  border: 1px solid ${({ $active }) => ($active ? colors.main.main1 : colors.gray.gray200)};
  background: ${({ $active }) => ($active ? colors.blue.blue100 : colors.bg.bg1)};
  color: ${({ $active }) => ($active ? colors.main.main2 : colors.text.text2)};
  cursor: pointer;
  white-space: nowrap;
  transition:
    transform 0.14s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.14s ease,
    border-color 0.14s ease;

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: 2px;
  }
`;

const SectionStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
`;

const SectionBlock = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 0 2px;
`;

const SectionTitle = styled.h3`
  ${typography.headline2}
  color: ${colors.text.text1};
  margin: 0;
`;

const SectionCount = styled.span`
  ${typography.caption1}
  font-weight: 600;
  color: ${colors.text.text3};
`;

const CardGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
`;

const PreviewCard = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid ${colors.gray.gray100};
  background: ${colors.bg.bg1};
  text-align: left;
  cursor: pointer;
  appearance: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
  transition:
    transform 0.14s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.14s ease;

  &:active {
    transform: scale(0.985);
    background: ${colors.bg.bg2};
  }

  &:focus-visible {
    outline: 2px solid ${colors.main.main1};
    outline-offset: -2px;
  }
`;

const CardText = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const CardTitle = styled.span`
  ${typography.body1Normal}
  color: ${colors.text.text1};
  word-break: keep-all;
`;

const CardDescription = styled.span`
  ${typography.label2}
  color: ${colors.text.text2};
  line-height: 1.4;
  word-break: keep-all;
`;

const ArrowIcon = styled.img`
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  opacity: 0.7;
  pointer-events: none;
`;
