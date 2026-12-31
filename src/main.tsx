import { createRoot } from "react-dom/client";
import "./index.css";

// Do not mount account, billing or real quote providers in practice mode.
const root = createRoot(document.getElementById("root")!);
const practice = /^\/(private-demo|demo)\/?$/.test(location.pathname);
void (practice ? import("./pages/Practice") : import("./App")).then(({default: Screen}) => {
  root.render(<Screen />);
});
