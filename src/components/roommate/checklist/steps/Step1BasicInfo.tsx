import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";
import SelectableChipGroup from "../SelectableChipGroup";
import ToggleGroup from "../ToggleGroup";
import { colleges, days, dormitory } from "@/constants/constants";
import { StepProps } from "@/types/roommates";

export default function Step1BasicInfo({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea
        title={t("steps.checklist.dormType")}
        description={t("steps.checklist.dormTypeDesc")}
      >
        <ToggleGroup
          Groups={dormitory}
          selectedIndex={data.dormType}
          onSelect={(val) => onChange("dormType", val)}
          disabled={true}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.stayPeriod")}>
        <SelectableChipGroup
          Groups={days}
          selectedIndices={data.dormPeriod}
          onSelect={(val) => onChange("dormPeriod", val)}
          multi={true}
        />
      </TitleContentArea>
      <TitleContentArea
        title={t("steps.checklist.college")}
        description={t("steps.checklist.collegeDesc")}
      >
        <SelectableChipGroup
          Groups={colleges}
          selectedIndex={data.college}
          onSelect={(val) => onChange("college", val)}
          disabled={true}
        />
      </TitleContentArea>
    </>
  );
}
