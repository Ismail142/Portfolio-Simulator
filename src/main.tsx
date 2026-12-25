import { ConfirmationProvider } from "./components/Confirmation";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { PreferencesProvider, usePreferences } from "./Preferences";
import { CloudSession } from "./CloudSession";
import "./cloud.css";
import "./feedback.css";
import "./motion.css";
import { FeedbackToaster, PageErrorBoundary } from "./Feedback";

function ThemedApp() {
  const { resolvedTheme } = usePreferences();
  return <><FeedbackToaster theme={resolvedTheme} /><App /></>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PageErrorBoundary fullPage><ConfirmationProvider><CloudSession><PreferencesProvider><ThemedApp /></PreferencesProvider></CloudSession></ConfirmationProvider></PageErrorBoundary>
  </StrictMode>,
);
