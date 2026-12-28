"""Visage : expressions MakeHuman, maillage affiné, ligne des cheveux, yeux et cils."""
import numpy as np, re; D = np.radians; nz = lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12); ss = lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
def rot(a, t): c,s = np.cos(t),np.sin(t); x,y,z = a; K = np.array([[0,-z,y],[z,0,-x],[-y,x,0]]); return np.eye(3)+s*K+(1-c)*(K@K)
def logm(R): c = np.clip((np.trace(R)-1)/2,-1,1); t = np.arccos(c); w = np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]); return w/2 if t < 1e-6 else w*t/(2*np.sin(t))
def expm(w): t = np.linalg.norm(w); return np.eye(3) if t < 1e-9 else rot(w/t,t)
class Mimiques:
    """unités d'expression : une rotation par os du visage"""
    def __init__(s, root):
        import json; s.n = [x for x in json.load(open(root+'/poseunits/face-poseunits.json'))['framemapping']]; j = []; L = open(root+'/poseunits/face-poseunits.bvh').read().split('MOTION'); cur = None
        for l in L[0].splitlines():
            w = l.split()
            if w and w[0] in ('ROOT','JOINT'): cur = w[1]
            if w and w[0] == 'CHANNELS': j.append((cur,w[2:]))
        fr = np.array([[float(x) for x in l.split()] for l in L[1].strip().splitlines()[2:] if l.strip()]); C = np.array([[1,0,0],[0,0,1],[0,-1,0.]]); s.u = {}
        for i,n in enumerate(s.n):
            k = 0; q = {}
            for b,ch in j:
                R = np.eye(3)
                for c in ch:
                    v = fr[i,k]; k += 1
                    if c.endswith('rotation'): R = R@rot(np.eye(3)['XYZ'.index(c[0])],D(v))
                w = logm(C@R@C.T)
                if np.linalg.norm(w) > 1e-4 and b != 'root': q[b] = w
            s.u[n] = q
    def poser(s, H, mix):
        """-> sommets du corps d'origine avec l'expression"""
        w = {}
        for n,k in mix.items():
            for b,x in s.u[n].items(): w[b] = w.get(b,0)+x*k
        B = H.bones; G,P = {},{}
        def go(n):
            if n in G: return
            h,_,p = B[n]; R = expm(w[n]) if n in w else np.eye(3)
            if p is None: G[n],P[n] = R,h; return
            go(p); G[n] = G[p]@R; P[n] = P[p]+G[p]@(h-B[p][0])
        for n in B: go(n)
        L = list(B); A = H.weights(lambda x,ix={n:i for i,n in enumerate(L)}: ix[x]); R = np.array([G[n] for n in L]); T = np.array([P[n]-G[n]@B[n][0] for n in L]); v = np.einsum('vb,bij,vj->vi',A,R,H.v,optimize=True)+A@T; ok = A.sum(1) > .5; return np.where(ok[:,None],v,H.v)
def affiner(f, uv, n):
    """Catmull-Clark : -> matrice creuse (lignes, colonnes, poids), quadrilatères, uv par coin"""
    E = {}; fc = []
    for i,q in enumerate(f):
        for a,b in zip(q,q[1:]+q[:1]): E.setdefault((min(a,b),max(a,b)),[]).append(i)
    ed = {e:k for k,e in enumerate(E)}; nf = len(f); I,Jx,K = [],[],[]
    def add(r,c,w): I.append(r); Jx.append(c); K.append(w)
    FP = n+len(E)  # sommets, arêtes, faces
    for i,q in enumerate(f):
        for a in q: add(FP+i,a,1/len(q))
    val = [[] for _ in range(n)]; bord = [[] for _ in range(n)]; vf = [[] for _ in range(n)]
    for (a,b),l in E.items(): (val[a].append(b),val[b].append(a)); (bord[a].append(b),bord[b].append(a)) if len(l) == 1 else 0
    for i,q in enumerate(f):
        for a in q: vf[a].append(i)
    for (a,b),l in E.items():
        r = n+ed[(a,b)]
        if len(l) != 2: add(r,a,.5); add(r,b,.5); continue
        add(r,a,.25); add(r,b,.25)
        for i in l:
            for c in f[i]: add(r,c,.25/len(f[i]))
    for v in range(n):
        k = len(val[v])
        if not k: add(v,v,1.); continue
        if bord[v]:
            if len(bord[v]) == 2: add(v,v,.75); [add(v,b,.125) for b in bord[v]]
            else: add(v,v,1.)
            continue
        add(v,v,(k-2)/k); m = len(vf[v])
        for b in val[v]: add(v,b,1/k/k)
        for i in vf[v]:
            for c in f[i]: add(v,c,1/k/m/len(f[i]))
    I,Jx,K = np.array(I),np.array(Jx),np.array(K); tot = np.zeros(FP+nf); np.add.at(tot,I,K); K = K/tot[I]
    F2,U2 = [],[]
    for i,(q,t) in enumerate(zip(f,uv)):
        m = len(q); t = [np.asarray(x,float) for x in t]; cu = sum(t)/m
        for k in range(m):
            a,b,z = q[k],q[(k+1)%m],q[k-1]; F2.append([a,n+ed[(min(a,b),max(a,b))],FP+i,n+ed[(min(a,z),max(a,z))]]); U2.append([tuple(t[k]),tuple((t[k]+t[(k+1)%m])/2),tuple(cu),tuple((t[k]+t[k-1])/2)])
    def S(x): x = np.asarray(x,float); y = np.zeros((FP+nf,)+x.shape[1:]); np.add.at(y,I,x[Jx]*(K[:,None] if x.ndim > 1 else K)); return y
    return S,F2,U2
# ---------- ligne des cheveux : hauteur (degrés, vue du centre de la tête) selon l'azimut (0 = devant) ----------
LIGNE = {'m': [(0,34),(14,35),(30,35),(44,27),(56,22),(66,15),(74,2),(80,-9),(86,-10),(92,1),(100,8.5),(112,6),(122,-6),(134,-20),(150,-30),(180,-33)],
         'f': [(0,35),(16,34.5),(32,31),(46,25),(58,18),(68,10),(76,0),(82,-6),(88,-6),(94,3),(102,9),(112,6),(122,-5),(134,-18),(150,-28),(180,-31)]}
def ligne(kind, az):
    a = np.abs((np.degrees(az)+180)%360-180); x,y = np.array(LIGNE[kind],float).T; return D(np.interp(a,x,y))
def polaire(p, C): d = p-C; r = np.linalg.norm(d,axis=-1); return np.arctan2(d[...,0],d[...,2]),np.arcsin(np.clip(d[...,1]/r,-1,1)),r
def dedans(kind, p, C):
    """distance (m) à la ligne des cheveux, positive du côté des cheveux"""
    a,e,r = polaire(p,C); h = .02; g = (ligne(kind,a+h)-ligne(kind,a-h))/(2*h)/np.maximum(np.cos(e),.2); return (e-ligne(kind,a))*r/np.sqrt(1+g*g)
# ---------- découpe de la peau : le visage a sa propre image, bien plus fine ----------
CADRE = (.700,.335,.300)  # u0, v0, côté
def au_visage(uv): uv = np.asarray(uv); return (uv-np.array(CADRE[:2]))/CADRE[2]
def oeil(C, r, rz):
    """calotte avant de l'œil (un peu aplati, comme le modèle d'origine), cornée à peine bombée -> positions, quadrilatères, normales"""
    th = D(np.r_[0,4,8,12,16,19.5,22,24.5,28,33,39,46,54,63,73,84]); m = 40; A = np.array([r,r,rz/1.028]); P,N = [C+[0,0,rz]],[np.array([0,0,1.])]; b = lambda t: 1+.028*(1-ss(D(8),D(25),t)); F = []
    for t in th[1:]:
        for a in np.arange(m)/m*2*np.pi: d = np.array([np.sin(t)*np.cos(a),np.sin(t)*np.sin(a),np.cos(t)]); P.append(C+d*A*b(t)); N.append(nz(d/A))
    for i in range(m): F.append([0,1+i,1+(i+1)%m])
    for k in range(len(th)-2):
        for i in range(m): a,b_ = 1+k*m+i,1+k*m+(i+1)%m; F.append([a,a+m,b_+m,b_])
    return np.array(P),F,np.array(N)
def brins(o, v):
    """mèches (4 anneaux de 3 points) -> (n,4,3) centres, de la racine à la pointe"""
    n = len(v); p = np.arange(n); f = o.f
    for _ in range(40):
        m = p[f].min(1); q = p.copy(); [np.minimum.at(q,f[:,k],m) for k in range(4)]
        if (q==p).all(): break
        p = q
    out = []
    for u in np.unique(p):
        i = np.nonzero(p==u)[0]
        if len(i) < 9: continue
        c = v[i[:len(i)//3*3]].reshape(-1,3,3).mean(1); out.append(c if len(c) == 4 else np.stack([c[0],(c[0]*1+c[1]*2)/3 if len(c)==3 else c[0],(c[1]*2+c[-1])/3 if len(c)==3 else c[-1],c[-1]]))
    return np.array(out)
