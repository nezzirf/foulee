"""Matières photographiées (Poly Haven, CC0) : couleur en WebP, et relief (rouge/vert) + hauteur (bleu) dans une seconde image.
args : dossier des téléchargements, sortie, [noms]. Écrit aussi la couleur moyenne (linéaire) de chaque matière."""
import sys, os, json, numpy as np; from img import *
dl, out = sys.argv[1:3]; only = sys.argv[3:]
# nom : dossier, taille couleur, taille relief, qualité, teinte
T = dict(route=('clean_asphalt', 1024, 1024, 80, (1.25, 1.22, 1.18)), gravier=('sandy_gravel', 1024, 1024, 78, (1, 1, 1)), herbe=('forrest_ground_01', 1024, 1024, 78, (1, 1, 1)), feuilles=('forest_leaves_02', 1024, 512, 76, (1, 1, 1)), neige=('snow_02', 1024, 1024, 78, (1, 1, 1)), verglas=('asphalt_snow', 1024, 512, 76, (1, 1, 1)), roche=('aerial_rocks_02', 1024, 512, 76, (1, 1, 1)), falaise=('rock_face_04', 1024, 512, 76, (1, 1, 1)), ecorce=('bark_brown_02', 1024, 512, 74, (1, 1, 1)), platane=('japanese_sycamore', 512, 512, 76, (1, 1, 1)), pin=('pine_bark', 512, 512, 76, (1, 1, 1)), tuiles=('clay_roof_tiles_03', 512, 512, 78, (1, 1, 1)), ardoises=('roof_slates_03', 512, 512, 78, (1, 1, 1)), crepi=('grey_plaster_02', 512, 512, 76, (1, 1, 1)), beton=('concrete_wall_008', 512, 512, 76, (1, 1, 1)))
for n in only or T:
    d, a, b, q, tint = T[n]; p = f'{dl}/{d}/'; fs = os.listdir(p); pick = lambda *k: next((p+f for f in fs if any(x in f for x in k)), None); c = read(pick('diff'))[..., :3]; r = c.shape[0]/c.shape[1]; c = np.clip(resize(c, a, int(a*r)), 0, 1); l = lin(c)*np.array(tint)
    if n in ('route', 'gravier', 'herbe', 'neige'):  # enlève les grandes taches, qui trahissent la répétition de l'image
        w = resize(np.tile(l, (3, 3, 1)), 48, 48); bl = resize(blur(w, 9), a*3, a*3)[a:2*a, a:2*a]; l = l*np.clip((l.mean((0, 1))/np.maximum(bl, 1e-4))**.8, .5, 2)
    c = srgb(np.clip(l, 0, 1)); f = f'{out}/{n}.webp'; write(f, c, q); N = np.clip(resize(read(pick('nor'))[..., :3], b, int(b*r)), 0, 1); h = pick('disp'); h = np.clip(resize(read(h)[..., :1], b, int(b*r)), 0, 1) if h else lin(resize(c, b, int(b*r))).mean(-1, keepdims=True); lo, hi = np.quantile(h, [.01, .99]); h = np.clip((h-lo)/max(hi-lo, 1e-4), 0, 1); g = f'{out}/{n}_r.webp'; write(g, np.concatenate([N[..., :2], h], -1), 74)
    print(n, 'moyenne', l.mean((0, 1)).round(4).tolist(), os.path.getsize(f)//1024, '+', os.path.getsize(g)//1024, 'Ko')
