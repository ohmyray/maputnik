/** Props every extension panel receives from the host application. */
export type ExtPanelProps = {
  isOpen: boolean,
  onOpenToggle(): void,
};
