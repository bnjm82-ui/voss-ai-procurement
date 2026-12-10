import "./styles/app.css";
import "@fontsource-variable/inter";
import "./styles/produkt.css";
import "./styles/design.css";
import { starte } from "./start";

starte().catch(e => {
  console.error(e);
  const v = document.querySelector("#view");
  if (v) v.innerHTML = `<div class="card"><h3>Die Anwendung konnte nicht starten</h3><p class="sub">Bitte Seite neu laden. Besteht das Problem weiter, die Administration informieren.</p></div>`;
});
