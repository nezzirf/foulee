package android.bluetooth; import java.util.*; import java.util.concurrent.*;
/** Tapis simulé FTMS muet + FitShow, aussi strict qu'Android : une seule opération à la fois. Les deux premières liaisons sont coupées pendant la lecture. */
public class BluetoothGatt {
  public static final int GATT_SUCCESS = 0; static int liaisons = 0, ouvertes = 0; static final ScheduledExecutorService RADIO = Executors.newScheduledThreadPool(2);
  static volatile double vitesse = 6; static volatile int pente = 1; static BluetoothGatt derniere;
  final BluetoothGattCallback cb; final int numero = ++liaisons; volatile boolean occupe, lie; boolean ferme;
  final BluetoothGattCharacteristic donnees = new BluetoothGattCharacteristic(0x2acd, 16), controle = new BluetoothGattCharacteristic(0x2ad9, 40), avis = new BluetoothGattCharacteristic(0xfff1, 16), ecriture = new BluetoothGattCharacteristic(0xfff2, 12);
  final List<BluetoothGattService> services = Arrays.asList(new BluetoothGattService(0x1826, donnees, controle), new BluetoothGattService(0xfff0, avis, ecriture));
  BluetoothGatt(BluetoothGattCallback cb) { this.cb = cb; derniere = this; ouvertes++; dans(20, () -> { lie = true; cb.onConnectionStateChange(this, 0, 2); }); }
  static void dans(int ms, Runnable r) { RADIO.schedule(() -> { try { r.run(); } catch (Throwable e) { e.printStackTrace(); System.exit(4); } }, ms, TimeUnit.MILLISECONDS); }
  boolean prendre() { if (occupe) { System.err.println("DEUX OPERATIONS EN MEME TEMPS"); System.exit(5); } if (!lie) return false; return occupe = true; }
  void rendre(int ms, Runnable r) { dans(ms, () -> { if (!lie) return; occupe = false; r.run(); }); }
  public void couper(int statut) { lie = false; cb.onConnectionStateChange(this, statut, 0); }
  public static void coupure() { dans(0, () -> derniere.couper(8)); }
  public boolean requestMtu(int n) { if (!prendre()) return false; rendre(10, () -> cb.onMtuChanged(this, 247, 0)); return true; }
  public boolean discoverServices() { if (!prendre()) return false; if (numero <= 2) dans(30, () -> couper(19)); else rendre(40, () -> cb.onServicesDiscovered(this, 0)); return true; }
  public List<BluetoothGattService> getServices() { return services; } public BluetoothGattService getService(UUID u) { for (BluetoothGattService s : services) if (s.u.equals(u)) return s; return null; }
  public boolean setCharacteristicNotification(BluetoothGattCharacteristic c, boolean on) { c.abonne = on; return true; }
  public boolean writeDescriptor(BluetoothGattDescriptor d) { if (!prendre()) return false; int veut = (d.c.p & 16) != 0 ? 1 : 2; if (d.v[0] != 0 && d.v[0] != veut) { System.err.println("MAUVAIS ABONNEMENT"); System.exit(6); } rendre(10, () -> cb.onDescriptorWrite(this, d, 0)); return true; }
  public int writeDescriptor(BluetoothGattDescriptor d, byte[] v) { d.v = v; return writeDescriptor(d) ? 0 : 201; }
  public boolean writeCharacteristic(BluetoothGattCharacteristic c) { return ecrire(c, c.v); } public int writeCharacteristic(BluetoothGattCharacteristic c, byte[] v, int t) { return ecrire(c, v) ? 0 : 201; }
  boolean ecrire(BluetoothGattCharacteristic c, byte[] v) { if (!prendre()) return false; rendre(8, () -> { cb.onCharacteristicWrite(this, c, 0); if (c == ecriture) fitshow(v); }); return true; }
  void fitshow(byte[] b) {
    if (b[1] == 0x51) avis(0x51, 3, (int) Math.round(vitesse * 10), pente, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); else if (b[1] == 0x50 && b[2] == 2) avis(0x50, 2, 160, 10, 0); else if (b[1] == 0x50 && b[2] == 3) avis(0x50, 3, 15, 0, 0);
    else if (b[1] == 0x53 && b[2] == 2) { vitesse = (b[3] & 255) / 10.0; pente = b[4]; } else if (b[1] == 0x53 && b[2] == 3) vitesse = 0;
  }
  void avis(int... p) { byte[] t = new byte[p.length + 3]; int x = 0; t[0] = 2; for (int i = 0; i < p.length; i++) { t[i + 1] = (byte) p[i]; x ^= p[i]; } t[p.length + 1] = (byte) x; t[p.length + 2] = 3; if (!avis.abonne) return; for (int i = 0; i < t.length; i += 7) { byte[] m = Arrays.copyOfRange(t, i, Math.min(t.length, i + 7)); if (android.os.Build.VERSION.SDK_INT >= 33) cb.onCharacteristicChanged(this, avis, m); else { avis.v = m; cb.onCharacteristicChanged(this, avis); } } }
  public void disconnect() { if (lie) dans(5, () -> { if (lie) couper(0); }); } public void close() { if (!ferme) { ferme = true; ouvertes--; } lie = false; }
  public static int ouvertes() { return ouvertes; } public static int liaisons() { return liaisons; }
}
