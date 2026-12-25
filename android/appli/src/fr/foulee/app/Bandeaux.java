package fr.foulee.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import org.json.JSONObject;

/** Garde les deux bandeaux au-dessus des autres applis, et l'appli active derrière la vidéo. */
public final class Bandeaux extends Service {
  static final String FIN = "fr.foulee.app.FIN";
  interface Suivi { void bandeaux(boolean ouverts); void reveiller(); void toucher(); }
  static Bandeaux actif; static Suivi suivi;
  static JSONObject etat = new JSONObject(); static int fond = 55, taille = 64;

  private final Handler h = new Handler(Looper.getMainLooper());
  private WindowManager wm; private Bandeau haut, bas; private View horloge; private boolean cache; private long recu;

  /** Si la page ne donne plus de nouvelles, on la relance ; si elle reste muette, le bandeau le dit. */
  private final Runnable garde = new Runnable() {
    @Override public void run() {
      long t = SystemClock.elapsedRealtime() - recu; if (t > 1200 && suivi != null) suivi.reveiller();
      if (haut.fige != t > 5000) { haut.fige = t > 5000; haut.invalidate(); }
      h.postDelayed(this, 1000);
    }
  };

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int f, int id) {
    if (i == null || FIN.equals(i.getAction()) || !Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("seance", "Séance en cours", NotificationManager.IMPORTANCE_LOW));
    PendingIntent ouvrir = PendingIntent.getActivity(this, 0, new Intent(this, Appli.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent fin = PendingIntent.getService(this, 1, new Intent(this, Bandeaux.class).setAction(FIN), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "seance").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Séance Foulée en cours").setContentText("Touche ici pour revenir dans Foulée").setContentIntent(ouvrir).setOngoing(true)
      .addAction(new Notification.Action.Builder(null, "Retirer les bandeaux", fin).build()).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n);
    if (haut == null) {
      wm = getSystemService(WindowManager.class); haut = new Bandeau(this, true); bas = new Bandeau(this, false);
      horloge = new View(this); horloge.setOnTouchListener((v, e) -> { int a = e.getActionMasked(); if ((a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_OUTSIDE) && suivi != null) suivi.toucher(); return true; });
      try { wm.addView(haut, place(true)); wm.addView(bas, place(false)); wm.addView(horloge, zone()); }
      catch (RuntimeException e) { android.util.Log.e("Foulee", "bandeaux refusés", e); stopSelf(); return START_NOT_STICKY; }
      actif = this; actualiser(); regler(); garde.run(); if (suivi != null) suivi.bandeaux(true);
    }
    return START_NOT_STICKY;
  }

  private WindowManager.LayoutParams place(boolean enHaut) {
    WindowManager.LayoutParams p = new WindowManager.LayoutParams(-1, Math.round(taille * getResources().getDisplayMetrics().density), WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
    p.gravity = (enHaut ? Gravity.TOP : Gravity.BOTTOM) | Gravity.LEFT;
    p.alpha = .8f; // au-delà, Android 12 et plus bloque les appuis destinés à l'appli du dessous
    if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    if (Build.VERSION.SDK_INT >= 30) p.setFitInsetsTypes(0);
    p.setTitle(enHaut ? "Foulée haut" : "Foulée bas"); return p;
  }

  /**
   * Zone de l'horloge, au milieu du bandeau du haut : elle prend l'appui, la vidéo ne le voit pas.
   * Active seulement quand le temps est caché ; le reste de l'écran appartient toujours à la vidéo.
   * Si Android la prévient aussi des appuis ailleurs, le temps s'affiche de la même façon.
   */
  private WindowManager.LayoutParams zone() {
    android.util.DisplayMetrics d = getResources().getDisplayMetrics();
    WindowManager.LayoutParams p = new WindowManager.LayoutParams(Math.round(Math.max(d.widthPixels * .24f, 160 * d.density)), Math.round(Math.max(taille, 60) * d.density), WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        | (cache ? 0 : WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE), PixelFormat.TRANSLUCENT);
    p.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL; p.alpha = .8f; if (Build.VERSION.SDK_INT >= 30) p.setFitInsetsTypes(0);
    if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    p.setTitle("Foulée horloge"); return p;
  }

  void actualiser() { recu = SystemClock.elapsedRealtime(); haut.fige = false; haut.s = bas.s = etat; haut.invalidate(); bas.invalidate(); boolean c = etat.optBoolean("cache"); if (c != cache) { cache = c; wm.updateViewLayout(horloge, zone()); } }
  void regler() { haut.fond = bas.fond = fond / 100f; wm.updateViewLayout(haut, place(true)); wm.updateViewLayout(bas, place(false)); wm.updateViewLayout(horloge, zone()); haut.invalidate(); bas.invalidate(); }

  @Override public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); if (haut != null && horloge.isAttachedToWindow()) regler(); }
  @Override public void onTaskRemoved(Intent i) { stopSelf(); }
  @Override public void onDestroy() {
    h.removeCallbacksAndMessages(null);
    if (haut != null) for (View v : new View[] { haut, bas, horloge }) if (v.isAttachedToWindow()) wm.removeViewImmediate(v);
    if (actif == this) actif = null; if (suivi != null) suivi.bandeaux(false); super.onDestroy();
  }
}
