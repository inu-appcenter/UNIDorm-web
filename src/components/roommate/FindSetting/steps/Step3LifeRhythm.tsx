import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";
import ToggleGroup from "@/components/roommate/checklist/ToggleGroup";
import { bedtime, showerDuration, showertime } from "@/constants/constants";
import { StepProps } from "@/types/roommates";

export default function Step3LifeRhythm({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea title={t("steps.find.showerTime")}>
        <ToggleGroup
          Groups={showertime}
          selectedIndex={data.showerHour}
          onSelect={(val) => onChange("showerHour", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.find.showerDuration")}>
        <ToggleGroup
          Groups={showerDuration}
          selectedIndex={data.showerTime}
          onSelect={(val) => onChange("showerTime", val)}
        />
      </TitleContentArea>

      <TitleContentArea title={t("steps.find.bedtime")}>
        <ToggleGroup
          Groups={bedtime}
          selectedIndex={data.bedTime}
          onSelect={(val) => onChange("bedTime", val)}
        />
      </TitleContentArea>
    </>
  );
}
