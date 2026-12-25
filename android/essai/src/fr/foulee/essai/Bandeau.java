package fr.foulee.essai;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.view.View;

/** Un bandeau dessiné : haut = le bloc à tenir, bas = tes chiffres. Tailles en fraction de la hauteur. */
final class Bandeau extends View {
  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Typeface gras = Typeface.create("sans-serif-medium", Typeface.BOLD), moyen = Typeface.create("sans-serif-medium", Typeface.NORMAL);
  private final boolean haut;
  private final Seance s;
  float fond = .55f;

  Bandeau(Context c, boolean haut, Seance s) { super(c); this.haut = haut; this.s = s; }

  private void texte(Canvas c, String t, float x, float y, float taille, int couleur, Typeface f, Paint.Align a, float max) {
    p.setTypeface(f); p.setTextSize(taille); p.setTextAlign(a);
    float l = p.measureText(t); if (l > max && l > 0) p.setTextSize(taille * max / l);
    p.setColor(couleur); p.setShadowLayer(taille * .12f, 0, taille * .03f, 0xE6000000); // lisible même sur une image claire
    c.drawText(t, x, y, p); p.clearShadowLayer();
  }

  @Override protected void onDraw(Canvas c) {
    float w = getWidth(), h = getHeight(), m = Math.min(h * .4f, w * .03f);
    c.drawColor(((int) (fond * 255) << 24) | 0x0D1614);
    if (haut) {
      int ton = Seance.COULEURS[s.bloc]; float t = h * .07f;
      p.setColor(0x40FFFFFF); c.drawRect(0, h - t, w, h, p);
      p.setColor(ton); c.drawRect(0, h - t, (float) (w * s.avance), h, p);
      texte(c, Seance.NOMS[s.bloc], m, h * .42f, h * .33f, 0xFFFFFFFF, gras, Paint.Align.LEFT, w * .36f);
      String but = Seance.nombre(Seance.VITESSES[s.bloc], 1) + " km/h" + (Seance.PENTES[s.bloc] > 0 ? "  ·  pente " + Seance.PENTES[s.bloc] : "");
      texte(c, but, m, h * .81f, h * .31f, 0xFFFFFFFF, moyen, Paint.Align.LEFT, w * .36f);
      texte(c, Seance.duree(s.reste), w / 2, h * .75f, h * .70f, ton, gras, Paint.Align.CENTER, w * .2f);
      texte(c, "Ensuite", w - m, h * .38f, h * .25f, 0xFFDDE6E3, moyen, Paint.Align.RIGHT, w * .36f);
      texte(c, Seance.NOMS[s.suivant] + ", " + Seance.nombre(Seance.VITESSES[s.suivant], 1) + " km/h", w - m, h * .79f, h * .29f, 0xFFFFFFFF, moyen, Paint.Align.RIGHT, w * .36f);
    } else {
      double e = s.vitesse - Seance.VITESSES[s.bloc]; boolean plus = e < -.6, moins = e > .6;
      colonne(c, 0, w, h, Seance.nombre(s.vitesse, 1), plus ? "km/h, accélère" : moins ? "km/h, ralentis" : "km/h", plus || moins ? 0xFFFFE08A : 0xFFFFFFFF);
      colonne(c, 1, w, h, Seance.nombre(s.distance, 2), "km", 0xFFFFFFFF);
      colonne(c, 2, w, h, Seance.duree(s.temps), "durée", 0xFFFFFFFF);
      colonne(c, 3, w, h, String.valueOf(s.cardio), "bpm", 0xFFFFFFFF);
    }
  }

  private void colonne(Canvas c, int i, float w, float h, String v, String l, int couleur) {
    float x = w * (i * 2 + 1) / 8;
    texte(c, v, x, h * .56f, h * .54f, couleur, gras, Paint.Align.CENTER, w * .23f);
    texte(c, l, x, h * .87f, h * .24f, i == 0 ? couleur : 0xFFDDE6E3, moyen, Paint.Align.CENTER, w * .23f);
  }
}
