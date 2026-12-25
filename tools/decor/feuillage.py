"""Assemble les planches de l'appli : feuillage.webp (4 x 4 cases de 512, couleur rapportée à la moyenne), feuillage_n.webp (relief), haie.webp (tuile), herbes.webp (4 bandes).
args : dossier des vues, sortie, quoi (feuillage|haie|herbes)"""
import sys, os, numpy as np; from img import *
src, out, what = sys.argv[1:4]; LW = np.array([.2126, .7152, .0722]); K = .25  # la moyenne vaut 0.25 : l'appli multiplie par 4 puis par la teinte
def fill(rgb, a):
    w = np.where(a > .35, a, a*.02)[..., None].astype('f4'); L = [(rgb*w, w)]
    while min(L[-1][0].shape[:2]) > 1: c, k = L[-1]; h, v = c.shape[0]//2, c.shape[1]//2; g = lambda q: q.reshape(h, 2, v, 2, -1).mean((1, 3)); L.append((g(c), g(k)))
    o = L[-1][0]/np.maximum(L[-1][1], 1e-9)
    for c, k in L[-2::-1]: u = o.repeat(2, 0).repeat(2, 1); q = np.clip(k*4, 0, 1); o = np.where(k > 1e-6, c/np.maximum(k, 1e-6), u)*q+u*(1-q)
    return o
def view(n, w, h=None):
    a = np.clip(resize(read(f'{src}/{n}_c.exr'), w, h or w), 0, None); al = np.clip(a[..., 3], 0, 1); return a[..., :3]/np.maximum(al[..., None], 1e-3), al
def rel(rgb, M, hue=.55): l = (rgb@LW)[..., None]/(M@LW); return np.clip((l*(1-hue)+rgb/M*hue)*K, 0, 1)
def flat(C): return C[..., :3]*C[..., 3:]+np.array([.62, .68, .74])*(1-C[..., 3:])
CELLS = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'c0', 'c1', 's0', 's1', 's2', 's3', 'a0', 'a2']; GR = dict(f=0, c=1, s=2, a=3)
if what == 'feuillage':
    S = 512; C = np.zeros((4*S, 4*S, 4), 'f4'); N = np.full((4*S, 4*S, 3), .5, 'f4'); V = {n: view(n, S) for n in CELLS}; mean = {}
    for g in 'fcs': mean[g] = np.concatenate([V[n][0][V[n][1] > .5] for n in CELLS if n[0] == g]).mean(0)
    print({g: m.round(4).tolist() for g, m in mean.items()})
    for i, n in enumerate(CELLS):
        rgb, al = V[n]; y, x = i//4*S, i % 4*S
        if n[0] == 'a': r = np.full(rgb.shape, .25, 'f4')*(.8+.4*np.random.default_rng(i).random((S//8, S//8)).repeat(8, 0).repeat(8, 1)[..., None])
        else: r = rel(rgb, mean[n[0]])
        nm = np.clip(resize(read(f'{src}/{n}_n.exr'), S), 0, 1); nr = nm[..., :3]/np.maximum(nm[..., 3:4], 1e-3); e = 3; al = al.copy(); al[:e] = al[-e:] = 0; al[:, :e] = al[:, -e:] = 0; C[y:y+S, x:x+S, :3] = srgb(fill(r, al)); C[y:y+S, x:x+S, 3] = al; N[y:y+S, x:x+S] = fill(np.clip(nr, 0, 1), al)
    write(f'{out}/feuillage.webp', C, 80); write(f'{out}/feuillage_n.webp', np.concatenate([resize(N, 1024)[..., :2], np.full((1024, 1024, 1), .5, 'f4')], -1), 72); write(f'{out}/feuillage_vue.jpg', flat(C), 88); print([round(os.path.getsize(f'{out}/{f}')/1024) for f in ('feuillage.webp', 'feuillage_n.webp')], 'Ko')
if what == 'haie': # tuile répétable, remplie de bouquets
    S = 1024; T = np.zeros((S, S, 3), 'f4')+.03; A = np.zeros((S, S), 'f4'); r = np.random.default_rng(4); V = [view(f'f{i}', 420) for i in range(6)]; M = np.concatenate([v[0][v[1] > .5] for v in V]).mean(0)
    for lay in range(4):
        for i in range(34):
            rgb, al = V[int(r.integers(6))]; k = int(r.integers(4)); a = np.rot90(al, k) if r.random() < .5 else al[:, ::-1]; c = np.rot90(rgb, k) if a.shape == al.shape and a is not al and False else None
            fl = r.random() < .5; k = int(r.integers(4)); a = np.rot90(al[:, ::-1] if fl else al, k); c = np.rot90(rgb[:, ::-1] if fl else rgb, k); y, x = r.integers(0, S, 2); iy = (np.arange(420)+y) % S; ix = (np.arange(420)+x) % S; m = a[..., None]; g = [.35, .6, .85, 1.08][lay]*r.uniform(.85, 1.15); T[np.ix_(iy, ix)] = T[np.ix_(iy, ix)]*(1-m)+rel(c, M)*g*m; A[np.ix_(iy, ix)] = np.maximum(A[np.ix_(iy, ix)], a)
    print('couverture', A.mean().round(2), 'moyenne', T.mean((0, 1)).round(3)); T = np.clip(T/T.mean()*K*.9, 0, 1); write(f'{out}/haie.webp', srgb(resize(T, 512)), 80); write(f'{out}/haie_vue.jpg', srgb(np.tile(resize(T, 512), (2, 2, 1))), 85); print(os.path.getsize(f'{out}/haie.webp')//1024, 'Ko')
if what == 'herbes':
    W, H = 1024, 256; C = np.zeros((4*H, W, 4), 'f4'); V = [view(f'h{i}', W, H) for i in range(4)]; M = np.concatenate([v[0][v[1] > .5] for v in V[:2]]).mean(0)
    for i, (rgb, al) in enumerate(V):
        fl = np.clip((rgb[..., 0]-rgb[..., 2])/.25-.55, 0, 1)*(rgb[..., 0] > .22) if i == 3 else np.zeros(al.shape); r_ = rel(rgb, M, .4); r_ = r_*(1-fl[..., None])+np.array([.95, .72, .06])*fl[..., None]; al = al.copy(); al[:3] = 0; al[:, :3] = al[:, -3:] = 0; C[i*H:(i+1)*H, :, :3] = srgb(fill(r_, al)); C[i*H:(i+1)*H, :, 3] = al; print(i, 'couverture', (al > .5).mean().round(2))
    write(f'{out}/herbes.webp', C, 80); write(f'{out}/herbes_vue.jpg', flat(C), 88); print('moyenne', M.round(4).tolist(), os.path.getsize(f'{out}/herbes.webp')//1024, 'Ko')
