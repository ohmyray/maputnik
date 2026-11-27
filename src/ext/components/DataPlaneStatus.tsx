import classnames from "classnames";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch, desktopRuntime } from "../runtime";

type Health = {
  version: string,
  port: number,
};

type StatusState =
  | { kind: "checking" }
  | { kind: "absent" }
  | { kind: "connected", health: Health }
  | { kind: "failed", message: string };

/**
 * Reports whether the loopback data plane is reachable. Every extension panel
 * shows it, so a broken bridge is visible instead of silent.
 */
export const DataPlaneStatus = () => {
  const { t } = useTranslation();
  const [state, setState] = useState<StatusState>(
    desktopRuntime() ? { kind: "checking" } : { kind: "absent" }
  );

  useEffect(() => {
    if (!desktopRuntime()) {
      return;
    }
    let cancelled = false;
    apiFetch<Health>("/api/health")
      .then(health => {
        if (!cancelled) {
          setState({ kind: "connected", health });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : String(error);
          setState({ kind: "failed", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  let message: string;
  switch (state.kind) {
    case "checking":
      message = t("Connecting to the local data plane…");
      break;
    case "absent":
      message = t("The local data plane is only available in the desktop app.");
      break;
    case "connected":
      message = t("Local data plane connected (v{{version}}, port {{port}})", {
        version: state.health.version,
        port: state.health.port,
      });
      break;
    case "failed":
      message = t("Local data plane unavailable: {{message}}", { message: state.message });
      break;
  }

  return <p
    className={classnames("maputnik-ext-data-plane", {
      "maputnik-inline-error": state.kind === "failed",
    })}
    data-wd-key="ext.data-plane-status"
  >
    {message}
  </p>;
};
