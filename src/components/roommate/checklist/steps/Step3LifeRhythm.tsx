import { useTranslation } from "react-i18next";
import TitleContentArea from "../../../common/TitleContentArea";
import ToggleGroup from "../ToggleGroup";
import {
  bedtime,
  isLightSleeper,
  showerDuration,
  showertime,
} from "@/constants/constants";
import { StepProps } from "@/types/roommates";

export default function Step3LifeRhythm({ data, onChange }: StepProps) {
  const { t } = useTranslation("roommate");

  return (
    <>
      <TitleContentArea title={t("steps.checklist.lightSleeper")}>
        <ToggleGroup
          Groups={isLightSleeper}
          selectedIndex={data.sleeper}
          onSelect={(val) => onChange("sleeper", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.showerTime")}>
        <ToggleGroup
          Groups={showertime}
          selectedIndex={data.showerHour}
          onSelect={(val) => onChange("showerHour", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.showerDuration")}>
        <ToggleGroup
          Groups={showerDuration}
          selectedIndex={data.showerTime}
          onSelect={(val) => onChange("showerTime", val)}
        />
      </TitleContentArea>
      <TitleContentArea title={t("steps.checklist.bedtime")}>
        <ToggleGroup
          Groups={bedtime}
          selectedIndex={data.bedTime}
          onSelect={(val) => onChange("bedTime", val)}
        />
      </TitleContentArea>
    </>
  );
}
