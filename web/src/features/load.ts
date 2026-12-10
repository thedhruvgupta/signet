import type { ReactElement } from "react";
import type { Job } from "../api";

export type FeatureScreen = (props: { job: Job }) => ReactElement;

type FeatureModule = {
  featureId?: string;
  FeatureScreen?: FeatureScreen;
};

const modules = import.meta.glob("./*.tsx", { eager: true }) as Record<string, FeatureModule>;

const screens = new Map<string, FeatureScreen>();
for (const mod of Object.values(modules)) {
  if (mod.featureId && mod.FeatureScreen) screens.set(mod.featureId, mod.FeatureScreen);
}

export function featureScreen(id: string) {
  return screens.get(id);
}
