"""Ciels photographiés (Poly Haven, CC0) : panorama du demi-ciel + petite carte de lumière.
args : dossier des téléchargements, sortie. Écrit ciel_<nom>.webp (4096x1024, horizon en bas) et ciels.json (soleil, brume, lumière)."""
import sys, os, json, base64, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from img import *
dl, out = sys.argv[1:3]; only = sys.argv[3:] or None
SKY = {'beau': ('kloofendal_48d_partly_cloudy_puresky', 1.0), 'lac': ('table_mountain_1_puresky', 1.0), 'col': ('wasteland_clouds_puresky', 1.0), 'neige': ('belfast_sunset_puresky', 1.0)}
def curve(x):
    """exposition photo : contraste doux, hautes lumières fondues"""
    a = np.clip(x, 0, None); return srgb(np.clip(1-np.exp(-1.22*a*(1+.16*a)), 0, 1))
J = {}
for n, (d, ex) in SKY.items():
    if only and n not in only: continue
    a = read(f'{dl}/{d}/sky.hdr')[..., :3]; h, w, _ = a.shape; L = a@np.array([.2126, .7152, .0722]); b = blur(np.minimum(L, np.quantile(L, .99999))[..., None], 9)[..., 0]; j, i = np.unravel_index(b.argmax(), b.shape)
    m = L > L[max(0, j-30):j+31, max(0, i-30):i+31].max()*.35; jj, ii = np.nonzero(m); wt = L[m]; el = 90-(np.average(jj, weights=wt)+.5)/h*180; az = (np.average(ii, weights=wt)+.5)/w  # position du soleil
    up = a[:h//2]; med = np.median(up@np.array([.2126, .7152, .0722])); k = .40/med*ex
    # soleil toujours au même endroit de l'image (x = 1/4), pour l'orienter simplement dans l'appli
    r = int(round((.25-az)*w)); R_ = np.roll(a, r, 1); top = R_[:h//2]*k; pic = curve(top); f = f'{out}/ciel_{n}.webp'; q = resize(pic, 4096, 1024) if pic.shape[1] != 4096 or pic.shape[0] != 1024 else pic; write(f, q, 94); write(f'{out}/ciel_{n}_p.webp', np.clip(resize(pic, 2048, 512), 0, 1), 82)
    # brume : couleur juste au-dessus de l'horizon, par direction
    band = pic[-max(4, int(h/180*2.5)):].mean(0); hz = lin(band); fog = srgb(hz.mean(0)); ring = [srgb(hz[int(t*w):int((t+1/16)*w)].mean(0)).round(3).tolist() for t in np.arange(16)/16]
    # lumière d'ambiance : 64x32, sans le disque solaire, sol neutre
    cap = np.quantile(R_[:h//2]@np.array([.2126, .7152, .0722]), .985); lum = (R_@np.array([.2126, .7152, .0722]))[..., None]; e = R_*np.minimum(1, cap/np.maximum(lum, 1e-6)); e = e.reshape(32, h//32, 64, w//64, 3).mean((1, 3)); t = np.pi*(np.arange(32)+.5)/32; sa = np.sin(t)*np.maximum(np.cos(t), 0)*(np.pi/32)*(2*np.pi/64); E = (e*sa[:, None, None]).sum((0, 1)); e = e/(E@np.array([.2126, .7152, .0722])); u8 = np.clip(np.round(np.log2(np.clip(e, 1e-4, 64)/1e-4)/np.log2(64/1e-4)*255), 0, 255).astype(np.uint8)
    tint = E/(E@np.array([.2126, .7152, .0722])); J[n] = dict(el=round(float(el), 2), fog=[round(float(x), 3) for x in fog], ring=ring, env=base64.b64encode(u8[:16].tobytes()).decode()); print(n, 'soleil hauteur', round(float(el), 1), 'azimut', round(float(az)*360), 'max', round(float(L.max())), 'teinte ciel', tint.round(2), 'brume', fog.round(2), os.path.getsize(f)//1024, 'Ko', os.path.getsize(f'{out}/ciel_{n}_p.webp')//1024, 'Ko')
    json.dump(J[n], open(f'{out}/ciel_{n}.json', 'w'))
