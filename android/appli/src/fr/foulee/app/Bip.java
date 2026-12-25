package fr.foulee.app;

import android.media.*;
import android.os.Handler;

/** Bips joués par l'appli elle-même : une page cachée derrière une vidéo peut être rendue muette. Même volume que la vidéo. */
final class Bip {
  static final int HZ = 44100;

  /** Son franc : niveau constant, avec un début et une fin adoucis pour éviter les clics. */
  static short[] onde(double note, double duree) {
    int n = (int) (HZ * duree); short[] v = new short[n]; double bord = Math.min(HZ * .008, n / 4.0);
    for (int i = 0; i < n; i++) {
      double a = 2 * Math.PI * note * i / HZ, force = Math.min(1, Math.min(i, n - 1 - i) / bord);
      v[i] = (short) (32767 * 1.3 * force * (.72 * Math.sin(a) + .28 * Math.sin(3 * a))); // l’harmonique perce mieux dans le bruit du tapis et rabote les crêtes : 1,3 ne sature pas
    }
    return v;
  }

  static void jouer(Handler h, double note, double duree) {
    short[] v = onde(Math.max(200, Math.min(4000, note)), Math.max(.05, Math.min(1, duree)));
    AudioTrack t = new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      .setAudioFormat(new AudioFormat.Builder().setSampleRate(HZ).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(v.length * 2).build();
    t.write(v, 0, v.length); t.play(); h.postDelayed(t::release, (long) (duree * 1000) + 700);
  }
}
