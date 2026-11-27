import type { ComponentType } from "react";
import { MdImage, MdStorage, MdSwapHoriz, MdTextFields } from "react-icons/md";
import { FontsPanel } from "./components/FontsPanel";
import { ProxyPanel } from "./components/ProxyPanel";
import { SourcesPanel } from "./components/SourcesPanel";
import { SpritePanel } from "./components/SpritePanel";
import type { ExtPanelProps } from "./types";

export type ExtPanel = {
  /** Key of the panel in `AppState.isOpen`. */
  key: string,
  /** English source string, translated by the caller. */
  title: string,
  icon: ComponentType,
  Panel: ComponentType<ExtPanelProps>,
};

/** Panels this fork adds to the editor. */
export const extPanels: ExtPanel[] = [
  { key: "extSources", title: "Local Data Sources", icon: MdStorage, Panel: SourcesPanel },
  { key: "extSprites", title: "Sprite Debug", icon: MdImage, Panel: SpritePanel },
  { key: "extFonts", title: "Font Manager", icon: MdTextFields, Panel: FontsPanel },
  { key: "extProxy", title: "Request Proxy", icon: MdSwapHoriz, Panel: ProxyPanel },
];

/** All extension panels closed, to spread into the initial `AppState`. */
export const extModalState: Record<string, boolean> = Object.fromEntries(
  extPanels.map(panel => [panel.key, false])
);

/** Renders every extension panel, wired to the given modal state accessors. */
export const renderExtPanels = (
  isOpen: (key: string) => boolean,
  toggle: (key: string) => void,
) => extPanels.map(({ key, Panel }) => (
  <Panel key={key} isOpen={isOpen(key)} onOpenToggle={() => toggle(key)} />
));
