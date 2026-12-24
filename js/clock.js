// Horloge qui continue quand l'appli passe derrière une autre : les minuteurs d'une page cachée
// sont ralentis (jusqu'à 1 par minute), pas ceux d'un « worker ».
const jobs = new Map(); let worker = null, id = 0;
if (typeof Worker === 'function' && typeof document !== 'undefined') try {
  const src = 'const t={};onmessage=({data:[k,ms]})=>{if(ms){t[k]=setInterval(()=>postMessage(k),ms)}else{clearInterval(t[k]);delete t[k]}}';
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = (e) => jobs.get(e.data)?.();
} catch { worker = null; }
/** Répète fn toutes les ms. Renvoie la fonction qui arrête tout. */
export function every(ms, fn) {
  if (!worker) { const t = setInterval(fn, ms); return () => clearInterval(t); }
  const k = ++id; jobs.set(k, fn); worker.postMessage([k, ms]);
  return () => { if (jobs.delete(k)) worker.postMessage([k, 0]); };
}
export const sleep = (ms) => new Promise((ok) => { const stop = every(Math.max(1, ms), () => { stop(); ok(); }); });
