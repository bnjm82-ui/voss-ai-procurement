/**
 * Hilfe-Center: Artikel und Suche. Inhalte beschreiben nur, was die App heute kann.
 * Kontaktangaben und Service-Zusagen sind Platzhalter, bis Voss sie festlegt.
 */
export interface Artikel { id: string; titel: string; kat: Kategorie; stichworte: string; kurz: string; html: string; nurServer?: boolean; }
export type Kategorie = "start" | "beschaffung" | "ki" | "daten" | "konto" | "apps" | "service";

export const KATEGORIEN: Record<Kategorie, string> = {
  start: "Erste Schritte", beschaffung: "Beschaffung & Freigaben", ki: "KI-Agenten", daten: "Daten, Import & Export",
  konto: "Konto, Rollen & Sicherheit", apps: "Handy & Desktop", service: "Support & Service"
};

const link = (ziel: string, text: string) => `<a href="#/${ziel}">${text}</a>`;
const art = (id: string) => `<a href="#/hilfe?a=${id}">`;

import { sprache } from "../i18n";
import en from "./artikel/en";
import fr from "./artikel/fr";
import it from "./artikel/it";
import type { ArtikelText } from "./artikel/typ";

export const ARTIKEL: Artikel[] = [
  {
    id: "willkommen", kat: "start", titel: "Willkommen: so ist Voss AI Procurement aufgebaut", stichworte: "überblick einstieg navigation tour start",
    kurz: "Die wichtigsten Bereiche in zwei Minuten.",
    html: `<p>Voss AI Procurement bereitet die Beschaffung im Bau vor: Agenten lesen Angebote, vergleichen Preise und schlagen eine Vergabe vor. Entschieden wird immer von Menschen, je nach Betrag auf Stufe A, B oder C.</p>
      <ul><li><b>Übersicht</b>: Lage des Projekts für Ihre Rolle (Investor, Bauherr, Planung, GU/TU, Einkauf).</li>
      <li><b>Live-Ablauf</b>: ein BKP-Paket Schritt für Schritt von der Anfrage bis zur Freigabe.</li>
      <li><b>Beschaffung</b>: alle Pakete mit Budget, Angebot, Stufe und Status.</li>
      <li><b>Bieter</b> und <b>Gebäudemodell</b>: wer liefert was, und wo im Gebäude.</li>
      <li><b>KPI &amp; Governance</b>: Kennzahlen und das Regelwerk mit den Freigabeschwellen.</li>
      <li><b>Daten &amp; Import</b>: Bieterlisten und Leistungsverzeichnisse einlesen.</li>
      <li><b>Frag das Projekt</b> (⌘K oder /): Fragen in Alltagssprache, Antworten mit Quellen.</li></ul>
      <p>Die <button class="btn sm" data-tour>Produkt-Tour</button> zeigt die Bereiche direkt in der App.</p>`
  },
  {
    id: "einrichtung", kat: "start", titel: "Ihre Firma einrichten: die vier ersten Schritte", stichworte: "onboarding einrichtung firma team einladen projekt rollen neu kunde", nurServer: true,
    kurz: "Firmendaten, Team, erstes Projekt, Rollen prüfen.",
    html: `<p>Unter ${link("start", "Einrichtung")} führt die App die Administration durch vier Schritte. Der Stand ist jederzeit sichtbar, die Reihenfolge ist frei.</p>
      <ol><li><b>Firma</b>: Name, Adresse, UID und Ansprechperson. Diese Angaben stehen z. B. auf Exporten.</li>
      <li><b>Team einladen</b>: Name, E-Mail und Rolle. Die App erzeugt ein Startpasswort, das die Person bei der ersten Anmeldung ersetzen muss. Geben Sie es getrennt von der Einladung weiter, z. B. per Telefon oder SMS.</li>
      <li><b>Erstes Projekt</b>: Projekt anlegen und die BKP-Pakete mit Budget als CSV einlesen (${art("import")}Anleitung</a>).</li>
      <li><b>Rollen und Freigaben prüfen</b>: Wer darf auf welcher Stufe freigeben, und passen die Schwellen? (${art("rollen")}Rollen</a>, ${art("stufen")}Stufen</a>)</li></ol>`
  },
  {
    id: "offline-server", kat: "start", titel: "Offline-Demo und Firmenbetrieb: der Unterschied", stichworte: "demo offline fiktiv server anmeldung beispieldaten",
    kurz: "Was gespeichert wird und was nicht.",
    html: `<p><b>Offline-Demo</b>: läuft ohne Server mit einem fiktiven Referenzprojekt (Umnutzung Büro zu 28 Business-Apartments). Alles, was Sie dort tun, bleibt nur in diesem Browser und ist eine Vorführung.</p>
      <p><b>Firmenbetrieb</b>: Sie melden sich am Server Ihrer Firma an. Projekte, Freigaben, Regelwerk und das Prüfprotokoll werden gespeichert, Rechte folgen Ihrer Rolle.</p>
      <p>Oben rechts zeigt das Schild „Fiktive Beispieldaten“, dass Sie in der Demo sind.</p>`
  },
  {
    id: "stufen", kat: "beschaffung", titel: "Freigabestufen A, B und C", stichworte: "freigabe stufe schwelle betrag eskalation regelwerk autonom genehmigung",
    kurz: "Wer ab welchem Betrag entscheidet.",
    html: `<p>Jedes BKP-Paket bekommt eine Freigabestufe. Sie richtet sich nach dem Betrag und nach Eskalationsregeln (z. B. neuer Lieferant, Engpass-Gewerk, Abweichung vom Budget).</p>
      <ul><li><b>Stufe A</b>: der Agent bereitet die Vergabe vor, der Einkauf bestätigt.</li>
      <li><b>Stufe B</b>: Einkaufsleitung oder Geschäftsleitung gibt frei.</li>
      <li><b>Stufe C</b>: nur die Geschäftsleitung gibt frei.</li></ul>
      <p>Die Schwellen und Regeln stellen Geschäftsleitung und Administration unter ${link("kpi", "KPI &amp; Governance")} ein. Jede Änderung steht im Prüfprotokoll.</p>`
  },
  {
    id: "freigeben", kat: "beschaffung", titel: "Eine Vergabe freigeben, zurückweisen oder ablehnen", stichworte: "freigeben verhandeln ablehnen begründung entscheid vergabe",
    kurz: "Der Entscheid im Live-Ablauf, Schritt 3.",
    html: `<ol><li>Öffnen Sie im ${link("flow", "Live-Ablauf")} das Paket.</li><li>Schritt 2 „Agenten“ lässt die Agenten den Preisspiegel prüfen.</li>
      <li>Schritt 3 „Freigabe“ zeigt Empfehlung, Quellen und Sicherheit. Wählen Sie <b>Freigeben</b>, <b>Zurück an Verhandlung</b> oder <b>Ablehnen</b>.</li></ol>
      <p>Für „Verhandeln“ und „Ablehnen“ verlangt die App eine kurze Begründung. Weicht Ihre Freigabe von der KI-Empfehlung ab, steht das im Prüfprotokoll. Ist ein Knopf ausgegraut, fehlt Ihrer Rolle die Stufe.</p>
      <p>Den Vergabeantrag zum Unterschreiben drucken Sie aus der Angebotskarte des Pakets (Drucken oder „Als PDF sichern“).</p>`
  },
  {
    id: "frag", kat: "ki", titel: "„Frag das Projekt“ richtig nutzen", stichworte: "frage ki claude suche chat assistent quellen kosten risiko",
    kurz: "Fragen in Alltagssprache, Antworten mit Quellen.",
    html: `<p>Öffnen Sie das Fragefeld oben oder mit ⌘K bzw. /. Gute Fragen nennen ein Paket oder ein Thema, z. B. „Welche Pakete überschreiten das Budget?“ oder „Was ist bei BKP 281 das Risiko?“.</p>
      <p>Jede Antwort zeigt den Rechenweg, die Quellen mit Link und eine Sicherheit. Im Firmenbetrieb mit KI-Zugang antwortet Claude ausschliesslich aus den Projektdaten. Ohne KI-Zugang oder offline rechnet die App die Antwort selbst und sagt das dazu.</p>`
  },
  {
    id: "angebote", kat: "ki", titel: "Angebote einlesen und analysieren lassen", stichworte: "angebot pdf csv einlesen preisspiegel analyse empfehlung bieter", nurServer: true,
    kurz: "PDF oder CSV hochladen, Agent überträgt die Positionen.",
    html: `<p>In der Angebotskarte eines Pakets laden Sie Unternehmerangebote hoch. Der Agent „Angebot lesen“ überträgt Positionen, Preise, Fristen und Vorbehalte in eine feste Struktur. Danach prüft der Agent „Analyse“ den Preisspiegel und empfiehlt einen Bieter mit Begründung.</p>
      <p>Ohne KI-Zugang lassen sich CSV-Angebote trotzdem einlesen; die Analyse folgt dann festen Regeln. Jeder KI-Lauf steht mit Kosten im KI-Protokoll unter ${link("admin", "Verwaltung")}.</p>`
  },
  {
    id: "ki-grenzen", kat: "ki", titel: "Was die KI darf und was nicht", stichworte: "ki grenzen verantwortung mensch entscheidet halluzination datenschutz budget",
    kurz: "Die KI bereitet vor, Menschen entscheiden.",
    html: `<ul><li>Die KI entscheidet nie über eine Vergabe. Sie liefert Vorschläge mit Quellen.</li>
      <li>Prüfen Sie Empfehlungen wie die Arbeit einer neuen Mitarbeiterin: plausibel, aber nicht unfehlbar.</li>
      <li>Die Geschäftsleitung kann ein monatliches KI-Budget setzen. Ist es aufgebraucht, arbeiten die Agenten regelbasiert weiter.</li></ul>`
  },
  {
    id: "import", kat: "daten", titel: "BKP-Pakete als CSV importieren", stichworte: "import csv excel bkp pakete budget vorlage spalten fehler",
    kurz: "Spalten, Vorlage und typische Fehler.",
    html: `<p>Pflichtspalten: <b>BKP</b>, <b>Bezeichnung</b>, <b>Budget</b>. Optional: Menge, Vertragsart (L, W, LW), Angebot, Kraljic (Routine, Hebel, Engpass, Strategisch), Neuer Lieferant (ja/nein), Lieferzeit Wochen, Montage KW, Quelle.</p>
      <p>Trennzeichen Semikolon oder Komma, Zeichensatz UTF-8 oder der Excel-Standard unter Windows. Die App meldet Fehler pro Zeile. Vorhandene Pakete werden aktualisiert, bereits vergebene bleiben unverändert.</p>
      <p><b>Typische Fehler</b>: Budget mit Text („ca. 50'000“), leere BKP-Nummer, zusammengeführte Zellen aus Excel. Eine Vorlage gibt es beim Import.</p>`
  },
  {
    id: "exporte", kat: "daten", titel: "Exporte: Preisspiegel, Vergaben, Vergabeantrag, alle Daten", stichworte: "export csv pdf drucken datenexport kündigung archiv",
    kurz: "Was Sie wo herausholen.",
    html: `<ul><li><b>Preisspiegel</b> je Paket und <b>alle Vergaben</b> eines Projekts als CSV (Excel-tauglich).</li>
      <li><b>Vergabeantrag</b> je Paket zum Drucken oder als PDF über den Druckdialog.</li>
      <li><b>Prüfprotokoll</b> als CSV (Einkaufsleitung, Geschäftsleitung, Administration).</li>
      <li><b>Alle Daten der Firma</b> als JSON (Administration, unter ${link("admin", "Verwaltung")}), z. B. zur Archivierung.</li></ul>`
  },
  {
    id: "rollen", kat: "konto", titel: "Rollen und Rechte", stichworte: "rolle rechte einkauf einkaufsleitung geschäftsleitung administration lesen berechtigung",
    kurz: "Wer was darf.",
    html: `<table><tbody><tr><td><b>Einkauf</b></td><td>Daten lesen und importieren, Stufe A bestätigen</td></tr>
      <tr><td><b>Einkaufsleitung</b></td><td>zusätzlich Stufe B, Projekte anlegen, Prüfprotokoll lesen</td></tr>
      <tr><td><b>Geschäftsleitung</b></td><td>zusätzlich Stufe C, Regelwerk ändern</td></tr>
      <tr><td><b>Administration</b></td><td>Benutzer, Firma, Regelwerk, Prüfprotokoll; entscheidet nie über Vergaben</td></tr>
      <tr><td><b>Nur lesen</b></td><td>Daten ansehen</td></tr></tbody></table>`
  },
  {
    id: "passwort", kat: "konto", titel: "Passwort vergessen oder Konto gesperrt", stichworte: "passwort vergessen zurücksetzen gesperrt login anmeldung zwei-faktor handy verloren", nurServer: true,
    kurz: "Wer hilft, und wie es weitergeht.",
    html: `<p>Melden Sie sich bei der Administration Ihrer Firma. Sie kann unter ${link("admin", "Verwaltung")} ein Startpasswort erzeugen oder die Zwei-Faktor-Anmeldung zurücksetzen. Das Startpasswort müssen Sie bei der nächsten Anmeldung ersetzen.</p>
      <p>Ist die einzige Administration selbst ausgesperrt, hilft der Voss-Support (${art("kontakt")}Kontakt</a>).</p>`
  },
  {
    id: "zweifaktor", kat: "konto", titel: "Zwei-Faktor-Anmeldung einrichten", stichworte: "zwei-faktor 2fa totp authenticator app code sicherheit",
    kurz: "Mit einer Authenticator-App in zwei Minuten.", nurServer: true,
    html: `<ol><li>${link("admin", "Verwaltung")} öffnen, Bereich „Zwei-Faktor-Anmeldung“.</li><li>QR-Code mit einer Authenticator-App scannen (z. B. die App Ihres Smartphones für Einmal-Codes).</li><li>Den sechsstelligen Code eingeben.</li></ol>
      <p>Die Administration kann Zwei-Faktor für alle Benutzer der Firma verlangen.</p>`
  },
  {
    id: "pruefprotokoll", kat: "konto", titel: "Das Prüfprotokoll", stichworte: "audit prüfprotokoll nachvollziehbar revision sha-256 kette",
    kurz: "Jede Freigabe nachvollziehbar.",
    html: `<p>Jede Anmeldung, Freigabe, Regeländerung, jeder Import und jede Support-Anfrage landet im Prüfprotokoll. Die Einträge sind per SHA-256 verkettet, nachträgliche Änderungen werden erkannt. Die Verwaltung zeigt an, ob die Kette intakt ist.</p>`
  },
  {
    id: "handy", kat: "apps", titel: "Auf dem Handy installieren", stichworte: "handy iphone android app installieren home-bildschirm pwa mobil unterwegs",
    kurz: "iPhone und Android, ohne App-Store.",
    html: `<ul><li><b>iPhone</b>: die Adresse in Safari öffnen, Teilen, dann „Zum Home-Bildschirm“.</li>
      <li><b>Android</b>: in Chrome das Menü öffnen, dann „App installieren“.</li></ul>
      <p>Die App startet dann ohne Browserleiste. Anmeldung und Projektdaten werden auf dem Handy nie offline gespeichert.</p>`
  },
  {
    id: "desktop", kat: "apps", titel: "Desktop-App für Windows, macOS und Linux", stichworte: "desktop windows mac linux installieren server adresse",
    kurz: "Mit dem Server Ihrer Firma verbinden.",
    html: `<p>Beim ersten Start fragt die Desktop-App nach der Adresse Ihres Firmen-Servers (nur HTTPS) oder startet die Offline-Demo. Die Wahl lässt sich später ändern.</p>`
  },
  {
    id: "kontakt", kat: "service", titel: "Support kontaktieren", stichworte: "support hilfe kontakt ticket anfrage fehler melden telefon email",
    kurz: "Anfrage aus der App oder direkt.",
    html: `<p>Am schnellsten geht es über das ${link("support", "Support-Formular")}: Die Anfrage kommt mit Ihrer Firma, Ihrer Rolle und auf Wunsch der aktuellen Ansicht beim Support an, und Sie sehen ihren Stand in der App.</p>
      <p>Bitte beschreiben Sie: was Sie tun wollten, was passiert ist, und seit wann. Ein Bildschirmfoto hilft, kann aber derzeit nicht angehängt werden; schicken Sie es auf Nachfrage per E-Mail.</p>
      <div data-kontakt></div>`
  },
  {
    id: "dringlichkeit", kat: "service", titel: "Wie dringend ist meine Anfrage?", stichworte: "dringlichkeit priorität kritisch hoch normal niedrig ausfall",
    kurz: "So ordnen Sie richtig ein.",
    html: `<table><tbody><tr><td><b>Kritisch</b></td><td>Niemand in der Firma kann arbeiten (z. B. Anmeldung für alle gestört), oder Daten scheinen falsch oder verloren.</td></tr>
      <tr><td><b>Hoch</b></td><td>Eine wichtige Funktion fällt aus und es gibt keinen Umweg, z. B. eine Freigabe mit Frist heute.</td></tr>
      <tr><td><b>Normal</b></td><td>Ein Fehler mit Umweg, oder eine Frage zur Bedienung.</td></tr>
      <tr><td><b>Niedrig</b></td><td>Wunsch oder Verbesserungsidee.</td></tr></tbody></table>
      <p>Die Reaktionszeiten je Stufe stehen in den ${art("sla")}Service-Zusagen</a>.</p>`
  },
  {
    id: "status", kat: "service", titel: "Läuft alles? Die Statusseite", stichworte: "status störung ausfall wartung verfügbarkeit langsam",
    kurz: "Server, Datenbank und KI auf einen Blick.",
    html: `<p>Die ${link("status", "Statusseite")} prüft live, ob Server, Datenbank und KI-Agenten erreichbar sind, und ob Ihr Gerät online ist. Ist der Server ganz ausgefallen, öffnet sich auch die App nicht. Dafür gibt es eine unabhängige öffentliche Statusseite, sobald Voss sie eingerichtet hat.</p>`
  },
  {
    id: "sla", kat: "service", titel: "Service-Zusagen (Entwurf)", stichworte: "sla service level verfügbarkeit reaktionszeit wartung zusage vertrag",
    kurz: "Entwurf, noch nicht verbindlich.",
    html: `<p class="entwurf"><b>Entwurf, nicht verbindlich.</b> Die Service-Zusagen werden derzeit festgelegt. Verbindlich ist allein, was in Ihrem Vertrag steht. Felder in eckigen Klammern sind noch offen.</p>
      <table><tbody><tr><td><b>Servicezeiten</b></td><td>[Wochentage und Uhrzeiten]</td></tr>
      <tr><td><b>Verfügbarkeit</b></td><td>[Zielwert in %] pro Monat, ohne angekündigte Wartungen</td></tr>
      <tr><td><b>Wartungsfenster</b></td><td>[Zeitfenster], angekündigt [Vorlauf] im Voraus</td></tr>
      <tr><td><b>Erste Reaktion</b></td><td>Kritisch [Zeit] · Hoch [Zeit] · Normal [Zeit] · Niedrig [Zeit]</td></tr>
      <tr><td><b>Datensicherung</b></td><td>[Häufigkeit], aufbewahrt [Dauer]</td></tr>
      <tr><td><b>Datenstandort</b></td><td>[Rechenzentrum / Land]</td></tr></tbody></table>`
  }
];

// Übersetzte Artikel übernehmen; deutsche Stichworte bleiben für die Suche erhalten
const UEBERSETZUNG: Record<string, ArtikelText> = { fr, it, en };
const u = UEBERSETZUNG[sprache()];
if (u) for (const a of ARTIKEL) { const x = u[a.id]; if (x) Object.assign(a, { ...x, stichworte: `${x.stichworte} ${a.stichworte}` }); }

/** Kleinbuchstaben, Umlaute ausgeschrieben, Akzente weg: „Prüfprotokoll“ findet „pruefprotokoll“ und umgekehrt */
export function normiere(s: string): string {
  return s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
}

/** Volltextsuche: alle Wörter müssen vorkommen; Titel zählt mehr als Stichworte, Stichworte mehr als Text. */
export function suche(q: string, L: Artikel[] = ARTIKEL): Artikel[] {
  const w = normiere(q).split(/[^a-z0-9]+/).filter(x => x.length > 1);
  if (!w.length) return L;
  const T = L.map(a => ({ a, t: normiere(a.titel), s: normiere(a.stichworte + " " + a.kurz), h: normiere(a.html) }));
  return T.map(x => {
    let p = 0;
    for (const v of w) {
      const s = (x.t.includes(v) ? 6 : 0) + (x.s.includes(v) ? 3 : 0) + (x.h.includes(v) ? 1 : 0);
      if (!s) return { a: x.a, p: -1 };
      p += s;
    }
    return { a: x.a, p };
  }).filter(x => x.p > 0).sort((a, b) => b.p - a.p).map(x => x.a);
}
