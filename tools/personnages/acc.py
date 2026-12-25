"""Accessoires : casquette, visière, bandeau, bonnet, chignon, montre. Tout est posé sur la vraie forme de la tête."""
import numpy as np; from mathutils.bvhtree import BVHTree; from rig import *
D = np.radians; ss = lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1)); nz = lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
class Head:
    """rayon du crâne selon l'azimut (0 = devant, + = gauche) et la hauteur"""
    def __init__(s, H, B, nt=72, np_=41):
        v = B.rest(); o = H.o; f = o.f[o.g=='body']; w = B.W[:,IX['head']]+B.W[:,IX['neck']]; f = f[w[f].min(1)>.9]; s.t = BVHTree.FromPolygons([tuple(p) for p in v],[tuple(dict.fromkeys(q)) for q in f.tolist()])
        eye = (H.bones['eye.L'][0]+H.bones['eye.R'][0])/2+[0,SOLE,0]; q = v[H.body]; q = q[w[H.body]>.9]; b = q[abs(q[:,1]-eye[1]-.05)<.008]; s.C = np.array([0,eye[1]+.012,(b[:,2].min()+b[:,2].max())/2]); s.nt,s.np = nt,np_; s.p0 = -40.; s.dp = 130/(np_-1); r = np.zeros((np_,nt))
        for i in range(np_):
            for j in range(nt):
                d = s.dir(j/nt*2*np.pi, D(s.p0+i*s.dp)); h = s.t.ray_cast(tuple(s.C+d*.5),tuple(-d)); r[i,j] = .5-h[3] if h[0] else .09
        for _ in range(3): r = (np.roll(r,1,1)+2*r+np.roll(r,-1,1))/4; e = np.pad(r,((1,1),(0,0)),'edge'); r = (e[:-2]+2*r+e[2:])/4
        s.r = r
    def dir(s, a, p): return np.stack([np.sin(a)*np.cos(p),np.sin(p)*np.ones_like(a),np.cos(a)*np.cos(p)],-1)
    def rad(s, a, p):
        i = np.clip((np.degrees(p)-s.p0)/s.dp,0,s.np-1.001); j = (a/(2*np.pi)*s.nt)%s.nt; i0,j0 = i.astype(int),j.astype(int); u,w = i-i0,j-j0; g = lambda a,b: s.r[a,b%s.nt]; return (g(i0,j0)*(1-u)+g(i0+1,j0)*u)*(1-w)+(g(i0,j0+1)*(1-u)+g(i0+1,j0+1)*u)*w
    def at(s, a, p, off): return s.C+s.dir(a,p)*(s.rad(a,p)+off)[...,None]
RIM = {'casquette':(17,9,-9),'visiere':(17,9,-6),'bandeau':(15,8,-8),'bonnet':(15,7,-16)}  # hauteur du bord devant, côté, derrière (degrés)
def rim(k, a): f,s,b = RIM[k]; a1 = (f-b)/2; m = (f+b)/2; a2 = (m-s)/2; a0 = (m+s)/2; return D(a0+a1*np.cos(a)+a2*np.cos(2*a))
class Grid:
    def __init__(s): s.v,s.f,s.uv,s.z = [],[],[],[]
    def add(s, P, zone, close=True, flip=False):
        r,c = P.shape[:2]; o = len(s.v); s.v += P.reshape(-1,3).tolist()
        for i in range(r-1):
            for j in range(c if close else c-1):
                q = [(i,j),(i,(j+1)),(i+1,(j+1)),(i+1,j)]; q = q[::-1] if flip else q; s.f.append([o+a*c+b%c for a,b in q]); s.uv.append([(b/c,a/(r-1)) for a,b in q]); s.z.append(zone)
        return o
    def out(s): return np.array(s.v),s.f,s.uv,s.z
def band(G, h, k, wd, off, zone, n=72, low=0.):
    a = np.arange(n)/n*2*np.pi; e = rim(k,a)+D(low); w = wd/.1; rows = [(0,off*.3),(-.02,off*.85),(.12,off),(.5,off*1.08),(.88,off),(1.02,off*.85),(1,off*.3)]; G.add(np.stack([h.at(a,e+w*t,o) for t,o in rows]), zone)
def brim(G, h, k, zone, under, n=33, m=9, L=.074, off=.0045):
    a = np.linspace(D(-60),D(60),n); e = rim(k,a)+D(1.5); p0 = h.at(a,e,off); t = np.linspace(0,1,m); q = 1-(a/D(60))**2; P = np.zeros((m,n,3)); ln = L*np.clip(q,0,1)**.62; c = 2.9
    for i,u in enumerate(t):
        d = u*ln; P[i,:,0] = p0[:,0]*(1+.05*u*q); P[i,:,2] = p0[:,2]+d*np.cos(D(13)); P[i,:,1] = p0[:,1]-d*np.sin(D(13))-c*p0[:,0]**2*u*.9-.10*d*u
    B = P.copy(); B[...,1] -= .0024; E = np.stack([P[-1],P[-1]+[0,-.0006,.0012],B[-1]+[0,.0006,.0012],B[-1]]); G.add(P,zone,False,True); G.add(E,zone,False,True); G.add(B,under,False,False)
def hat(H, B, k):
    """-> positions, faces, uv, zones (18 tissu, 19 dessous de visière, 20 bande)"""
    h = Head(H,B) if not hasattr(H,'hd') else H.hd; H.hd = h; G = Grid(); n = 72; a = np.arange(n)/n*2*np.pi
    if k == 'casquette':
        e = rim(k,a); rows = []; T = np.linspace(0,1,13)**1.0
        rows.append(h.at(a,e,.0012+0*a)); rows.append(h.at(a,e-D(.6),.0036+0*a))
        for t in T: p = e+(np.pi/2-e)*t; f = np.clip(np.cos(a),0,1); o = .0045+.011*np.sin(np.pi*min(1,t*1.12+.0))**.9*(1-t**3)+.007*f*np.sin(np.pi*np.clip(t*1.35,0,1))+.004*t; rows.append(h.at(a,p,o))
        G.add(np.stack(rows),18); top = h.C+[0,h.r[-1].mean()+.0045+.004,0]; u = np.linspace(0,1,5); G.add(np.stack([top+np.stack([np.sin(a[::6])*.008*np.sin(x*np.pi/2+.0),np.full(12,.0035*np.cos(x*np.pi/2)),np.cos(a[::6])*.008*np.sin(x*np.pi/2)],1) for x in u[::-1]]),18); brim(G,h,k,18,19)
    if k == 'visiere': band(G,h,k,.036,.0048,20); brim(G,h,k,18,19)
    if k == 'bandeau': band(G,h,k,.058,.0040,20)
    if k == 'bonnet':
        e = rim(k,a)+D(6); rows = []
        for t in np.linspace(0,1,14): p = e+(np.pi/2-e)*t; o = .0042+.012*np.sin(np.pi*t)**.8*(1-.4*t)+.010*t**2; rows.append(h.at(a,p,o))
        G.add(np.stack(rows),18); band(G,h,k,.058,.0088,20)
    return G.out()
def bun(knot, uvbox=(.03,.05,.10,.43)):
    """chignon : mèche enroulée"""
    ax = nz(np.array([0,.28,-1.])); X = np.array([1.,0,0]); Y = np.cross(ax,X); t = np.linspace(0,1,64); a = 2*np.pi*2.35*t; r = .0255*(1-t)**.75+.0015; dp = -.004+.030*ss(0,1,t); c = np.array(knot)+ax*.004; path = c+ax*dp[:,None]+X*(np.cos(a)*r)[:,None]+Y*(np.sin(a)*r)[:,None]; tr = .0155*(1-.35*t)*ss(-.05,.06,t); T = nz(np.gradient(path,axis=0)); m = 10; P = np.zeros((64,m,3)); ref = ax
    for i in range(64):
        n = nz(np.cross(T[i],ref)); b = np.cross(n,T[i])
        for j in range(m): q = j/m*2*np.pi+t[i]*5; w = 1+.06*np.sin(3*q+t[i]*30); P[i,j] = path[i]+(n*np.cos(q)+b*np.sin(q))*tr[i]*w
    v = P.reshape(-1,3); f,uv = [],[]; u0,v0,u1,v1 = uvbox; tri = lambda x: abs((x*2)%2-1)
    for i in range(63):
        for j in range(m):
            q = [(i,j),(i,j+1),(i+1,j+1),(i+1,j)]; f.append([x*m+y%m for x,y in q]); uv.append([(u0+(u1-u0)*tri(y/m), v0+(v1-v0)*tri(x/63*2.2)) for x,y in q])
    return v,f,uv,[4]*len(f)
def watch(H, B):
    """montre au poignet gauche (21 bracelet, 22 verre)"""
    J = B.J; w = J[IX['handL']]; ax = nz(w-J[IX['fore2L']]); c = w-ax*.022; v = B.rest(); o = H.o; f = o.f[o.g=='body']; t = BVHTree.FromPolygons([tuple(p) for p in v],[tuple(dict.fromkeys(q)) for q in f.tolist()]); import pose; up = nz(-pose.P-(-pose.P@ax)*ax); sd = np.cross(ax,up); n = 28; a = np.arange(n)/n*2*np.pi; G = Grid(); rows = []
    def rr(cc,q): d = up*np.cos(q)+sd*np.sin(q); h = t.ray_cast(tuple(cc),tuple(d)); return d,(h[3] if h[0] else .028)
    for z,of in ((-.0105,.0004),(-.0100,.0026),(.0,.0030),(.0100,.0026),(.0105,.0004)): cc = c+ax*z; rows.append(np.array([cc+rr(cc,q)[0]*(rr(cc,q)[1]+of) for q in a]))
    G.add(np.stack(rows),21); h = rr(c,0)[1]; o0 = c+up*(h+.001); m = 24; b = np.arange(m)/m*2*np.pi; ring = lambda r,y: o0+up*y+(ax*np.cos(b)[:,None]+sd*np.sin(b)[:,None])*r
    G.add(np.stack([ring(.0195,-.003),ring(.0205,.003),ring(.0205,.0075),ring(.0185,.0095)]),21,True,True); G.add(np.stack([ring(.0185,.0095),ring(.0165,.0098),ring(.0001,.0100)]),22,True,True); return G.out()
