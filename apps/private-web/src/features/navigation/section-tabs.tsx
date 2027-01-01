"use client";
import { createContext, useContext, type ComponentProps } from "react";
import { NavigationTabs } from "@ice24/ui";
import type { NavDestination } from "./destinations";

export const MenuDestinations = createContext<readonly NavDestination[]>([]);

/** Every visible tab must have its own equivalent link in the current menu. */
export function SectionTabs({
  destinations,
  ...props
}: ComponentProps<typeof NavigationTabs> & { destinations: readonly string[] }) {
  const menu = useContext(MenuDestinations);
  const covered =
    destinations.length === props.items.length &&
    destinations.every((key) => menu.some((item) => item.key === key));
  return <NavigationTabs {...props} className={covered ? "shell-covered-tabs" : undefined} />;
}
