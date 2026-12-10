import type { ArtikelText } from "./typ";

export default {
  willkommen: {
    titel: "Welcome: how Voss AI Procurement is organised", stichworte: "overview getting started navigation tour", kurz: "The main areas in two minutes.",
    html: `<p>Voss AI Procurement prepares construction procurement: agents read bids, compare prices and propose an award. People always decide, at level A, B or C depending on the amount.</p>
      <ul><li><b>Overview</b>: the project situation for your role (investor, client, planning, GC/TC, procurement).</li>
      <li><b>Live flow</b>: one BKP package step by step, from request to approval.</li>
      <li><b>Procurement</b>: all packages with budget, bid, level and status.</li>
      <li><b>Bidders</b> and <b>building model</b>: who supplies what, and where in the building.</li>
      <li><b>KPIs &amp; governance</b>: key figures and the rules with approval thresholds.</li>
      <li><b>Data &amp; import</b>: load bidder lists and bills of quantities.</li>
      <li><b>Ask the project</b> (⌘K or /): questions in plain language, answers with sources.</li></ul>
      <p>The <button class="btn sm" data-tour>product tour</button> shows the areas directly in the app.</p>`
  },
  einrichtung: {
    titel: "Set up your company: the first four steps", stichworte: "onboarding setup company team invite project roles new customer", kurz: "Company details, team, first project, check roles.",
    html: `<p>Under <a href="#/start">Setup</a> the app guides the administration through four steps. Progress is always visible, the order is up to you.</p>
      <ol><li><b>Company</b>: name, address, UID and contact person. These details appear e.g. on exports.</li>
      <li><b>Invite the team</b>: name, email and role. The app generates an initial password that the person must replace at first sign-in. Pass it on separately from the invitation, e.g. by phone or SMS.</li>
      <li><b>First project</b>: create the project and import the BKP packages with budget as CSV (<a href="#/hilfe?a=import">instructions</a>).</li>
      <li><b>Check roles and approvals</b>: who may approve at which level, and do the thresholds fit? (<a href="#/hilfe?a=rollen">roles</a>, <a href="#/hilfe?a=stufen">levels</a>)</li></ol>`
  },
  "offline-server": {
    titel: "Offline demo and company operation: the difference", stichworte: "demo offline fictitious server sign-in sample data", kurz: "What is saved and what isn't.",
    html: `<p><b>Offline demo</b>: runs without a server using a fictitious reference project (office conversion into 28 business apartments). Everything you do there stays only in this browser and is a demonstration.</p>
      <p><b>Company operation</b>: you sign in to your company's server. Projects, approvals, rules and the audit trail are saved, permissions follow your role.</p>
      <p>The “Fictitious sample data” label at the top right shows that you are in the demo.</p>`
  },
  stufen: {
    titel: "Approval levels A, B and C", stichworte: "approval level threshold amount escalation rules autonomous authorisation", kurz: "Who decides from which amount.",
    html: `<p>Every BKP package gets an approval level. It depends on the amount and on escalation rules (e.g. new supplier, bottleneck trade, deviation from budget).</p>
      <ul><li><b>Level A</b>: the agent prepares the award, procurement confirms.</li>
      <li><b>Level B</b>: head of procurement or executive board approves.</li>
      <li><b>Level C</b>: only the executive board approves.</li></ul>
      <p>Thresholds and rules are set by the executive board and administration under <a href="#/kpi">KPIs &amp; governance</a>. Every change is recorded in the audit trail.</p>`
  },
  freigeben: {
    titel: "Approve, send back or reject an award", stichworte: "approve negotiate reject reason decision award", kurz: "The decision in the live flow, step 3.",
    html: `<ol><li>Open the package in the <a href="#/flow">live flow</a>.</li><li>Step 2 “Agents” has the agents check the bid comparison.</li>
      <li>Step 3 “Approval” shows recommendation, sources and confidence. Choose <b>Approve</b>, <b>Back to negotiation</b> or <b>Reject</b>.</li></ol>
      <p>For “Negotiate” and “Reject” the app asks for a short reason. If your approval deviates from the AI recommendation, the audit trail records it. A greyed-out button means your role lacks the level.</p>
      <p>Print the award request for signature from the package's bid card (print or “Save as PDF”).</p>`
  },
  frag: {
    titel: "Making good use of “Ask the project”", stichworte: "question ai claude search chat assistant sources costs risk", kurz: "Questions in plain language, answers with sources.",
    html: `<p>Open the question field at the top or with ⌘K or /. Good questions name a package or a topic, e.g. “Which packages exceed the budget?” or “What is the risk for BKP 281?”.</p>
      <p>Every answer shows the workings, the sources with links and a confidence level. In company operation with AI access, Claude answers exclusively from the project data. Without AI access or offline, the app calculates the answer itself and says so.</p>`
  },
  angebote: {
    titel: "Import bids and have them analysed", stichworte: "bid pdf csv import comparison analysis recommendation bidder", kurz: "Upload PDF or CSV, the agent transfers the items.",
    html: `<p>In a package's bid card you upload contractor bids. The “Read bid” agent transfers items, prices, deadlines and reservations into a fixed structure. Then the “Analysis” agent checks the bid comparison and recommends a bidder with reasons.</p>
      <p>Without AI access, CSV bids can still be imported; the analysis then follows fixed rules. Every AI run is listed with its cost in the AI log under <a href="#/admin">Administration</a>.</p>`
  },
  "ki-grenzen": {
    titel: "What the AI may and may not do", stichworte: "ai limits responsibility people decide hallucination data protection budget", kurz: "AI prepares, people decide.",
    html: `<ul><li>The AI never decides on an award. It provides proposals with sources.</li>
      <li>Check recommendations like the work of a new colleague: plausible, but not infallible.</li>
      <li>The executive board can set a monthly AI budget. Once it is used up, the agents continue rule-based.</li></ul>`
  },
  import: {
    titel: "Import BKP packages as CSV", stichworte: "import csv excel bkp packages budget template columns errors", kurz: "Columns, template and typical errors.",
    html: `<p>Required columns (German names): <b>BKP</b>, <b>Bezeichnung</b> (description), <b>Budget</b>. Optional: Menge, Vertragsart (L, W, LW), Angebot, Kraljic (Routine, Hebel, Engpass, Strategisch), Neuer Lieferant (ja/nein), Lieferzeit Wochen, Montage KW, Quelle.</p>
      <p>Separator semicolon or comma, encoding UTF-8 or the Excel default on Windows. The app reports errors per row. Existing packages are updated, already awarded ones stay unchanged.</p>
      <p><b>Typical errors</b>: budget containing text (“approx. 50'000”), empty BKP number, merged cells from Excel. A template is available when importing.</p>`
  },
  exporte: {
    titel: "Exports: bid comparison, awards, award request, all data", stichworte: "export csv pdf print data export termination archive", kurz: "What you can get out, and where.",
    html: `<ul><li><b>Bid comparison</b> per package and <b>all awards</b> of a project as CSV (Excel-ready).</li>
      <li><b>Award request</b> per package for printing or as PDF via the print dialog.</li>
      <li><b>Audit trail</b> as CSV (head of procurement, executive board, administration).</li>
      <li><b>All company data</b> as JSON (administration, under <a href="#/admin">Administration</a>), e.g. for archiving.</li></ul>
      <p>Exports are produced in the selected language.</p>`
  },
  rollen: {
    titel: "Roles and permissions", stichworte: "role permissions procurement head of procurement executive board administration read authorisation", kurz: "Who may do what.",
    html: `<table><tbody><tr><td><b>Procurement</b></td><td>read and import data, confirm level A</td></tr>
      <tr><td><b>Head of procurement</b></td><td>also level B, create projects, read the audit trail</td></tr>
      <tr><td><b>Executive board</b></td><td>also level C, change the rules</td></tr>
      <tr><td><b>Administration</b></td><td>users, company, rules, audit trail; never decides on awards</td></tr>
      <tr><td><b>Read only</b></td><td>view data</td></tr></tbody></table>`
  },
  passwort: {
    titel: "Forgotten password or locked account", stichworte: "password forgotten reset locked sign-in login two-factor phone lost", kurz: "Who helps, and what happens next.",
    html: `<p>Contact your company's administration. Under <a href="#/admin">Administration</a> it can generate an initial password or reset two-factor sign-in. You must replace the initial password at your next sign-in.</p>
      <p>If the only administrator is locked out, Voss support helps (<a href="#/hilfe?a=kontakt">contact</a>).</p>`
  },
  zweifaktor: {
    titel: "Set up two-factor sign-in", stichworte: "two-factor 2fa totp authenticator app code security", kurz: "In two minutes with an authenticator app.",
    html: `<ol><li>Open <a href="#/admin">Administration</a>, section “Two-factor sign-in”.</li><li>Scan the QR code with an authenticator app (e.g. your smartphone's one-time code app).</li><li>Enter the six-digit code.</li></ol>
      <p>The administration can require two-factor sign-in for all users of the company.</p>`
  },
  pruefprotokoll: {
    titel: "The audit trail", stichworte: "audit trail traceable revision sha-256 chain", kurz: "Every approval traceable.",
    html: `<p>Every sign-in, approval, rule change, import and support request is recorded in the audit trail. Entries are chained by SHA-256, later changes are detected. The administration shows whether the chain is intact.</p>`
  },
  handy: {
    titel: "Install on your phone", stichworte: "phone mobile iphone android app install home screen pwa on the go", kurz: "iPhone and Android, without an app store.",
    html: `<ul><li><b>iPhone</b>: open the address in Safari, Share, then “Add to Home Screen”.</li>
      <li><b>Android</b>: open the menu in Chrome, then “Install app”.</li></ul>
      <p>The app then starts without a browser bar. Sign-in and project data are never stored offline on the phone.</p>`
  },
  desktop: {
    titel: "Desktop app for Windows, macOS and Linux", stichworte: "desktop windows mac linux install server address", kurz: "Connect to your company's server.",
    html: `<p>At first start, the desktop app asks for your company server's address (HTTPS only) or starts the offline demo. The choice can be changed later.</p>`
  },
  kontakt: {
    titel: "Contact support", stichworte: "support help contact ticket request report bug phone email", kurz: "Request from the app or directly.",
    html: `<p>The fastest way is the <a href="#/support">support form</a>: the request reaches support with your company, your role and, if you wish, the current view, and you can see its status in the app.</p>
      <p>Please describe: what you wanted to do, what happened, and since when. A screenshot helps but cannot be attached yet; send it by email on request.</p>
      <div data-kontakt></div>`
  },
  dringlichkeit: {
    titel: "How urgent is my request?", stichworte: "urgency priority critical high normal low outage", kurz: "How to classify it correctly.",
    html: `<table><tbody><tr><td><b>Critical</b></td><td>Nobody in the company can work (e.g. sign-in disrupted for everyone), or data appears wrong or lost.</td></tr>
      <tr><td><b>High</b></td><td>An important function fails and there is no workaround, e.g. an approval due today.</td></tr>
      <tr><td><b>Normal</b></td><td>An error with a workaround, or a question about use.</td></tr>
      <tr><td><b>Low</b></td><td>Wish or idea for improvement.</td></tr></tbody></table>
      <p>Response times per level are in the <a href="#/hilfe?a=sla">service commitments</a>.</p>`
  },
  status: {
    titel: "Is everything running? The status page", stichworte: "status disruption outage maintenance availability slow", kurz: "Server, database and AI at a glance.",
    html: `<p>The <a href="#/status">status page</a> checks live whether server, database and AI agents are reachable, and whether your device is online. If the server is completely down, the app won't open either. For that there will be an independent public status page as soon as Voss has set it up.</p>`
  },
  sla: {
    titel: "Service commitments (draft)", stichworte: "sla service level availability response time maintenance commitment contract", kurz: "Draft, not yet binding.",
    html: `<p class="entwurf"><b>Draft, not binding.</b> The service commitments are currently being defined. Only your contract is binding. Fields in square brackets are still open.</p>
      <table><tbody><tr><td><b>Service hours</b></td><td>[days and times]</td></tr>
      <tr><td><b>Availability</b></td><td>[target in %] per month, excluding announced maintenance</td></tr>
      <tr><td><b>Maintenance window</b></td><td>[time window], announced [notice] in advance</td></tr>
      <tr><td><b>First response</b></td><td>Critical [time] · High [time] · Normal [time] · Low [time]</td></tr>
      <tr><td><b>Backup</b></td><td>[frequency], retained [duration]</td></tr>
      <tr><td><b>Data location</b></td><td>[data centre / country]</td></tr></tbody></table>`
  }
} satisfies ArtikelText;
