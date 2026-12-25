package fr.foulee.essai;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.*;
import android.provider.Settings;
import android.view.*;

/** Garde les deux bandeaux au-dessus des autres applis et compte le temps en arrière-plan. */
public final class Bandeaux extends Service {
  static final String FIN = "fr.foulee.essai.FIN";
  static Bandeaux actif;
  static Runnable change;

  private final Seance s = new Seance();
  private final Handler h = new Handler(Looper.getMainLooper());
  private WindowManager wm;
  private Bandeau haut, bas;
  private long debut, dernier;
  long gel; // plus longue interruption, en ms

  private final Runnable battement = new Runnable() {
    @Override public void run() {
      long t = SystemClock.elapsedRealtime(); gel = Math.max(gel, t - dernier - 200); dernier = t;
      s.avancer((t - debut) / 1000.0); haut.invalidate(); bas.invalidate(); h.postDelayed(this, 200);
    }
  };

  long duree() { return SystemClock.elapsedRealtime() - debut; }
  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("essai", MODE_PRIVATE); }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int f, int id) {
    if (i == null || FIN.equals(i.getAction()) || !Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("seance", "Séance en cours", NotificationManager.IMPORTANCE_LOW));
    PendingIntent ouvrir = PendingIntent.getActivity(this, 0, new Intent(this, Accueil.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent fin = PendingIntent.getService(this, 1, new Intent(this, Bandeaux.class).setAction(FIN), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "seance").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Bandeaux Foulée affichés").setContentText("Essai avec de faux chiffres").setContentIntent(ouvrir).setOngoing(true)
      .addAction(new Notification.Action.Builder(null, "Retirer", fin).build()).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n);
    if (haut == null) {
      wm = getSystemService(WindowManager.class); haut = new Bandeau(this, true, s); bas = new Bandeau(this, false, s);
      try { wm.addView(haut, place(true)); wm.addView(bas, place(false)); }
      catch (RuntimeException e) { android.util.Log.e("Foulee", "bandeaux refusés", e); stopSelf(); return START_NOT_STICKY; }
      debut = dernier = SystemClock.elapsedRealtime(); actif = this; regler(); battement.run(); prevenir();
    }
    return START_NOT_STICKY;
  }

  private WindowManager.LayoutParams place(boolean enHaut) {
    int taille = Math.round(prefs(this).getInt("taille", 64) * getResources().getDisplayMetrics().density);
    WindowManager.LayoutParams p = new WindowManager.LayoutParams(-1, taille, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
    p.gravity = (enHaut ? Gravity.TOP : Gravity.BOTTOM) | Gravity.LEFT;
    p.alpha = .8f; // au-delà, Android 12 et plus bloque les appuis destinés à l'appli du dessous
    if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    if (Build.VERSION.SDK_INT >= 30) p.setFitInsetsTypes(0);
    p.setTitle(enHaut ? "Foulée haut" : "Foulée bas"); return p;
  }

  /** Applique la transparence et la taille choisies, sans interrompre la séance. */
  void regler() {
    haut.fond = bas.fond = prefs(this).getInt("fond", 55) / 100f;
    wm.updateViewLayout(haut, place(true)); wm.updateViewLayout(bas, place(false)); haut.invalidate(); bas.invalidate();
  }

  private static void prevenir() { if (change != null) change.run(); }
  @Override public void onTaskRemoved(Intent i) { stopSelf(); }
  @Override public void onDestroy() {
    h.removeCallbacksAndMessages(null);
    if (haut != null) for (View v : new View[] { haut, bas }) if (v.isAttachedToWindow()) wm.removeViewImmediate(v);
    if (actif == this) actif = null; prevenir(); super.onDestroy();
  }
}
