# Gros Monsieur

Application PWA de suivi d'entraînement fitness et musculation.

**Appli :** [gros-monsieur.pages.dev](https://gros-monsieur.pages.dev/)

---

## Fonctionnalités

- **Bibliothèque d'exercices** — près de 300 exercices pré-chargés (barre, haltère, poulie, machine, kettlebell, poids de corps, cardio) avec instructions pas à pas, filtres, recherche, création d'exercices personnalisés
- **Routines** — création et édition de routines d'entraînement réutilisables
- **Session active** — timer en temps réel, log des séries (kg × reps), détection automatique des PRs, minuteur de repos configurable, minimisation en barre flottante
- **Historique** — séances groupées par mois, vue détail, suppression
- **Mesures corporelles** — suivi du poids et de 13 mensurations avec historique
- **Tableau de bord** — widgets personnalisables (entraînements/semaine, progression exercice, calories, mesures)
- **Paramètres** — thème clair/sombre/automatique, couleur d'accent, langue (FR/EN), export/import JSON, import des séances de l'app Strong (CSV), sauvegarde automatique sur Google Drive

## Stack technique

- JavaScript natif en modules ES (pas de framework, pas de bundler)
- CSS à variables (thème clair/sombre, couleur d'accent)
- IndexedDB (persistance locale via `js/db.js`)
- Service worker — cache d'abord, appli utilisable hors ligne
- PWA installable (Android, iOS) et APK Android via Capacitor

## Structure

```
├── index.html
├── manifest.json
├── sw.js                 — service worker (liste de pré-cache et version générées)
├── css/
│   ├── variables.css     — couleurs, espacements, typo…
│   ├── reset.css
│   ├── layout.css        — coquille, navigation, modales, toasts, bandeau d'installation
│   ├── sw-update.css     — bandeau « Nouvelle version disponible »
│   ├── components.css    — boutons, champs, cartes, badges…
│   └── pages/            — styles propres à chaque page
├── js/
│   ├── app.js            — point d'entrée : thème, démarrage, installation PWA
│   ├── router.js         — routeur par hash, pages chargées à la demande
│   ├── i18n.js           — traductions (t(clé))
│   ├── db.js             — accès IndexedDB
│   ├── store.js          — état global (abonnements)
│   ├── sw-update.js      — enregistrement du service worker, bandeau de mise à jour
│   ├── components/       — bottom-nav.js, modal.js (point d'entrée unique des modales)
│   ├── data/             — exercises-seed.js, locales/fr.js et en.js
│   ├── pages/            — profil, historique, entrainement, session, exercices, mesurer
│   └── utils/            — helpers.js, export.js, chart.js (graphiques SVG), strong-import.js
├── functions/api/drive/  — connexion à Google Drive (fonctions Cloudflare Pages)
├── assets/               — icônes, Font Awesome (sous-ensemble chargé + fichiers d'origine)
├── tools/
│   ├── build-sw.mjs            — régénère le pré-cache et la version dans sw.js
│   ├── stage-www.mjs           — prépare www/ pour Capacitor
│   └── subset-fontawesome.mjs  — régénère le sous-ensemble Font Awesome
├── tests/                — tests navigateur (run.cjs, lib/harness.cjs, *.test.cjs)
└── android/              — projet Capacitor (APK : npm run android)
```

## Lancement local

Serveur HTTP requis (les modules ES ne se chargent pas en `file://`) :

```bash
npx serve .
# ou
python -m http.server 8080
```

## Tests

```bash
npm install          # une fois (playwright-core)
npm test             # tous les tests
npm test -- seance   # seulement les fichiers dont le nom contient « seance »
```

Les tests pilotent Edge (celui du poste, aucun navigateur à télécharger) sans interface, au format
téléphone, sur un serveur local lancé par `tests/run.cjs`. Derrière un proxy, définir
`NO_PROXY=localhost,127.0.0.1`.

Écrire un test : créer `tests/<domaine>.test.cjs` qui exporte `{ name, run(h) }` ou un tableau de tels
objets. `h` vient de `tests/lib/harness.cjs` : `h.page` (page Playwright), `h.goto('exercices')`,
`h.dbCall('dbGetAllSessions')`, `h.shot('nom')` (capture dans `tests/.out/`). Chaque test part d'un
navigateur vierge (IndexedDB et localStorage vides) et échoue s'il lève une exception ou si la page a
produit une erreur JS. Le service worker est bloqué, sauf avec `options: { serviceWorker: true }` :
voir `tests/sw.test.cjs`, qui simule aussi une publication (`h.serve`) et une panne réseau.

## Déploiement

Chaque push sur `master` lance les tests (`.github/workflows/tests.yml`) puis, s'ils passent, publie
`dist/` (`npm run stage:site`) et `functions/` sur Cloudflare Pages. L'ancienne adresse,
soreon.github.io/gros-monsieur, est encore servie par GitHub Pages, sans la sauvegarde Drive : elle propose
de transférer les données à la nouvelle, qui les reçoit dans le lien d'ouverture
(`js/utils/transfer.js`). Ne pas la couper tant que tout le monde n'a pas déménagé. Il n'y a pas d'étape de
build : tout fichier généré doit être committé.

Avant de pousser, après toute modification de l'appli (`index.html`, `manifest.json`, `css/`, `js/`, `assets/`) :

```bash
npm run sw           # régénère dans sw.js la liste de pré-cache et la version du cache
git add sw.js        # à committer avec le reste
npm run sw:check     # échoue (code de sortie 1) si sw.js n'est pas à jour
```

La liste des fichiers pré-cachés vient de l'arborescence et la version d'une empreinte de leur contenu :
plus de `CACHE_VERSION` à incrémenter à la main, et la version ne change que si un fichier change.

### Mise à jour chez l'utilisateur

Le nouveau service worker s'installe en arrière-plan puis attend : la page ouverte garde l'ancienne
version, entière. Un bandeau « Nouvelle version disponible — Recharger » apparaît ; l'accord de
l'utilisateur active la nouvelle version et recharge la page une fois. Sans accord, elle s'active au
prochain lancement, une fois l'appli complètement fermée. Pendant une séance, rien n'est proposé : le
bandeau attend la fin de la séance. Détails dans `js/sw-update.js` et `sw.js`.

Dans l'APK Android il n'y a pas de service worker : les fichiers sont embarqués, la mise à jour passe
par un nouvel APK.

## Données

Toutes les données sont stockées localement dans IndexedDB (aucun compte, aucune donnée sur un serveur à
nous). Export/import JSON disponible depuis les paramètres.

### Sauvegarde sur Google Drive

Facultative. Après connexion, l'appli envoie elle-même une sauvegarde au format de l'export JSON dans un
dossier « Gros Monsieur » du Drive de l'utilisateur (`js/utils/drive-backup.js`). Les fonctions de
`functions/api/drive/` ne font que renouveler la connexion.

Configuration, déjà faite pour l'adresse ci-dessus :

1. Projet Google Cloud `gros-monsieur` : API Drive activée, accès `drive.file`, écran de consentement
   « En production » (en mode test, la connexion expire au bout de 7 jours), client OAuth « Application
   Web » avec l'URI de redirection `https://gros-monsieur.pages.dev/api/drive/callback`.
2. Secrets du projet Cloudflare Pages : `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et
   `DRIVE_COOKIE_KEY` (32 octets aléatoires en base64 ; la changer déconnecte tout le monde).

Un secret modifié n'est pris en compte qu'à la publication suivante. Sans ces secrets, la sauvegarde Drive
n'apparaît pas dans l'appli.

## Crédits

Instructions d'exécution des exercices et une partie du catalogue : textes du jeu de données [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), Copyright (c) 2026 Hasan Emir Yıldırım, sous licence MIT (texte complet dans `js/data/LICENCE-exercises-dataset.txt`). Seuls les textes et données sont repris ; les images et animations de ce dépôt, qui ne sont pas sous cette licence, ne sont pas utilisées.
