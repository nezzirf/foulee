package android.os; import java.util.concurrent.*;
public class Handler {
  static final ScheduledExecutorService FIL = Executors.newSingleThreadScheduledExecutor(r -> { Thread t = new Thread(r, "principal"); return t; }); final java.util.Map<Runnable, Future<?>> m = new ConcurrentHashMap<>();
  Runnable sur(Runnable r) { return () -> { try { r.run(); } catch (Throwable e) { e.printStackTrace(); System.exit(3); } }; }
  public boolean post(Runnable r) { FIL.execute(sur(r)); return true; }
  public boolean postDelayed(Runnable r, long ms) { m.put(r, FIL.schedule(sur(r), ms, TimeUnit.MILLISECONDS)); return true; }
  public void removeCallbacks(Runnable r) { Future<?> f = m.remove(r); if (f != null) f.cancel(false); }
}
