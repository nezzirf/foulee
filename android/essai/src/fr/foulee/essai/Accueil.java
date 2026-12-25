package fr.foulee.essai;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;

/** Écran unique : autoriser, afficher les bandeaux, ouvrir une appli vidéo. */
public final class Accueil extends Activity {
  private static final String[][] APPLIS = {
    { "Netflix", "com.netflix.mediaclient", "#c11119" }, { "Prime Video", "com.amazon.avod.thirdpartyclient", "#0b63c4" }, { "HBO Max", "com.wbd.stream", "#4b2bb5" },
    { "Disney+", "com.disney.disneyplus", "#0c4a6e" }, { "Canal+", "com.canal.android.canal", "#18211f" }, { "YouTube", "com.google.android.youtube", "#a3171c" } };
  private final Handler h = new Handler(Looper.getMainLooper());
  private Button principal; private TextView etat; private LinearLayout col;

  private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setPadding(dp(24), dp(24), dp(24), dp(40));
    FrameLayout centre = new FrameLayout(this); centre.addView(col, new FrameLayout.LayoutParams(Math.min(dp(640), getResources().getDisplayMetrics().widthPixels), -2, Gravity.CENTER_HORIZONTAL));
    ScrollView sc = new ScrollView(this); sc.setBackgroundColor(0xFFECEFF0); sc.setFitsSystemWindows(true); sc.addView(centre); setContentView(sc);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

    texte("Essai des bandeaux", 28, 0xFF18211F, true, 0);
    texte("Les chiffres sont faux : cet essai sert seulement à voir si les bandeaux s’affichent par-dessus tes films.", 16, 0xFF5B6765, false, 6);
    principal = bouton("", "#e54a1e", 20); principal.setOnClickListener(v -> basculer());
    etat = texte("", 15, 0xFF5B6765, false, 10);
    texte("Transparence du fond", 17, 0xFF18211F, true, 24); curseur("fond", 0, 100, 55, true);
    texte("Hauteur des bandeaux", 17, 0xFF18211F, true, 14); curseur("taille", 44, 110, 64, false);
    texte("Puis lance un film", 17, 0xFF18211F, true, 24);
    for (String[] a : APPLIS) {
      Intent i = getPackageManager().getLaunchIntentForPackage(a[1]); Button v = bouton(i == null ? a[0] + " (pas trouvée)" : a[0], a[2], 10);
      if (i == null) { v.setEnabled(false); v.setAlpha(.4f); } else v.setOnClickListener(x -> startActivity(i));
    }
    texte("Pour une autre appli, ouvre-la depuis l’écran d’accueil : les bandeaux restent affichés.", 15, 0xFF5B6765, false, 14);
  }

  private TextView texte(String t, int sp, int couleur, boolean gras, int haut) {
    TextView v = new TextView(this); v.setText(t); v.setTextSize(sp); v.setTextColor(couleur); if (gras) v.setTypeface(android.graphics.Typeface.create("sans-serif-medium", 0));
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(haut); col.addView(v, p); return v;
  }

  private Button bouton(String t, String couleur, int haut) {
    Button v = new Button(this); v.setText(t); v.setAllCaps(false); v.setTextSize(18); v.setTextColor(Color.WHITE); v.setStateListAnimator(null);
    GradientDrawable g = new GradientDrawable(); g.setColor(Color.parseColor(couleur)); g.setCornerRadius(dp(14)); v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x55FFFFFF), g, null));
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(56)); p.topMargin = dp(haut); col.addView(v, p); return v;
  }

  /** inverse : à droite = plus transparent. */
  private void curseur(String cle, int min, int max, int defaut, boolean inverse) {
    SeekBar s = new SeekBar(this); s.setMax(max - min); int v = Bandeaux.prefs(this).getInt(cle, defaut); s.setProgress(inverse ? max - v : v - min);
    s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      @Override public void onProgressChanged(SeekBar b, int p, boolean u) { Bandeaux.prefs(Accueil.this).edit().putInt(cle, inverse ? max - p : min + p).apply(); if (Bandeaux.actif != null) Bandeaux.actif.regler(); }
      @Override public void onStartTrackingTouch(SeekBar b) {} @Override public void onStopTrackingTouch(SeekBar b) {} });
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(48)); col.addView(s, p);
  }

  private void basculer() {
    if (!Settings.canDrawOverlays(this)) {
      try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
      catch (android.content.ActivityNotFoundException e) { Toast.makeText(this, "Cette tablette n’a pas ce réglage.", Toast.LENGTH_LONG).show(); }
    } else if (Bandeaux.actif != null) stopService(new Intent(this, Bandeaux.class));
    else startForegroundService(new Intent(this, Bandeaux.class));
  }

  private void peindre() {
    boolean ok = Settings.canDrawOverlays(this); Bandeaux b = Bandeaux.actif;
    principal.setText(!ok ? "Autoriser l’affichage par-dessus les applis" : b != null ? "Retirer les bandeaux" : "Afficher les bandeaux");
    etat.setText(!ok ? "Dans l’écran qui s’ouvre, active « Foulée essai », puis reviens ici.\nSi c’est grisé ou refusé : Réglages, Applications, Foulée essai, menu ⋮, « Autoriser les paramètres restreints »." : b == null ? "Affiche les bandeaux avant de lancer ton film."
      : "Affichés depuis " + Seance.duree((int) (b.duree() / 1000)) + ". Plus long blocage : " + Seance.nombre(Math.max(0, b.gel) / 1000.0, 1) + " s.");
  }

  private final Runnable suivi = new Runnable() { @Override public void run() { peindre(); h.postDelayed(this, 500); } };
  @Override protected void onResume() { super.onResume(); Bandeaux.change = this::peindre; suivi.run(); }
  @Override protected void onPause() { h.removeCallbacks(suivi); Bandeaux.change = null; super.onPause(); }
}
