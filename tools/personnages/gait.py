"""Foulées : captures réelles -> cycles propres pour le squelette de l'appli (pied posé sans glisser, posture réglée)."""
import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cycle import *
import rig
N = 128
def rx(a): c,s = np.cos(a),np.sin(a); o,z = np.ones_like(a),np.zeros_like(a); return np.moveaxis(np.array([[o,z,z],[z,c,-s],[z,s,c]]),(0,1),(-2,-1))
def ry(a): c,s = np.cos(a),np.sin(a); o,z = np.ones_like(a),np.zeros_like(a); return np.moveaxis(np.array([[c,z,s],[z,o,z],[-s,z,c]]),(0,1),(-2,-1))
def rz(a): c,s = np.cos(a),np.sin(a); o,z = np.ones_like(a),np.zeros_like(a); return np.moveaxis(np.array([[c,-s,z],[s,c,z],[z,z,o]]),(0,1),(-2,-1))
def pitch(R): return np.arctan2(R[...,1,2], np.hypot(R[...,0,2], R[...,2,2]))  # + = pointe vers le haut
def yaw(R): return np.arctan2(R[...,0,2], R[...,2,2])
def mean(R): return ortho(R.mean(0))
def log(R):
    t = np.arccos(np.clip((np.trace(R,axis1=-2,axis2=-1)-1)/2,-1,1)); w = np.stack([R[...,2,1]-R[...,1,2],R[...,0,2]-R[...,2,0],R[...,1,0]-R[...,0,1]],-1); return w*(t/np.maximum(2*np.sin(t),1e-9))[...,None]
def exp(w):
    t = np.linalg.norm(w,axis=-1,keepdims=True); k = w/np.maximum(t,1e-12); K = np.zeros(w.shape[:-1]+(3,3)); K[...,0,1],K[...,0,2],K[...,1,0],K[...,1,2],K[...,2,0],K[...,2,1] = -k[...,2],k[...,1],k[...,2],-k[...,0],-k[...,1],k[...,0]; t = t[...,None]; return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*(K@K)
def shift(X, d):
    """décalage circulaire fractionnaire : X(t+d)"""
    n = len(X); i = (np.arange(n)+d*n); a = np.floor(i).astype(int); f = (i-a).reshape(-1,*[1]*(X.ndim-1)); return X[a%n]*(1-f)+X[(a+1)%n]*f
def smooth(X, H):
    F = np.fft.rfft(X, axis=0); F[H+1:] = 0; return np.fft.irfft(F, len(X), axis=0)
# semelle dans le repère du pied (cheville à l'origine, mètres) pour une jambe de L m : talon -> avant-pied, puis orteils articulés
HA, BALL = .100, .147
def sole(L):
    k = L/.9; f = [(x*w,y,z) for z,w,y in ((-.074,.020,.013),(-.060,.030,.003),(-.035,.034,0),(0,.034,0),(.04,.033,0),(.08,.038,0),(.115,.044,0),(.135,.046,0)) for x in (-1,1)]
    t = [(x*w,y,z) for z,w,y in ((.150,.046,.0),(.168,.044,.002),(.186,.038,.006),(.202,.028,.012),(.214,.014,.020)) for x in (-1,1)]
    a = np.array(f)*k; b = np.array(t)*k; a[:,1] -= HA*k; b[:,1] -= HA*k; return a, b, np.array([0,(-HA+.030)*k,BALL*k]), HA*k
def pts(R, tau, L):
    a,b,j,_ = sole(L); T = R@rx(-tau); return np.concatenate([np.einsum('nij,kj->nki',R,a), np.einsum('nij,kj->nki',T,b-j)+np.einsum('nij,j->ni',R,j)[:,None]],1)
def low(q, s=.0022):
    y = q[...,1]; w = np.exp(-(y-y.min(1,keepdims=True))/s); w /= w.sum(1,keepdims=True); return (w[...,None]*q).sum(1), y.min(1)
def foot(p, r, v, T, L, info=None):
    """pied gauche : -> cheville (m, sur place), rotation du pied, flexion des orteils, début et fin d'appui"""
    A = p['LeftFoot']*L; B = p['LeftToeBase']*L; F = r['LeftFoot']; dt = T/N; V = v*L; d = lambda X: (np.roll(X,-1,0)-np.roll(X,1,0))/(2*dt)
    gt = np.linalg.norm(d(B)+[0,0,V],axis=1); st = (gt < .25*V)&(B[:,1] < B[:,1].min()+.035); lab = []; i = 0
    runs = []; k = 0
    idx = [i for i in range(N) if st[i] and not st[i-1]]
    for i in idx:
        n = 0
        while st[(i+n)%N] and n < N: n += 1
        runs.append((n,i))
    n,i0 = max(runs); fl = (i0+np.arange(int(n*.18), max(int(n*.18)+2,int(n*.55))))%N
    M = mean(F[fl]); y0 = yaw(M); Q = ry(np.array(-y0))@M; F = F@np.linalg.inv(Q)  # semelle à plat au milieu de l'appui
    u = -pitch(F); tau = np.radians(34)*(1-np.exp(-np.maximum(u-np.radians(3),0)/np.radians(30)))
    q = pts(F, tau, L); _,ym = low(q); h = A[:,1]+ym; A = A.copy(); A[:,1] -= np.median(h[fl]); h = A[:,1]+ym
    # instants d'appui : semelle au sol et contact presque immobile
    ww = np.exp(-(q[...,1]-q[...,1].min(1,keepdims=True))/.0022); ww /= ww.sum(1,keepdims=True); mv = d(A)+(ww[...,None]*d(q)).sum(1); g = np.linalg.norm(mv[:,[0,2]]+[0,V],axis=1); gz = np.abs(mv[:,2]+V); on = (h < .012)&(gz < .4*V); of = (h < .026)&(gz < .3*V); a = fl[len(fl)//2]; e = a
    while on[(a-1)%N]: a -= 1
    while of[(e+1)%N] and e-a < N*.7: e += 1
    n = (e-a)%N; ii = (a+np.arange(n+1))%N
    # roulement sans glissement, calé sur l'instant où la capture glisse le moins
    m = max(1,int(np.argmin(g[ii[int(n*.2):int(n*.7)+1]]))+int(n*.2)); C = np.zeros((n+1,3)); pos = np.zeros((n+1,3)); k0 = ii[m]; pos[m] = A[k0]; pos[m,1] = -ym[k0]
    for s,rng in ((1,range(m,n)),(-1,range(m,0,-1))):
        for j in rng:
            x,y = ii[j],ii[j+s]  # les mêmes points de semelle, d'un instant à l'autre
            qx,qy = q[x],q[y]; W = np.exp(-(qx[:,1]-qx[:,1].min())/.0022)+np.exp(-(qy[:,1]-qy[:,1].min())/.0022); W /= W.sum(); dq = (W[:,None]*(qy-qx)).sum(0); pos[j+s] = pos[j]-dq; pos[j+s,2] -= s*V*dt; pos[j+s,1] = -ym[y]
    # raccord dans l'air
    o0 = pos[-1]-A[ii[-1]]; o1 = pos[0]-A[ii[0]]; dA = d(A); v0 = (pos[-1]-pos[-3])/(2*dt)-dA[ii[-1]]; v1 = (pos[2]-pos[0])/(2*dt)-dA[ii[0]]; ns = N-n; S = np.arange(1,ns)/ns; D = ns*dt
    h00,h10,h01,h11 = 2*S**3-3*S**2+1, S**3-2*S**2+S, -2*S**3+3*S**2, S**3-S**2; O = h00[:,None]*o0+h10[:,None]*D*v0*.5+h01[:,None]*o1+h11[:,None]*D*v1*.5
    out = A.copy(); out[ii] = pos; sw = (ii[-1]+np.arange(1,ns))%N; out[sw] += O
    rel = np.clip(1-np.arange(1,ns)/(.09/T*N),0,1); tau[sw] = tau[sw[0]-1]*rel**2+np.radians(4)*np.sin(np.pi*S)
    _,y2 = low(pts(F,tau,L)); clr = out[:,1]+y2; need = np.maximum(0,.004+.018*np.sin(np.pi*S)-clr[sw]); out[sw,1] += np.convolve(np.r_[np.zeros(3),need,np.zeros(3)],np.array([1,2,3,4,3,2,1])/16,'valid')
    if info is not None: info.update(slip=float(np.abs(mv[ii][:,2]+V).mean()/V), yaw=float(np.degrees(y0)), gap=[float(np.linalg.norm(o0)),float(np.linalg.norm(o1))], strike=float(np.degrees(pitch(F)[ii[0]])), off=float(np.degrees(u[ii[-1]])))
    return out, F, tau, ii[0]/N, n/N
def clip(D, names, L=.9, info=None):
    """moyenne de plusieurs captures d'une même foulée, symétrisée, phase 0 = pose du pied gauche"""
    acc = None; W = 0
    for f in names:
        b,t,P,Rt,leg = load(f'{D}/{f}.bvh'); T,e = period(t,P); p,r,v = fit(t,P,Rt,T); mp,mr = mirror(p,r)
        s = {}
        for (pp,rr) in ((p,r),(mp,mr)):
            _,_,_,a,_ = foot(pp,rr,v,T,L); s = ({k: shift(x,a) for k,x in pp.items()}, {k: ortho(shift(x,a)) for k,x in rr.items()})
            if acc is None: acc = [{k: x*0 for k,x in s[0].items()}, {k: x*0 for k,x in s[1].items()}, 0, 0]
            for k in acc[0]: acc[0][k] = acc[0][k]+s[0][k]
            for k in acc[1]: acc[1][k] = acc[1][k]+s[1][k]
            acc[2] += T; acc[3] += v; W += 1
    p = {k: x/W for k,x in acc[0].items()}; r = {k: ortho(x) for k,x in acc[1].items()}; T, v = acc[2]/W, acc[3]/W
    i = {} if info is None else info; A,F,tau,a,duty = foot(p,r,v,T,L,i); sh = lambda X: shift(X,a)
    p = {k: sh(x) for k,x in p.items()}; r = {k: ortho(sh(x)) for k,x in r.items()}
    return dict(T=T, v=v*L, L=L, duty=duty, p=p, r=r, ankle=sh(A), foot=ortho(sh(F)), toe=sh(tau), info=i)
