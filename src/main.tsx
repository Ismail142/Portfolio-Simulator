import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { CloudSession } from "./CloudSession";
import "./cloud.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CloudSession><App /></CloudSession>
  </StrictMode>,
);
