/**
 * move-dialogs.js — Écrans du déménagement (voir js/utils/transfer.js) :
 * message de l'ancienne adresse, réception et fin du transfert à la nouvelle.
 */
import { getLocale, t, tn } from '../i18n.js';
import { getInstallState, requestInstall } from '../install.js';
import { exportData } from '../utils/export.js';
import { formatDate } from '../utils/helpers.js';
import { isEmpty, prepareTransfer, receiveTransfer } from '../utils/transfer.js';
import { alertDialog, confirmDialog } from './dialog.js';
import { showToast } from './toast.js';

/** Date du dernier transfert lancé depuis l'ancienne adresse. */
const SENT_KEY = 'gm-moved';
/** Contenu transféré, gardé le temps du rechargement qui suit l'import. */
const RECEIVED_KEY = 'gm-transfer-received';

/** « 12 séances, 3 routines » (sans les zéros). */
const contentLabel = (counts) => new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(
  Object.entries(counts).filter(([, n]) => n > 0).map(([key, n]) => tn(`settings.import_${key}`, n))
);

// ── Ancienne adresse ────────────────────────────────────────────

/**
 * Propose le transfert, à chaque lancement de l'ancienne adresse. Pas pendant
 * une séance : elle se termine d'abord ici. Appli vide : rien à transférer, on
 * passe directement à la nouvelle adresse.
 */
export async function showMoveNotice() {
  if (localStorage.getItem('gm-active-session')) return;
  const { counts, url } = await prepareTransfer();
  if (isEmpty(counts)) {
    if (navigator.onLine !== false) location.replace(url);
    return;
  }

  // iPhone : une appli installée a son propre stockage, qu'un lien n'atteint
  // pas (il s'ouvrirait dans une page de Safari). Il faut passer par un fichier.
  const byLink = url !== null && navigator.standalone !== true;
  const sent = Number(localStorage.getItem(SENT_KEY)) || null;
  const content = contentLabel(counts);

  const accepted = await confirmDialog({
    title: t('move.title'),
    message: sent && byLink
      ? t('move.already_sent', { date: formatDate(sent, { weekday: undefined }) })
      : `${t('move.why')}\n\n${t(byLink ? 'move.by_link' : 'move.by_file', { content })}`,
    confirmLabel: t(!byLink ? 'move.save_file' : sent ? 'move.open_new' : 'move.transfer'),
    cancelLabel: t('move.later'),
  });
  if (!accepted) return;

  if (!byLink) {
    const result = await exportData({ share: true });
    if (result.code === 'ok') await alertDialog({ title: t('move.file_title'), message: t(navigator.standalone === true ? 'move.file_steps_ios' : 'move.file_steps') });
    else if (result.code !== 'cancelled') await alertDialog({ title: t('settings.export_failed'), message: result.message });
    return;
  }
  if (navigator.onLine === false) {
    await alertDialog({ title: t('move.title'), message: t('move.offline') });
    return;
  }
  localStorage.setItem(SENT_KEY, String(Date.now()));
  location.assign(url);
}

// ── Nouvelle adresse ────────────────────────────────────────────

/** Importe les données reçues (voir captureTransfer), puis recharge l'appli. */
export async function handleTransfer(data) {
  const { code, counts, message } = await receiveTransfer(data, {
    confirm: (missing) => confirmDialog({
      title: t('move.add_title'),
      message: t('move.add_message', { content: contentLabel(missing) }),
      confirmLabel: t('action.add'),
    }),
  });
  if (code === 'ok') {
    sessionStorage.setItem(RECEIVED_KEY, contentLabel(counts));
    location.reload(); // tous les écrans ouverts sont périmés
  } else if (code === 'nothing') {
    showToast(t('move.nothing_new'), 'success', { duration: 5000 });
  } else if (code !== 'cancelled') {
    await alertDialog({ title: t('move.failed_title'), message: message ?? t('move.failed') });
  }
}

/**
 * La nouvelle appli est-elle déjà sur l'appareil ? (manifest.json,
 * related_applications ; faux si le navigateur ne sait pas répondre)
 */
async function isNewAppInstalled() {
  try {
    return (await navigator.getInstalledRelatedApps()).length > 0;
  } catch {
    return false;
  }
}

/** Après le rechargement : confirme le transfert et guide l'installation. */
export async function showTransferDone() {
  const content = sessionStorage.getItem(RECEIVED_KEY);
  if (content === null) return;
  sessionStorage.removeItem(RECEIVED_KEY);

  const title = t('move.done_title');
  const done = t('move.done', { content });
  const state = getInstallState();
  if (state === 'ios') {
    await alertDialog({ title, message: `${done}\n\n${t('move.done_ios')}` });
    return;
  }
  // « installed » veut dire « dans la fenêtre d'une appli installée » : le plus
  // souvent, celle de l'ancienne appli, où Chrome affiche la nouvelle adresse
  // sous une barre. Il n'y propose pas l'installation à la page (constaté sur
  // Android, Chrome 159), seulement dans le menu de cette barre.
  if (state === 'installed') {
    const key = await isNewAppInstalled() ? 'move.done_installed' : 'move.done_menu';
    await alertDialog({ title, message: `${done}\n\n${t(key)}` });
    return;
  }
  const install = await confirmDialog({
    title,
    message: `${done}\n\n${t('move.done_install')}`,
    confirmLabel: t('install.action'),
    cancelLabel: t('move.later'),
  });
  if (install && await requestInstall() === null) {
    await alertDialog({ title: t('install.title'), message: t('move.install_help') });
  }
}

