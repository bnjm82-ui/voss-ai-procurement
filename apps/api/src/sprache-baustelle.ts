/** Servertexte der Baustelle (Fristen-Erinnerungen per Push und E-Mail): [Deutsch, Französisch, Italienisch, Englisch] */
import { SERVER_TEXTE } from "./sprache.js";

const T: [string, string, string, string][] = [
  ["Überfällig", "En retard", "Scaduto", "Overdue"],
  ["In {n} Tagen", "Dans {n} jours", "Tra {n} giorni", "In {n} days"],
  ["BKP {k}", "CFC {k}", "CCC {k}", "BKP {k}"],
  ["Vertragstermin überschritten", "Délai contractuel dépassé", "Termine contrattuale superato", "Contract deadline exceeded"],
  ["Vertragstermin gefährdet", "Délai contractuel compromis", "Termine contrattuale a rischio", "Contract deadline at risk"],
  ["Fertigstellung laut Werkvertrag", "Achèvement selon le contrat d'entreprise", "Ultimazione secondo il contratto d'appalto", "Completion under the works contract"],
  ["Konventionalstrafe bei der Abnahme vorbehalten", "Réserver la peine conventionnelle à la réception", "Riservare la pena convenzionale al collaudo", "Reserve the contractual penalty at handover"],
  ["Gemeinsame Prüfung und Abnahme", "Vérification commune et réception", "Verifica comune e collaudo", "Joint inspection and handover"],
  ["Ende der Garantiefrist (2 Jahre)", "Fin du délai de garantie (2 ans)", "Fine del termine di garanzia (2 anni)", "End of the warranty period (2 years)"],
  ["Solidarbürgschaft läuft ab", "Le cautionnement solidaire expire", "La fideiussione solidale scade", "Joint guarantee expires"],
  ["Verjährung der Mängelrechte (5 Jahre)", "Prescription des droits liés aux défauts (5 ans)", "Prescrizione dei diritti per difetti (5 anni)", "Limitation of defect claims (5 years)"],
  ["Mängelrüge verschicken", "Envoyer l'avis des défauts", "Inviare la notifica dei difetti", "Send notice of defects"],
  ["Mängelbehebung", "Élimination des défauts", "Eliminazione dei difetti", "Defect remedy"],
  ["{n} Fristen überfällig · {p}", "{n} délais en retard · {p}", "{n} termini scaduti · {p}", "{n} deadlines overdue · {p}"],
  ["{n} Fristen diese Woche · {p}", "{n} délais cette semaine · {p}", "{n} termini questa settimana · {p}", "{n} deadlines this week · {p}"],
  ["Fristen auf der Baustelle: {p}", "Délais sur le chantier : {p}", "Termini in cantiere: {p}", "Site deadlines: {p}"],
  ["Diese Fristen sind überfällig oder in den nächsten 7 Tagen fällig:", "Ces délais sont échus ou arrivent à échéance dans les 7 prochains jours :", "Questi termini sono scaduti o scadono nei prossimi 7 giorni:", "These deadlines are overdue or due within the next 7 days:"],
  ["Details und Rechtsgrundlagen in der App unter Baustelle → Fristen.", "Détails et bases légales dans l'app sous Chantier → Délais.", "Dettagli e basi legali nell'app sotto Cantiere → Termini.", "Details and legal basis in the app under Site → Deadlines."]
];
for (const [de, fr, it, en] of T) Object.assign(SERVER_TEXTE.fr, { [de]: fr }), Object.assign(SERVER_TEXTE.it, { [de]: it }), Object.assign(SERVER_TEXTE.en, { [de]: en });
