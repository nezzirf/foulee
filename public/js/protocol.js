// Décodage / encodage des trames Bluetooth. Fonctions pures, testées dans test/.

/* ---------- FTMS (standard Bluetooth, service 0x1826) ---------- */
export function parseFtmsTreadmill(dv) {
  const flags = dv.getUint16(0, true);
  let o = 2;
  const out = {};
  const has = (n) => dv.byteLength >= o + n;
  if (!(flags & 1) && has(2)) { out.speed = dv.getUint16(o, true) / 100; o += 2; }
  if (flags & 2) o += 2;                       // vitesse moyenne
  if (flags & 4) o += 3;                       // distance totale
  if (flags & 8) { if (has(2)) out.incline = dv.getInt16(o, true) / 10; o += 4; }
  return out;
}
export const ftmsRequestControl = () => new Uint8Array([0x00]);
export const ftmsStop = () => new Uint8Array([0x08, 0x01]);
export function ftmsSpeed(kmh) { const v = Math.round(kmh * 100); return new Uint8Array([0x02, v & 255, v >> 8]); }
export function ftmsIncline(pct) { const v = Math.round(pct * 10) & 0xffff; return new Uint8Array([0x03, v & 255, v >> 8]); }

/* ---------- FitShow (service 0xFFF0) : 02 | charge utile | XOR | 03 ---------- */
export function fitshowFrame(payload) {
  const x = payload.reduce((a, b) => a ^ b, 0);
  return new Uint8Array([0x02, ...payload, x, 0x03]);
}
export function fitshowPayload(b) {
  if (b.length < 4 || b[0] !== 2 || b[b.length - 1] !== 3) return null;
  let x = 0;
  for (let i = 1; i < b.length - 2; i++) x ^= b[i];
  return x === b[b.length - 2] ? b.slice(1, -2) : null;
}
export const FS_STATUS = [0x51];
export const FS_STOP = [0x53, 0x03];
export const FS_INFO_SPEED = [0x50, 0x02];
export const FS_INFO_INCLINE = [0x50, 0x03];
export const fsUser = (kg) => [0x53, 0x00, 1, 0, 110, 30, Math.round(kg) & 255];
export const fsTarget = (kmh, incline) => [0x53, 0x02, Math.round(kmh * 10) & 255, Math.round(incline) & 255];
export function parseFitshow(p) {
  const [cmd, par] = p;
  if (cmd === 0x51) {
    if ([1, 3, 4, 10].includes(par) && p.length >= 13) {
      const running = par === 3;
      return { type: 'status', running, speed: running ? p[2] / 10 : 0, incline: (p[3] << 24) >> 24, hr: p[12] || 0 };
    }
    return { type: 'status', running: false, speed: 0, safety: par === 6, error: par === 5 };
  }
  if (cmd === 0x50 && par === 2 && p.length >= 4) return { type: 'speedRange', max: p[2] / 10, min: p[3] / 10 };
  if (cmd === 0x50 && par === 3) return { type: 'inclineRange', max: p.length >= 4 ? p[2] : 0, min: p.length >= 4 ? p[3] : 0 };
  return { type: 'other' };
}

/* ---------- Cardio (service 0x180D) ---------- */
export function parseHeartRate(dv) { return dv.getUint8(0) & 1 ? dv.getUint16(1, true) : dv.getUint8(1); }

export const hex = (b) => [...new Uint8Array(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength)].map((x) => x.toString(16).padStart(2, '0')).join(' ');
