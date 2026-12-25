package fr.foulee.app;

import android.content.Context;
import android.graphics.*;
import android.view.View;
import org.json.JSONObject;

/** Un bandeau dessiné : haut = le bloc à tenir, bas = tes chiffres. Tailles en fraction de la hauteur. */
final class Bandeau extends View {
  private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Typeface gras = Typeface.create("sans-serif-medium", Typeface.BOLD), moyen = Typeface.create("sans-serif-medium", Typeface.NORMAL);
  private final boolean haut;
  float fond = .55f; boolean fige; JSONObject s = new JSONObject();

  Bandeau(Context c, boolean haut) { super(c); this.haut = haut; }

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
      int ton; try { ton = Color.parseColor(s.optString("ton", "#1fbf93")); } catch (IllegalArgumentException e) { ton = 0xFF1FBF93; }
      float t = h * .07f, fait = (float) Math.max(0, Math.min(1, s.optDouble("fait", 0)));
      p.setColor(0x40FFFFFF); c.drawRect(0, h - t, w, h, p); p.setColor(ton); c.drawRect(0, h - t, w * fait, h, p);
      String but = s.optString("but");
      texte(c, fige ? "Foulée ne répond plus" : s.optString("titre"), m, h * (but.isEmpty() ? .62f : .42f), h * .33f, fige ? 0xFFFFE08A : 0xFFFFFFFF, gras, Paint.Align.LEFT, w * .36f);
      if (!but.isEmpty()) texte(c, but, m, h * .81f, h * .31f, 0xFFFFFFFF, moyen, Paint.Align.LEFT, w * .36f);
      texte(c, s.optString("reste"), w / 2, h * .75f, h * .70f, ton, gras, Paint.Align.CENTER, w * .2f);
      if (s.optBoolean("cache") && !fige) { // temps caché : une horloge à toucher
        float r = h * .24f, x = w / 2, y = h * .47f; p.setColor(0xFFFFFFFF); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(h * .045f); p.setStrokeCap(Paint.Cap.ROUND); p.setShadowLayer(h * .05f, 0, 0, 0xE6000000);
        c.drawCircle(x, y, r, p); c.drawLine(x, y, x, y - r * .58f, p); c.drawLine(x, y, x + r * .42f, y + r * .2f, p); p.setStyle(Paint.Style.FILL); p.clearShadowLayer();
      }
      String suite = s.optString("suite"), petit = s.optString("petit");
      if (!petit.isEmpty()) texte(c, petit, w - m, h * .38f, h * .25f, 0xFFDDE6E3, moyen, Paint.Align.RIGHT, w * .36f);
      texte(c, suite, w - m, h * (petit.isEmpty() ? .62f : .79f), h * .29f, 0xFFFFFFFF, moyen, Paint.Align.RIGHT, w * .36f);
    } else {
      int e = s.optInt("ecart"); String bpm = s.optString("bpm"); int n = bpm.isEmpty() ? 3 : 4;
      colonne(c, 0, n, w, h, s.optString("vitesse"), e > 0 ? "km/h, accélère" : e < 0 ? "km/h, ralentis" : "km/h", e != 0 ? 0xFFFFE08A : 0xFFFFFFFF);
      colonne(c, 1, n, w, h, s.optString("km"), "km", 0xFFFFFFFF);
      if (!s.optString("duree").isEmpty()) colonne(c, 2, n, w, h, s.optString("duree"), "durée", 0xFFFFFFFF); // vide : temps caché
      if (n == 4) colonne(c, 3, n, w, h, bpm, "bpm", 0xFFFFFFFF);
    }
  }

  private void colonne(Canvas c, int i, int n, float w, float h, String v, String l, int couleur) {
    float x = w * (i * 2 + 1) / (2 * n), max = w * .92f / n;
    texte(c, v, x, h * .56f, h * .54f, couleur, gras, Paint.Align.CENTER, max);
    texte(c, l, x, h * .87f, h * .24f, i == 0 ? couleur : 0xFFDDE6E3, moyen, Paint.Align.CENTER, max);
  }
}
