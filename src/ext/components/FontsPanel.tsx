import { useTranslation } from "react-i18next";
import { Modal } from "../../components/modals/Modal";
import type { ExtPanelProps } from "../types";
import { DataPlaneStatus } from "./DataPlaneStatus";

export const FontsPanel = (props: ExtPanelProps) => {
  const { t } = useTranslation();
  return <Modal
    data-wd-key="ext:fonts"
    isOpen={props.isOpen}
    onOpenToggle={props.onOpenToggle}
    title={t("Font Manager")}
  >
    <DataPlaneStatus />
    <p>{t("List the font stacks a glyph server offers, check which characters they cover, and set the glyphs URL of the current style.")}</p>
    <p data-wd-key="ext:fonts.pending">{t("This panel is not implemented yet.")}</p>
  </Modal>;
};
