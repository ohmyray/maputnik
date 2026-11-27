import { useTranslation } from "react-i18next";
import { Modal } from "../../components/modals/Modal";
import type { ExtPanelProps } from "../types";
import { DataPlaneStatus } from "./DataPlaneStatus";

export const SpritePanel = (props: ExtPanelProps) => {
  const { t } = useTranslation();
  return <Modal
    data-wd-key="ext:sprites"
    isOpen={props.isOpen}
    onOpenToggle={props.onOpenToggle}
    title={t("Sprite Debug")}
  >
    <DataPlaneStatus />
    <p>{t("Browse the sprite atlas of the current style, inspect single icons, and list the icons the style references but the atlas lacks.")}</p>
    <p data-wd-key="ext:sprites.pending">{t("This panel is not implemented yet.")}</p>
  </Modal>;
};
