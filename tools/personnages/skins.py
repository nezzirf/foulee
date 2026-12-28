"""Peaux pour l'appli : tête et membres seulement (le torse est uni), ligne des cheveux dans l'alpha, relief adouci. À lancer après peau_visage.py.
args : données paquets sortie dossier-de-peau_visage"""
import sys, os, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import people; from img import *; from mh import Human
root, packs, out, vis_ = sys.argv[1:5]; S = packs+'/makehuman_system_assets/x/skins/'; os.makedirs(out,exist_ok=True); n = 1024
info = {}; H = people.man(root); o = H.o; W = H.weights(lambda b: 0 if b.startswith(('spine','root','pelvis','breast')) else 1)[:,0]
v = H.v; b = o.g=='body'; vis = b & (W[o.f].max(1) < .55); y = v[:,1]; hipy = H.bones['upperleg01.L'][0][1]; vis &= ~((y[o.f].min(1) > hipy-.13)&(y[o.f].max(1) < H.bones['neck01'][0][1]-.12)&(abs(v[:,0])[o.f].max(1) < H.bones['upperarm01.L'][0][0]+.03))
t = o.t[o.ft[vis]]; m = raster(np.concatenate([t[:,[0,1,2]],t[:,[0,2,3]]]), n).astype('f4')[...,None]; m = np.clip(blur(np.clip(blur(m,9)*4,0,1),5),0,1); M = np.clip(resize(m,2048),0,1)
hd = b & (y[o.f].min(1) > H.bones['neck03'][0][1]-.02); th = o.t[o.ft[hd]]; mh = np.clip(resize(raster(np.concatenate([th[:,[0,1,2]],th[:,[0,2,3]]]),n).astype('f4')[...,None],2048),0,1)
for k,sx in (('m','male'),('f','female')):
    dk = read(f'{S}young_african_{sx}/young_darkskinned_{sx}_diffuse.png')[...,:3]; L = dk.mean(-1,keepdims=True); face = np.median(L[(mh>.5)&(L>.16)]); sc = np.clip((face*.62-blur(L,4))/(face*.35),0,1)*mh; sc[:, :int(2048*.62)] = 0
    # sourcils, yeux et bouche exclus : ne garder que la calotte (grande zone sombre)
    big = blur(sc,60)/np.maximum(blur(mh,60),.08); sc *= np.clip((big-.40)*6,0,1); sc = np.maximum(sc, np.clip((blur(sc,25)/np.maximum(blur(mh,25),.08)-.75)*6,0,1)); sc = np.clip(blur(sc,3)*1.05,0,1); ca = np.load(f'{vis_}/calotte_{k}.npy').astype(float)[...,None]
    for i,p in ((1,f'{S}young_caucasian_{sx}/young_lightskinned_{sx}_diffuse.png'),(2,f'{S}young_african_{sx}/young_darkskinned_{sx}_diffuse.png')):
        a = read(p)[...,:3]; w = (M*(1-sc)).astype(float); avg = (lin(a)*w).sum((0,1))/w.sum(); flat = srgb(avg)
        if i==2:  # sous les cheveux : la peau, sans les cheveux peints
            q = srgb(avg*.72); a = a*(1-sc)+q*sc
        a = a*M+flat*(1-M); info[f'{k}{i}'] = avg.round(5).tolist(); write(f'{out}/peau_{k}{i}.webp', np.concatenate([a,1-.5*ca],-1), 80); print(k,i,'moyenne',(flat*255).round().astype(int).tolist(),os.path.getsize(f'{out}/peau_{k}{i}.webp')//1024,'Ko','calotte',float(sc.mean().round(4)))
N = read(packs+'/skins02/x/skins/mindfront_aksel_skin/Aksel_Skin_NRM.png')[...,:3]; R = read(packs+'/skins02/x/skins/mindfront_aksel_skin/Aksel_Skin_SPEC.png')[...,:1]; N = N*M+np.array([.5,.5,1])*(1-M); N = resize(N,1024); R = resize(R*M+.5*(1-M),1024); write(f'{out}/peau_n.webp',np.concatenate([N[...,:2],np.clip(R,0,1)],-1),86); print('relief',os.path.getsize(f'{out}/peau_n.webp')//1024,'Ko')
json.dump(info,open(out+'/peaux.json','w'))
