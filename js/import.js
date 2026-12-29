// Import de séances : FIT (Garmin), ZWO (Zwift), JSON (Foulée) et texte libre. Une étape = [secondes, km/h, pente, libellé], plus [km/h, pente] à la fin si elle est progressive.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r1 = (v) => Math.round(v * 10) / 10;
const MAX_STEPS = 400;
const step = (sec, kmh, incline = 0, label = 'Effort', kmh2 = kmh, incline2 = incline) => {
  const v = (x) => clamp(r1(x), 1, 16), p = (x) => clamp(Math.round(x), 0, 15), s = [clamp(Math.round(sec), 3, 7200), v(kmh), p(incline), String(label).slice(0, 40)];
  return v(kmh2) === s[1] && p(incline2) === s[2] ? s : [...s, v(kmh2), p(incline2)];
};

/** Regroupe les répétitions pour que la séance reste modifiable dans l'éditeur. */
export function toBlocks(steps) {
  const eq = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[4] === b[4] && a[5] === b[5], cell = (s) => [s[0] / 60, s[1], s[2], ...s.slice(4)], out = [];
  for (let i = 0; i < steps.length;) {
    let n = 1; while (steps[i + 1] && eq(steps[i], steps[i + 2 * n]) && eq(steps[i + 1], steps[i + 2 * n + 1])) n++;
    if (n > 1) { for (let k = n; k > 0; k -= 30) out.push({ n: Math.min(30, k), a: cell(steps[i]), b: cell(steps[i + 1]) }); i += 2 * n; }
    else { out.push({ n: 1, a: cell(steps[i]), b: null }); i++; }
  }
  return out;
}
function finish(name, steps, notes) {
  if (!steps.length) throw new Error('aucune étape trouvée dans cette séance.');
  if (steps.length > MAX_STEPS) throw new Error(`séance trop longue (plus de ${MAX_STEPS} étapes).`);
  return { name: String(name || 'Séance importée').trim().slice(0, 40) || 'Séance importée', steps, blocks: toBlocks(steps), notes: [...new Set(notes)] };
}

/* ---------- Texte : « 5 x 3 min 12 km/h + 1 min 6 km/h » ---------- */
export function fromText(text, { vma = 12 } = {}) {
  const steps = [], notes = []; let name = '';
  text.split(/\r?\n/).forEach((raw, i) => {
    let line = raw.trim(); if (!line) return;
    const rep = line.match(/^(\d{1,3})\s*(?:x|×|\*|fois)\s*/i); const n = rep ? clamp(+rep[1], 1, 100) : 1; if (rep) line = line.slice(rep[0].length);
    line = line.replace(/^\((.*)\)$/, '$1');
    const parts = line.split(/\s*\+\s*|\s+\/\s+|\s*;\s*/).filter(Boolean).map((p, k) => {
      let t = ' ' + p.toLowerCase().replace(/(\d),(\d)/g, '$1.$2') + ' ', kmh = null, kmh2, incline = 0, incline2, sec = null, m;
      const eat = (re) => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };
      if ((m = eat(/(\d{1,2})[:'](\d{2})\s*(?:min)?\s*\/\s*km/))) kmh = 3600 / (+m[1] * 60 + +m[2]);
      else if ((m = eat(/(?<![\d:.'a-z])((?:1?\d|2[0-5])(?:\.\d+)?)\s*(?:km\s*\/?\s*h\s*)?(?:à|→|->)\s*(\d+(?:\.\d+)?)\s*km\s*\/?\s*h/))) { kmh = +m[1]; kmh2 = +m[2]; }
      else if ((m = eat(/(\d+(?:\.\d+)?)\s*km\s*\/?\s*h/))) kmh = +m[1];
      if ((m = eat(/pente\s*(?:de|:)?\s*(\d+(?:\.\d+)?)\s*%?\s*(?:à|→|->)\s*(\d+(?:\.\d+)?)\s*%?/))) { incline = +m[1]; incline2 = +m[2]; }
      else if ((m = eat(/pente\s*(?:de|à|:)?\s*(\d+(?:\.\d+)?)\s*%?/)) || (m = eat(/(\d+(?:\.\d+)?)\s*%\s*(?:de\s*)?pente/))) incline = +m[1];
      if (kmh == null && (m = eat(/(\d+(?:\.\d+)?)\s*%(?:\s*(?:de\s*)?(?:la\s*)?vma)?/))) kmh = vma * m[1] / 100;
      if ((m = eat(/(\d+)\s*h\s*(\d{1,2})?(?=\s)/))) sec = +m[1] * 3600 + (+m[2] || 0) * 60;
      else if ((m = eat(/(\d+)\s*(?:min|mn|')\s*(\d{1,2})\s*(?:s|sec|'')?(?=\s)/))) sec = +m[1] * 60 + +m[2];
      else if ((m = eat(/(\d+):(\d{2})(?=\s)/))) sec = +m[1] * 60 + +m[2];
      else if ((m = eat(/(\d+(?:\.\d+)?)\s*(?:minutes?|min|mn|')(?=\s)/))) sec = m[1] * 60;
      else if ((m = eat(/(\d+)\s*(?:secondes?|sec|s|'')(?=\s)/))) sec = +m[1];
      const word = t.replace(/[^\p{L}\s-]/gu, ' ').replace(/\s+(?:à|a|de|en|vma)(?=\s)/g, ' ').replace(/\s+/g, ' ').trim();
      const kind = /échauf|echauf/.test(t) ? ['Échauffement', 60] : /retour|calme/.test(t) ? ['Retour au calme', 45] : /récup|recup|repos/.test(t) || (n > 1 && k % 2) ? ['Récup', 50] : ['Effort', 80];
      let dist = null; if (sec == null && (m = eat(/(\d+(?:\.\d+)?)\s*(km|m)(?=\s)/))) dist = m[2] === 'km' ? m[1] * 1000 : +m[1];
      if (sec == null && dist == null) return null;
      if (kmh == null) { kmh = vma * kind[1] / 100; notes.push('Vitesse absente sur certaines étapes : elle est estimée avec ta VMA.'); }
      return step(sec ?? dist / ((kmh + (kmh2 ?? kmh)) / 7.2), kmh, incline, kind[0] !== 'Effort' ? kind[0] : word.length > 2 && dist == null ? word[0].toUpperCase() + word.slice(1) : 'Effort', kmh2, incline2);
    });
    if (parts.some((p) => !p)) { if (!steps.length && !name && !rep) { name = raw.trim(); return; } throw new Error(`ligne ${i + 1} non comprise : « ${raw.trim().slice(0, 50)} ». Il faut une durée ou une distance.`); }
    for (let k = 0; k < n; k++) parts.forEach((p) => steps.push([p[0], p[1], p[2], n > 1 && p[3] === 'Effort' ? `Effort ${k + 1}/${n}` : p[3], ...p.slice(4)]));
  });
  return finish(name, steps, notes);
}

/* ---------- ZWO (Zwift) ---------- */
export function fromZwo(xml, { vma = 12 } = {}) {
  const unesc = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const name = unesc(xml.match(/<name>([\s\S]*?)<\/name>/i)?.[1] ?? ''), body = xml.replace(/<!--[\s\S]*?-->/g, '').match(/<workout>([\s\S]*)<\/workout>/i)?.[1];
  if (!body) throw new Error('ce fichier ZWO ne contient pas de séance.');
  const byDist = /<durationType>\s*distance/i.test(xml), steps = [], notes = ['Zwift donne des intensités, pas des vitesses : elles sont converties avec ta VMA. Vérifie-les avant de courir.'];
  for (const [, tag, attrs] of body.matchAll(/<(Warmup|Cooldown|Ramp|SteadyState|IntervalsT|FreeRide|FreeRun|MaxEffort)\b([^>]*)>/gi)) {
    const a = Object.fromEntries([...attrs.matchAll(/([\w]+)\s*=\s*["']([^"']*)["']/g)].map((m) => [m[1].toLowerCase(), parseFloat(m[2])]));
    const base = [.95, .92, .88, .84, .78][a.pace] ?? .85, inc = (a.incline || 0) * 100; // 1,0 = allure de référence
    const push = (d, p, label, p2 = p) => { const v = vma * base * p, v2 = vma * base * p2; if (d > 0) steps.push(step(byDist ? d / (Math.max(1, (v + v2) / 2) / 3.6) : d, v, inc, label, v2)); };
    const t = tag.toLowerCase(), d = a.duration || 0;
    if (t === 'steadystate') push(d, a.power ?? ((a.powerlow + a.powerhigh) / 2 || .75), (a.power ?? .75) < .65 ? 'Récup' : 'Effort');
    else if (t === 'intervalst') for (let i = 0, n = clamp(a.repeat || 1, 1, 100); i < n; i++) { push(a.onduration, a.onpower ?? 1, `Effort ${i + 1}/${n}`); push(a.offduration, a.offpower ?? .55, 'Récup'); }
    else if (t === 'warmup' || t === 'cooldown' || t === 'ramp') push(d, a.powerlow ?? .5, t === 'warmup' ? 'Échauffement' : t === 'cooldown' ? 'Retour au calme' : 'Progressif', a.powerhigh ?? .75);
    else push(d, t === 'maxeffort' ? 1.15 : .7, t === 'maxeffort' ? 'À fond' : 'Libre');
  }
  return finish(name, steps, notes);
}

/* ---------- FIT (séance Garmin) ---------- */
export function fromFit(buf, { vma = 12 } = {}) {
  const v = new DataView(buf), defs = {}, found = []; let name = '', p = v.getUint8(0); const end = Math.min(buf.byteLength, p + v.getUint32(4, true));
  while (p < end) {
    const h = v.getUint8(p++);
    if (!(h & 0x80) && h & 0x40) {
      const le = v.getUint8(p + 1) === 0, d = { le, g: v.getUint16(p + 2, le), f: [], size: 0 }; let n = v.getUint8(p + 4); p += 5;
      for (; n--; p += 3) d.f.push([v.getUint8(p), v.getUint8(p + 1)]);
      if (h & 0x20) for (let k = v.getUint8(p++); k--; p += 3) d.f.push([-1, v.getUint8(p + 1)]);
      defs[h & 15] = d; continue;
    }
    const d = defs[h & 0x80 ? (h >> 5) & 3 : h & 15]; if (!d) throw new Error('fichier FIT illisible.');
    const m = {};
    for (const [num, size] of d.f) {
      if (d.g === 26 && num === 8 || d.g === 27 && num === 0) m[num] = new TextDecoder().decode(new Uint8Array(buf, p, size)).split('\0')[0];
      else if (size === 1) { const x = v.getUint8(p); if (x !== 255) m[num] = x; } else if (size === 2) { const x = v.getUint16(p, d.le); if (x !== 65535) m[num] = x; } else if (size === 4) { const x = v.getUint32(p, d.le); if (x !== 0xffffffff) m[num] = x; }
      p += size;
    }
    if (d.g === 26) name = m[8] ?? name; if (d.g === 27) found.push(m);
  }
  if (!found.length) throw new Error('ce fichier FIT est une activité, pas une séance à suivre.');
  const pct = { 0: 80, 1: 50, 2: 60, 3: 45, 4: 50, 5: 92 }, lab = { 1: 'Récup', 2: 'Échauffement', 3: 'Retour au calme', 4: 'Récup' }, starts = [], steps = [], notes = [];
  found.sort((a, b) => (a[254] ?? 0) - (b[254] ?? 0)).forEach((m, i) => {
    starts[i] = steps.length; const type = m[1];
    if (type >= 6 && type <= 15) { const seg = steps.slice(starts[m[2]] ?? steps.length); for (let k = 1; k < clamp(m[4] || 1, 1, 100) && steps.length <= MAX_STEPS; k++) steps.push(...seg.map((s) => [...s])); starts[i] = starts[m[2]]; return; }
    let kmh = vma * (pct[m[7]] ?? 75) / 100;
    if (m[3] === 0 && m[5] && m[6]) kmh = (m[5] + m[6]) / 2 / 1000 * 3.6; else notes.push('Certaines étapes n’ont pas de vitesse (cardio ou libre) : elle est estimée avec ta VMA.');
    let sec = 300;
    if (type === 0 || type === 28) sec = m[2] / 1000; else if (type === 1) { sec = m[2] / 100 / (kmh / 3.6); notes.push('Les étapes en distance sont converties en durée.'); } else notes.push('Les étapes « jusqu’au bouton Lap » sont fixées à 5 min.');
    steps.push(step(sec, kmh, 0, m[0] || lab[m[7]] || 'Effort'));
  });
  return finish(name, steps, notes);
}

/* ---------- JSON (export Foulée) ---------- */
export function fromJson(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('fichier JSON illisible.'); }
  if (!Array.isArray(d?.steps) || !d.steps.every((s) => Array.isArray(s) && [s[0], s[1], s[2]].every(Number.isFinite))) throw new Error('ce fichier ne vient pas de Foulée.');
  return finish(d.name, d.steps.map((s) => step(s[0], s[1], s[2], s[3] ?? 'Effort', Number.isFinite(s[4]) ? s[4] : s[1], Number.isFinite(s[5]) ? s[5] : s[2])), []);
}
export const exportJson = (w) => JSON.stringify({ app: 'foulee', name: w.name, steps: w.steps }, null, 1);

export function fromFile(buf, opts) {
  const b = new Uint8Array(buf);
  if (b.length > 14 && String.fromCharCode(...b.slice(8, 12)) === '.FIT') return fromFit(buf, opts);
  const text = new TextDecoder().decode(b).replace(/^\uFEFF/, ''), head = text.trimStart();
  if (/<workout_file|<workout>/i.test(head)) return fromZwo(text, opts);
  if (head[0] === '{') return fromJson(text);
  if (head[0] === '<' || /[\x00-\x08]/.test(text.slice(0, 200))) throw new Error('format non reconnu. Utilise un fichier .fit, .zwo, .json ou .txt.');
  return fromText(text, opts);
}
