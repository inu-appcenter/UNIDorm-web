import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";
import ToggleGroup from "@/components/roommate/checklist/ToggleGroup";
import {
  smokingDisplay,
  snoringDisplay,
  toothgrindingDisplay,
  isLightSleeper,
} from "@/constants/constants";
import { StepProps } from "@/types/roommates";

export default function Step2LifeStyle({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea title={t("steps.find.smoking")}>
        <ToggleGroup
          Groups={smokingDisplay}
          selectedIndex={data.smoking}
          onSelect={(val) => onChange("smoking", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.find.snoring")}>
        <ToggleGroup
          Groups={snoringDisplay}
          selectedIndex={data.snoring}
          onSelect={(val) => onChange("snoring", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.find.toothgrinding")}>
        <ToggleGroup
          Groups={toothgrindingDisplay}
          selectedIndex={data.toothGrind}
          onSelect={(val) => onChange("toothGrind", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.find.lightSleeper")}>
        <ToggleGroup
          Groups={isLightSleeper}
          selectedIndex={data.sleeper}
          onSelect={(val) => onChange("sleeper", val)}
        />
      </TitleContentArea>
    </>
  );
}
