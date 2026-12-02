import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getLang, setLang } from "./i18n";
import "./styles.css";

setLang(getLang());
createRoot(document.getElementById("app")!).render(<App />);
