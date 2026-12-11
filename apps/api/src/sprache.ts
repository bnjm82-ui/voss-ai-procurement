/**
 * Sprachen auf dem Server: Exporte (CSV), regelbasierte Analyse und Anweisung an die KI.
 * Die Oberfläche übersetzt sich selbst (apps/web/src/i18n); hier nur, was der Server als Text erzeugt.
 * Schweizer Fachbegriffe: BKP = CFC (FR) = CCC (IT); SIA-Normen bleiben gleich.
 */
export type Sprache = "de" | "fr" | "it" | "en";
export const sprache = (s: unknown): Sprache => (typeof s === "string" && ["de", "fr", "it", "en"].includes(s.slice(0, 2).toLowerCase()) ? (s.slice(0, 2).toLowerCase() as Sprache) : "de");

/** Anweisung an die KI, in welcher Sprache sie schreibt */
export const KI_SPRACHE: Record<Sprache, string> = {
  de: "Schreibe auf Deutsch (Schweiz, ohne ß).",
  fr: "Schreibe auf Französisch (Schweiz). Nenne den Baukostenplan CFC statt BKP (gleiche Nummern), Kalenderwochen als « sem. ». Beträge in CHF mit Apostroph als Tausendertrennzeichen, Dezimalkomma.",
  it: "Schreibe auf Italienisch (Schweiz). Nenne den Baukostenplan CCC statt BKP (gleiche Nummern), Kalenderwochen als « sett. ». Beträge in CHF mit Apostroph als Tausendertrennzeichen, Dezimalkomma.",
  en: "Schreibe auf Englisch. Nenne den Baukostenplan BKP (Swiss construction cost code) mit Nummer, Kalenderwochen als « CW ». Beträge in CHF mit Apostroph als Tausendertrennzeichen, Dezimalpunkt."
};

const T: Record<Exclude<Sprache, "de">, Record<string, string>> = {
  fr: {
    "Freigegeben": "Validé",
    "Zurück an Verhandlung": "Retour à la négociation",
    "Abgelehnt, Neuausschreibung": "Refusé, nouvel appel d'offres",
    "an {b}": "à {b}",
    "Guten Tag {n}": "Bonjour {n}",
    "Projekt": "Projet",
    "Stufe {s}, entschieden von {p}.": "Niveau {s}, décidé par {p}.",
    "Die Bestellung kann jetzt ausgelöst werden (Export für Abacus/SAP in der Verwaltung).": "La commande peut maintenant être passée (export pour Abacus/SAP dans l'administration).",
    "Freigabe wartet: BKP {k} {n} (Stufe {s})": "Validation en attente : CFC {k} {n} (niveau {s})",
    "Freigabe wartet · Stufe {s}": "Validation en attente · niveau {s}",
    "BKP {k} {n}: Empfehlung liegt vor. Jetzt prüfen und entscheiden.": "CFC {k} {n} : la recommandation est disponible. Vérifiez et décidez maintenant.",
    "Voss AI: Mitteilungen aktiv": "Voss AI : notifications actives",
    "So erfahren Sie sofort, wenn eine Freigabe auf Sie wartet.": "Vous saurez ainsi immédiatement quand une validation vous attend.",
    "{p}: Für BKP {k} {n} liegt die Analyse vor.": "{p} : l'analyse du CFC {k} {n} est disponible.",
    "Empfehlung": "Recommandation",
    "Freigabestufe {s}": "Niveau de validation {s}",
    "ausgelöste Regeln": "règles déclenchées",
    "Bitte im Cockpit prüfen und entscheiden.": "Veuillez vérifier et décider dans le cockpit.",
    "Test-Nachricht": "Message de test",
    "Diese Test-Nachricht bestätigt, dass Benachrichtigungen aus Voss AI Procurement ankommen.": "Ce message de test confirme que les notifications de Voss AI Procurement arrivent.",
    "Sie erhalten diese Nachricht, weil Benachrichtigungen in Ihrem Konto eingeschaltet sind. Abschalten: Verwaltung → Schnittstellen → E-Mail.": "Vous recevez ce message car les notifications sont activées dans votre compte. Désactiver : Administration → Interfaces → E-mail.",
    "BKP": "CFC", "Bezeichnung": "Désignation", "Budget CHF": "Budget CHF", "Entscheid": "Décision", "Stufe": "Niveau", "Ausgelöste Regeln": "Règles déclenchées", "Bieter": "Soumissionnaire",
    "Betrag CHF": "Montant CHF", "Abweichung zum Budget %": "Écart au budget %", "Begründung": "Justification", "Person": "Personne", "Rolle": "Rôle", "Zeitpunkt": "Date et heure",
    "freigabe": "validation", "verhandeln": "renégociation", "ablehnen": "refus",
    "Pos.": "Pos.", "Beschrieb": "Description", "Menge": "Quantité", "Einheit": "Unité", "KV EP": "PU devis", "fehlt": "manque", "Total netto": "Total net",
    "Vergleichspreis inkl. fehlender Positionen": "Prix comparatif, positions manquantes incluses", "Punkte (Preis 60, Termin 20, Qualität 15, Nachhaltigkeit 5)": "Points (prix 60, délai 20, qualité 15, durabilité 5)",
    "Rang": "Rang", "Quelle: eingelesene Angebote": "Source : offres importées", "Quelle: simulierte Angebote (Referenzszenario)": "Source : offres simulées (scénario de référence)",
    "Nr": "N°", "Zeit (UTC)": "Heure (UTC)", "Aktion": "Action", "Objekt": "Objet", "Details": "Détails", "Hash": "Hash", "Vorgänger-Hash": "Hash précédent", "System": "Système",
    "Vergaben": "Adjudications", "Preisspiegel": "Comparatif_offres", "Pruefprotokoll": "Journal_audit",
    "geschaeftsleitung": "direction générale", "einkaufsleitung": "direction des achats", "einkauf": "achats", "lesen": "lecture seule", "admin": "administration",
    "Angebot unvollständig": "Offre incomplète", "{b}: {n} von {p} Positionen fehlen oder sind nicht zuordenbar ({l}). Für den Vergleich zum KV-Preis zugeschlagen.": "{b} : {n} positions sur {p} manquent ou ne peuvent être attribuées ({l}). Ajoutées au prix du devis pour la comparaison.",
    "{b}, Position {nr}: {t}": "{b}, position {nr} : {t}", "Über Budget": "Hors budget", "Bestbieter liegt {d} % über dem Kostenvoranschlag.": "Le meilleur soumissionnaire dépasse le devis de {d} %.",
    "{n} Angebote verglichen. Bestbieter nach Punkten ist {w} mit {t}": "{n} offres comparées. Le meilleur soumissionnaire aux points est {w} avec {t}",
    " (vergleichbar {c} inkl. {f} fehlender Positionen zum KV-Preis)": " (comparable {c}, y compris {f} positions manquantes au prix du devis)",
    "{d} % zum Budget. Freigabe Stufe {s}.": "{d} % par rapport au budget. Validation niveau {s}.",
    "Höchste Punktzahl ({s} von 5) aus Preis, Termin, Qualität und Nachhaltigkeit.": "Meilleur score ({s} sur 5) selon prix, délai, qualité et durabilité.",
    " Vor der Vergabe die fehlenden Positionen nachfordern.": " Demander les positions manquantes avant l'adjudication.",
    "Abstand zum Zweitplatzierten {b}: {v}. Nachlass von 1,5 % anfragen.": "Écart avec le deuxième, {b} : {v}. Demander un rabais de 1,5 %.",
    "Nachlass von 1,5 % anfragen.": "Demander un rabais de 1,5 %.", "Skonto 2 % bei Zahlung innert 10 Tagen vereinbaren.": "Convenir d'un escompte de 2 % pour paiement sous 10 jours.",
    "Bitte Preise für die Positionen {l} nachreichen.": "Merci de compléter les prix des positions {l}.", "Bitte die Kalkulation der Positionen {l} bestätigen.": "Merci de confirmer le calcul des positions {l}.",
    "Einheitspreis 55 % unter Median: Spekulationsverdacht, Mengenrisiko prüfen": "Prix unitaire 55 % sous la médiane : suspicion de spéculation, vérifier le risque sur les quantités",
    "Position nicht angeboten: Angebot unvollständig": "Position non offerte : offre incomplète", "Position nicht angeboten oder nicht zuordenbar: Angebot prüfen": "Position non offerte ou non attribuable : vérifier l'offre"
  },
  it: {
    "Freigegeben": "Approvato",
    "Zurück an Verhandlung": "Ritorno alla negoziazione",
    "Abgelehnt, Neuausschreibung": "Respinto, nuova gara",
    "an {b}": "a {b}",
    "Guten Tag {n}": "Buongiorno {n}",
    "Projekt": "Progetto",
    "Stufe {s}, entschieden von {p}.": "Livello {s}, deciso da {p}.",
    "Die Bestellung kann jetzt ausgelöst werden (Export für Abacus/SAP in der Verwaltung).": "L'ordine può ora essere emesso (esportazione per Abacus/SAP nell'amministrazione).",
    "Freigabe wartet: BKP {k} {n} (Stufe {s})": "Approvazione in attesa: CCC {k} {n} (livello {s})",
    "Freigabe wartet · Stufe {s}": "Approvazione in attesa · livello {s}",
    "BKP {k} {n}: Empfehlung liegt vor. Jetzt prüfen und entscheiden.": "CCC {k} {n}: la raccomandazione è disponibile. Verificate e decidete ora.",
    "Voss AI: Mitteilungen aktiv": "Voss AI: notifiche attive",
    "So erfahren Sie sofort, wenn eine Freigabe auf Sie wartet.": "Così saprete subito quando un'approvazione vi attende.",
    "{p}: Für BKP {k} {n} liegt die Analyse vor.": "{p}: l'analisi per il CCC {k} {n} è disponibile.",
    "Empfehlung": "Raccomandazione",
    "Freigabestufe {s}": "Livello di approvazione {s}",
    "ausgelöste Regeln": "regole attivate",
    "Bitte im Cockpit prüfen und entscheiden.": "Verificare e decidere nel cockpit.",
    "Test-Nachricht": "Messaggio di prova",
    "Diese Test-Nachricht bestätigt, dass Benachrichtigungen aus Voss AI Procurement ankommen.": "Questo messaggio di prova conferma che le notifiche di Voss AI Procurement arrivano.",
    "Sie erhalten diese Nachricht, weil Benachrichtigungen in Ihrem Konto eingeschaltet sind. Abschalten: Verwaltung → Schnittstellen → E-Mail.": "Ricevete questo messaggio perché le notifiche sono attive nel vostro account. Disattivare: Amministrazione → Interfacce → E-mail.",
    "BKP": "CCC", "Bezeichnung": "Descrizione", "Budget CHF": "Budget CHF", "Entscheid": "Decisione", "Stufe": "Livello", "Ausgelöste Regeln": "Regole attivate", "Bieter": "Offerente",
    "Betrag CHF": "Importo CHF", "Abweichung zum Budget %": "Scostamento dal budget %", "Begründung": "Motivazione", "Person": "Persona", "Rolle": "Ruolo", "Zeitpunkt": "Data e ora",
    "freigabe": "approvazione", "verhandeln": "rinegoziazione", "ablehnen": "rifiuto",
    "Pos.": "Pos.", "Beschrieb": "Descrizione", "Menge": "Quantità", "Einheit": "Unità", "KV EP": "PU preventivo", "fehlt": "manca", "Total netto": "Totale netto",
    "Vergleichspreis inkl. fehlender Positionen": "Prezzo comparativo incl. posizioni mancanti", "Punkte (Preis 60, Termin 20, Qualität 15, Nachhaltigkeit 5)": "Punti (prezzo 60, termine 20, qualità 15, sostenibilità 5)",
    "Rang": "Rango", "Quelle: eingelesene Angebote": "Fonte: offerte importate", "Quelle: simulierte Angebote (Referenzszenario)": "Fonte: offerte simulate (scenario di riferimento)",
    "Nr": "N.", "Zeit (UTC)": "Ora (UTC)", "Aktion": "Azione", "Objekt": "Oggetto", "Details": "Dettagli", "Hash": "Hash", "Vorgänger-Hash": "Hash precedente", "System": "Sistema",
    "Vergaben": "Aggiudicazioni", "Preisspiegel": "Confronto_offerte", "Pruefprotokoll": "Registro_controllo",
    "geschaeftsleitung": "direzione", "einkaufsleitung": "responsabile acquisti", "einkauf": "acquisti", "lesen": "sola lettura", "admin": "amministrazione",
    "Angebot unvollständig": "Offerta incompleta", "{b}: {n} von {p} Positionen fehlen oder sind nicht zuordenbar ({l}). Für den Vergleich zum KV-Preis zugeschlagen.": "{b}: {n} posizioni su {p} mancano o non sono attribuibili ({l}). Aggiunte al prezzo del preventivo per il confronto.",
    "{b}, Position {nr}: {t}": "{b}, posizione {nr}: {t}", "Über Budget": "Oltre il budget", "Bestbieter liegt {d} % über dem Kostenvoranschlag.": "Il miglior offerente supera il preventivo del {d} %.",
    "{n} Angebote verglichen. Bestbieter nach Punkten ist {w} mit {t}": "{n} offerte confrontate. Il miglior offerente per punti è {w} con {t}",
    " (vergleichbar {c} inkl. {f} fehlender Positionen zum KV-Preis)": " (comparabile {c} incl. {f} posizioni mancanti al prezzo del preventivo)",
    "{d} % zum Budget. Freigabe Stufe {s}.": "{d} % rispetto al budget. Approvazione livello {s}.",
    "Höchste Punktzahl ({s} von 5) aus Preis, Termin, Qualität und Nachhaltigkeit.": "Punteggio più alto ({s} su 5) per prezzo, termine, qualità e sostenibilità.",
    " Vor der Vergabe die fehlenden Positionen nachfordern.": " Prima dell'aggiudicazione richiedere le posizioni mancanti.",
    "Abstand zum Zweitplatzierten {b}: {v}. Nachlass von 1,5 % anfragen.": "Distacco dal secondo classificato {b}: {v}. Chiedere uno sconto dell'1,5 %.",
    "Nachlass von 1,5 % anfragen.": "Chiedere uno sconto dell'1,5 %.", "Skonto 2 % bei Zahlung innert 10 Tagen vereinbaren.": "Concordare uno sconto cassa del 2 % per pagamento entro 10 giorni.",
    "Bitte Preise für die Positionen {l} nachreichen.": "Si prega di completare i prezzi delle posizioni {l}.", "Bitte die Kalkulation der Positionen {l} bestätigen.": "Si prega di confermare il calcolo delle posizioni {l}.",
    "Einheitspreis 55 % unter Median: Spekulationsverdacht, Mengenrisiko prüfen": "Prezzo unitario 55 % sotto la mediana: sospetto di speculazione, verificare il rischio quantità",
    "Position nicht angeboten: Angebot unvollständig": "Posizione non offerta: offerta incompleta", "Position nicht angeboten oder nicht zuordenbar: Angebot prüfen": "Posizione non offerta o non attribuibile: verificare l'offerta"
  },
  en: {
    "Freigegeben": "Approved",
    "Zurück an Verhandlung": "Back to negotiation",
    "Abgelehnt, Neuausschreibung": "Rejected, re-tender",
    "an {b}": "to {b}",
    "Guten Tag {n}": "Hello {n}",
    "Projekt": "Project",
    "Stufe {s}, entschieden von {p}.": "Level {s}, decided by {p}.",
    "Die Bestellung kann jetzt ausgelöst werden (Export für Abacus/SAP in der Verwaltung).": "The order can now be placed (export for Abacus/SAP in administration).",
    "Freigabe wartet: BKP {k} {n} (Stufe {s})": "Approval waiting: BKP {k} {n} (level {s})",
    "Freigabe wartet · Stufe {s}": "Approval waiting · level {s}",
    "BKP {k} {n}: Empfehlung liegt vor. Jetzt prüfen und entscheiden.": "BKP {k} {n}: recommendation is ready. Review and decide now.",
    "Voss AI: Mitteilungen aktiv": "Voss AI: notifications active",
    "So erfahren Sie sofort, wenn eine Freigabe auf Sie wartet.": "You will know immediately when an approval is waiting for you.",
    "{p}: Für BKP {k} {n} liegt die Analyse vor.": "{p}: the analysis for BKP {k} {n} is ready.",
    "Empfehlung": "Recommendation",
    "Freigabestufe {s}": "Approval level {s}",
    "ausgelöste Regeln": "triggered rules",
    "Bitte im Cockpit prüfen und entscheiden.": "Please review and decide in the cockpit.",
    "Test-Nachricht": "Test message",
    "Diese Test-Nachricht bestätigt, dass Benachrichtigungen aus Voss AI Procurement ankommen.": "This test message confirms that notifications from Voss AI Procurement are arriving.",
    "Sie erhalten diese Nachricht, weil Benachrichtigungen in Ihrem Konto eingeschaltet sind. Abschalten: Verwaltung → Schnittstellen → E-Mail.": "You are receiving this message because notifications are turned on in your account. Turn off: Administration → Interfaces → Email.",
    "BKP": "BKP", "Bezeichnung": "Description", "Budget CHF": "Budget CHF", "Entscheid": "Decision", "Stufe": "Level", "Ausgelöste Regeln": "Rules triggered", "Bieter": "Bidder",
    "Betrag CHF": "Amount CHF", "Abweichung zum Budget %": "Deviation from budget %", "Begründung": "Reason", "Person": "Person", "Rolle": "Role", "Zeitpunkt": "Timestamp",
    "freigabe": "approval", "verhandeln": "renegotiation", "ablehnen": "rejection",
    "Pos.": "Item", "Beschrieb": "Description", "Menge": "Quantity", "Einheit": "Unit", "KV EP": "Estimate unit price", "fehlt": "missing", "Total netto": "Total net",
    "Vergleichspreis inkl. fehlender Positionen": "Comparison price incl. missing items", "Punkte (Preis 60, Termin 20, Qualität 15, Nachhaltigkeit 5)": "Points (price 60, schedule 20, quality 15, sustainability 5)",
    "Rang": "Rank", "Quelle: eingelesene Angebote": "Source: imported bids", "Quelle: simulierte Angebote (Referenzszenario)": "Source: simulated bids (reference scenario)",
    "Nr": "No.", "Zeit (UTC)": "Time (UTC)", "Aktion": "Action", "Objekt": "Object", "Details": "Details", "Hash": "Hash", "Vorgänger-Hash": "Previous hash", "System": "System",
    "Vergaben": "Awards", "Preisspiegel": "Bid_comparison", "Pruefprotokoll": "Audit_trail",
    "geschaeftsleitung": "executive board", "einkaufsleitung": "head of procurement", "einkauf": "procurement", "lesen": "read only", "admin": "administration",
    "Angebot unvollständig": "Incomplete bid", "{b}: {n} von {p} Positionen fehlen oder sind nicht zuordenbar ({l}). Für den Vergleich zum KV-Preis zugeschlagen.": "{b}: {n} of {p} items are missing or cannot be matched ({l}). Added at the estimate price for the comparison.",
    "{b}, Position {nr}: {t}": "{b}, item {nr}: {t}", "Über Budget": "Over budget", "Bestbieter liegt {d} % über dem Kostenvoranschlag.": "The best bidder is {d} % above the cost estimate.",
    "{n} Angebote verglichen. Bestbieter nach Punkten ist {w} mit {t}": "{n} bids compared. Best bidder on points is {w} at {t}",
    " (vergleichbar {c} inkl. {f} fehlender Positionen zum KV-Preis)": " (comparable {c} incl. {f} missing items at the estimate price)",
    "{d} % zum Budget. Freigabe Stufe {s}.": "{d} % against budget. Approval level {s}.",
    "Höchste Punktzahl ({s} von 5) aus Preis, Termin, Qualität und Nachhaltigkeit.": "Highest score ({s} of 5) on price, schedule, quality and sustainability.",
    " Vor der Vergabe die fehlenden Positionen nachfordern.": " Request the missing items before awarding.",
    "Abstand zum Zweitplatzierten {b}: {v}. Nachlass von 1,5 % anfragen.": "Gap to second place {b}: {v}. Ask for a 1.5 % discount.",
    "Nachlass von 1,5 % anfragen.": "Ask for a 1.5 % discount.", "Skonto 2 % bei Zahlung innert 10 Tagen vereinbaren.": "Agree a 2 % early payment discount for payment within 10 days.",
    "Bitte Preise für die Positionen {l} nachreichen.": "Please submit prices for items {l}.", "Bitte die Kalkulation der Positionen {l} bestätigen.": "Please confirm the pricing of items {l}.",
    "Einheitspreis 55 % unter Median: Spekulationsverdacht, Mengenrisiko prüfen": "Unit price 55 % below median: possible speculative pricing, check quantity risk",
    "Position nicht angeboten: Angebot unvollständig": "Item not offered: bid incomplete", "Position nicht angeboten oder nicht zuordenbar: Angebot prüfen": "Item not offered or not matched: check the bid"
  }
};

/** Texte der Bieterprüfung (Bonität, Performance) */
const T_PRUEFUNG: Record<Exclude<Sprache, "de">, Record<string, string>> = {
  fr: {
    "Bonität kritisch": "Solvabilité critique",
    "{b}: Bonitätsindex {s} von 100 ({q}, Stand {d}). Nicht empfohlen, Vergabe nur mit Begründung.": "{b} : indice de solvabilité {s} sur 100 ({q}, état au {d}). Non recommandé, adjudication uniquement avec justification.",
    "Bonität eingeschränkt": "Solvabilité limitée",
    "{b}: Auftragswert {v} über der empfohlenen Kreditlimite von {l}.": "{b} : montant du marché {v} supérieur à la limite de crédit recommandée de {l}.",
    "{b}: Bonitätsindex {s} von 100.": "{b} : indice de solvabilité {s} sur 100.",
    "Sicherheit verlangen (z. B. Erfüllungsgarantie 10 %).": "Exiger une sûreté (p. ex. garantie de bonne exécution 10 %).",
    "Schwache Performance": "Performance faible",
    "{b}: Note {g} aus {n} Aufträgen, Termintreue {t}, Nachträge Ø {p} %, Mängel Ø {m} je Abnahme.": "{b} : note {g} sur {n} mandats, respect des délais {t}, avenants Ø {p} %, défauts Ø {m} par réception.",
    "Bonität nicht geprüft": "Solvabilité non vérifiée",
    "{b}: Für den Bestbieter liegt keine Bonitätsauskunft vor. Vor der Vergabe einholen.": "{b} : aucun renseignement de solvabilité pour le meilleur soumissionnaire. À obtenir avant l'adjudication.",
    " Performance aus {n} früheren Aufträgen: Note {g} von 5.": " Performance sur {n} mandats antérieurs : note {g} sur 5.",
    "Bonität gut.": "Solvabilité bonne.",
    "Bonität eingeschränkt: Sicherheit verlangen.": "Solvabilité limitée : exiger une sûreté.",
    "Bonität kritisch: Vergabe nur mit Begründung.": "Solvabilité critique : adjudication uniquement avec justification.",
    " Bieter mit kritischer Bonität wurden nicht berücksichtigt.": " Les soumissionnaires à solvabilité critique n'ont pas été retenus.",
    "Handelsregister: in Liquidation": "Registre du commerce : en liquidation",
    "{n} Betreibung(en) in den letzten 24 Monaten": "{n} poursuite(s) au cours des 24 derniers mois",
    "Zahlungen an Lieferanten teilweise verzögert": "Paiements aux fournisseurs parfois en retard",
    "Zahlungsverhalten schlecht": "Comportement de paiement mauvais",
    "Junges Unternehmen (unter 3 Jahre)": "Jeune entreprise (moins de 3 ans)",
    "Nur Handelsregister geprüft, keine Bonitätsauskunft": "Seul le registre du commerce a été vérifié, pas de renseignement de solvabilité",
    "Firma im Handelsregister nicht gefunden": "Entreprise introuvable au registre du commerce"
  },
  it: {
    "Bonität kritisch": "Solvibilità critica",
    "{b}: Bonitätsindex {s} von 100 ({q}, Stand {d}). Nicht empfohlen, Vergabe nur mit Begründung.": "{b}: indice di solvibilità {s} su 100 ({q}, stato al {d}). Non raccomandato, aggiudicazione solo con motivazione.",
    "Bonität eingeschränkt": "Solvibilità limitata",
    "{b}: Auftragswert {v} über der empfohlenen Kreditlimite von {l}.": "{b}: valore della commessa {v} superiore al limite di credito raccomandato di {l}.",
    "{b}: Bonitätsindex {s} von 100.": "{b}: indice di solvibilità {s} su 100.",
    "Sicherheit verlangen (z. B. Erfüllungsgarantie 10 %).": "Richiedere una garanzia (p. es. garanzia di buona esecuzione 10 %).",
    "Schwache Performance": "Performance debole",
    "{b}: Note {g} aus {n} Aufträgen, Termintreue {t}, Nachträge Ø {p} %, Mängel Ø {m} je Abnahme.": "{b}: nota {g} su {n} commesse, rispetto dei termini {t}, aggiunte Ø {p} %, difetti Ø {m} per collaudo.",
    "Bonität nicht geprüft": "Solvibilità non verificata",
    "{b}: Für den Bestbieter liegt keine Bonitätsauskunft vor. Vor der Vergabe einholen.": "{b}: nessuna informazione sulla solvibilità per il miglior offerente. Da richiedere prima dell'aggiudicazione.",
    " Performance aus {n} früheren Aufträgen: Note {g} von 5.": " Performance da {n} commesse precedenti: nota {g} su 5.",
    "Bonität gut.": "Solvibilità buona.",
    "Bonität eingeschränkt: Sicherheit verlangen.": "Solvibilità limitata: richiedere una garanzia.",
    "Bonität kritisch: Vergabe nur mit Begründung.": "Solvibilità critica: aggiudicazione solo con motivazione.",
    " Bieter mit kritischer Bonität wurden nicht berücksichtigt.": " Gli offerenti con solvibilità critica non sono stati considerati.",
    "Handelsregister: in Liquidation": "Registro di commercio: in liquidazione",
    "{n} Betreibung(en) in den letzten 24 Monaten": "{n} esecuzione/i negli ultimi 24 mesi",
    "Zahlungen an Lieferanten teilweise verzögert": "Pagamenti ai fornitori talvolta in ritardo",
    "Zahlungsverhalten schlecht": "Comportamento di pagamento scarso",
    "Junges Unternehmen (unter 3 Jahre)": "Impresa giovane (meno di 3 anni)",
    "Nur Handelsregister geprüft, keine Bonitätsauskunft": "Verificato solo il registro di commercio, nessuna informazione sulla solvibilità",
    "Firma im Handelsregister nicht gefunden": "Ditta non trovata nel registro di commercio"
  },
  en: {
    "Bonität kritisch": "Credit rating critical",
    "{b}: Bonitätsindex {s} von 100 ({q}, Stand {d}). Nicht empfohlen, Vergabe nur mit Begründung.": "{b}: credit score {s} of 100 ({q}, as of {d}). Not recommended, award only with justification.",
    "Bonität eingeschränkt": "Credit rating limited",
    "{b}: Auftragswert {v} über der empfohlenen Kreditlimite von {l}.": "{b}: contract value {v} above the recommended credit limit of {l}.",
    "{b}: Bonitätsindex {s} von 100.": "{b}: credit score {s} of 100.",
    "Sicherheit verlangen (z. B. Erfüllungsgarantie 10 %).": "Require security (e.g. 10 % performance bond).",
    "Schwache Performance": "Weak performance",
    "{b}: Note {g} aus {n} Aufträgen, Termintreue {t}, Nachträge Ø {p} %, Mängel Ø {m} je Abnahme.": "{b}: score {g} from {n} contracts, schedule adherence {t}, change orders avg {p} %, defects avg {m} per handover.",
    "Bonität nicht geprüft": "Credit rating not checked",
    "{b}: Für den Bestbieter liegt keine Bonitätsauskunft vor. Vor der Vergabe einholen.": "{b}: no credit report for the best bidder. Obtain one before awarding.",
    " Performance aus {n} früheren Aufträgen: Note {g} von 5.": " Performance from {n} previous contracts: score {g} of 5.",
    "Bonität gut.": "Credit rating good.",
    "Bonität eingeschränkt: Sicherheit verlangen.": "Credit rating limited: require security.",
    "Bonität kritisch: Vergabe nur mit Begründung.": "Credit rating critical: award only with justification.",
    " Bieter mit kritischer Bonität wurden nicht berücksichtigt.": " Bidders with a critical credit rating were not considered.",
    "Handelsregister: in Liquidation": "Commercial register: in liquidation",
    "{n} Betreibung(en) in den letzten 24 Monaten": "{n} debt enforcement(s) in the last 24 months",
    "Zahlungen an Lieferanten teilweise verzögert": "Payments to suppliers sometimes delayed",
    "Zahlungsverhalten schlecht": "Poor payment behaviour",
    "Junges Unternehmen (unter 3 Jahre)": "Young company (under 3 years)",
    "Nur Handelsregister geprüft, keine Bonitätsauskunft": "Commercial register checked only, no credit report",
    "Firma im Handelsregister nicht gefunden": "Company not found in the commercial register"
  }
};
for (const sp of ["fr", "it", "en"] as const) Object.assign(T[sp], T_PRUEFUNG[sp]);

/** Hinweis aus einer Bonitätsauskunft übersetzen (auch mit Zahl, z. B. „2 Betreibung(en) …“) */
export function hinweis(s: Sprache, h: string): string {
  const m = /^(\d+) Betreibung\(en\) in den letzten 24 Monaten$/.exec(h);
  return m ? t(s, "{n} Betreibung(en) in den letzten 24 Monaten", { n: m[1] }) : t(s, h);
}

/** Übersetzt einen deutschen Text; Platzhalter {name} aus p. Ohne Eintrag bleibt der deutsche Text. */
export function t(s: Sprache, de: string, p?: Record<string, unknown>): string {
  const x = s === "de" ? de : T[s][de] ?? de;
  return p ? x.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m)) : x;
}
/** Dezimaltrennzeichen je Sprache */
export const dez = (s: Sprache, v: string) => (s === "en" ? v : v.replace(".", ","));

/** Wörterbuch für Ergänzungen aus anderen Modulen (z. B. Baustelle) */
export const SERVER_TEXTE = T;
