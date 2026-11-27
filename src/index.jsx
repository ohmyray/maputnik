import { IconContext } from "react-icons";
import { createRoot } from "react-dom/client";

import "./favicon.ico";
import "./styles/index.scss";
import "./i18n";
// MYGO-SEAM:begin desktop runtime (reads ?api=&token= before React mounts)
import "./ext/bootstrap";
// MYGO-SEAM:end
import { App } from "./components/App";

const root = createRoot(document.querySelector("#app"));
root.render(
  <IconContext.Provider value={{className: "react-icons"}}>
    <App/>
  </IconContext.Provider>
);

// Hide the loader.
document.querySelector(".loading").style.display = "none";
