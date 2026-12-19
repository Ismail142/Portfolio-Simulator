import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { CloudSession } from "./CloudSession";
import "./cloud.css";
import "./feedback.css";
import { FeedbackToaster, PageErrorBoundary } from "./Feedback";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FeedbackToaster />
    <PageErrorBoundary fullPage><CloudSession><App /></CloudSession></PageErrorBoundary>
  </StrictMode>,
);
