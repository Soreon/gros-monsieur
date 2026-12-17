/**
 * app.js — Point d'entrée principal
 * Gros Monsieur PWA
 *
 * Ordre d'initialisation :
 *  1. Thème (js/theme.js, appliqué dès son import → évite le FOUC)
 *  2. i18n
 *  3. Base de données, stockage persistant
 *  4. Bottom nav
 *  5. Routeur
 *  6. Écran de séance, invite d'installation
 *  7. Service Worker
 */

// Importé en premier : applique le thème mémorisé dès l'évaluation du module.
import { setTheme, applyAccent } from './theme.js';
import { initI18n, t } from './i18n.js';
import { initRouter } from './router.js';
import { BottomNav } from './components/bottom-nav.js';
import { initDB, dbGetProfile } from './db.js';
import { initInstallPrompt } from './install.js';
import { captureSharedText } from './utils/shared-text.js';
import { captureDriveReturn, initDriveBackup } from './utils/drive-backup.js';
import { captureTransfer, isOldAddress } from './utils/transfer.js';
import { escapeHtml } from './utils/helpers.js';
import SessionOverlay from './pages/session.js';

/**
 * Demande au navigateur de ne pas évincer IndexedDB quand le stockage vient
 * à manquer (sans cela, l'origine est « au mieux » et peut être vidée).
 * Silencieux : pas d'invite sur Chromium (accordé selon l'usage/l'installation),
 * et un refus ne change rien au fonctionnement.
 */
async function requestPersistentStorage() {
  try {
    if (!navigator.storage?.persist) return;
    if (navigator.storage.persisted && await navigator.storage.persisted()) return;
    await navigator.storage.persist();
  } catch (err) {
    console.warn('[App] Stockage persistant indisponible :', err);
  }
}

// ── Bootstrap ─────────────────────────────────────────────────
async function init() {
  // 1b. Données envoyées par l'ancienne adresse (avant i18n : la langue en vient)
  const transfer = captureTransfer();

  // 2. i18n
  const savedLocale = localStorage.getItem('gm-locale') || 'fr';
  await initI18n(savedLocale);

  // 3. Initialisation DB (seed exercices + profil par défaut)
  await initDB();

  // 3b. Stockage persistant — sans attendre la réponse (ne bloque pas le démarrage)
  requestPersistentStorage();

  // Sync le thème depuis le profil DB (priorité sur localStorage)
  const profile = await dbGetProfile();
  const savedTheme = profile?.theme ?? localStorage.getItem('gm-theme') ?? 'dark';
  setTheme(savedTheme);
  applyAccent(profile?.settings?.accentColor ?? localStorage.getItem('gm-accent') ?? 'default');

  // 4. Bottom nav
  const navEl = document.getElementById('bottom-nav');
  const nav = new BottomNav(navEl);
  nav.render();

  // 4b. Partage vers l'appli (Android) : le texte reçu est mis de côté et
  // l'adresse pointe sur l'onglet Entraînement, avant que le routeur ne lise le hash.
  captureSharedText();

  // 4c. Retour de la connexion à Google Drive : même principe, vers le profil.
  const driveReturn = captureDriveReturn();

  // 5. Routeur
  initRouter();

  // 6. Session overlay (persistant, écoute l'événement 'start-session')
  const sessionOverlay = new SessionOverlay();
  document.getElementById('app').addEventListener('start-session', async (e) => {
    // detail.routine : objet routine éphémère (ex. « Refaire cette séance »
    // depuis l'historique) — detail.routineId : routine persistée en base.
    await sessionOverlay.start(e.detail?.routine ?? e.detail?.routineId ?? null);
  });

  // 6b. Reprise d'une séance interrompue (brouillon localStorage
  // 'gm-active-session'). Choix : reprise automatique en mode minimisé
  // (barre de session visible, chrono recalculé depuis startTime) — moins
  // intrusif qu'un confirm() bloquant au démarrage ; l'utilisateur peut
  // toujours annuler la séance depuis l'overlay.
  try {
    await sessionOverlay.resumeDraft();
  } catch (err) {
    console.warn('[App] Reprise de séance impossible :', err);
  }

  // 6c. Sauvegarde automatique sur Google Drive (sans effet si non connecté)
  initDriveBackup();
  if (driveReturn) {
    import('./components/backup-dialogs.js')
      .then(m => m.handleDriveReturn(driveReturn))
      .catch(err => console.warn('[App] Suite de la connexion à Drive :', err));
  }

  // 8. Invite d'installation (les traductions sont chargées : le bandeau peut s'afficher)
  // Pas à l'ancienne adresse : l'appli a déménagé, c'est la nouvelle qu'il faut installer.
  if (!isOldAddress()) initInstallPrompt();

  // 9. Déménagement vers gros-monsieur.pages.dev : envoi, réception, fin
  if (isOldAddress() || transfer !== null || sessionStorage.getItem('gm-transfer-received') !== null) {
    import('./components/move-dialogs.js')
      .then(m => isOldAddress() ? m.showMoveNotice()
        : transfer !== null ? m.handleTransfer(transfer) : m.showTransferDone())
      .catch(err => console.warn('[App] Déménagement :', err));
  }

  // 7. Service Worker — enregistrement, détection des mises à jour et bandeau
  // « Nouvelle version disponible » : tout est dans sw-update.js (sans effet
  // dans la coquille Capacitor, où les fichiers sont déjà locaux à l'APK).
  // Import à la demande : rien ne presse, et le démarrage n'en dépend pas.
  import('./sw-update.js')
    .then(m => m.initServiceWorker())
    .catch(err => console.warn('[SW] Module de mise à jour indisponible :', err));
}

init().catch(err => {
  console.error('[App] Erreur d\'initialisation :', err);
  // Les traductions ne sont pas forcément chargées (l'échec peut venir de là) :
  // t() renvoie alors la clé, on retombe sur le texte français.
  const title = t('state.boot_error');
  document.getElementById('page-container').innerHTML = `
    <div class="page">
      <div class="empty-state">
        <i class="fa-solid fa-triangle-exclamation empty-state__icon"></i>
        <p class="empty-state__title">${escapeHtml(title === 'state.boot_error' ? 'Erreur de démarrage' : title)}</p>
        <p class="empty-state__text">${escapeHtml(err?.message ?? String(err))}</p>
      </div>
    </div>`;
});
