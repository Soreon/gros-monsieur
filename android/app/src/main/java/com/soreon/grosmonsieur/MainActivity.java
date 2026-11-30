package com.soreon.grosmonsieur;

import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        // Enregistré avant super : le pont doit connaître le plugin au démarrage
        registerPlugin(TimerNotification.class);
        registerPlugin(FileSaver.class);
        super.onCreate(savedInstanceState);

        // Bouton retour : sans le plugin @capacitor/app, le pont Capacitor ne
        // le traite pas et l'activité se fermerait. On recule dans l'historique
        // de la WebView, ce qui émet « popstate » côté web : js/back.js ferme
        // alors la modale, l'écran de séance ou la sous-vue ouverte. Arrivé au
        // bout de l'historique, l'appli passe en arrière-plan sans être détruite
        // (une séance en cours et ses minuteurs restent en mémoire).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }
}
