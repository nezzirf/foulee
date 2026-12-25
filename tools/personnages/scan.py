import sys, glob, os, numpy as np; sys.path.insert(0, os.path.dirname(__file__)); from bvh import BVH
D = sys.argv[1]
for i, f in enumerate(sorted(glob.glob(D+'/*.bvh'))):
    b = BVH(f)
    if i == 0: print(' '.join(f'{n}<{b.names[p] if p>=0 else "-"}' for n,p in zip(b.names,b.parent))); print('dt', b.dt)
    # échelle : jambe (cuisse+tibia) en unités du fichier -> mètres, pour une jambe de 0,83 m
    leg = np.linalg.norm(b.off[b.ix['LeftLeg']]) + np.linalg.norm(b.off[b.ix['LeftFoot']]); k = .83/leg
    h = b.p('Hips')[1:]*k; v = np.linalg.norm(np.diff(h[:,[0,2]],axis=0),axis=1)/b.dt; n = len(h); mid = slice(n//5, -n//5)
    fl, fr = b.p('LeftFoot')[1:]*k, b.p('RightFoot')[1:]*k
    d = h[-1,[0,2]]-h[0,[0,2]]; L = np.linalg.norm(d); d = d/L if L > 0 else d; s = ((fl-fr)[:,[0,2]]@d); s = s - s.mean(); z = np.where((s[:-1]<0)&(s[1:]>=0))[0]; per = np.diff(z)*b.dt
    print(os.path.basename(f)[:-4], f'{(b.n-1)*b.dt:.1f}s jambe {leg:.2f} vit {np.median(v[mid]):.2f} m/s ({np.median(v[mid])*3.6:.1f} km/h) cycles {len(per)} pas/min {120/np.mean(per):.0f}' if len(per) else f'{(b.n-1)*b.dt:.1f}s vit {np.median(v[mid]):.2f} cycles 0')
