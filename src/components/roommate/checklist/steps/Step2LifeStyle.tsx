import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";
import SelectableChipGroup from "../SelectableChipGroup";
import ToggleGroup from "../ToggleGroup";
import {
  organizationLevel,
  religion,
  smokingDisplay,
  snoringDisplay,
  toothgrindingDisplay,
} from "@/constants/constants";
import { StepProps } from "@/types/roommates";

export default function Step2LifeStyle({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea title={t("steps.checklist.smoking")}>
        <ToggleGroup
          Groups={smokingDisplay}
          selectedIndex={data.smoking}
          onSelect={(val) => onChange("smoking", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.snoring")}>
        <ToggleGroup
          Groups={snoringDisplay}
          selectedIndex={data.snoring}
          onSelect={(val) => onChange("snoring", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.toothgrinding")}>
        <ToggleGroup
          Groups={toothgrindingDisplay}
          selectedIndex={data.toothGrind}
          onSelect={(val) => onChange("toothGrind", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.checklist.arrangement")}>
        <ToggleGroup
          Groups={organizationLevel}
          selectedIndex={data.arrangement}
          onSelect={(val) => onChange("arrangement", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.religion")}>
        <SelectableChipGroup
          Groups={religion}
          selectedIndex={data.religion}
          onSelect={(val) => onChange("religion", val)}
        />
      </TitleContentArea>
    </>
  );
}
