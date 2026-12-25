package fr.foulee.app;

import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.Context;
import android.os.*;
import java.util.*;
import org.json.*;

/**
 * Bluetooth pour la page web (une page affichée dans une appli n'y a pas accès). Suit le même déroulé que Chrome.
 * Tout se passe sur le fil principal ; Android n'accepte qu'une opération à la fois par appareil, d'où les files.
 */
final class Bluetooth {
  interface Sortie { void evenement(JSONObject o); }
  private static final UUID ABONNEMENT = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
  private final Context ctx; private final Handler h; private final Sortie sortie;
  private final Map<String, Lien> liens = new HashMap<>();
  private ScanCallback recherche;

  Bluetooth(Context ctx, Handler h, Sortie sortie) { this.ctx = ctx; this.h = h; this.sortie = sortie; }

  static BluetoothAdapter adaptateur(Context c) { BluetoothManager m = (BluetoothManager) c.getSystemService(Context.BLUETOOTH_SERVICE); return m == null ? null : m.getAdapter(); }

  void traiter(String cmd, JSONObject a, Reponse r) throws JSONException {
    switch (cmd) {
      case "ble.chercher": chercher(r); return;
      case "ble.finir": finir(); r.ok(true); return;
      case "ble.connecter": finir(); fermer(a.getString("a")); new Lien(a.getString("a"), r); return;
      case "ble.couper": fermer(a.getString("a")); r.ok(true); return;
    }
    Lien l = liens.get(a.getString("a"));
    if (l == null || !l.connecte) { r.ko("GATT Server is disconnected"); return; }
    switch (cmd) {
      case "ble.services": l.services(r); return;
      case "ble.abonner": l.abonner(a.getString("s"), a.getString("c"), a.getBoolean("on"), r); return;
      case "ble.ecrire": l.ecrire(a.getString("s"), a.getString("c"), octets(a.getString("v")), a.getBoolean("rep"), r); return;
      default: r.ko("commande inconnue");
    }
  }

  /* ---------- Recherche ---------- */
  private void chercher(Reponse r) {
    finir(); BluetoothAdapter b = adaptateur(ctx); BluetoothLeScanner s = b == null ? null : b.getBluetoothLeScanner();
    if (s == null) { r.ko("Bluetooth éteint"); return; }
    final ScanCallback moi = new ScanCallback() {
      @Override public void onScanResult(int type, ScanResult x) { h.post(() -> { if (recherche == this) trouve(x); }); }
      @Override public void onScanFailed(int code) { h.post(() -> { if (recherche == this) { recherche = null; envoyer("panne", null, "err", "recherche refusée (" + code + ")"); } }); }
    };
    recherche = moi; s.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), moi); r.ok(true);
  }
  private void trouve(ScanResult x) {
    ScanRecord e = x.getScanRecord(); JSONArray u = new JSONArray();
    if (e != null && e.getServiceUuids() != null) for (ParcelUuid p : e.getServiceUuids()) u.put(p.getUuid().toString());
    String nom = e == null ? null : e.getDeviceName(); if (nom == null) nom = x.getDevice().getName();
    try { sortie.evenement(new JSONObject().put("ev", "vu").put("a", x.getDevice().getAddress()).put("nom", nom == null ? "" : nom).put("force", x.getRssi()).put("services", u)); } catch (JSONException i) { throw new IllegalStateException(i); }
  }
  void finir() {
    if (recherche == null) return; ScanCallback c = recherche; recherche = null; BluetoothAdapter b = adaptateur(ctx);
    try { BluetoothLeScanner s = b == null ? null : b.getBluetoothLeScanner(); if (s != null) s.stopScan(c); } catch (RuntimeException e) { /* Bluetooth coupé entre-temps */ }
  }

  /* ---------- Liaisons ---------- */
  private void fermer(String adresse) { Lien l = liens.remove(adresse); if (l != null) l.finir("liaison fermée"); }
  void toutFermer() { finir(); for (String a : new ArrayList<>(liens.keySet())) fermer(a); }

  private void envoyer(String ev, String adresse, String cle, Object v) {
    try { JSONObject o = new JSONObject().put("ev", ev); if (adresse != null) o.put("a", adresse); if (cle != null) o.put(cle, v); sortie.evenement(o); } catch (JSONException e) { throw new IllegalStateException(e); }
  }

  private interface Lancer { boolean essayer(); }
  private static final class Op { final Lancer debut; final Reponse r; final int max; Op(Lancer debut, int max, Reponse r) { this.debut = debut; this.r = r; this.max = max; } }

  private final class Lien extends BluetoothGattCallback {
    final String adresse; private BluetoothGatt gatt; private Reponse attente; boolean connecte; private boolean fini;
    private final ArrayDeque<Op> file = new ArrayDeque<>(); private Op enCours; private Runnable minuteur;

    Lien(String adresse, Reponse r) {
      this.adresse = adresse; attente = r; liens.put(adresse, this);
      try { gatt = adaptateur(ctx).getRemoteDevice(adresse).connectGatt(ctx, false, this, BluetoothDevice.TRANSPORT_LE); } catch (RuntimeException e) { liens.remove(adresse); throw e; }
      if (gatt == null) { liens.remove(adresse); attente = null; r.ko("connexion refusée par Android"); }
    }

    @Override public void onConnectionStateChange(BluetoothGatt g, int statut, int etat) {
      h.post(() -> {
        if (gatt == null) gatt = g;
        if (fini) { g.close(); return; }
        if (etat == BluetoothProfile.STATE_CONNECTED && statut == BluetoothGatt.GATT_SUCCESS) {
          connecte = true;
          // Comme Chrome : on demande d'abord de plus longues trames. Sans réponse, on continue quand même.
          ajouter(new Op(() -> gatt.requestMtu(517), 2500, null));
          Reponse r = attente; attente = null; if (r != null) r.ok(true);
        } else if (etat == BluetoothProfile.STATE_DISCONNECTED || statut != BluetoothGatt.GATT_SUCCESS) {
          boolean avant = connecte; if (liens.get(adresse) == this) liens.remove(adresse);
          finir("liaison coupée (" + statut + ")"); if (avant) envoyer("perdu", adresse, "statut", statut);
        }
      });
    }

    void finir(String motif) {
      if (fini) return; fini = true; connecte = false;
      Reponse r = attente; attente = null; if (r != null) r.ko(motif);
      if (minuteur != null) h.removeCallbacks(minuteur);
      List<Op> reste = new ArrayList<>(file); file.clear(); if (enCours != null) reste.add(0, enCours); enCours = null;
      for (Op o : reste) if (o.r != null) o.r.ko(motif);
      final BluetoothGatt g = gatt; if (g == null) return;
      try { g.disconnect(); } catch (RuntimeException e) { /* Bluetooth coupé */ }
      h.postDelayed(() -> { try { g.close(); } catch (RuntimeException e) { /* déjà fermé */ } }, 400);
    }

    /* Une opération à la fois. */
    private void ajouter(Op o) { file.add(o); suivant(); }
    private void suivant() {
      while (enCours == null && !fini && !file.isEmpty()) {
        final Op o = enCours = file.poll(); boolean parti;
        try { parti = o.debut.essayer(); } catch (RuntimeException e) { parti = false; }
        if (!parti) { enCours = null; if (o.r != null) o.r.ko("opération refusée par Android"); continue; }
        if (enCours != o) continue; // déjà terminée
        h.postDelayed(minuteur = () -> { if (enCours == o) terminer(null, "pas de réponse"); }, o.max);
      }
    }
    private void terminer(Object v, String erreur) {
      Op o = enCours; if (o == null) return; enCours = null; if (minuteur != null) h.removeCallbacks(minuteur);
      if (o.r != null) { if (erreur == null) o.r.ok(v); else o.r.ko(erreur); }
      suivant();
    }
    private void retour(int statut) { h.post(() -> terminer(true, statut == BluetoothGatt.GATT_SUCCESS ? null : "refusé (" + statut + ")")); }

    @Override public void onMtuChanged(BluetoothGatt g, int mtu, int statut) { h.post(() -> { if (enCours != null && enCours.max == 2500) terminer(true, null); }); }

    void services(Reponse r) { ajouter(new Op(() -> gatt.discoverServices(), 28000, r)); }
    @Override public void onServicesDiscovered(BluetoothGatt g, int statut) {
      h.post(() -> {
        if (statut != BluetoothGatt.GATT_SUCCESS) { terminer(null, "services illisibles (" + statut + ")"); return; }
        try {
          JSONArray l = new JSONArray();
          for (BluetoothGattService s : g.getServices()) {
            JSONArray cs = new JSONArray();
            for (BluetoothGattCharacteristic c : s.getCharacteristics()) cs.put(new JSONObject().put("u", c.getUuid().toString()).put("p", c.getProperties()));
            l.put(new JSONObject().put("u", s.getUuid().toString()).put("c", cs));
          }
          terminer(l, null);
        } catch (JSONException e) { terminer(null, "services illisibles"); }
      });
    }

    private BluetoothGattCharacteristic trouver(String s, String c, Reponse r) {
      BluetoothGattService x = gatt.getService(UUID.fromString(s)); BluetoothGattCharacteristic y = x == null ? null : x.getCharacteristic(UUID.fromString(c));
      if (y == null) r.ko("absent"); return y;
    }
    void abonner(String s, String c, boolean on, Reponse r) {
      final BluetoothGattCharacteristic x = trouver(s, c, r); if (x == null) return;
      if (!gatt.setCharacteristicNotification(x, on)) { r.ko("abonnement refusé"); return; }
      final BluetoothGattDescriptor d = x.getDescriptor(ABONNEMENT); if (d == null) { r.ok(true); return; }
      final byte[] v = !on ? BluetoothGattDescriptor.DISABLE_NOTIFICATION_VALUE : (x.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE;
      ajouter(new Op(() -> { if (Build.VERSION.SDK_INT >= 33) return gatt.writeDescriptor(d, v) == 0; d.setValue(v); return gatt.writeDescriptor(d); }, 8000, r));
    }
    @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int statut) { retour(statut); }

    void ecrire(String s, String c, byte[] v, boolean avecReponse, Reponse r) {
      final BluetoothGattCharacteristic x = trouver(s, c, r); if (x == null) return;
      final int type = avecReponse ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
      ajouter(new Op(() -> { if (Build.VERSION.SDK_INT >= 33) return gatt.writeCharacteristic(x, v, type) == 0; x.setWriteType(type); x.setValue(v); return gatt.writeCharacteristic(x); }, 5000, r));
    }
    @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int statut) { retour(statut); }

    // Avant Android 13, seule la première version est appelée ; ensuite, seulement la seconde.
    @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) { byte[] v = c.getValue(); if (v != null) recu(c, v.clone()); }
    @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] v) { recu(c, v.clone()); }
    private void recu(BluetoothGattCharacteristic c, byte[] v) {
      final String s = c.getService().getUuid().toString(), u = c.getUuid().toString();
      h.post(() -> { if (!fini) try { sortie.evenement(new JSONObject().put("ev", "valeur").put("a", adresse).put("s", s).put("c", u).put("v", hexa(v))); } catch (JSONException e) { throw new IllegalStateException(e); } });
    }
  }

  static String hexa(byte[] v) { StringBuilder b = new StringBuilder(v.length * 2); for (byte x : v) b.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16)); return b.toString(); }
  static byte[] octets(String t) { byte[] v = new byte[t.length() / 2]; for (int i = 0; i < v.length; i++) v[i] = (byte) Integer.parseInt(t.substring(i * 2, i * 2 + 2), 16); return v; }
}
