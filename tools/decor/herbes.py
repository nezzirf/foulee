"""Range les bandes d'herbe sur une planche 1024x1024 : quatre bandes de 1 m x 25 cm (la première, plus rase, est étirée).
args : dossier des vues, sortie. La couleur est rapportée à sa moyenne : l'appli lui donne la teinte du lieu."""
import sys, os, json, numpy as np; from img import *
src, out = sys.argv[1:3]; W = 1024; H = 256; C = np.zeros((4*H, W, 4), 'f4'); st = {}
def fill(rgb, a):
    w = np.where(a > .35, a, a*.02)[..., None].astype('f4'); L = [(rgb*w, w)]
    while min(L[-1][0].shape[:2]) > 1: c, k = L[-1]; h, v = c.shape[0]//2, c.shape[1]//2; g = lambda q: q.reshape(h, 2, v, 2, -1).mean((1, 3)); L.append((g(c), g(k)))
    o = L[-1][0]/np.maximum(L[-1][1], 1e-9)
    for c, k in L[-2::-1]: u = o.repeat(2, 0).repeat(2, 1); q = np.clip(k*4, 0, 1); o = np.where(k > 1e-6, c/np.maximum(k, 1e-6), u)*q+u*(1-q)
    return o
for i in range(4):
    a = np.clip(resize(read(f'{src}/h{i}_c.exr'), W, H), 0, None); al = np.clip(a[..., 3], 0, 1); rgb = a[..., :3]/np.maximum(al[..., None], 1e-3); m = al > .5; mean = np.median(rgb[m], 0); mean = mean/mean.max()*rgb[m].mean(0).max(); st[i] = (m.mean().round(2), rgb[m].mean(0).round(4).tolist())
    if i == 0: M = rgb[m].mean(0)
    rel = np.clip(rgb/M*.22, 0, 1); rel = fill(rel, al); C[i*H:(i+1)*H, :, :3] = srgb(rel); C[i*H:(i+1)*H, :, 3] = al; C[i*H:i*H+3, :, 3] = 0; C[i*H:(i+1)*H, :3, 3] = 0; C[i*H:(i+1)*H, -3:, 3] = 0
write(f'{out}/herbes.webp', C, 84); prev = C[..., :3]*C[..., 3:]+np.array([.62, .68, .74])*(1-C[..., 3:]); write(f'{out}/herbes_vue.jpg', prev, 88); print('herbes', os.path.getsize(f'{out}/herbes.webp')//1024, 'Ko', st, 'moyenne', M.round(4).tolist())
