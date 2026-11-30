/**
 * install.js — Invite d'installation de la PWA
 * Gros Monsieur PWA
 *
 * Extrait de app.js pour que la page Paramètres n'ait plus à importer le
 * point d'entrée de l'appli (dépendance circulaire).
 *
 * API :
 *   initInstallPrompt()   à appeler une fois par app.js APRÈS initI18n() :
 *                         autorise l'affichage du bandeau (#install-banner)
 *   getInstallState()     'installed' | 'available' | 'ios' | 'unavailable'
 *   requestInstall()      ouvre l'invite native → 'accepted' | 'dismissed' | null
 *
 * L'événement beforeinstallprompt peut arriver avant la fin du démarrage :
 * il est capté dès l'évaluation du module, mais le bandeau (dont les textes
 * passent par t()) n'est affiché qu'une fois les traductions chargées.
 */

import { t } from './i18n.js';

/** Événement beforeinstallprompt mis de côté (Chrome / Android / Edge). */
let _installPrompt = null;

/** Traductions chargées : le bandeau peut être affiché. */
let _ready = false;

/** Safari iOS (pas de beforeinstallprompt). */
const _isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

/** true si l'appli tourne déjà installée (mode standalone). */
const _isStandalone =
  window.navigator.standalone === true ||
  window.matchMedia('(display-mode: standalone)').matches;

/** Délai de réapparition du bandeau après fermeture par l'utilisateur. */
const DISMISS_COOLDOWN_MS = 7 * 24 * 3600 * 1000;

// Capté au plus tôt — peut arriver avant la fin de init() sur certains navigateurs.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _installPrompt = e;
  if (_ready) _showInstallBanner();
});

window.addEventListener('appinstalled', () => {
  _hideInstallBanner();
  _installPrompt = null;
  localStorage.removeItem('gm-install-dismissed');
});

/**
 * Autorise l'affichage du bandeau. À appeler après initI18n().
 * Sur iOS (pas d'événement), le bandeau d'instructions apparaît après un
 * court délai.
 */
export function initInstallPrompt() {
  if (_ready) return;
  _ready = true;
  if (_installPrompt) {
    _showInstallBanner();
  } else if (_isIOS && !_isStandalone) {
    setTimeout(_showInstallBanner, 3000);
  }
}

function _showInstallBanner() {
  if (_isStandalone) return;

  // Fermé récemment par l'utilisateur : on ne le remontre pas tout de suite
  const dismissed = localStorage.getItem('gm-install-dismissed');
  if (dismissed && Date.now() - Number(dismissed) < DISMISS_COOLDOWN_MS) return;

  const banner = document.getElementById('install-banner');
  if (!banner) return;
  banner.setAttribute('aria-label', t('settings.install'));

  const dismissBtn = `
    <button class="install-banner__dismiss-btn" id="install-dismiss" aria-label="${t('action.close')}">
      <i class="fa-solid fa-xmark"></i>
    </button>`;

  if (_isIOS) {
    // iOS : instructions manuelles (Partager → Sur l'écran d'accueil)
    const shareIcon = '<i class="fa-solid fa-arrow-up-from-bracket" style="font-size:10px;"></i>';
    banner.innerHTML = `
      <div class="install-banner__inner">
        <div class="install-banner__info">
          <i class="fa-solid fa-arrow-up-from-bracket install-banner__icon"></i>
          <div>
            <div class="install-banner__title">${t('install.title')}</div>
            <div class="install-banner__sub">${t('install.ios_hint', { icon: shareIcon })}</div>
          </div>
        </div>
        ${dismissBtn}
      </div>`;
  } else {
    // Chrome / Android / Edge : invite native
    banner.innerHTML = `
      <div class="install-banner__inner">
        <div class="install-banner__info">
          <i class="fa-solid fa-mobile-screen install-banner__icon"></i>
          <div>
            <div class="install-banner__title">${t('install.title')}</div>
            <div class="install-banner__sub">${t('install.subtitle')}</div>
          </div>
        </div>
        <div class="install-banner__actions">
          <button class="install-banner__install-btn" id="install-btn">${t('install.action')}</button>
          ${dismissBtn}
        </div>
      </div>`;

    document.getElementById('install-btn')?.addEventListener('click', () => {
      requestInstall();
    });
  }

  document.getElementById('install-dismiss')?.addEventListener('click', () => {
    localStorage.setItem('gm-install-dismissed', String(Date.now()));
    _hideInstallBanner();
  });

  // Glisse en place (deux frames : l'état initial doit d'abord être peint)
  requestAnimationFrame(() =>
    requestAnimationFrame(() => banner.classList.add('install-banner--visible'))
  );
}

function _hideInstallBanner() {
  const banner = document.getElementById('install-banner');
  if (!banner) return;
  banner.classList.remove('install-banner--visible');
}

/**
 * État de l'installation PWA :
 *  - 'installed'   : déjà lancée en standalone
 *  - 'available'   : beforeinstallprompt capturé → requestInstall() possible
 *  - 'ios'         : Safari iOS (installation manuelle via Partager)
 *  - 'unavailable' : le navigateur n'a pas (encore) proposé l'installation
 */
export function getInstallState() {
  if (_isStandalone) return 'installed';
  if (_installPrompt) return 'available';
  if (_isIOS) return 'ios';
  return 'unavailable';
}

/**
 * Déclenche le prompt d'installation natif (Chrome/Edge/Android).
 * Retourne 'accepted' | 'dismissed' | null si aucun prompt disponible.
 * Contourne volontairement le cooldown du bandeau : c'est une action
 * explicite de l'utilisateur.
 */
export async function requestInstall() {
  const prompt = _installPrompt;
  if (!prompt) return null;
  prompt.prompt();
  const { outcome } = await prompt.userChoice;
  // Un événement beforeinstallprompt ne sert qu'une fois (un second prompt()
  // lèverait une exception) : après un refus, le navigateur en émettra un
  // nouveau quand il le jugera bon, et le bandeau reviendra avec lui.
  if (_installPrompt === prompt) _installPrompt = null;
  _hideInstallBanner();
  return outcome;
}
