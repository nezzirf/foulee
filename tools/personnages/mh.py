"""Corps MakeHuman (CC0) : maillage de base + formes, squelette, poids, objets ajustés (.mhclo). Unités : mètres, Y haut, face à +Z, gauche = +X."""
import numpy as np, json, os, glob
class Obj:
    def __init__(s, path):
        V, T, F, FT, G = [], [], [], [], []; g = ''
        for l in open(path, encoding='utf8', errors='ignore'):
            if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
            elif l.startswith('vt '): T.append([float(x) for x in l.split()[1:3]])
            elif l.startswith('g ') or l.startswith('o '): g = l[2:].strip()
            elif l.startswith('f '):
                w = [x.split('/') for x in l.split()[1:]]; a = [int(x[0])-1 for x in w]; b = [int(x[1])-1 if len(x) > 1 and x[1] else 0 for x in w]
                if len(a) == 3: a.append(a[2]); b.append(b[2])
                F.append(a[:4]); FT.append(b[:4]); G.append(g)
        s.v = np.array(V); s.t = np.array(T) if T else np.zeros((1,2)); s.f = np.array(F); s.ft = np.array(FT); s.g = np.array(G)
class Human:
    def __init__(s, root):
        s.root = root; s.o = Obj(root+'/3dobjs/base.obj'); s.v = s.o.v.copy(); s.sk = json.load(open(root+'/rigs/default.mhskel')); s.w = json.load(open(root+'/rigs/default_weights.mhw'))['weights']
    def target(s, name, k):
        if abs(k) < 1e-6: return
        p = f'{s.root}/targets/{name}.target'; a = np.array([[float(x) for x in l.split()] for l in open(p) if l.strip() and not l.startswith('#')]);
        if len(a): s.v[a[:,0].astype(int)] += a[:,1:4]*k
    def macro(s, sex, muscle, weight, height, prop=.7, cup=.4, firm=.8, race=(1/3,1/3,1/3)):
        for r,k in zip(('african','asian','caucasian'), race): s.target(f'macrodetails/{r}-{sex}-young', k)
        tri = lambda x: {'min': max(0,1-2*x), 'max': max(0,2*x-1), 'average': 1-max(0,1-2*x)-max(0,2*x-1)}
        for m,a in tri(muscle).items():
            for w,b in tri(weight).items():
                if a*b < 1e-6: continue
                mw = f'{m}muscle-{w}weight'; s.target(f'macrodetails/universal-{sex}-young-{mw}', a*b)
                for h,c in tri(height).items():
                    if h != 'average': s.target(f'macrodetails/height/{sex}-young-{mw}-{h}height', a*b*c)
                s.target(f'macrodetails/proportions/{sex}-young-{mw}-idealproportions', a*b*prop)
                if sex == 'female':
                    for cu,c in tri(cup).items():
                        for fi,d in tri(firm).items():
                            if cu == 'average' and fi == 'average': continue
                            s.target(f'breast/{sex}-young-{mw}-{cu}cup-{fi}firmness', a*b*c*d)
    def both(s, name, k):
        for e in 'lr': s.target(name.replace('*', e+'-'), k)
    def finish(s, height=None, traits=()):
        """pieds au sol, en mètres"""
        body = np.unique(s.o.f[s.o.g == 'body']); s.body = body; y0 = s.v[body,1].min(); h0 = np.ptp(s.v[body,1])*.1
        for n,k in traits: s.both(n,k) if '*' in n else s.target(n,k)  # traits du visage : ne changent pas la taille du corps
        s.v = s.v*.1; s.v[:,1] -= y0*.1; h = h0
        s.k = height/h if height else 1; s.v *= s.k; s.h = h*s.k
        J = {k: s.v[ix].mean(0) for k,ix in s.sk['joints'].items()}; s.bones = {b: (J[d['head']], J[d['tail']], d['parent']) for b,d in s.sk['bones'].items()}
        return s
    def weights(s, group):
        """poids regroupés : group(nom d'os) -> indice ; matrice (nv, nb)"""
        ix = {b: group(b) for b in s.sk['bones']}; W = np.zeros((len(s.v), max(ix.values())+1))
        for b,l in s.w.items():
            a = np.array(l)
            if len(a): np.add.at(W, (a[:,0].astype(int), ix[b]), a[:,1])
        return W/np.maximum(W.sum(1, keepdims=True), 1e-9)
class Fit:
    """objet ajusté au corps (cheveux, yeux, sourcils…)"""
    def __init__(s, mhclo):
        d = os.path.dirname(mhclo); rows, sc, s.obj, on, s.del_ = [], {}, None, False, []
        for l in open(mhclo, encoding='utf8', errors='ignore'):
            w = l.split()
            if not w or w[0] == '#': continue
            if w[0] == 'obj_file': s.obj = d+'/'+l.split(None,1)[1].strip()
            elif w[0] in ('x_scale','y_scale','z_scale'): sc[w[0][0]] = (int(w[1]), int(w[2]), float(w[3]))
            elif w[0] == 'verts': on = True
            elif w[0] in ('delete_verts','weights','name','uuid','z_depth','max_pole','tag'): on = False
            elif on and (w[0].isdigit()): rows.append([int(x) for x in w[:3]]+[float(x) for x in w[3:9]] if len(w) >= 9 else [int(w[0])]*3+[1,0,0,0,0,0])
        s.r = np.array(rows, float); s.sc = sc; s.o = Obj(s.obj)
    def verts(s, H):
        ix = s.r[:,:3].astype(int); w = s.r[:,3:6]; p = np.einsum('nk,nkj->nj', w, H.v[ix]); off = s.r[:,6:9].copy()
        for a,c in enumerate('xyz'):
            if c in s.sc: i,j,q = s.sc[c]; off[:,a] *= abs(H.v[i,a]-H.v[j,a])/q
            else: off[:,a] *= .1*H.k
        return p+off
    def near(s): return s.r[:,:3].astype(int), s.r[:,3:6]
