import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";

import { colleges, complainDormitory, days } from "@/constants/constants";
import { StepProps } from "@/types/roommates";
import ToggleGroup from "@/components/roommate/checklist/ToggleGroup";
import SelectableChipGroup from "@/components/roommate/checklist/SelectableChipGroup";

export default function Step1BasicInfo({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea
        title={t("steps.find.dormType")}
        description={t("steps.find.dormTypeDesc")}
      >
        <ToggleGroup
          Groups={complainDormitory}
          selectedIndex={data.dormType}
          onSelect={(val) => onChange("dormType", val)}
        />
      </TitleContentArea>

      <TitleContentArea
        title={t("steps.find.absentPeriod")}
        description={t("steps.find.absentPeriodDesc")}
      >
        <SelectableChipGroup
          Groups={days}
          selectedIndices={data.dormPeriod}
          onSelect={(val) => onChange("dormPeriod", val)}
          multi={true}
        />
      </TitleContentArea>

      <TitleContentArea
        title={t("steps.find.college")}
        description={t("steps.find.collegeDesc")}
      >
        <SelectableChipGroup
          Groups={colleges}
          selectedIndices={Array.isArray(data.college) ? data.college : []}
          onSelect={(val) => onChange("college", val)}
          multi={true}
        />
      </TitleContentArea>
    </>
  );
}
