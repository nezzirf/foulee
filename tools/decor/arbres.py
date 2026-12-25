"""Construit les modèles d'arbres de l'appli : charpente ramifiée + cartes de feuillage, ombre et relief calculés d'après la densité du feuillage.
args : dossier des téléchargements (vrais arbres, pour la répartition des feuilles), sortie arbres.gz
Repère : hauteur 1, rayon de houppier 1 ; sy = hauteur / rayon."""
import sys, os, json, gzip, struct, numpy as np
dl, out = sys.argv[1:3]; TAU = np.pi*2; NC = 4  # planche 4 x 4
def nrm(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def leaves(d, key, n=60000):
    """centres des feuilles d'un modèle glTF, lus directement (Y vers le haut)"""
    g = json.load(open(f'{dl}/{d}/{d}.gltf')); b = np.memmap(f'{dl}/{d}/{d}.bin', 'u1', 'r'); mats = [m['name'] for m in g['materials']]; out_ = []
    for nd in g['nodes']:
        if 'mesh' not in nd: continue
        for p in g['meshes'][nd['mesh']]['primitives']:
            if key not in mats[p['material']]: continue
            a = g['accessors'][p['attributes']['POSITION']]; v = g['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); q = np.frombuffer(b[o:o+a['count']*12].tobytes(), 'f4').reshape(-1, 3); s = nd.get('scale', [1, 1, 1]); out_.append(q*np.array(s)+np.array(nd.get('translation', [0, 0, 0])))
    q = np.concatenate(out_); r = np.random.default_rng(3); return q[r.integers(0, len(q), n)]
def kmeans(P, K, seed, it=14):
    it = 7 if K > 200 else it
    r = np.random.default_rng(seed); C = P[r.integers(0, len(P), K)].copy()
    for _ in range(it):
        d = ((P[:, None]-C[None])**2).sum(-1) if len(P)*K < 6e6 else np.stack([((P-c)**2).sum(-1) for c in C], 1); a = d.argmin(1); n = np.bincount(a, minlength=K); S = np.zeros((K, 3)); np.add.at(S, a, P); m = n > 0; C[m] = S[m]/n[m, None]; C[~m] = P[r.integers(0, len(P), (~m).sum())]
    return C, np.bincount(a, minlength=K)
class Geo:
    def __init__(s): s.p, s.n, s.u, s.t, s.i = [], [], [], [], []; s.c = 0
    def add(s, p, n, u, t, i): s.p.append(np.asarray(p, float)); s.n.append(np.asarray(n, float)); s.u.append(np.asarray(u, float)); s.t.append(np.asarray(t, float)); s.i.append(np.asarray(i)+s.c); s.c += len(p)
def tube(G, pts, rad, seg, sy, ao, v0=0.):
    """branche : suite de points (repère normalisé) ; les rayons sont en unités de houppier"""
    P = np.asarray(pts, float).copy(); P[:, 1] *= sy; rad = np.asarray(rad, float); d = nrm(np.gradient(P, axis=0)); ref = np.array([1., 0, 0]) if abs(d[0][1]) > .8 else np.array([0, 1., 0]); U = nrm(np.cross(d, ref)); V = np.cross(d, U); a = np.arange(seg+1)/seg*TAU; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = U[:, None]*np.cos(a)[None, :, None]+V[:, None]*np.sin(a)[None, :, None]; p = P[:, None]+n*rad[:, None, None]; p[..., 1] /= sy
    m = max(1, round(rad.max()*TAU*2.2/.35)); uv = np.stack(np.broadcast_arrays(a[None]/TAU*m, (L[:, None]+v0)*1.1), -1); k = len(P); id_ = np.arange(k*(seg+1)).reshape(k, seg+1); q = np.stack([id_[:-1, :-1], id_[1:, :-1], id_[1:, 1:], id_[:-1, :-1], id_[1:, 1:], id_[:-1, 1:]], -1).reshape(-1); sway = np.hypot(p[..., 0], p[..., 2])*.5; t = np.stack([np.zeros_like(sway), sway, np.broadcast_to(np.asarray(ao).reshape(-1, 1), sway.shape), np.full_like(sway, .5)], -1); G.add(p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), t.reshape(-1, 4), q)
def cell_uv(c, flip, pad=.006):
    """coins (bas gauche, bas droite, haut droite, haut gauche), origine en haut à gauche de la planche"""
    x, y = c % NC, c//NC; a, b = (x+pad)/NC, (x+1-pad)/NC; t, m = (y+pad)/NC, (y+1-pad)/NC
    if flip: a, b = b, a
    return np.array([[a, m], [b, m], [b, t], [a, t]])
class Density:
    """feuillage vu comme un nuage de boules floues : donne l'ombre propre et le relief général"""
    def __init__(s, C, R, sy): s.C = C*[1, sy, 1]; s.R = R; s.sy = sy; r = np.random.default_rng(1); d = nrm(r.normal(size=(40, 3))); d[:, 1] = abs(d[:, 1])*1.1+.05; s.D = nrm(d)
    def rho(s, P): d = ((P[:, None]-s.C[None])**2).sum(-1); return np.exp(-d/(2*(s.R*.62)**2)).sum(1)
    def ao(s, P, k=.55):
        P = P*[1, s.sy, 1]; o = np.zeros(len(P))
        for d in s.D: o += np.exp(-k*sum(s.rho(P+d*s.R*q)*s.R for q in (.9, 1.8, 2.9, 4.2))*1.0)
        return o/len(s.D)
    def normal(s, P): P = P*[1, s.sy, 1]; d = P[:, None]-s.C[None]; w = np.exp(-(d**2).sum(-1)/(2*(s.R*.95)**2)); return nrm((d*w[..., None]).sum(1)+1e-6)
def skeleton(C, trunk, bf=.55):
    """relie chaque bouquet au tronc par le chemin le plus naturel (arbre couvrant à coût de détour)"""
    T = np.asarray(trunk, float); nodes = [tuple(x) for x in T]; par = [-1]+list(range(len(T)-1)); L = [0.]
    for a, b in zip(T[:-1], T[1:]): L.append(L[-1]+np.linalg.norm(b-a))
    P = np.array(nodes); L = np.array(L); left = list(range(len(C))); idx = {}
    best = {}
    order = sorted(left, key=lambda i: np.linalg.norm(C[i]-T, axis=1).min())
    for i in order:
        c = C[i]; d = np.linalg.norm(P-c, axis=1); dv = c-P; up = dv[:, 1]/np.maximum(d, 1e-6); cost = d+bf*L+.35*d*np.clip(-up, 0, 1); cost[0] += 9; j = int(cost.argmin()); idx[i] = len(P); P = np.vstack([P, c]); par.append(j); L = np.r_[L, L[j]+d[j]]
    n = np.ones(len(P)); n[:len(T)] = 0
    for k in range(len(P)-1, 0, -1): n[par[k]] += n[k]
    return P, np.array(par), n
def broad(C, W, sy, trunk, r0, hi, seed, cells, base, size, extra=.35, thin=0):
    """feuillu : C centres des bouquets, W leur poids"""
    G = Geo(); r = np.random.default_rng(seed); D = Density(C, size*.8, sy); P, par, n = skeleton(C*[1, sy, 1], np.array(trunk)*[1, sy, 1]); P = P/[1, sy, 1]; T = len(trunk); N = n[1] if T > 1 else n[0]; rad = r0*(np.maximum(n, 1)/max(N, 1))**(1/2.25); aoN = D.ao(P)
    # tronc évasé au pied
    tr = np.array(trunk, float); rr = np.array([rad[k] for k in range(T)]); rr[0] = r0*1.0; ext = np.vstack([tr[0]-[0, .03, 0], tr[0]+[0, .012, 0], tr[1:]]); er = np.r_[r0*1.55, r0*1.12, rr[1:]]; tube(G, ext, np.maximum(er, .008), 10 if hi else 6, sy, np.r_[.75, .85, np.clip(aoN[1:T]*1.2, .3, 1)])
    kids = {}; [kids.setdefault(par[k], []).append(k) for k in range(1, len(P))]
    done = set(range(T)); lim = (7 if hi > 1 else 2.5 if hi else 5.5)*(.4 if thin else 1)
    def run(k): # suit la plus grosse branche jusqu'au bout
        path = [par[k], k]
        while kids.get(path[-1]): path.append(max(kids[path[-1]], key=lambda q: n[q]))
        return path
    todo = [k for q in range(T) for k in kids.get(q, []) if k >= T]
    while todo:
        k = todo.pop(); path = run(k)
        for q in path[1:]: todo += [c for c in kids.get(q, []) if c not in path]
        path = [q for i, q in enumerate(path) if i < 2 or n[q] >= (3.5 if hi > 1 else 1.5 if hi else 3)]
        if n[k] < lim: continue
        pts = P[path].copy(); R_ = rad[path].copy(); R_[0] = min(R_[0]*.8, R_[1]*1.25); m = len(pts)
        if hi: # courbe douce
            q = []; rq = []
            for i in range(m-1):
                a, b = pts[max(i-1, 0)], pts[min(i+2, m-1)]
                for t in (0, .5): q.append(((2*pts[i])+(pts[i+1]-a)*t+(2*a-5*pts[i]+4*pts[i+1]-b)*t*t+(3*pts[i]-a-3*pts[i+1]+b)*t**3)/2); rq.append(R_[i]*(1-t)+R_[i+1]*t)
            q.append(pts[-1]); rq.append(R_[-1]*.6); pts, R_ = np.array(q), np.array(rq)
        tube(G, pts, np.maximum(R_, .006), 5 if hi and n[k] > 6 else 4 if hi else 3, sy, np.clip(D.ao(pts)*1.15, .22, 1), v0=r.random()*3)
    # cartes : tournées vers l'extérieur, bases vers la branche
    K = len(C); pn = D.normal(C); cen = np.average(C, axis=0, weights=W); order = r.permutation(K); lst = [(i, 0) for i in range(K)]+[(i, 1) for i in order[:int(K*extra)]]
    for i, e in lst:
        c = C[i]*[1, sy, 1]; pr = P[par[T+list(order_of).index(i)]]*[1, sy, 1] if False else None; o = nrm(pn[i]+.35*nrm(c-cen*[1, sy, 1])+r.normal(size=3)*(.32 if not e else .1)+[0, .12, 0]);
        if e: a = r.uniform(.9, 1.5)*r.choice([-1, 1]); o = np.array([o[0]*np.cos(a)-o[2]*np.sin(a), o[1]*.6, o[0]*np.sin(a)+o[2]*np.cos(a)]); o = nrm(o)
        up = np.array([0, 1., 0])+.55*nrm(c-cen*[1, sy, 1])+r.normal(size=3)*.22; up = nrm(up-o*(up@o)); rt = np.cross(up, o); s = size*r.uniform(.86, 1.18)*(W[i]/W.mean())**.16*(.92 if e else 1); q0 = c+o*size*.10*r.uniform(-1, 1); cl = cells[int(r.integers(len(cells)))]; uv = cell_uv(cl, r.random() < .5); hue = r.random(); shade = r.uniform(.9, 1.1)
        if hi == 1: # carte pliée en deux : trois colonnes
            fx = np.array([-1, 0, 1, 1, 0, -1.]); fy = np.array([-1, -1, -1, 1, 1, 1.]); u = uv[[0, 0, 1, 2, 3, 3]].copy(); u[1] = (uv[0]+uv[1])/2; u[4] = (uv[2]+uv[3])/2; pp = q0+rt*(fx*s)[:, None]+up*(fy*s)[:, None]-o*(abs(fx)*s*r.uniform(.12, .34))[:, None]; ix = [0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4]
        else: fx = np.array([-1, 1, 1, -1.]); fy = np.array([-1, -1, 1, 1.]); u = uv; pp = q0+rt*(fx*s)[:, None]+up*(fy*s)[:, None]; ix = [0, 1, 2, 0, 2, 3]
        pp = pp/[1, sy, 1]; pp[:, 1] = np.maximum(pp[:, 1], base*.55); nn = nrm(D.normal(pp)*.8+o*.35+[0, .18, 0]); ao = np.clip(D.ao(pp)*shade, 0, 1); G.add(pp, nn, u, np.stack([np.ones(len(pp)), np.clip(.25+np.hypot(pp[:, 0], pp[:, 2])*.6+pp[:, 1]*.3, 0, 1.2), ao, np.full(len(pp), hue)], -1), ix)
    return G
def fir(hi, seed, sy=4.4, cells=(8, 9, 10), top=11, L=None, droop=.55, flat=0., taper=.86, tr=.062, y0=.07):
    """sapin : étages de palmes, plus longues et plus tombantes vers le bas"""
    G = Geo(); r = np.random.default_rng(seed); L = L or (20 if hi else 12); lv = [];
    for i in range(L): u = i/(L-1); y = y0+(.945-y0)*u**.93; lv.append((y, (1-u)**taper*(.90+.18*r.random())+.035, max(4, round((7.5 if hi else 6)*(1-.45*u)))))
    aof = lambda q: np.clip(.30+.72*np.clip(np.hypot(q[:, 0], q[:, 2])/(((1-np.clip((q[:, 1]-y0)/(.98-y0), 0, 1))**taper)+.10), 0, 1.05)**1.25, .16, 1); tube(G, [[0, -.02, 0], [0, .02, 0], [0, .5, 0], [0, .95, 0]], [tr*1.35, tr, tr*.42, .004], 8 if hi else 5, sy, [.7, .6, .45, .5])
    for li, (y, ln, N) in enumerate(lv):
        ph = li*2.399+r.random()*.5
        for j in range(N):
            a = ph+j/N*TAU+r.uniform(-.16, .16); l = ln*r.uniform(.82, 1.1); u = (y-y0)/(.945-y0); rise = (.30*u-.10)*(1-flat); dr = droop*(1-u*.75)*(1-flat)+.05; d = np.array([np.cos(a), 0, np.sin(a)]); sd = np.array([-d[2], 0, d[0]]); w = l*r.uniform(.47, .56); ts = np.array([0, .5, 1.]) if hi else np.array([0, 1.]); cl = cells[int(r.integers(len(cells)))]; uv = cell_uv(cl, r.random() < .5); hue = r.random()
            if hi > 1: # premier plan : la branche porte ses propres rameaux, à leur vraie taille
                tilt = r.uniform(-.25, .25); at = lambda t: np.array([d[0]*l*t, y*sy+l*(rise*t-dr*t*t*.62), d[2]*l*t]); S_ = sd*np.cos(tilt)+np.array([0, np.sin(tilt), 0]); m = 5 if l > .75 else 4 if l > .5 else 3 if l > .28 else 2 if l > .14 else 1
                if l > .4: tube(G, [at(0)/[1, sy, 1], at(.45)/[1, sy, 1], at(.9)/[1, sy, 1]], [.016*l+.004, .010*l+.003, .003], 3, sy, [.35, .6, .9])
                lst_ = [(.40 if m > 1 else 0, 0, (.62 if m > 1 else 1.02))]+[(.10+.72*(k+.5*(sg > 0)+r.uniform(0, .3))/m, sg, (.60-.30*(k+.5)/m)*r.uniform(.85, 1.15)) for k in range(m if m > 1 else 0) for sg in (-1, 1)]
                for t0, sg, ln_ in lst_:
                    b = at(t0); dd = nrm(at(min(1, t0+.05))-at(t0-.05 if t0 > .05 else 0)+1e-6); an = r.uniform(.72, 1.02)*sg; ax = nrm(dd*np.cos(an)+S_*np.sin(an)-np.array([0, .10+.16*droop*abs(sg), 0])); nl = nrm(np.cross(S_ if sg == 0 else dd*np.sin(-an)+S_*np.cos(an), ax)); wd = nrm(np.cross(ax, nl)); wd = nrm(wd*np.cos(ro_ := r.uniform(-.5, .5))+nl*np.sin(ro_)); ll = l*ln_; ww = ll*r.uniform(.46, .56); c2 = cells[int(r.integers(len(cells)))]; uq = cell_uv(c2, r.random() < .5); p = np.array([b-wd*ww, b+wd*ww, b+ax*ll+wd*ww, b+ax*ll-wd*ww])/[1, sy, 1]; p[:, 1] = np.maximum(p[:, 1], .004)
                    out_ = nrm(np.stack([p[:, 0], np.zeros(4), p[:, 2]], -1)+d*.15); G.add(p, nrm(out_*.75+[0, .62, 0]), uq, np.stack([np.ones(4), np.clip(np.hypot(p[:, 0], p[:, 2])*.7+.1, 0, 1), aof(p)*r.uniform(.88, 1.1), np.full(4, np.clip(hue+r.uniform(-.2, .2), 0, 1))], -1), [0, 1, 2, 0, 2, 3])
                continue
            for q in ((0, 1) if hi and l > .3 else (0,)): # une seconde palme en travers donne du volume
                roll = r.uniform(-.28, .28) if q == 0 else r.choice([-1, 1])*r.uniform(.85, 1.2); k = 1 if q == 0 else .82; pts = []; u2 = []
                for t in ts:
                    c = d*(l*t*k); h = y*sy+l*k*(rise*t-dr*t*t*.62)
                    for s_ in (-1, 1): pts.append([c[0]+sd[0]*s_*w*k*np.cos(roll), h+s_*w*k*np.sin(roll)-.10*w*(1-abs(np.sin(roll))), c[2]+sd[2]*s_*w*k*np.cos(roll)]); u2.append(uv[0]*(1-t)+uv[3]*t if s_ < 0 else uv[1]*(1-t)+uv[2]*t)
                p = np.array(pts)/[1, sy, 1]; ix = [];
                for m in range(len(ts)-1): b = m*2; ix += [b, b+1, b+3, b, b+3, b+2]
                out_ = nrm(np.stack([p[:, 0], np.zeros(len(p)), p[:, 2]], -1)+d*.15); nn = nrm(out_*.75+[0, .62, 0]); G.add(p, nn, u2, np.stack([np.ones(len(p)), np.clip(np.hypot(p[:, 0], p[:, 2])*.7+.1, 0, 1), aof(p)*r.uniform(.9, 1.08), np.full(len(p), hue)], -1), ix)
    if top is not None:
        for a in (0.2, 1.25, 2.3): c, s_ = np.cos(a), np.sin(a); y1 = .985 if sy > 3 else 1.; b0 = .80 if sy > 3 else .86; h = y1+.02-b0; w = h*sy*.135; p = np.array([[-c*w, b0, -s_*w], [c*w, b0, s_*w], [c*w, b0+h, s_*w], [-c*w, b0+h, -s_*w]]); G.add(p, nrm(np.array([[-s_, .5, c]]*4)*.4+nrm(np.stack([p[:, 0], np.full(4, .12), p[:, 2]], -1))), cell_uv(top, False), np.stack([np.ones(4), np.full(4, .5), [.55, .55, 1, 1], np.full(4, .5)], -1), [0, 1, 2, 0, 2, 3])
    return G
def bush(hi, seed, cells):
    G = Geo(); r = np.random.default_rng(seed); sy = 1.0; K = 96 if hi > 1 else 34 if hi else 15; e = (np.arange(K)+.5)/K; q = np.sqrt(1-e*e*.9); a = np.arange(K)*2.399; C = np.stack([np.cos(a)*q*.56, .20+e*.46, np.sin(a)*q*.56], 1)+r.normal(size=(K, 3))*.05; D = Density(C, .34, sy); size = .25 if hi > 1 else .40 if hi else .52; C[:, [0, 2]] *= 1.18 if hi > 1 else 1
    for i in range(K):
        c = C[i]; o = nrm(nrm(c-[0, .1, 0])+r.normal(size=3)*.35); up = nrm(np.array([0, 1., 0])+r.normal(size=3)*.25); up = nrm(up-o*(up@o)); rt = np.cross(up, o); s = size*r.uniform(.85, 1.2); uv = cell_uv(cells[int(r.integers(len(cells)))], r.random() < .5); p = c+rt*(np.array([-1, 1, 1, -1.])*s)[:, None]+up*(np.array([-1, -1, 1, 1.])*s)[:, None]; p[:, 1] = np.maximum(p[:, 1], -.03); G.add(p, nrm(D.normal(p)*.9+[0, .3, 0]), uv, np.stack([np.ones(4), np.clip(p[:, 1], 0, 1)*.5, np.clip(D.ao(p, .5)*r.uniform(.9, 1.1), 0, 1), np.full(4, r.random())], -1), [0, 1, 2, 0, 2, 3])
    return G
def cloud(seed, n, lobes):
    """nuage de feuilles d'un houppier inventé : lobes irréguliers (centre, rayon horizontal, rayon vertical)"""
    r = np.random.default_rng(seed); L = np.array(lobes, float); w = L[:, 3]**2*L[:, 4]**.5; k = r.choice(len(L), n, p=w/w.sum()); d = nrm(r.normal(size=(n, 3)))*(r.random(n)**.28)[:, None]; return L[k, :3]+d*L[k][:, [3, 4, 3]]
def norm_(P, lo=.01):
    y0, y1 = 0, np.quantile(P[:, 1], .9985); c = np.median(P[:, [0, 2]], 0); h = np.hypot(P[:, 0]-c[0], P[:, 2]-c[1]); R = np.quantile(h, .965); return np.stack([(P[:, 0]-c[0])/R, P[:, 1]/y1, (P[:, 2]-c[1])/R], 1), y1/R
F = (0, 1, 2, 3, 4, 5); MOD = []
def lob(seed, y0, y1, n, rx, prof):
    r = np.random.default_rng(seed); L = []
    for i in range(n): u = (i+.5)/n; a = i*2.399+r.random()*.8; y = y0+(y1-y0)*u; R = prof(u); L.append((np.cos(a)*R*.62*r.uniform(.8, 1.15), y, np.sin(a)*R*.62*r.uniform(.8, 1.15), R*.46*r.uniform(.85, 1.2), rx*r.uniform(.85, 1.2)))
    return L
small, sS = norm_(leaves('tree_small_02', 'leaves')); jac, sJ = norm_(leaves('jacaranda_tree', 'leaves')); print('proportions', round(sS, 2), round(sJ, 2), 'bas du feuillage', np.quantile(small[:, 1], .02).round(2), np.quantile(jac[:, 1], .02).round(2))
def squash(P, a, lo): Q = P.copy(); y = Q[:, 1]; y0 = np.quantile(y, .01); Q[:, 1] = lo+(np.clip(y, y0, 1.02)-y0)/(1-y0)*(1-lo); Q[:, [0, 2]] *= a; return Q
SHAPES = [ # nuage de feuilles, proportion, tronc (points), rayon du tronc, bas du houppier
    ('feuillu A', squash(small, 1, .26), 2.5, [[0, 0, 0], [.02, .16, .01], [-.01, .32, .02], [.03, .50, -.02], [.0, .68, .01]], .075, .26),
    ('feuillu B', squash(jac, 1, .27), 2.1, [[0, 0, 0], [-.02, .14, .02], [.03, .28, -.01], [.0, .42, .03], [-.03, .58, 0]], .085, .27),
    ('feuillu C', cloud(5, 40000, lob(8, .30, .90, 15, .115, lambda u: 1.02*np.sin(np.pi*(.17+.72*u))**.8)), 2.9, [[0, 0, 0], [.01, .15, -.01], [-.02, .34, .01], [.01, .54, .02], [0, .76, 0]], .07, .22),
    ('feuillu D', np.concatenate([squash(jac[:, [2, 1, 0]]*[-1, 1, 1], .97, .30), cloud(9, 16000, lob(3, .34, .80, 9, .10, lambda u: .95*np.sin(np.pi*(.22+.6*u))**.7))]), 2.35, [[0, 0, 0], [.02, .17, 0], [.0, .33, -.03], [-.02, .50, .0], [.02, .66, .02]], .08, .28)]
for hi in (2, 1, 0):
    for j, (nm, P, sy, trunk, r0, base) in enumerate(SHAPES):
        K = [46, 120, 430][hi]; q = P[np.random.default_rng(j).integers(0, len(P), 14000)]*[1, sy, 1]; C, W = kmeans(q, K, j+1); C = C/[1, sy, 1]; size = [.55, .37, .215][hi]*[1, 1.04, .98, 1][j]; C[:, [0, 2]] *= [.90, .90, .95][hi]; G = broad(C, W.astype(float)+1, sy, trunk, r0, hi, 20+j, F, base, size, [.18, .35, .30][hi]); MOD.append((nm, hi, 'ecorce', G, sy))
    MOD.append(('sapin A', hi, 'pin', fir(hi, 3), 4.4)); MOD.append(('sapin B', hi, 'pin', fir(hi, 8, droop=.75, taper=.72, L=18 if hi else 11), 4.4))
    MOD.append(('cedre', hi, 'ecorce', fir(hi, 5, sy=2.3, droop=.16, flat=.55, taper=.42, tr=.085, y0=.16, L=11 if hi else 8), 2.3))
    MOD.append(('buisson', hi, 'ecorce', bush(hi, 4, (6, 7, 0, 2, 3)), 1.))
    for j in (2, 3): # arbres nus de l'hiver : la charpente et les brindilles
        nm, P, sy, trunk, r0, base = SHAPES[j]; K = [32, 70, 170][hi]; q = P[np.random.default_rng(j).integers(0, len(P), 14000)]*[1, sy, 1]; C, W = kmeans(q, K, j+30); C = C/[1, sy, 1]; C[:, [0, 2]] *= .84; MOD.append(('nu '+'AB'[j-2], hi, 'ecorce', broad(C, W.astype(float)+1, sy, trunk, r0*.92, hi, 40+j, (12, 13, 13), base, [.58, .42, .29][hi], [.3, .5, .4][hi], thin=1), sy))
head = []; blob = b''
def put(a):
    global blob
    while len(blob) % 4: blob += b'\0'
    o = len(blob); blob += a.tobytes(); return o
for nm, hi, bark, G, sy in MOD:
    p, n, u, t, i = (np.concatenate(x) for x in (G.p, G.n, G.u, G.t, G.i)); n = nrm(n*[1, sy, 1]); S = 1.8; assert abs(p).max() < S, (nm, abs(p).max()); uv = np.clip(u, 0, 15.99)
    head.append(dict(nom=nm, hi=int(hi), ecorce=bark, n=len(p), t=len(i)//3, p=put(np.round(p/S*32767).astype('<i2')), no=put(np.round(n*127).astype('i1')), u=put(np.round(uv*4095).astype('<u2')), a=put(np.round(np.clip(t*[1, 1/1.3, 1, 1], 0, 1)*255).astype('u1')), i=put(i.astype('<u2')))); print(nm, ['leger', 'moyen', 'premier plan'][hi], len(p), 'points', len(i)//3, 'triangles', 'ombre', t[t[:, 0] > .5][:, 2].min().round(2), t[t[:, 0] > .5][:, 2].mean().round(2))
h = json.dumps(dict(S=1.8, m=head), separators=(',', ':')).encode(); h += b' '*(-len(h) % 4); open(out, 'wb').write(gzip.compress(struct.pack('<I', len(h))+h+blob, 9, mtime=0)); print(os.path.getsize(out)//1024, 'Ko')
