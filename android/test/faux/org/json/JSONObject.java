package org.json; import java.util.*; import java.util.regex.*;
/** Juste ce qu'il faut : objets plats en lecture (chaînes, nombres, booléens). */
public class JSONObject {
  final Map<String, Object> m = new LinkedHashMap<>(); public JSONObject() {}
  public JSONObject(String t) throws JSONException { Matcher x = Pattern.compile("\"([^\"]+)\":(?:\"([^\"]*)\"|(-?[0-9.]+)|(true|false))").matcher(t); while (x.find()) m.put(x.group(1), x.group(2) != null ? x.group(2) : x.group(3) != null ? (Object) Double.valueOf(x.group(3)) : (Object) Boolean.valueOf(x.group(4))); }
  public JSONObject put(String k, Object v) throws JSONException { m.put(k, v); return this; }
  Object lire(String k) throws JSONException { Object v = m.get(k); if (v == null) throw new JSONException("No value for " + k); return v; }
  public String getString(String k) throws JSONException { return String.valueOf(lire(k)); } public boolean getBoolean(String k) throws JSONException { return (Boolean) lire(k); }
  static String ecrire(Object o) { return o == null ? "null" : o instanceof String ? "\"" + ((String) o).replace("\\", "\\\\").replace("\"", "\\\"") + "\"" : o.toString(); }
  @Override public String toString() { StringBuilder b = new StringBuilder("{"); for (Map.Entry<String, Object> e : m.entrySet()) { if (b.length() > 1) b.append(','); b.append(ecrire(e.getKey())).append(':').append(ecrire(e.getValue())); } return b + "}"; }
}
