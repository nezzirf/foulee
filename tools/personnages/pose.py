"""Pose de liaison (bras souples de coureur, poing détendu) et passage des captures aux rotations locales de l'appli."""
import numpy as np, os, sys
from rig import *; from gait import ortho, exp, log, rx, ry, rz, mean, pitch, shift, smooth, sole, pts, HA, BALL
X,Y,Z = np.eye(3); nz = lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12); M3 = np.diag([-1.,1,1])
def frame(a, b): a = nz(np.asarray(a,float)); b = np.asarray(b,float); b = nz(b-(a@b)*a); return np.stack([a,b,np.cross(a,b)],1)
def fmap(a0,b0,a1,b1): return frame(a1,b1)@frame(a0,b0).T
def swing(q, a):
    """q = swing·twist autour de l'axe a (repos)"""
    a1 = np.einsum('...ij,j->...i', q, a); c = np.cross(np.broadcast_to(a,a1.shape), a1); s = np.linalg.norm(c,axis=-1); k = np.arctan2(s,(a1*a).sum(-1)); S = exp(c/np.maximum(s,1e-9)[...,None]*k[...,None]); return S, np.swapaxes(S,-1,-2)@q
def part(R, k): return exp(log(R)*k)
D = np.radians; CLAV = -12
# directions de liaison, côté gauche
U = nz(np.array([np.sin(D(24)),-np.cos(D(24)),-.12])); _w = nz(Z-(Z@U)*U); _w = exp(U*D(16))@_w; F = np.cos(D(58))*U+np.sin(D(58))*_w; HG = nz(np.cross(U,F)); P = nz(np.array([-.93,-.36,.0])-(np.array([-.93,-.36,0])@F)*F)
HD = nz(F*np.cos(D(6))-P*np.sin(D(6)))  # main dans l'axe, à peine en extension
CARM = fmap(U,HG,X,np.array([0,-.87,.5])); CFORE = fmap(F,P,X,-Y); CHAND = fmap(HD,P,X,-Y)
def repose(H):
    b = H.bones; hd = {k: v[0] for k,v in b.items()}; tl = {k: v[1] for k,v in b.items()}; W = {}
    for e,m in (('.L',np.eye(3)),('.R',M3)):
        g = lambda n: hd[n+e]@m; d = lambda n0,n1: nz(g(n1)-g(n0)); u0 = d('upperarm01','lowerarm01'); f0 = d('lowerarm01','wrist'); h0 = nz(np.cross(u0,f0)); fd = nz((tl['finger3-1'+e]@m)-g('finger3-1')*0-g('wrist')); fd = d('wrist','finger3-1'); ac = nz(g('finger2-1')-g('finger5-1')); p0 = nz(np.cross(fd,ac)); mm = lambda R: m@R@m
        QA = fmap(u0,h0,U,HG); QF = fmap(f0,p0,F,P); QH = fmap(fd,p0,HD,P); cl = rz(np.array(D(CLAV)))
        Sa,Ta = swing(cl.T@QA,u0); Sf,Tf = swing(QA.T@QF,f0); W.update({'clavicle'+e: mm(cl), 'shoulder01'+e: mm(cl), 'upperarm01'+e: mm(cl@Sa@part(Ta,.4)), 'upperarm02'+e: mm(QA), 'lowerarm01'+e: mm(QA@Sf@part(Tf,.35)), 'lowerarm02'+e: mm(QF), 'wrist'+e: mm(QH)})
        H.twist = [float(np.degrees(np.linalg.norm(log(x)))) for x in (Ta,Tf)]
        for i,(c1,c2,c3) in {2:(42,62,34),3:(50,66,38),4:(54,68,40),5:(56,68,42)}.items():
            ax = nz(np.cross(HD,P)); fan = exp(P*D({2:-3,3:0,4:3,5:7}[i])); R0 = fan@QH
            for j,c in ((1,c1),(2,c1+c2),(3,c1+c2+c3)): W[f'finger{i}-{j}{e}'] = mm(exp(ax*D(c))@R0)
        ta = nz(np.cross(HD,P)); T0 = exp(HD*D(-34))@exp(ta*D(16))@QH; W['finger1-1'+e] = mm(T0); td = nz(T0@d('finger1-1','finger1-3')); tx = nz(np.cross(td, nz(P*.5-np.cross(HD,P)*0+HD*.2+nz(np.cross(P,HD))*(-.6)))); W['finger1-2'+e] = mm(exp(tx*D(18))@T0); W['finger1-3'+e] = mm(exp(tx*D(44))@T0)
        W['upperleg01'+e] = W['upperleg02'+e] = W['lowerleg01'+e] = W['lowerleg02'+e] = mm(rz(np.array(D(-3.2)))); W['foot'+e] = np.eye(3)
    G, Pn = {}, {}
    def go(n):
        if n in G: return
        p = b[n][2]
        if p is None: G[n], Pn[n] = W.get(n,np.eye(3)), hd[n]; return
        go(p); G[n] = W.get(n, G[p]); Pn[n] = Pn[p]+G[p]@(hd[n]-hd[p])
    for n in b: go(n)
    A = H.weights(lambda x,ix={n:i for i,n in enumerate(b)}: ix[x]); L = list(b); R = np.array([G[n] for n in L]); T = np.array([Pn[n]-G[n]@hd[n] for n in L]); H.v0 = H.v.copy(); s = A.sum(1) > .5
    v = np.einsum('vb,bij,vj->vi',A,R,H.v,optimize=True)+A@T; H.v = np.where(s[:,None],v,H.v); H.free = ~s; H.bones = {n: (Pn[n], Pn[n]+G[n]@(tl[n]-hd[n]), b[n][2]) for n in b}
    H.lbs = (A,R,T)
    y = H.v[H.body,1].min(); H.v[:,1] -= y; H.bones = {n:(p-[0,y,0],q-[0,y,0],r) for n,(p,q,r) in H.bones.items()}; H.dy = -y
    return H
def fitted(H, F):
    """objet .mhclo ajusté au corps d'origine puis mis dans la pose de liaison"""
    keep = H.v; H.v = H.v0; p = F.verts(H); H.v = keep; ix,w = F.near(); w = np.clip(w,0,None); w = w/np.maximum(w.sum(1,keepdims=True),1e-9); A,R,T = H.lbs; B = np.einsum('nk,nkb->nb',w,A[ix]); B /= np.maximum(B.sum(1,keepdims=True),1e-9)
    return np.einsum('vb,bij,vj->vi',B,R,p,optimize=True)+B@T+[0,H.dy,0]
def fk(J, L):
    """rotations locales (…,nb,3,3), position des hanches -> matrices de peau"""
    n = len(NAMES); G = np.zeros_like(L); P = np.zeros(L.shape[:-1])
    return G,P
