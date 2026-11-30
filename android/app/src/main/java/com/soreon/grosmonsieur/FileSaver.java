package com.soreon.grosmonsieur;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Enregistre un texte dans un fichier que l'utilisateur choisit avec le
 * sélecteur de documents du système (ACTION_CREATE_DOCUMENT).
 *
 * Pourquoi ce plugin : dans une WebView, un lien {@code <a download>} vers un
 * Blob n'est traité que si un DownloadListener est posé, et Capacitor n'en
 * pose aucun — l'export JSON, seule sauvegarde des données, ne produisait
 * donc aucun fichier dans l'APK. Le sélecteur de documents donne un accès en
 * écriture au seul fichier créé : aucune permission de stockage à déclarer.
 *
 * Côté JS : {@code Capacitor.Plugins.FileSaver.saveText({ text, fileName, mimeType })}
 * résout avec {@code { status: "saved" | "cancelled" | "error", name?, bytes?, message? }}.
 */
@CapacitorPlugin(name = "FileSaver")
public class FileSaver extends Plugin {

    /**
     * Texte en attente d'écriture pendant que le sélecteur est affiché.
     *
     * Gardé ici plutôt que dans les options de l'appel : Capacitor recopie
     * les options du dernier appel dans l'état sauvegardé de l'activité
     * (Bridge.saveInstanceState), et un export de plusieurs Mo y dépasserait
     * la limite des transactions Binder (TransactionTooLargeException au
     * moment où l'activité passe derrière le sélecteur).
     */
    private String pendingText;

    @PluginMethod
    public void saveText(PluginCall call) {
        String text = call.getString("text");
        if (text == null) {
            call.reject("text est requis");
            return;
        }
        String fileName = call.getString("fileName", "export.txt");
        String mimeType = call.getString("mimeType", "text/plain");

        pendingText = text;
        // Voir pendingText : le contenu ne doit pas suivre l'appel sauvegardé
        call.getData().remove("text");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(call, intent, "onDocumentChosen");
        } catch (ActivityNotFoundException e) {
            // Aucun sélecteur de documents sur l'appareil (cas très rare)
            pendingText = null;
            resolveError(call, "Aucun sélecteur de documents disponible");
        }
    }

    @ActivityCallback
    private void onDocumentChosen(PluginCall call, ActivityResult result) {
        final String text = pendingText;
        pendingText = null;
        if (call == null) return;

        Intent data = result.getData();
        final Uri uri = data != null ? data.getData() : null;
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            JSObject ret = new JSObject();
            ret.put("status", "cancelled");
            finish(call, ret);
            return;
        }
        if (text == null) {
            // L'activité a été recréée pendant le choix : le contenu est
            // perdu, on ne laisse pas un fichier vide passer pour une sauvegarde.
            deleteQuietly(uri);
            resolveError(call, "Contenu perdu pendant le choix du fichier, recommencez");
            return;
        }
        // Écriture hors du fil principal (ce rappel y est exécuté)
        bridge.execute(() -> write(call, uri, text));
    }

    private void write(PluginCall call, Uri uri, String text) {
        ContentResolver resolver = getContext().getContentResolver();
        try {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = openForWrite(resolver, uri)) {
                out.write(bytes);
                out.flush();
            }
            JSObject ret = new JSObject();
            ret.put("status", "saved");
            ret.put("bytes", bytes.length);
            String name = displayName(resolver, uri);
            if (name != null) ret.put("name", name);
            finish(call, ret);
        } catch (Exception e) {
            // Un fichier vide ou tronqué ne doit pas rester : il passerait
            // pour une sauvegarde valide.
            deleteQuietly(uri);
            resolveError(call, e.getMessage() != null ? e.getMessage() : e.toString());
        }
    }

    /**
     * Ouvre le document en écriture avec troncature. « wt » est nécessaire
     * quand l'utilisateur choisit de remplacer un fichier existant plus long
     * (depuis Android 10, « w » seul ne tronque plus) ; certains fournisseurs
     * de documents ne connaissent que « w », d'où le repli.
     */
    private static OutputStream openForWrite(ContentResolver resolver, Uri uri) throws IOException {
        OutputStream out;
        try {
            out = resolver.openOutputStream(uri, "wt");
        } catch (IOException | IllegalArgumentException | UnsupportedOperationException e) {
            out = resolver.openOutputStream(uri, "w");
        }
        if (out == null) throw new IOException("Impossible d'ouvrir le fichier en écriture");
        return out;
    }

    /** Nom affiché du document (le système peut l'avoir modifié : « nom (1).json »). */
    private static String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(
                uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) {
                return cursor.getString(0);
            }
        } catch (Exception ignored) {
            // Nom indisponible : sans gravité, le fichier est écrit
        }
        return null;
    }

    private void deleteQuietly(Uri uri) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
        } catch (Exception ignored) {
            // Suppression refusée par le fournisseur : rien de plus à faire
        }
    }

    private void resolveError(PluginCall call, String message) {
        JSObject ret = new JSObject();
        ret.put("status", "error");
        ret.put("message", message);
        finish(call, ret);
    }

    /**
     * Répond à la couche web puis libère l'appel : startActivityForResult
     * l'a conservé dans le pont, qui ne l'oublie jamais de lui-même.
     */
    private void finish(PluginCall call, JSObject ret) {
        call.resolve(ret);
        bridge.releaseCall(call);
    }
}
