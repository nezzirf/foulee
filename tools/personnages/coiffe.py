"""Cheveux en mèches : chaque mèche part du cuir chevelu, suit le sens de la coiffure et se soulève. Image : meches.webp (8 colonnes, racine en haut)."""
import numpy as np; from visage import *; X_,Y_,Z_ = np.eye(3)
DENSE = [2,3,4,5]; FINES = [6,7]  # colonnes 0 et 1 : cheveux pleins, pour les chignons et les fonds
class Tete:
    def __init__(s, hd, kind): s.h = hd; s.C = hd.C; s.k = kind
    def dir(s, a, e): return np.stack([np.sin(a)*np.cos(e),np.sin(e)*np.ones_like(a),np.cos(a)*np.cos(e)],-1)
    def ang(s, n): return np.arctan2(n[...,0],n[...,2]),np.arcsin(np.clip(n[...,1],-1,1))
    def pos(s, n, off): a,e = s.ang(n); return s.C+n*(s.h.rad(a,np.clip(e,D(-39),D(89)))+off)[...,None]
    def semis(s, pas, rng, bas=0.):
        """points répartis sur le cuir chevelu (directions), à « pas » mètres les uns des autres"""
        n = int(4*np.pi*.1**2/pas**2*1.2); i = np.arange(n)+.5; e = np.arcsin(1-2*i/n); a = (i*2.399963)%(2*np.pi); d = s.dir(a,e)+rng.normal(0,pas*2.2,(n,3)); d = nz(d); a,e = s.ang(d); k = (e-ligne(s.k,a)-D(bas)) > 0; return d[k]
class Meches:
    def __init__(s): s.V,s.F,s.U,s.N,s.O,s.R,s.cle = [],[],[],[],[],[],[]
    def carte(s, P, B, w, col, rad, ombre, cle, plis=0.):
        """P (n,3) chemin, B (n,3) sens de la largeur, w (n,) demi-largeur, rad (n,3) vers l'extérieur"""
        n = len(P); o = sum(len(x) for x in s.V); c = 3 if plis else 2; q = np.linspace(-1,1,c); T = np.gradient(P,axis=0); Nn = nz(np.cross(T,B)); Nn = np.where((Nn*rad).sum(1,keepdims=True) < 0,-Nn,Nn); V = np.stack([P+B*(w*k)[:,None]-Nn*(plis*w*k*k)[:,None] for k in q],1); t = np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; t /= t[-1]
        s.V.append(V.reshape(-1,3)); s.N.append(nz(np.stack([rad*.62+Nn*.38+B*k*.38 for k in q],1)).reshape(-1,3)); s.O.append(np.repeat(ombre,c)); u0 = col/8+.004; u1 = (col+1)/8-.004; uv = [[(u0+(u1-u0)*(k+1)/2,1-.996*x-.002) for k in q] for x in t]; f = []
        for i in range(n-1):
            for k in range(c-1): a = o+i*c+k; f.append(([a,a+c,a+c+1,a+1],[uv[i][k],uv[i+1][k],uv[i+1][k+1],uv[i][k+1]]))
        s.F.append(f); s.cle.append(cle)
    def fini(s, ordre=True):
        q = np.argsort(s.cle,kind='stable') if ordre else range(len(s.F)); F = [x for i in q for x in s.F[i]]; return np.vstack(s.V),[a for a,_ in F],[b for _,b in F],np.vstack(s.N),np.concatenate(s.O)
def tangente(T, n): T = T-(T*n).sum(-1,keepdims=True)*n; return nz(T)
def court(hd, kind, seed=1):
    """coupe courte : côtés dégradés, dessus plus long, balayé vers le côté avec un peu de volume devant"""
    t_ = Tete(hd,kind); rng = np.random.default_rng(seed); M = Meches(); K = t_.dir(D(168),D(64)); long_ = 1.12 if kind == 'f' else 1.
    for couche,pas,h0,cote in ((0,.0088,.0006,0),(1,.0098,.0022,0),(2,.0118,.0040,0),(0,.0062,.0004,1),(1,.0070,.0013,1)):  # cote : mèches fines et courtes des côtés et de la nuque
        for n0 in t_.semis(pas,rng,.6+couche*1.3 if not cote else .1+couche*2.2):
            a,e = t_.ang(n0); az = abs(np.degrees(a)); bord = float(np.degrees(e-ligne(kind,a))); haut = float(ss(36-10*np.cos(a),64,np.degrees(e))); av = float(ss(75,20,az))*haut; L = (.0135+.0285*haut+.010*av)*long_*rng.uniform(.78,1.15); 
            if (haut < .22) != bool(cote): continue
            if cote: L *= .62+.38*float(ss(0,9,bord))
            T = tangente(n0-K,n0); front = float(ss(20,1.5,bord))*float(ss(70,35,az)); T = nz(T*(1-.72*front)+tangente(np.array([.95,.35,-.18]),n0)*(.50*haut+.9*front)*float(ss(.95,.45,n0[0]))+tangente(-Y_,n0)*(1-haut)*.8+np.clip(rng.normal(0,.20+.12*haut,3),-.45,.45)); T = tangente(T,n0); dk = float(ss(.03,.42,np.arccos(np.clip(n0@K,-1,1)))); lift = (.0014+(.0085*haut+.0095*av)*(.35+.65*dk))*rng.uniform(.6,1.2)*(1+.22*couche); lift = min(lift,.0055+.0135*dk); m = 5 if L > .024 else 3 if cote else 4; n,P,R = n0,[],[]; w0 = rng.uniform(.0058,.0088)*(1 if not cote else .52)
            for i in range(m):
                t = i/(m-1); P.append(t_.pos(n,(h0 if i else -.0012)+lift*np.sin(min(1,t*1.15)*np.pi*.62)*(1-.25*t*(1-av)))); R.append(n); r = np.linalg.norm(P[-1]-t_.C); T = tangente(T+tangente(-Y_,n)*.10*(1-haut),n); n = nz(n+T*L/(m-1)/r)
            P,R = np.array(P),np.array(R); G = np.gradient(P,axis=0); B = nz(np.cross(R,G)); ro = float(np.clip(rng.normal(0,.30),-.42,.42))*(.35+.65*dk); B = nz(B*np.cos(ro)+np.cross(nz(G),B)*np.sin(ro)); w = w0*np.array({5:[.85,1,.98,.86,.62],4:[.9,1,.85,.45],3:[.95,1,.40]}[m]); t = np.linspace(0,1,m); om = np.clip(np.where(t < 2,(.62+.12*couche)*(1-haut)+(.52+.16*couche)*haut+(.16+.12*haut)*t,0),0,1); M.carte(P,B,w,rng.choice(DENSE if rng.random() < (.85 if not cote else .5) else FINES),R,om,couche*10-float(n0@K))
    return M.fini()
def tire(hd, kind, noeud, seed=2):
    """cheveux tirés vers l'arrière jusqu'au nœud"""
    t_ = Tete(hd,kind); rng = np.random.default_rng(seed); M = Meches(); K = nz(np.array(noeud)-t_.C)
    for couche,(pas,h0,rang) in enumerate(((.0112,.0010,0),(.0120,.0026,0),(.0140,.0040,1))):
        for n0 in t_.semis(pas,rng,-.2+couche*1.1):
            a,e = t_.ang(n0); bord = float(np.degrees(e-ligne(kind,a))); 
            if couche and bord > 16+10*rng.random(): continue
            d = float(np.arccos(np.clip(n0@K,-1,1))); 
            if d < .16: continue
            m = int(np.clip(4+d*4,5,12)); n = n0; P,R = [],[]; w0 = rng.uniform(.0070,.0100); st = (d-.085)/(m-1); bos = rng.uniform(.0008,.0030)+.0035*float(ss(35,75,np.degrees(e))); ax = nz(np.cross(n0,K)+rng.normal(0,.010,3))
            for i in range(m):
                t = i/(m-1); fin = float(ss(.75,1,t)); P.append(t_.pos(n,h0-.0009*(i==0)+bos*np.sin(np.pi*min(1,t*1.1)**.8)*(1-fin)+.0045*fin)); R.append(n); T = tangente(K-n,n) if t > .12 else tangente(tangente(K-n,n)+.35*tangente(np.array([0,.6,-1.]),n),n); n = nz(n*np.cos(st)+T*np.sin(st))
            P,R = np.array(P),np.array(R); t = np.linspace(0,1,m); G = np.gradient(P,axis=0); B = nz(np.cross(R,G)); ro = rng.normal(0,.12); B = nz(B*np.cos(ro)+np.cross(nz(G),B)*np.sin(ro)); w = w0*(.80+.35*np.sin(np.pi*np.minimum(1,t*1.4)))*(1-.62*ss(.45,1,t)); M.carte(P,B,w,rng.choice(DENSE),R,np.clip(.50+.17*couche+.22*np.sin(np.pi*t),0,1),couche*10-float(n0@K))
    for i in range(26):  # petits cheveux libres autour du visage
        a = rng.choice([-1,1])*D(rng.uniform(4,84)); n0 = t_.dir(np.array(a),ligne(kind,np.array(a))+D(rng.uniform(.3,2))); T = tangente(tangente(K-n0,n0)*.7+rng.normal(0,.55,3),n0); n = n0; P,R = [],[]
        for k in range(5): P.append(t_.pos(n,.0008+.0045*(k/4)**1.5)); R.append(n); n = nz(n+T*rng.uniform(.05,.075)); T = tangente(T+tangente(-Y_,n)*.12,n)
        P,R = np.array(P),np.array(R); M.carte(P,nz(np.cross(R,np.gradient(P,axis=0))),.0013*np.array([.8,1,.9,.7,.4]),rng.choice(FINES),R,np.full(5,.85),40)
    return M.fini()
def queue(noeud, kind, seed=3):
    """queue-de-cheval : mèches qui partent du nœud et retombent"""
    rng = np.random.default_rng(seed); M = Meches(); o = np.array(noeud); L0 = .205 if kind == 'f' else .185
    for i in range(110):
        c = i/110; a = i*2.399963; r = np.sqrt((i+.5)/110); d = np.array([np.cos(a)*r,np.sin(a)*r]); L = L0*rng.uniform(.80,1.06)*(1-.10*r); m = 9; t = np.linspace(0,1,m); ev = (.008+.021*np.sin(np.pi*np.minimum(1,t*1.15)**.75))*(1-.45*ss(.6,1,t)); s = t*L; arr = .040*(1-np.exp(-s/.028)); bas = np.where(s < .016,-.10*s,-.0016-(s-.016)*.985)
        P = o+np.stack([d[0]*ev+rng.normal(0,.0012)*t*3,bas+d[1]*ev*(1-ss(.05,.35,t))*.8+.004,-arr*.95-.004-d[1]*ev*ss(.0,.3,t)*1.0],1); rad = nz(np.stack([np.full(m,d[0]),np.full(m,.15),np.full(m,-d[1]*.9-.25)],1)); G = np.gradient(P,axis=0); B = nz(np.cross(rad,G)); ro = rng.normal(0,.35); B = nz(B*np.cos(ro)+np.cross(nz(G),B)*np.sin(ro)); w = rng.uniform(.0055,.0085)*(.75+.5*np.sin(np.pi*t))*(1-.35*t)
        M.carte(P,B,w,rng.choice(DENSE if rng.random()<.75 else FINES),rad,np.clip(.35+.55*r+.1*t,0,1),r)
    return M.fini()
def elastique(noeud, r=.0105, e=.0042):
    ax = nz(np.array([0,.25,-1.])); U = X_; W = np.cross(ax,U); V,F,uv = [],[],[]; n,m = 20,8; c0 = np.array(noeud)+ax*.010
    for i in range(n):
        a = 2*np.pi*i/n; q = U*np.cos(a)+W*np.sin(a)
        for k in range(m): b = 2*np.pi*k/m; V.append(c0+q*(r+e*np.cos(b))+ax*e*1.25*np.sin(b))
    for i in range(n):
        for k in range(m): F.append([i*m+k,((i+1)%n)*m+k,((i+1)%n)*m+(k+1)%m,i*m+(k+1)%m]); uv.append([(.5,.5)]*4)
    return np.array(V),F,uv
