package android.content; public class Context { public static final String BLUETOOTH_SERVICE = "bt"; public Object getSystemService(String n) { return new android.bluetooth.BluetoothManager(); } }
