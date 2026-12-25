package fr.foulee.essai;

import java.util.Locale;

/** Fausse séance : des blocs courts qui tournent en boucle, pour voir les chiffres bouger. */
final class Seance {
  static final String[] NOMS = { "Échauffement", "Course rapide", "Récupération", "Côte", "Retour au calme" };
  static final double[] VITESSES = { 6, 11, 6.5, 7.5, 5 };
  static final int[] PENTES = { 0, 0, 0, 6, 0 };
  static final int[] COULEURS = { 0xFF1FBF93, 0xFFFF6A3D, 0xFF1FBF93, 0xFFB48CF2, 0xFF1FBF93 };
  static final int DUREE = 40;

  int bloc, suivant, reste, temps, cardio;
  double vitesse, distance, avance;

  void avancer(double s) {
    int i = (int) (s / DUREE);
    double dans = s - i * (double) DUREE;
    bloc = i % NOMS.length;
    suivant = (bloc + 1) % NOMS.length;
    temps = (int) s;
    reste = (int) Math.ceil(DUREE - dans);
    avance = dans / DUREE;
    double avant = i == 0 ? 0 : VITESSES[(bloc + NOMS.length - 1) % NOMS.length];
    double k = Math.min(1, dans / 7);
    vitesse = avant + (VITESSES[bloc] - avant) * k * k * (3 - 2 * k) + .08 * Math.sin(s * 1.3);
    if (vitesse < 0) vitesse = 0;
    cardio = (int) Math.round(96 + vitesse * 5.2 + PENTES[bloc] * 2 + 2 * Math.sin(s * .4));
    double d = 0; // distance : blocs entiers puis bloc en cours
    for (int b = 0; b < NOMS.length; b++) d += VITESSES[b];
    distance = (i / NOMS.length) * d * DUREE / 3600;
    for (int b = 0; b < bloc; b++) distance += VITESSES[b] * DUREE / 3600;
    distance += VITESSES[bloc] * dans / 3600;
  }

  static String nombre(double v, int d) { return String.format(Locale.FRANCE, "%." + d + "f", v); }
  static String duree(int s) { return s >= 3600 ? String.format(Locale.FRANCE, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.FRANCE, "%d:%02d", s / 60, s % 60); }
}
