"""Cycle de foulée périodique tiré d'une capture : ajuste des séries de Fourier (pas de couture), sur place, cap +Z, gauche = +X."""
import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bvh import BVH
RJ = ['Hips','LowerBack','Spine','Spine1','Neck','Neck1','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase']
SW = lambda n: n.replace('Left','#').replace('Right','Left').replace('#','Right')
def ortho(M):
    U,_,V = np.linalg.svd(M); d = np.sign(np.linalg.det(U@V)); U = U.copy(); U[...,:,2] *= d[...,None]; return U@V
def basis(t, T, H, trend):
    w = 2*np.pi*t/T; c = [np.ones_like(t)] + [f(k*w) for k in range(1,H+1) for f in (np.cos,np.sin)]
    if trend: c.append(t - t.mean())
    return np.stack(c, 1)
def load(path, trim=0):
    b = BVH(path); s = slice(1+trim, b.n-trim if trim else None); leg = np.linalg.norm(b.off[b.ix['LeftLeg']])+np.linalg.norm(b.off[b.ix['LeftFoot']])
    P = {n: b.p(n)[s] for n in RJ+['LeftToeBase_end','RightToeBase_end','Head_end']}; Rt = {n: b.r(n)[s] for n in RJ}
    h = P['Hips'][:,[0,2]]; t = np.arange(len(h))*b.dt; d = np.polyfit(t, h, 1)[0]; a = np.arctan2(d[0], d[1]); c, q = np.cos(-a), np.sin(-a); Y = np.array([[c,0,q],[0,1,0],[-q,0,c]])
    P = {k: (v@Y.T)/leg for k,v in P.items()}; Rt = {k: Y@v for k,v in Rt.items()}
    return b, t, P, Rt, leg
def period(t, P, lo=.55, hi=1.35, H=5):
    X = np.concatenate([P[n]-P['Hips'] for n in ['LeftFoot','RightFoot','LeftLeg','RightLeg','LeftHand','RightHand']], 1); best = (9e9, 0)
    hi = min(hi, (t[-1]-t[0])*.97)
    for T in np.arange(lo, hi, .005):
        A = basis(t, T, H, False); r = X - A@np.linalg.lstsq(A, X, rcond=None)[0]; e = np.sqrt((r**2).mean())*(1+.02*T)
        if e < best[0]: best = (e, T)
    def res(T): A = basis(t, T, H, False); return np.sqrt(((X - A@np.linalg.lstsq(A, X, rcond=None)[0])**2).mean())
    T0 = np.linspace(best[1]-.006, best[1]+.006, 13); f = [res(T) for T in T0]
    i = int(np.argmin(f)); return T0[i], f[i]
def fit(t, P, Rt, T, N=128, H=12):
    """-> P périodiques (sur place), R périodiques échantillonnés sur N phases ; vitesse en jambes/s"""
    ph = np.arange(N)/N*T; n = len(t); H = min(H, (n-4)//5); A = basis(t, T, H, True); B = basis(ph, T, H, False)
    c = np.linalg.lstsq(A, P['Hips'], rcond=None)[0]; v = c[-1]; lam = 1e-4
    reg = np.zeros((A.shape[1],)*2); idx = [0]+[k for k in range(1,H+1) for _ in (0,1)]+[0]; reg[np.diag_indices(len(idx))] = np.array(idx)**4*lam*n/2000
    S = lambda X, tr: np.linalg.solve((A[:, :None if tr else -1].T@A[:, :None if tr else -1]) + (reg if tr else reg[:-1,:-1]), A[:, :None if tr else -1].T@X)
    out = {}
    for k,p in P.items(): q = p - np.outer(t, [v[0]*0, 0, v[2]]); co = S(q, True); out[k] = B@co[:-1]
    ro = {}
    for k,r in Rt.items(): ro[k] = ortho((B@S(r.reshape(n,9), False)).reshape(N,3,3))
    return out, ro, v[2]
def mirror(P, Rt):
    """symétrie gauche/droite + demi-cycle"""
    N = len(P['Hips']); M = np.diag([-1.,1,1]); r = lambda X: np.roll(X, N//2, 0)
    return {k: r(P[SW(k)]@M) for k in P}, {k: r(M@Rt[SW(k)]@M) for k in Rt}
if __name__ == '__main__':
    D = sys.argv[1]
    for f in sys.argv[2:]:
        b,t,P,Rt,leg = load(f'{D}/{f}.bvh'); T,e = period(t,P); p,r,v = fit(t,P,Rt,T); L=.83
        knee = lambda s: np.degrees(np.arccos(np.clip(np.einsum('ij,ij->i', *(x/np.linalg.norm(x,axis=1,keepdims=True) for x in (p[s+'Leg']-p[s+'UpLeg'], p[s+'Foot']-p[s+'Leg']))),-1,1)))
        elb = lambda s: np.degrees(np.arccos(np.clip(np.einsum('ij,ij->i', *(x/np.linalg.norm(x,axis=1,keepdims=True) for x in (p[s+'ForeArm']-p[s+'Arm'], p[s+'Hand']-p[s+'ForeArm']))),-1,1)))
        tr = p['Neck']-p['Hips']; lean = np.degrees(np.arctan2(tr[:,2],tr[:,1])); ft = min(p['LeftFoot'][:,1].min(), p['RightFoot'][:,1].min())
        print(f"{f} T={T:.3f}s ({120/T:.0f} ppm) v={v*L*3.6:.1f}km/h err={e*L*1000:.0f}mm n={len(t)*b.dt/T:.2f}cy  bassin dy={np.ptp(p['Hips'][:,1])*L*100:.1f}cm dx={np.ptp(p['Hips'][:,0])*L*100:.1f}cm  buste {lean.mean():.0f}° genou max G{knee('Left').max():.0f} D{knee('Right').max():.0f} coude G{elb('Left').mean():.0f}±{np.ptp(elb('Left'))/2:.0f} D{elb('Right').mean():.0f}±{np.ptp(elb('Right'))/2:.0f} cheville G{(p['LeftFoot'][:,1].min()-ft)*L*100:.1f} D{(p['RightFoot'][:,1].min()-ft)*L*100:.1f} hanche h={p['Hips'][:,1].mean()-ft:.2f}")
