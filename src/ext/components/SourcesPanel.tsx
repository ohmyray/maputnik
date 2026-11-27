import { useTranslation } from "react-i18next";
import { Modal } from "../../components/modals/Modal";
import type { ExtPanelProps } from "../types";
import { DataPlaneStatus } from "./DataPlaneStatus";

export const SourcesPanel = (props: ExtPanelProps) => {
  const { t } = useTranslation();
  return <Modal
    data-wd-key="ext:sources"
    isOpen={props.isOpen}
    onOpenToggle={props.onOpenToggle}
    title={t("Local Data Sources")}
  >
    <DataPlaneStatus />
    <p>{t("Tilesets kept on this machine, with probing, insertion into the style, and import or export of the whole library.")}</p>
    <p data-wd-key="ext:sources.pending">{t("This panel is not implemented yet.")}</p>
  </Modal>;
};
