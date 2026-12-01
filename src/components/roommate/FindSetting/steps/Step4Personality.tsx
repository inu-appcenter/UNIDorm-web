import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";

import { organizationLevel, religion } from "@/constants/constants";
import { StepProps } from "@/types/roommates";
import ToggleGroup from "@/components/roommate/checklist/ToggleGroup";
import SelectableChipGroup from "@/components/roommate/checklist/SelectableChipGroup";

export default function Step4Personality({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea title={t("steps.find.arrangement")}>
        <ToggleGroup
          Groups={organizationLevel}
          selectedIndex={data.arrangement}
          onSelect={(val) => onChange("arrangement", val)}
        />
      </TitleContentArea>

      <TitleContentArea
        title={t("steps.find.religion")}
        description={t("steps.find.religionDesc")}
      >
        <SelectableChipGroup
          Groups={religion}
          // religion이 배열(number[])인 경우를 가정
          selectedIndices={Array.isArray(data.religion) ? data.religion : []}
          onSelect={(val) => onChange("religion", val)}
          multi={true}
        />
      </TitleContentArea>
    </>
  );
}
