import type { ThemeMode } from "@fransek/start/theme";
import { useThemeMode } from "@fransek/start/theme";
import { ToggleGroup } from "@fransek/ui/toggle-group";
import { Tooltip } from "@fransek/ui/tooltip";
import { Monitor, Moon, Sun } from "lucide-react";
import { useHeaderTranslations } from "../lib/translations";

const OPTIONS = [
  { mode: "light", labelKey: "themeLight", Icon: Sun },
  { mode: "dark", labelKey: "themeDark", Icon: Moon },
  { mode: "auto", labelKey: "themeAuto", Icon: Monitor },
] as const;

export function ThemeToggle() {
  const t = useHeaderTranslations();
  const [mode, setMode] = useThemeMode();

  return (
    <ToggleGroup<ThemeMode>
      aria-label={t.themeLabel}
      value={mode ? [mode] : []}
      // Pressing the active item would empty the group; a theme is always set.
      onValueChange={(value) => {
        const next = value.at(0);
        if (next) setMode(next);
      }}
    >
      {OPTIONS.map(({ mode: option, labelKey, Icon }) => (
        <Tooltip
          key={option}
          trigger={
            <ToggleGroup.Item
              value={option}
              aria-label={t[labelKey]}
              size="icon-sm"
              variant={(state) => (state.pressed ? "secondary" : "ghost")}
            >
              <Icon className="size-4" />
            </ToggleGroup.Item>
          }
        >
          {t[labelKey]}
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
