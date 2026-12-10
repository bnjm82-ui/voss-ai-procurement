import type { ArtikelText } from "./typ";

export default {
  willkommen: {
    titel: "Bienvenue : comment Voss AI Procurement est organisé", stichworte: "aperçu démarrage navigation visite", kurz: "Les principaux espaces en deux minutes.",
    html: `<p>Voss AI Procurement prépare les achats dans la construction : des agents lisent les offres, comparent les prix et proposent une adjudication. La décision revient toujours à des personnes, au niveau A, B ou C selon le montant.</p>
      <ul><li><b>Vue d'ensemble</b> : la situation du projet pour votre rôle (investisseur, maître d'ouvrage, planification, EG/ET, achats).</li>
      <li><b>Déroulement en direct</b> : un lot CFC étape par étape, de la demande à la validation.</li>
      <li><b>Achats</b> : tous les lots avec budget, offre, niveau et statut.</li>
      <li><b>Soumissionnaires</b> et <b>maquette numérique</b> : qui livre quoi, et où dans le bâtiment.</li>
      <li><b>KPI &amp; gouvernance</b> : indicateurs et règles avec les seuils de validation.</li>
      <li><b>Données &amp; import</b> : importer listes de soumissionnaires et descriptifs.</li>
      <li><b>Interroger le projet</b> (⌘K ou /) : questions en langage courant, réponses avec sources.</li></ul>
      <p>La <button class="btn sm" data-tour>visite guidée</button> montre les espaces directement dans l'application.</p>`
  },
  einrichtung: {
    titel: "Configurer votre entreprise : les quatre premières étapes", stichworte: "onboarding configuration entreprise équipe inviter projet rôles nouveau client", kurz: "Données de l'entreprise, équipe, premier projet, vérifier les rôles.",
    html: `<p>Sous <a href="#/start">Configuration</a>, l'application guide l'administration en quatre étapes. L'avancement est toujours visible, l'ordre est libre.</p>
      <ol><li><b>Entreprise</b> : nom, adresse, IDE et personne de contact. Ces données figurent p. ex. sur les exports.</li>
      <li><b>Inviter l'équipe</b> : nom, e-mail et rôle. L'application génère un mot de passe initial que la personne doit remplacer lors de sa première connexion. Transmettez-le séparément de l'invitation, p. ex. par téléphone ou SMS.</li>
      <li><b>Premier projet</b> : créer le projet et importer les lots CFC avec budget en CSV (<a href="#/hilfe?a=import">instructions</a>).</li>
      <li><b>Vérifier rôles et validations</b> : qui peut valider à quel niveau, et les seuils conviennent-ils ? (<a href="#/hilfe?a=rollen">rôles</a>, <a href="#/hilfe?a=stufen">niveaux</a>)</li></ol>`
  },
  "offline-server": {
    titel: "Démo hors ligne et exploitation en entreprise : la différence", stichworte: "démo hors ligne fictif serveur connexion données d'exemple", kurz: "Ce qui est enregistré et ce qui ne l'est pas.",
    html: `<p><b>Démo hors ligne</b> : fonctionne sans serveur avec un projet de référence fictif (transformation de bureaux en 28 appartements d'affaires). Tout ce que vous y faites reste uniquement dans ce navigateur et sert de démonstration.</p>
      <p><b>Exploitation en entreprise</b> : vous vous connectez au serveur de votre entreprise. Projets, validations, règles et journal d'audit sont enregistrés, les droits suivent votre rôle.</p>
      <p>En haut à droite, l'étiquette « Données d'exemple fictives » indique que vous êtes dans la démo.</p>`
  },
  stufen: {
    titel: "Niveaux de validation A, B et C", stichworte: "validation niveau seuil montant escalade règles autonome approbation", kurz: "Qui décide à partir de quel montant.",
    html: `<p>Chaque lot CFC reçoit un niveau de validation. Il dépend du montant et des règles d'escalade (p. ex. nouveau fournisseur, corps de métier critique, écart par rapport au budget).</p>
      <ul><li><b>Niveau A</b> : l'agent prépare l'adjudication, les achats confirment.</li>
      <li><b>Niveau B</b> : la direction des achats ou la direction générale valide.</li>
      <li><b>Niveau C</b> : seule la direction générale valide.</li></ul>
      <p>Les seuils et règles sont définis par la direction générale et l'administration sous <a href="#/kpi">KPI &amp; gouvernance</a>. Chaque modification figure dans le journal d'audit.</p>`
  },
  freigeben: {
    titel: "Valider, renvoyer ou refuser une adjudication", stichworte: "valider négocier refuser justification décision adjudication", kurz: "La décision dans le déroulement en direct, étape 3.",
    html: `<ol><li>Ouvrez le lot dans le <a href="#/flow">déroulement en direct</a>.</li><li>L'étape 2 « Agents » fait vérifier le comparatif des offres par les agents.</li>
      <li>L'étape 3 « Validation » montre la recommandation, les sources et le degré de certitude. Choisissez <b>Valider</b>, <b>Retour à la négociation</b> ou <b>Refuser</b>.</li></ol>
      <p>Pour « Négocier » et « Refuser », l'application demande une brève justification. Si votre validation s'écarte de la recommandation de l'IA, cela figure dans le journal d'audit. Un bouton grisé signifie que votre rôle n'a pas le niveau requis.</p>
      <p>Imprimez la demande d'adjudication à signer depuis la carte des offres du lot (imprimer ou « Enregistrer en PDF »).</p>`
  },
  frag: {
    titel: "Bien utiliser « Interroger le projet »", stichworte: "question ia claude recherche chat assistant sources coûts risque", kurz: "Questions en langage courant, réponses avec sources.",
    html: `<p>Ouvrez le champ de question en haut ou avec ⌘K ou /. Les bonnes questions nomment un lot ou un thème, p. ex. « Quels lots dépassent le budget ? » ou « Quel est le risque pour le CFC 281 ? ».</p>
      <p>Chaque réponse montre le calcul, les sources avec lien et un degré de certitude. En exploitation avec accès IA, Claude répond exclusivement à partir des données du projet. Sans accès IA ou hors ligne, l'application calcule la réponse elle-même et le signale.</p>`
  },
  angebote: {
    titel: "Importer des offres et les faire analyser", stichworte: "offre pdf csv importer comparatif analyse recommandation soumissionnaire", kurz: "Télécharger un PDF ou CSV, l'agent reprend les positions.",
    html: `<p>Dans la carte des offres d'un lot, vous téléchargez les offres des entreprises. L'agent « Lire l'offre » reprend positions, prix, délais et réserves dans une structure fixe. Ensuite, l'agent « Analyse » vérifie le comparatif et recommande un soumissionnaire avec justification.</p>
      <p>Sans accès IA, les offres CSV peuvent tout de même être importées ; l'analyse suit alors des règles fixes. Chaque exécution IA figure avec son coût dans le journal IA sous <a href="#/admin">Administration</a>.</p>`
  },
  "ki-grenzen": {
    titel: "Ce que l'IA peut faire et ce qu'elle ne fait pas", stichworte: "ia limites responsabilité humain décide hallucination protection des données budget", kurz: "L'IA prépare, les personnes décident.",
    html: `<ul><li>L'IA ne décide jamais d'une adjudication. Elle fournit des propositions avec sources.</li>
      <li>Vérifiez les recommandations comme le travail d'une nouvelle collaboratrice : plausibles, mais pas infaillibles.</li>
      <li>La direction générale peut fixer un budget IA mensuel. S'il est épuisé, les agents continuent selon des règles.</li></ul>`
  },
  import: {
    titel: "Importer des lots CFC en CSV", stichworte: "import csv excel cfc lots budget modèle colonnes erreurs", kurz: "Colonnes, modèle et erreurs fréquentes.",
    html: `<p>Colonnes obligatoires (noms allemands) : <b>BKP</b> (CFC), <b>Bezeichnung</b> (désignation), <b>Budget</b>. Facultatives : Menge, Vertragsart (L, W, LW), Angebot, Kraljic (Routine, Hebel, Engpass, Strategisch), Neuer Lieferant (ja/nein), Lieferzeit Wochen, Montage KW, Quelle.</p>
      <p>Séparateur point-virgule ou virgule, encodage UTF-8 ou standard Excel sous Windows. L'application signale les erreurs par ligne. Les lots existants sont mis à jour, ceux déjà adjugés restent inchangés.</p>
      <p><b>Erreurs fréquentes</b> : budget avec du texte (« env. 50'000 »), numéro CFC vide, cellules fusionnées d'Excel. Un modèle est disponible lors de l'import.</p>`
  },
  exporte: {
    titel: "Exports : comparatif, adjudications, demande d'adjudication, toutes les données", stichworte: "export csv pdf imprimer export de données résiliation archive", kurz: "Ce que vous pouvez extraire et où.",
    html: `<ul><li><b>Comparatif des offres</b> par lot et <b>toutes les adjudications</b> d'un projet en CSV (compatible Excel).</li>
      <li><b>Demande d'adjudication</b> par lot à imprimer ou en PDF via la boîte de dialogue d'impression.</li>
      <li><b>Journal d'audit</b> en CSV (direction des achats, direction générale, administration).</li>
      <li><b>Toutes les données de l'entreprise</b> en JSON (administration, sous <a href="#/admin">Administration</a>), p. ex. pour l'archivage.</li></ul>
      <p>Les exports sont établis dans la langue choisie.</p>`
  },
  rollen: {
    titel: "Rôles et droits", stichworte: "rôle droits achats direction des achats direction générale administration lecture autorisation", kurz: "Qui peut faire quoi.",
    html: `<table><tbody><tr><td><b>Achats</b></td><td>lire et importer des données, confirmer le niveau A</td></tr>
      <tr><td><b>Direction des achats</b></td><td>en plus niveau B, créer des projets, lire le journal d'audit</td></tr>
      <tr><td><b>Direction générale</b></td><td>en plus niveau C, modifier les règles</td></tr>
      <tr><td><b>Administration</b></td><td>utilisateurs, entreprise, règles, journal d'audit ; ne décide jamais des adjudications</td></tr>
      <tr><td><b>Lecture seule</b></td><td>consulter les données</td></tr></tbody></table>`
  },
  passwort: {
    titel: "Mot de passe oublié ou compte bloqué", stichworte: "mot de passe oublié réinitialiser bloqué connexion double authentification téléphone perdu", kurz: "Qui aide, et comment continuer.",
    html: `<p>Adressez-vous à l'administration de votre entreprise. Elle peut, sous <a href="#/admin">Administration</a>, générer un mot de passe initial ou réinitialiser l'authentification à deux facteurs. Vous devrez remplacer le mot de passe initial lors de votre prochaine connexion.</p>
      <p>Si la seule administration est elle-même bloquée, le support Voss vous aide (<a href="#/hilfe?a=kontakt">contact</a>).</p>`
  },
  zweifaktor: {
    titel: "Configurer l'authentification à deux facteurs", stichworte: "deux facteurs 2fa totp application d'authentification code sécurité", kurz: "En deux minutes avec une application d'authentification.",
    html: `<ol><li>Ouvrez l'<a href="#/admin">Administration</a>, section « Authentification à deux facteurs ».</li><li>Scannez le code QR avec une application d'authentification (p. ex. l'application de codes à usage unique de votre smartphone).</li><li>Saisissez le code à six chiffres.</li></ol>
      <p>L'administration peut exiger l'authentification à deux facteurs pour tous les utilisateurs de l'entreprise.</p>`
  },
  pruefprotokoll: {
    titel: "Le journal d'audit", stichworte: "audit journal traçable révision sha-256 chaîne", kurz: "Chaque validation traçable.",
    html: `<p>Chaque connexion, validation, modification de règle, chaque import et chaque demande au support est consigné dans le journal d'audit. Les entrées sont chaînées par SHA-256, les modifications ultérieures sont détectées. L'administration indique si la chaîne est intacte.</p>`
  },
  handy: {
    titel: "Installer sur le téléphone", stichworte: "téléphone mobile iphone android app installer écran d'accueil pwa en déplacement", kurz: "iPhone et Android, sans App Store.",
    html: `<ul><li><b>iPhone</b> : ouvrir l'adresse dans Safari, Partager, puis « Sur l'écran d'accueil ».</li>
      <li><b>Android</b> : ouvrir le menu dans Chrome, puis « Installer l'application ».</li></ul>
      <p>L'application démarre alors sans barre de navigateur. Les données de connexion et de projet ne sont jamais enregistrées hors ligne sur le téléphone.</p>`
  },
  desktop: {
    titel: "Application de bureau pour Windows, macOS et Linux", stichworte: "bureau windows mac linux installer serveur adresse", kurz: "Se connecter au serveur de votre entreprise.",
    html: `<p>Au premier démarrage, l'application de bureau demande l'adresse du serveur de votre entreprise (HTTPS uniquement) ou lance la démo hors ligne. Ce choix peut être modifié plus tard.</p>`
  },
  kontakt: {
    titel: "Contacter le support", stichworte: "support aide contact ticket demande signaler erreur téléphone email", kurz: "Demande depuis l'application ou directement.",
    html: `<p>Le plus rapide est le <a href="#/support">formulaire de support</a> : la demande parvient au support avec votre entreprise, votre rôle et, si vous le souhaitez, la vue actuelle, et vous voyez son état dans l'application.</p>
      <p>Veuillez décrire : ce que vous vouliez faire, ce qui s'est passé, et depuis quand. Une capture d'écran aide, mais ne peut pas encore être jointe ; envoyez-la par e-mail sur demande.</p>
      <div data-kontakt></div>`
  },
  dringlichkeit: {
    titel: "Quelle est l'urgence de ma demande ?", stichworte: "urgence priorité critique élevée normale basse panne", kurz: "Comment bien la classer.",
    html: `<table><tbody><tr><td><b>Critique</b></td><td>Personne dans l'entreprise ne peut travailler (p. ex. connexion perturbée pour tous), ou des données semblent fausses ou perdues.</td></tr>
      <tr><td><b>Élevée</b></td><td>Une fonction importante ne marche pas et il n'y a pas de contournement, p. ex. une validation avec échéance aujourd'hui.</td></tr>
      <tr><td><b>Normale</b></td><td>Une erreur avec contournement, ou une question d'utilisation.</td></tr>
      <tr><td><b>Basse</b></td><td>Souhait ou idée d'amélioration.</td></tr></tbody></table>
      <p>Les délais de réaction par niveau figurent dans les <a href="#/hilfe?a=sla">engagements de service</a>.</p>`
  },
  status: {
    titel: "Tout fonctionne ? La page de statut", stichworte: "statut perturbation panne maintenance disponibilité lent", kurz: "Serveur, base de données et IA en un coup d'œil.",
    html: `<p>La <a href="#/status">page de statut</a> vérifie en direct si le serveur, la base de données et les agents IA sont accessibles, et si votre appareil est en ligne. Si le serveur est totalement en panne, l'application ne s'ouvre pas non plus. Une page de statut publique indépendante est prévue à cet effet, dès que Voss l'aura mise en place.</p>`
  },
  sla: {
    titel: "Engagements de service (projet)", stichworte: "sla niveau de service disponibilité délai de réaction maintenance engagement contrat", kurz: "Projet, pas encore contraignant.",
    html: `<p class="entwurf"><b>Projet, non contraignant.</b> Les engagements de service sont en cours de définition. Seul votre contrat fait foi. Les champs entre crochets sont encore ouverts.</p>
      <table><tbody><tr><td><b>Heures de service</b></td><td>[jours et heures]</td></tr>
      <tr><td><b>Disponibilité</b></td><td>[valeur cible en %] par mois, hors maintenances annoncées</td></tr>
      <tr><td><b>Fenêtre de maintenance</b></td><td>[plage horaire], annoncée [préavis] à l'avance</td></tr>
      <tr><td><b>Première réaction</b></td><td>Critique [délai] · Élevée [délai] · Normale [délai] · Basse [délai]</td></tr>
      <tr><td><b>Sauvegarde</b></td><td>[fréquence], conservée [durée]</td></tr>
      <tr><td><b>Lieu des données</b></td><td>[centre de données / pays]</td></tr></tbody></table>`
  }
} satisfies ArtikelText;
