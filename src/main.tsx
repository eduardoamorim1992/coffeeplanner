import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Aplica o tema salvo (padrão: escuro) antes do primeiro render, para que
// telas fora do layout principal (carregamento, 404) já abram no tema certo.
try {
  const saved = localStorage.getItem("theme");
  document.documentElement.classList.toggle("dark", saved !== "light");
} catch {
  document.documentElement.classList.add("dark");
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* deploy sem HTTPS ou bloqueio do navegador */
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
