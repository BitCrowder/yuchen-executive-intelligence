import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "../src/App";
import { acceptLocalRules } from "../src/features/ai/useAiRuntimeConfig";
import "../src/styles.css";

acceptLocalRules();
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
