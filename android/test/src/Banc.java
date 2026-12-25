package fr.foulee.app;
import java.io.*; import java.nio.charset.StandardCharsets; import org.json.*;
/** Relie le vrai Bluetooth.java à un programme extérieur : une demande par ligne (id, commande, arguments), une réponse par ligne. */
public class Banc {
  public static void main(String[] x) throws Exception {
    PrintStream o = new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8"); android.os.Handler h = new android.os.Handler(); Bluetooth b = new Bluetooth(new android.content.Context(), h, e -> o.println(e));
    BufferedReader r = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    for (String l; (l = r.readLine()) != null; ) {
      String[] p = l.split("\t", 3); int id = Integer.parseInt(p[0]);
      Reponse rep = new Reponse() { void dire(boolean k, String c, Object v) { if (id != 0) try { o.println(new JSONObject().put("id", id).put("ok", k).put(c, v)); } catch (JSONException e) { throw new RuntimeException(e); } } public void ok(Object v) { dire(true, "v", v); } public void ko(String e) { dire(false, "err", e); } };
      if (p[1].equals("bluetooth")) rep.ok(true); else if (p[1].equals("test.coupure")) { android.bluetooth.BluetoothGatt.coupure(); rep.ok(true); } else if (p[1].equals("test.liens")) rep.ok(new JSONArray().put(android.bluetooth.BluetoothGatt.liaisons()).put(android.bluetooth.BluetoothGatt.ouvertes()));
      else h.post(() -> { try { b.traiter(p[1], new JSONObject(p[2]), rep); } catch (Exception e) { rep.ko(String.valueOf(e.getMessage())); } });
    }
    System.exit(0);
  }
}
