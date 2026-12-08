"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

const ThemeSwitcher = () => {
  // false during SSR and hydration, true on the client afterwards
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const { theme, setTheme, resolvedTheme: systemResolvedTheme } = useTheme();
  const t = useTranslations();

  // If theme is "system" or undefined, use the system preference
  const followsSystem = !theme || theme === "system";
  const resolvedTheme = followsSystem ? systemResolvedTheme || "light" : theme;

  useEffect(() => {
    // Set the theme to the actual system value
    if (mounted && followsSystem) {
      setTheme(systemResolvedTheme || "light");
    }
  }, [mounted, followsSystem, systemResolvedTheme, setTheme]);

  if (!mounted) {
    return null;
  }

  const ICON_SIZE = 16;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size={"sm"}>
          {resolvedTheme === "light" ? (
            <Sun
              key="light"
              size={ICON_SIZE}
              className={"text-muted-foreground"}
            />
          ) : (
            <Moon
              key="dark"
              size={ICON_SIZE}
              className={"text-muted-foreground"}
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-content" align="start">
        <DropdownMenuRadioGroup
          value={resolvedTheme}
          onValueChange={(e) => setTheme(e)}
        >
          <DropdownMenuRadioItem className="flex gap-2 py-4 sm:py-2" value="light">
            <Sun size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>{t("theme.light")}</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2 py-4 sm:py-2" value="dark">
            <Moon size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>{t("theme.dark")}</span>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export { ThemeSwitcher };
