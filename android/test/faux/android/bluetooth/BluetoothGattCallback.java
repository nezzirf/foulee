package android.bluetooth; public abstract class BluetoothGattCallback {
  public void onConnectionStateChange(BluetoothGatt g, int s, int e) {} public void onMtuChanged(BluetoothGatt g, int m, int s) {} public void onServicesDiscovered(BluetoothGatt g, int s) {}
  public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int s) {} public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int s) {}
  public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {} public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] v) { onCharacteristicChanged(g, c); }
}
