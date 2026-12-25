package fr.foulee.app;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.OutputStream;
import org.json.*;

/** Foulée en plein écran : la page du site, plus ce qu'un site ne peut pas faire (bandeaux, Bluetooth, fichiers). */
public final class Appli extends Activity implements Bandeaux.Suivi {
  static final String SITE = "https://nezzirf.github.io/foulee/";
  private static final int DROITS_BT = 1, DROIT_NOTIF = 2, ALLUMER = 3, CHOISIR = 4, ENREGISTRER = 5;

  /** Reste « visible » pour la page quand les bandeaux sont affichés, sinon Android ralentit son chrono derrière la vidéo. */
  static final class Toile extends WebView {
    private boolean garder;
    Toile(Context c) { super(c); }
    void garder(boolean g) { garder = g; super.onWindowVisibilityChanged(g ? VISIBLE : getWindowVisibility()); }
    @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(garder ? VISIBLE : v); }
  }

  private final Handler h = new Handler(Looper.getMainLooper());
  private Toile web; private Bluetooth ble; private boolean sure; // sûre : la page affichée est bien celle de Foulée
  private Reponse bluetoothPret, enregistrement; private byte[] fichier; private ValueCallback<Uri[]> choix; private String transfert;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); ble = new Bluetooth(getApplicationContext(), h, this::dire); Bandeaux.suivi = this; lire(getIntent());
    if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    web = new Toile(this); web.setBackgroundColor(0xFFECEFF0); setContentView(web);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    s.setUserAgentString(s.getUserAgentString() + " FouleeAppli/4");
    web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    web.addJavascriptInterface(new Object() {
      @JavascriptInterface public void appel(int id, String cmd, String args) { h.post(() -> recevoir(id, cmd, args)); }
    }, "FouleeNatif");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (deFoulee(r.getUrl().toString()) && !r.getUrl().getPath().endsWith(".apk")) return false;
        if (r.isForMainFrame() && "https".equals(r.getUrl().getScheme())) ouvrirLien(r.getUrl()); return true;
      }
      @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap i) { sure = deFoulee(url); ble.toutFermer(); retirer(); }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) panne(); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { ble.toutFermer(); retirer(); ((ViewGroup) v.getParent()).removeView(v); v.destroy(); if (v == web) web = null; recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> r, FileChooserParams p) {
        if (choix != null) choix.onReceiveValue(null); choix = r;
        // Tous les types : Android ne connaît pas les .fit et .zwo et les griserait.
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), CHOISIR); } catch (ActivityNotFoundException e) { choix = null; return false; }
        return true;
      }
    });
    web.loadUrl(SITE);
  }

  private static boolean deFoulee(String url) { return url != null && url.startsWith(SITE); }
  private void panne() {
    web.loadDataWithBaseURL(null, "<!doctype html><meta name=viewport content='width=device-width'><body style='font:20px sans-serif;background:#eceff0;color:#18211f;display:grid;place-content:center;min-height:90vh;text-align:center'><h1>Pas de connexion</h1><p>La première ouverture demande du Wi-Fi.<br>Ensuite, Foulée marche aussi sans réseau.<p><a href='" + SITE + "' style='display:inline-block;padding:18px 34px;border-radius:32px;background:#0f7a5f;color:#fff;text-decoration:none'>Réessayer</a>", "text/html", "utf-8", null);
  }

  /* ---------- Échanges avec la page ---------- */
  private void dire(JSONObject o) { if (web != null && sure) web.evaluateJavascript("window.__natif&&__natif(" + o + ")", null); }
  private void evenement(String ev, Object v) { try { dire(new JSONObject().put("ev", ev).put("v", v)); } catch (JSONException e) { throw new IllegalStateException(e); } }

  private void recevoir(int id, String cmd, String args) {
    if (!sure || web == null) return;
    Reponse r = new Reponse() {
      private boolean dit;
      private void rendre(boolean ok, String cle, Object v) { if (dit || id == 0) return; dit = true; try { dire(new JSONObject().put("id", id).put("ok", ok).put(cle, v)); } catch (JSONException e) { throw new IllegalStateException(e); } }
      @Override public void ok(Object v) { rendre(true, "v", v); }
      @Override public void ko(String e) { rendre(false, "err", e); }
    };
    try { traiter(cmd, new JSONObject(args), r); }
    catch (SecurityException e) { r.ko("autorisation Bluetooth manquante"); }
    catch (JSONException | RuntimeException e) { android.util.Log.e("Foulee", cmd, e); r.ko(String.valueOf(e.getMessage())); }
  }

  private void traiter(String cmd, JSONObject a, Reponse r) throws JSONException {
    if (cmd.startsWith("ble.")) { ble.traiter(cmd, a, r); return; }
    switch (cmd) {
      case "bluetooth": preparerBluetooth(r); break;
      case "bandeaux.droit": r.ok(Settings.canDrawOverlays(this)); break;
      case "bandeaux.demander": startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); r.ok(true); break;
      case "bandeaux.afficher":
        if (!Settings.canDrawOverlays(this)) { r.ko("affichage par-dessus les applis non autorisé"); break; }
        mesurer(a); Bandeaux.etat = a.getJSONObject("etat"); demanderNotifications(); startService(new Intent(this, Bandeaux.class)); r.ok(true); break;
      case "bandeaux.etat": Bandeaux.etat = a; if (Bandeaux.actif != null) Bandeaux.actif.actualiser(); break;
      case "bandeaux.regler": mesurer(a); if (Bandeaux.actif != null) Bandeaux.actif.regler(); r.ok(true); break;
      case "bandeaux.retirer": retirer(); r.ok(true); break;
      case "ouvrir": r.ok(ouvrir(a.getString("pkg"))); break;
      case "ecran": if (a.getBoolean("on")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); r.ok(true); break;
      case "bip": Bip.jouer(h, a.getDouble("f"), a.getDouble("d")); r.ok(true); break;
      case "copier": getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Foulée", a.getString("texte"))); r.ok(true); break;
      case "enregistrer":
        if (enregistrement != null) enregistrement.ok(false);
        fichier = Base64.decode(a.getString("v"), Base64.DEFAULT); enregistrement = r;
        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, a.getString("nom")), ENREGISTRER); break;
      case "transfert": { String t = transfert; transfert = null; r.ok(t == null ? "" : t); break; }
      case "quitter": moveTaskToBack(true); r.ok(true); break;
      default: r.ko("commande inconnue");
    }
  }

  /* ---------- Bandeaux ---------- */
  private static void mesurer(JSONObject a) { Bandeaux.fond = Math.max(10, Math.min(100, a.optInt("fond", 55))); Bandeaux.taille = Math.max(44, Math.min(110, a.optInt("taille", 64))); }
  private void retirer() { stopService(new Intent(this, Bandeaux.class)); }
  @Override public void bandeaux(boolean ouverts) { if (web != null) web.garder(ouverts); evenement("bandeaux", ouverts); }
  @Override public void toucher() { evenement("toucher", true); }
  @Override public void reveiller() { evenement("tic", true); }
  private void demanderNotifications() {
    SharedPreferences p = getPreferences(MODE_PRIVATE);
    if (Build.VERSION.SDK_INT < 33 || p.getBoolean("notif", false) || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
    p.edit().putBoolean("notif", true).apply(); requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, DROIT_NOTIF);
  }
  private boolean ouvrir(String pkg) {
    Intent i = getPackageManager().getLaunchIntentForPackage(pkg); if (i == null) i = getPackageManager().getLeanbackLaunchIntentForPackage(pkg);
    if (i == null) return false; startActivity(i); return true;
  }
  private void ouvrirLien(Uri u) { try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (ActivityNotFoundException e) { /* pas de navigateur */ } }

  /* ---------- Bluetooth : autorisation, puis mise en marche ---------- */
  private void preparerBluetooth(Reponse r) {
    BluetoothAdapter b = Bluetooth.adaptateur(this); if (b == null) { r.ko("cette tablette n’a pas de Bluetooth"); return; }
    if (bluetoothPret != null) bluetoothPret.ko("demande remplacée"); bluetoothPret = r;
    String[] d = Build.VERSION.SDK_INT >= 31 ? new String[] { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT } : new String[] { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION };
    for (String x : d) if (checkSelfPermission(x) != PackageManager.PERMISSION_GRANTED) { requestPermissions(d, DROITS_BT); return; }
    allumer(b);
  }
  private void allumer(BluetoothAdapter b) { if (b.isEnabled()) pret(null); else startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ALLUMER); }
  private void pret(String erreur) {
    Reponse r = bluetoothPret; bluetoothPret = null; if (r == null) return; if (erreur != null) { r.ko(erreur); return; }
    // Jusqu'à Android 11, la recherche Bluetooth ne trouve rien si la localisation est coupée.
    boolean lieu = Build.VERSION.SDK_INT < 28 || Build.VERSION.SDK_INT >= 31 || getSystemService(LocationManager.class).isLocationEnabled();
    if (lieu) r.ok(true); else r.ko("active la localisation de la tablette : Android en a besoin pour chercher les appareils Bluetooth");
  }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) {
    if (code != DROITS_BT) return; boolean ok = g.length > 0; for (int x : g) ok &= x == PackageManager.PERMISSION_GRANTED;
    if (ok) allumer(Bluetooth.adaptateur(this)); else pret("autorise le Bluetooth dans Réglages, Applications, Foulée, Autorisations");
  }

  /* ---------- Fichiers et profils reçus ---------- */
  @Override protected void onActivityResult(int code, int res, Intent d) {
    Uri u = res == RESULT_OK && d != null ? d.getData() : null;
    if (code == ALLUMER) pret(res == RESULT_OK ? null : "le Bluetooth est éteint");
    else if (code == CHOISIR && choix != null) { ValueCallback<Uri[]> c = choix; choix = null; c.onReceiveValue(u == null ? null : new Uri[] { u }); }
    else if (code == ENREGISTRER && enregistrement != null) {
      Reponse r = enregistrement; enregistrement = null; byte[] v = fichier; fichier = null; if (u == null) { r.ok(false); return; }
      try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(v); r.ok(true); } catch (java.io.IOException | RuntimeException e) { r.ko("écriture impossible"); }
    }
  }
  private void lire(Intent i) { Uri u = i == null ? null : i.getData(); if (u == null || !"foulee".equals(u.getScheme())) return; transfert = u.getQueryParameter("d"); i.setData(null); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); lire(i); if (transfert != null) evenement("transfert", true); }

  /* ---------- Vie de l'appli ---------- */
  @Override protected void onResume() { super.onResume(); evenement("reprise", true); }
  @Override public void onWindowFocusChanged(boolean f) {
    super.onWindowFocusChanged(f); if (!f) return;
    if (Build.VERSION.SDK_INT >= 30) { WindowInsetsController c = getWindow().getInsetsController(); getWindow().setDecorFitsSystemWindows(false); if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); } }
    else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { if (sure) evenement("retour", true); else moveTaskToBack(true); }
  @Override protected void onDestroy() {
    if (Bandeaux.suivi == this) { retirer(); Bandeaux.suivi = null; } ble.toutFermer(); if (web != null) { WebView w = web; web = null; ((ViewGroup) w.getParent()).removeView(w); w.destroy(); } super.onDestroy();
  }
}
