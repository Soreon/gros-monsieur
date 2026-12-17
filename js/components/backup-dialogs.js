/**
 * backup-dialogs.js — Échanges avec l'utilisateur autour des sauvegardes :
 * confirmation d'un import, restauration depuis Google Drive, retour de la
 * connexion à Google. Le travail est fait par js/utils/export.js et
 * js/utils/drive-backup.js.
 */
import { dbGetAllSessions } from '../db.js';
import { t, tn } from '../i18n.js';
import { openOptionPicker } from '../pages/exercice-form.js';
import { backupToDrive, listDriveBackups, readDriveBackup } from '../utils/drive-backup.js';
import { importText } from '../utils/export.js';
import { formatDate } from '../utils/helpers.js';
import { alertDialog, confirmDialog } from './dialog.js';
import { showToast } from './toast.js';

/** Demande l'accord avant de remplacer les données (option `confirm` d'un import). */
export function confirmImport(info) {
  return confirmDialog({
    title: t('settings.import_confirm_title'),
    message: t('settings.import_confirm_message', {
      date: info.dateLabel,
      content: [
        tn('settings.import_sessions', info.sessions),
        tn('settings.import_routines', info.routines),
        tn('settings.import_measurements', info.measurements),
        tn('settings.import_exercises', info.exercises),
      ].join(', '),
    }),
    confirmLabel: t('settings.import_confirm_btn'),
    danger: true,
  });
}

/** Message d'un échec de sauvegarde ou de lecture sur Drive. */
export function driveErrorMessage(code) {
  return t({
    disconnected: 'drive.error_disconnected',
    full: 'drive.error_full',
    offline: 'drive.error_offline',
  }[code] ?? 'drive.error_failed');
}

/**
 * Choix d'une sauvegarde sur Drive, puis import avec confirmation.
 * @returns {Promise<string|null>} message de réussite, null si rien n'a été restauré
 */
export async function restoreFromDrive() {
  let result;
  try {
    const backups = await listDriveBackups();
    if (backups.length === 0) {
      alertDialog({ title: t('drive.restore'), message: t('drive.restore_none') });
      return null;
    }
    const id = await new Promise((resolve) => {
      openOptionPicker({
        title: t('drive.restore_pick'),
        options: backups.map((b) => ({
          value: b.id,
          label: `${formatDate(b.date, { weekday: undefined, hour: '2-digit', minute: '2-digit' })} · ${tn('settings.import_sessions', b.sessions)}`,
        })),
        onPick: resolve,
        onCancel: () => resolve(null),
      });
    });
    if (id === null) return null;
    result = await importText(await readDriveBackup(id), { confirm: confirmImport });
  } catch (err) {
    console.warn('[Drive] Restauration impossible :', err);
    alertDialog({ title: t('settings.import_failed'), message: driveErrorMessage(err?.code) });
    return null;
  }
  if (result.code === 'ok') return result.message;
  if (result.code !== 'cancelled') alertDialog({ title: t('settings.import_failed'), message: result.message });
  return null;
}

/**
 * Suite de la connexion à Google (voir captureDriveReturn). Appli vide et
 * sauvegardes sur Drive : c'est une réinstallation, on propose de restaurer.
 * Sinon, première sauvegarde tout de suite.
 * @param {'connected'|'refused'|'error'} outcome
 */
export async function handleDriveReturn(outcome) {
  if (outcome !== 'connected') {
    alertDialog({ title: t('drive.title'), message: t(outcome === 'refused' ? 'drive.refused' : 'drive.connect_error') });
    return;
  }
  if ((await dbGetAllSessions()).length === 0) {
    const backups = await listDriveBackups().catch(() => []);
    if (backups.length === 0) {
      showToast(t('drive.connected_empty'), 'success', { duration: 5000 });
    } else if (await restoreFromDrive()) {
      location.reload(); // tous les écrans ouverts sont périmés
    }
    return;
  }
  const { code } = await backupToDrive({ force: true });
  if (code === 'ok') showToast(t('drive.connected'), 'success', { duration: 5000 });
  else alertDialog({ title: t('drive.title'), message: driveErrorMessage(code) });
}
