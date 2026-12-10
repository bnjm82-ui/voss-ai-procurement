import type { ArtikelText } from "./typ";

export default {
  willkommen: {
    titel: "Benvenuti: com'è strutturato Voss AI Procurement", stichworte: "panoramica inizio navigazione tour", kurz: "Le aree principali in due minuti.",
    html: `<p>Voss AI Procurement prepara gli acquisti nell'edilizia: gli agenti leggono le offerte, confrontano i prezzi e propongono un'aggiudicazione. Decidono sempre le persone, al livello A, B o C secondo l'importo.</p>
      <ul><li><b>Panoramica</b>: la situazione del progetto per il vostro ruolo (investitore, committente, progettazione, IG/IT, acquisti).</li>
      <li><b>Sequenza dal vivo</b>: un pacchetto CCC passo dopo passo, dalla richiesta all'approvazione.</li>
      <li><b>Acquisti</b>: tutti i pacchetti con budget, offerta, livello e stato.</li>
      <li><b>Offerenti</b> e <b>modello dell'edificio</b>: chi fornisce cosa, e dove nell'edificio.</li>
      <li><b>KPI &amp; governance</b>: indicatori e regole con le soglie di approvazione.</li>
      <li><b>Dati &amp; importazione</b>: importare elenchi offerenti e capitolati.</li>
      <li><b>Chiedi al progetto</b> (⌘K o /): domande nel linguaggio di tutti i giorni, risposte con fonti.</li></ul>
      <p>Il <button class="btn sm" data-tour>tour del prodotto</button> mostra le aree direttamente nell'app.</p>`
  },
  einrichtung: {
    titel: "Configurare la vostra azienda: i primi quattro passi", stichworte: "onboarding configurazione azienda team invitare progetto ruoli nuovo cliente", kurz: "Dati aziendali, team, primo progetto, verificare i ruoli.",
    html: `<p>In <a href="#/start">Configurazione</a> l'app guida l'amministrazione in quattro passi. Lo stato è sempre visibile, l'ordine è libero.</p>
      <ol><li><b>Azienda</b>: nome, indirizzo, IDI e persona di contatto. Questi dati figurano ad es. sulle esportazioni.</li>
      <li><b>Invitare il team</b>: nome, e-mail e ruolo. L'app genera una password iniziale che la persona deve sostituire al primo accesso. Trasmettetela separatamente dall'invito, ad es. per telefono o SMS.</li>
      <li><b>Primo progetto</b>: creare il progetto e importare i pacchetti CCC con budget come CSV (<a href="#/hilfe?a=import">istruzioni</a>).</li>
      <li><b>Verificare ruoli e approvazioni</b>: chi può approvare a quale livello, e le soglie sono adeguate? (<a href="#/hilfe?a=rollen">ruoli</a>, <a href="#/hilfe?a=stufen">livelli</a>)</li></ol>`
  },
  "offline-server": {
    titel: "Demo offline e uso aziendale: la differenza", stichworte: "demo offline fittizio server accesso dati di esempio", kurz: "Cosa viene salvato e cosa no.",
    html: `<p><b>Demo offline</b>: funziona senza server con un progetto di riferimento fittizio (trasformazione di uffici in 28 appartamenti business). Tutto ciò che fate resta solo in questo browser ed è una dimostrazione.</p>
      <p><b>Uso aziendale</b>: accedete al server della vostra azienda. Progetti, approvazioni, regole e registro di controllo vengono salvati, i diritti seguono il vostro ruolo.</p>
      <p>In alto a destra l'etichetta «Dati di esempio fittizi» indica che siete nella demo.</p>`
  },
  stufen: {
    titel: "Livelli di approvazione A, B e C", stichworte: "approvazione livello soglia importo escalation regole autonomo autorizzazione", kurz: "Chi decide a partire da quale importo.",
    html: `<p>Ogni pacchetto CCC riceve un livello di approvazione. Dipende dall'importo e dalle regole di escalation (ad es. nuovo fornitore, categoria critica, scostamento dal budget).</p>
      <ul><li><b>Livello A</b>: l'agente prepara l'aggiudicazione, gli acquisti confermano.</li>
      <li><b>Livello B</b>: approva il responsabile acquisti o la direzione.</li>
      <li><b>Livello C</b>: approva solo la direzione.</li></ul>
      <p>Soglie e regole le impostano direzione e amministrazione in <a href="#/kpi">KPI &amp; governance</a>. Ogni modifica figura nel registro di controllo.</p>`
  },
  freigeben: {
    titel: "Approvare, rinviare o respingere un'aggiudicazione", stichworte: "approvare negoziare respingere motivazione decisione aggiudicazione", kurz: "La decisione nella sequenza dal vivo, passo 3.",
    html: `<ol><li>Aprite il pacchetto nella <a href="#/flow">sequenza dal vivo</a>.</li><li>Il passo 2 «Agenti» fa verificare il confronto delle offerte dagli agenti.</li>
      <li>Il passo 3 «Approvazione» mostra raccomandazione, fonti e grado di sicurezza. Scegliete <b>Approva</b>, <b>Ritorno alla negoziazione</b> o <b>Respingi</b>.</li></ol>
      <p>Per «Negoziare» e «Respingere» l'app richiede una breve motivazione. Se la vostra approvazione si scosta dalla raccomandazione dell'IA, figura nel registro di controllo. Un pulsante grigio significa che il vostro ruolo non ha il livello necessario.</p>
      <p>La richiesta di aggiudicazione da firmare si stampa dalla scheda offerte del pacchetto (stampa o «Salva come PDF»).</p>`
  },
  frag: {
    titel: "Usare bene «Chiedi al progetto»", stichworte: "domanda ia claude ricerca chat assistente fonti costi rischio", kurz: "Domande nel linguaggio di tutti i giorni, risposte con fonti.",
    html: `<p>Aprite il campo domanda in alto o con ⌘K o /. Le buone domande nominano un pacchetto o un tema, ad es. «Quali pacchetti superano il budget?» o «Qual è il rischio per il CCC 281?».</p>
      <p>Ogni risposta mostra il calcolo, le fonti con link e un grado di sicurezza. Nell'uso aziendale con accesso IA, Claude risponde esclusivamente dai dati del progetto. Senza accesso IA o offline, l'app calcola la risposta da sola e lo indica.</p>`
  },
  angebote: {
    titel: "Importare offerte e farle analizzare", stichworte: "offerta pdf csv importare confronto analisi raccomandazione offerente", kurz: "Caricare PDF o CSV, l'agente riprende le posizioni.",
    html: `<p>Nella scheda offerte di un pacchetto caricate le offerte delle imprese. L'agente «Leggi offerta» riprende posizioni, prezzi, termini e riserve in una struttura fissa. Poi l'agente «Analisi» verifica il confronto e raccomanda un offerente con motivazione.</p>
      <p>Senza accesso IA le offerte CSV si possono comunque importare; l'analisi segue allora regole fisse. Ogni elaborazione IA figura con i costi nel registro IA in <a href="#/admin">Amministrazione</a>.</p>`
  },
  "ki-grenzen": {
    titel: "Cosa può fare l'IA e cosa no", stichworte: "ia limiti responsabilità persona decide allucinazione protezione dati budget", kurz: "L'IA prepara, le persone decidono.",
    html: `<ul><li>L'IA non decide mai un'aggiudicazione. Fornisce proposte con fonti.</li>
      <li>Verificate le raccomandazioni come il lavoro di una nuova collaboratrice: plausibili, ma non infallibili.</li>
      <li>La direzione può fissare un budget IA mensile. Se è esaurito, gli agenti continuano in base a regole.</li></ul>`
  },
  import: {
    titel: "Importare pacchetti CCC come CSV", stichworte: "importazione csv excel ccc pacchetti budget modello colonne errori", kurz: "Colonne, modello ed errori tipici.",
    html: `<p>Colonne obbligatorie (nomi tedeschi): <b>BKP</b> (CCC), <b>Bezeichnung</b> (designazione), <b>Budget</b>. Facoltative: Menge, Vertragsart (L, W, LW), Angebot, Kraljic (Routine, Hebel, Engpass, Strategisch), Neuer Lieferant (ja/nein), Lieferzeit Wochen, Montage KW, Quelle.</p>
      <p>Separatore punto e virgola o virgola, codifica UTF-8 o lo standard Excel su Windows. L'app segnala gli errori per riga. I pacchetti esistenti vengono aggiornati, quelli già aggiudicati restano invariati.</p>
      <p><b>Errori tipici</b>: budget con testo («ca. 50'000»), numero CCC vuoto, celle unite di Excel. Un modello è disponibile all'importazione.</p>`
  },
  exporte: {
    titel: "Esportazioni: confronto, aggiudicazioni, richiesta di aggiudicazione, tutti i dati", stichworte: "esportazione csv pdf stampa esportazione dati disdetta archivio", kurz: "Cosa potete estrarre e dove.",
    html: `<ul><li><b>Confronto delle offerte</b> per pacchetto e <b>tutte le aggiudicazioni</b> di un progetto come CSV (compatibile Excel).</li>
      <li><b>Richiesta di aggiudicazione</b> per pacchetto da stampare o come PDF tramite la finestra di stampa.</li>
      <li><b>Registro di controllo</b> come CSV (responsabile acquisti, direzione, amministrazione).</li>
      <li><b>Tutti i dati dell'azienda</b> come JSON (amministrazione, in <a href="#/admin">Amministrazione</a>), ad es. per l'archiviazione.</li></ul>
      <p>Le esportazioni vengono redatte nella lingua scelta.</p>`
  },
  rollen: {
    titel: "Ruoli e diritti", stichworte: "ruolo diritti acquisti responsabile acquisti direzione amministrazione lettura autorizzazione", kurz: "Chi può fare cosa.",
    html: `<table><tbody><tr><td><b>Acquisti</b></td><td>leggere e importare dati, confermare il livello A</td></tr>
      <tr><td><b>Responsabile acquisti</b></td><td>inoltre livello B, creare progetti, leggere il registro di controllo</td></tr>
      <tr><td><b>Direzione</b></td><td>inoltre livello C, modificare le regole</td></tr>
      <tr><td><b>Amministrazione</b></td><td>utenti, azienda, regole, registro di controllo; non decide mai sulle aggiudicazioni</td></tr>
      <tr><td><b>Sola lettura</b></td><td>consultare i dati</td></tr></tbody></table>`
  },
  passwort: {
    titel: "Password dimenticata o account bloccato", stichworte: "password dimenticata reimpostare bloccato accesso due fattori telefono perso", kurz: "Chi aiuta, e come procedere.",
    html: `<p>Rivolgetevi all'amministrazione della vostra azienda. In <a href="#/admin">Amministrazione</a> può generare una password iniziale o reimpostare l'autenticazione a due fattori. Al prossimo accesso dovrete sostituire la password iniziale.</p>
      <p>Se l'unica amministrazione è essa stessa bloccata, aiuta il supporto Voss (<a href="#/hilfe?a=kontakt">contatto</a>).</p>`
  },
  zweifaktor: {
    titel: "Configurare l'autenticazione a due fattori", stichworte: "due fattori 2fa totp app di autenticazione codice sicurezza", kurz: "In due minuti con un'app di autenticazione.",
    html: `<ol><li>Aprite <a href="#/admin">Amministrazione</a>, sezione «Autenticazione a due fattori».</li><li>Scansionate il codice QR con un'app di autenticazione (ad es. l'app per codici monouso del vostro smartphone).</li><li>Inserite il codice a sei cifre.</li></ol>
      <p>L'amministrazione può richiedere l'autenticazione a due fattori per tutti gli utenti dell'azienda.</p>`
  },
  pruefprotokoll: {
    titel: "Il registro di controllo", stichworte: "audit registro tracciabile revisione sha-256 catena", kurz: "Ogni approvazione tracciabile.",
    html: `<p>Ogni accesso, approvazione, modifica di regole, ogni importazione e ogni richiesta al supporto finisce nel registro di controllo. Le voci sono concatenate tramite SHA-256, le modifiche successive vengono rilevate. L'amministrazione indica se la catena è intatta.</p>`
  },
  handy: {
    titel: "Installare sul cellulare", stichworte: "cellulare iphone android app installare schermata home pwa mobile in viaggio", kurz: "iPhone e Android, senza App Store.",
    html: `<ul><li><b>iPhone</b>: aprire l'indirizzo in Safari, Condividi, poi «Aggiungi alla schermata Home».</li>
      <li><b>Android</b>: in Chrome aprire il menu, poi «Installa app».</li></ul>
      <p>L'app parte poi senza barra del browser. Dati di accesso e di progetto non vengono mai salvati offline sul cellulare.</p>`
  },
  desktop: {
    titel: "App desktop per Windows, macOS e Linux", stichworte: "desktop windows mac linux installare server indirizzo", kurz: "Collegarsi al server della vostra azienda.",
    html: `<p>Al primo avvio l'app desktop chiede l'indirizzo del server aziendale (solo HTTPS) o avvia la demo offline. La scelta si può cambiare in seguito.</p>`
  },
  kontakt: {
    titel: "Contattare il supporto", stichworte: "supporto aiuto contatto ticket richiesta segnalare errore telefono email", kurz: "Richiesta dall'app o direttamente.",
    html: `<p>Il modo più rapido è il <a href="#/support">modulo di supporto</a>: la richiesta arriva al supporto con la vostra azienda, il vostro ruolo e, se lo desiderate, la vista attuale, e ne vedete lo stato nell'app.</p>
      <p>Descrivete: cosa volevate fare, cosa è successo, e da quando. Uno screenshot aiuta, ma per ora non può essere allegato; inviatelo per e-mail su richiesta.</p>
      <div data-kontakt></div>`
  },
  dringlichkeit: {
    titel: "Quanto è urgente la mia richiesta?", stichworte: "urgenza priorità critica alta normale bassa guasto", kurz: "Come classificarla correttamente.",
    html: `<table><tbody><tr><td><b>Critica</b></td><td>Nessuno in azienda può lavorare (ad es. accesso disturbato per tutti), oppure i dati sembrano errati o persi.</td></tr>
      <tr><td><b>Alta</b></td><td>Una funzione importante non funziona e non c'è alternativa, ad es. un'approvazione con scadenza oggi.</td></tr>
      <tr><td><b>Normale</b></td><td>Un errore con alternativa, o una domanda sull'uso.</td></tr>
      <tr><td><b>Bassa</b></td><td>Desiderio o idea di miglioramento.</td></tr></tbody></table>
      <p>I tempi di reazione per livello figurano negli <a href="#/hilfe?a=sla">impegni di servizio</a>.</p>`
  },
  status: {
    titel: "Funziona tutto? La pagina di stato", stichworte: "stato disturbo guasto manutenzione disponibilità lento", kurz: "Server, banca dati e IA a colpo d'occhio.",
    html: `<p>La <a href="#/status">pagina di stato</a> verifica dal vivo se server, banca dati e agenti IA sono raggiungibili, e se il vostro dispositivo è online. Se il server è completamente fuori uso, nemmeno l'app si apre. Per questo è prevista una pagina di stato pubblica indipendente, non appena Voss l'avrà attivata.</p>`
  },
  sla: {
    titel: "Impegni di servizio (bozza)", stichworte: "sla livello di servizio disponibilità tempo di reazione manutenzione impegno contratto", kurz: "Bozza, non ancora vincolante.",
    html: `<p class="entwurf"><b>Bozza, non vincolante.</b> Gli impegni di servizio sono in fase di definizione. Fa fede solo il vostro contratto. I campi tra parentesi quadre sono ancora aperti.</p>
      <table><tbody><tr><td><b>Orari di servizio</b></td><td>[giorni e orari]</td></tr>
      <tr><td><b>Disponibilità</b></td><td>[valore obiettivo in %] al mese, escluse le manutenzioni annunciate</td></tr>
      <tr><td><b>Finestra di manutenzione</b></td><td>[fascia oraria], annunciata [preavviso] prima</td></tr>
      <tr><td><b>Prima reazione</b></td><td>Critica [tempo] · Alta [tempo] · Normale [tempo] · Bassa [tempo]</td></tr>
      <tr><td><b>Backup dei dati</b></td><td>[frequenza], conservato [durata]</td></tr>
      <tr><td><b>Ubicazione dei dati</b></td><td>[centro dati / paese]</td></tr></tbody></table>`
  }
} satisfies ArtikelText;
