"""Aperçu d'un coureur habillé avec les vêtements simulés."""
import numpy as np, view, clips, pose, people; from rig import *; from mathutils.kdtree import KDTree
def border(f, n):
    """distance (en arêtes) au bord ouvert"""
    from collections import Counter; c = Counter(tuple(sorted((q[i],q[(i+1)%len(q)]))) for q in f for i in range(len(q))); d = np.full(n,99); cur = {a for e,k in c.items() if k==1 for a in e}; d[list(cur)] = 0; adj = [set() for _ in range(n)]
    for q in f:
        for a in q: adj[a].update(q)
    for r in range(1,12):
        cur = {b for a in cur for b in adj[a] if d[b]==99}
        if cur: d[list(cur)] = r
    return d
class Dressed:
    def __init__(s, V, H, kind, packs, sim, items):
        s.V,s.H,s.kind,s.packs = V,H,kind,packs; s.B = clips.Body(H); s.g = {}; body = s.B.rest(); hid = np.zeros(len(body),bool)
        for it in items:
            z = np.load(f'{sim}/{kind}_{it}.npz',allow_pickle=True); f = [list(map(int,q)) for q in z['f']]; s.g[it] = (z['v'],f,z['W'],z['D']); bd = border(f,len(z['v'])); k = KDTree(len(bd)); [k.insert(p,i) for i,p in enumerate(z['v'])]; k.balance()
            arm = s.B.W[:,[IX[n+e] for e in 'LR' for n in ('fore1','fore2','hand')]].sum(1) > .3
            for i in H.body:
                if arm[i]: continue
                p,j,d = k.find(body[i]); hid[i] |= d < .07 and bd[j] >= 3
        o = H.o; s.bf = (o.g=='body')&~hid[o.f].all(1)
    def pose(s, K, i, off=(0,0,0), rot=0, colors=None, D=1):
        """i : image 0..31"""
        R,P = s.B.solve(K['L'],K['G'],i*4); c,q = np.cos(rot),np.sin(rot); Y = np.array([[c,0,q],[0,1,0],[-q,0,c]]); v = s.B.skin(s.B.rest(),s.B.W,R,P)@Y.T; skin = s.packs+'/makehuman_system_assets/x/skins/'+{'m':'young_caucasian_male/young_lightskinned_male_diffuse.png','f':'young_caucasian_female/young_lightskinned_female_diffuse.png'}[s.kind]
        s.V.mesh(v, s.H.o.f[s.bf], s.V.loops(s.H.o,s.bf), s.V.mat('peau'+s.kind,img=skin,rough=.5), 1, off=off)
        for n,(it,(gv,f,W,Dm)) in enumerate(s.g.items()): s.V.mesh(s.B.skin(gv+Dm[D,i],W,R,P)@Y.T, f, None, s.V.mat('g'+it,(colors or [(.55,.1,.05),(.03,.035,.05),(.2,.2,.5)])[n],rough=.85), 1, off=off)
