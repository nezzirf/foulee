"""Chaussure de running moderne (pied gauche), en mètres, cheville à l'origine en x et z, sol à y=0. Zones : 0 tige, 1 renfort, 2 mousse, 3 gomme, 4 lacet, 5 doublure, 6 languette"""
import numpy as np
ss = lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1)); mix = lambda a,b,t: a+(b-a)*t
def spline(P, n):
    """courbe fermée lisse (Catmull-Rom) échantillonnée à pas régulier"""
    P = np.asarray(P,float); m = len(P); t = np.linspace(0,m,m*24,endpoint=False); i = t.astype(int); f = (t-i)[:,None]; a,b,c,d = P[(i-1)%m],P[i%m],P[(i+1)%m],P[(i+2)%m]
    q = .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f**2+(-a+3*b-3*c+d)*f**3); L = np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.vstack([q,q[:1]]),axis=0),axis=1))]; s = np.linspace(0,L[-1],n,endpoint=False); q = np.vstack([q,q[:1]]); return np.stack([np.interp(s,L,q[:,k]) for k in range(2)],1)
class Mesh:
    def __init__(s): s.v,s.f,s.uv,s.z = [],[],[],[]
    def grid(s, P, zone, uv, close=True, flip=False):
        """P (lignes, colonnes, 3)"""
        r,c = P.shape[:2]; o = len(s.v); s.v += P.reshape(-1,3).tolist(); s.uv += uv.reshape(-1,2).tolist(); s.z += np.broadcast_to(zone,(r,c)).reshape(-1).tolist()
        for i in range(r-1):
            for j in range(c if close else c-1):
                q = [o+i*c+j, o+i*c+(j+1)%c, o+(i+1)*c+(j+1)%c, o+(i+1)*c+j]; s.f.append(q[::-1] if flip else q)
        return o
    def tube(s, pts, r, zone, seg=5, flat=1.):
        pts = np.asarray(pts,float); n = len(pts); T = np.gradient(pts,axis=0); T /= np.linalg.norm(T,axis=1,keepdims=True)+1e-9; up = np.array([0,1.,0]); P = np.zeros((n,seg,3))
        for i in range(n):
            a = np.cross(up,T[i]); a /= np.linalg.norm(a)+1e-9; b = np.cross(T[i],a)
            for k in range(seg): t = k/seg*2*np.pi; P[i,k] = pts[i]+(a*np.cos(t)+b*np.sin(t)*flat)*r
        s.grid(P,zone,np.stack(np.meshgrid(np.linspace(0,1,seg),np.linspace(0,1,n)),-1)*.02+[.96,.96])
def rocker(z): return .024*ss(.115,.232,z)**1.25+.016*ss(-.035,-.078,z)**1.3  # le dessous remonte aux deux bouts
def build(k=1., N=56):
    """k : échelle de la pointure"""
    M = Mesh()
    # contour au ras de la mousse (x latéral +, z avant), pied gauche
    out = spline([(.000,-.071),(.026,-.063),(.037,-.036),(.036,.000),(.038,.040),(.046,.080),(.054,.118),(.053,.150),(.043,.184),(.022,.212),(-.006,.222),(-.032,.210),(-.046,.180),(-.051,.145),(-.046,.105),(-.034,.060),(-.030,.020),(-.034,-.030),(-.025,-.062)],N)
    c = np.array([0,.06]); z = out[:,1]; nrm = np.roll(out,-1,0)-np.roll(out,1,0); nrm = np.stack([nrm[:,1],-nrm[:,0]],1); nrm /= np.linalg.norm(nrm,axis=1,keepdims=True); nrm *= np.sign(((out-c)*nrm).sum(1).mean()); lat = out[:,0] > 0
    top = mix(.047,.034,ss(-.02,.14,z))+.013*ss(.17,.222,z)+.006*ss(-.03,-.07,z)  # ligne de jonction mousse/tige
    bot = rocker(z)
    # mousse : 7 rangs du dessous vers la tige, évasée au talon, deux sillons
    K = np.array([0,.10,.30,.45,.60,.85,1.]); rows = []
    for i,t in enumerate(K):
        fl = .0085*(1-ss(-.02,.10,z))+.0045; e = {0:-.004,1:.0},; off = fl*(1-t)**.8 - (.0055 if i==0 else 0) - (.0022 if i==3 else 0) + (.0012 if i in (2,4) else 0) + (-.0015 if i==6 else 0); y = mix(bot,top,t)+(.0 if i else .0); p = out+nrm*off[:,None]; rows.append(np.stack([p[:,0],y,p[:,1]],1))
    P = np.array(rows); u = np.arange(N)/N; M.grid(P,2,np.stack([np.broadcast_to(u,(7,N)),np.broadcast_to(K[:,None]*.14+.02,(7,N))],-1))
    # gomme : dessous, du bord vers l'arête centrale
    R = [];
    for q in (1.,.93,.72,.40,0.):
        p = out*0+c+(out+nrm*(.0085*(1-ss(-.02,.10,z))+.0045-.0055)[:,None]-c)*[1,1]; ax = np.stack([np.interp(p[:,1],[-.08,.0,.10,.23],[0,.002,.001,-.006]),np.clip(p[:,1],-.055,.195)],1); g = ax+(p-ax)*q; y = rocker(g[:,1])-(.0012 if q<1 else 0)*(q>.1); R.append(np.stack([g[:,0],y,g[:,1]],1))
    R = np.array(R); M.grid(R,3,np.stack([.5+R[...,0]*4.2*.5+.2,.22+(R[...,2]+.08)*2.4],-1),flip=True)
    # tige : du joint jusqu'au col, colonne par colonne
    a = np.arctan2(out[:,0]-0, out[:,1]-.0)  # 0 = avant
    tc = np.linspace(0,1,N,endpoint=False); cz,cx = .004,.0; col = []
    ang = np.unwrap(np.arctan2(out[:,0],out[:,1]-.02)); ang = ang if ang[-1] > ang[0] else ang
    CR = np.stack([cx+.0335*np.sin(ang), cz+np.where(np.cos(ang)>0,.050,.043)*np.cos(ang)],1); cy = .098+.030*ss(.35,1,np.cos(ang))+.020*ss(.55,1,-np.cos(ang))  # col : plus haut derrière (tirant) et devant (languette)
    Q = np.array([0,.06,.14,.24,.35,.47,.59,.71,.82,.91,.97,1.]); rows = []; zone = []
    for q in Q:
        d = np.linalg.norm(CR-out,axis=1); fr = ss(.055,.15,d)  # 1 : colonnes longues (avant du pied)
        h = q**mix(.95,1.9,fr); wall = mix(.012,.024,fr); up = wall*(1-np.exp(-q/ .11))*(1-.0*fr); y = top+up*(1-ss(.55,1,q)*(1-fr))+(cy-top-up*fr*1.)*mix(q**1.05,ss(.18,1.02,q)**1.12,fr); y = np.where(fr>0,y,y); bul = .0060*np.sin(np.pi*min(1,q*1.6))*(1-.45*fr)-.0015
        p = out+(CR-out)*mix(q**1.15,(1-np.sqrt(np.clip(1-q**1.0,0,1))*1.0)*.30+.70*q**1.1,fr)[:,None]+nrm*(bul*(1-q))[:,None]; rows.append(np.stack([p[:,0],y,p[:,1]],1))
    U = np.array(rows); front = np.cos(ang); wid = abs(U[...,0]+.004); zz = U[...,2]
    thr = (zz>.030)&(zz<.128)&(wid<.0165+.004*ss(.12,.04,zz))&(U[...,1]>.05); Z = np.zeros(U.shape[:2]); Z[thr] = 6; Z[(~thr)&(zz>.022)&(zz<.140)&(wid<.028)&(U[...,1]>.05)] = 1; Z[(zz<-.030)&(U[...,1]<.088)] = 1; Z[(zz>.196)&(U[...,1]<.056)] = 1
    U[...,1] -= np.where(Z==6,.0022,0); M.grid(U,Z,np.stack([np.broadcast_to(u,(len(Q),N)),np.broadcast_to(Q[:,None]*.6+.2,(len(Q),N))],-1))
    # bourrelet du col et doublure
    top_ = U[-1]; cen = np.array([cx,0,cz]); inw = cen-top_; inw[:,1] = 0; inw /= np.linalg.norm(inw,axis=1,keepdims=True); L = [top_, top_+inw*.0035+[0,.0035,0], top_+inw*.0075+[0,.002,0], top_+inw*.0085+[0,-.010,0], top_+inw*.006+[0,-.035,0]]
    M.grid(np.array(L),np.array([[0],[5],[5],[5],[5]]),np.stack([np.broadcast_to(u,(5,N)),np.full((5,N),.82)],-1))
    # tirant de talon
    # lacets : barres croisées au-dessus de la languette, puis nœud
    from bisect import bisect; F = U.reshape(-1,3); fr = F[(F[:,2]>.02)&(F[:,2]<.15)&(abs(F[:,0]+.004)<.030)&(F[:,1]>.045)]
    def surf(x,zv): d = ((fr[:,[0,2]]-[x,zv])**2).sum(1); w = np.exp(-d/2/.006**2); return (w*fr[:,1]).sum()/max(w.sum(),1e-9)
    zs = np.linspace(.121,.048,7)
    for i,zv in enumerate(zs):
        w = .0195+.003*i/6; pts = [(-.004+w*x, 0, zv-(.0085 if x>0 else 0)*abs(x)*(1 if i%2 else -1)*0) for x in np.linspace(-1,1,9)]; pts = np.array([(x, surf(x,zq)+.0036-.004*abs((x+.004)/w)**6, zq) for x,_,zq in pts]); M.tube(pts,.0030,4,5,.55)
        if i < 6:
            for sg in (1,-1): zz2 = zs[i+1]; pts = np.array([(-.004+sg*w*x, 0, mix(zv,zz2,(x+1)/2)) for x in np.linspace(-.92,.92,8)]); pts[:,1] = [surf(x,zq)+.0030 for x,_,zq in pts]; M.tube(pts,.0026,4,4,.55)
    y0 = surf(-.004,.046)+.006
    for sg in (1,-1):
        t = np.linspace(0,1,9); M.tube(np.stack([-.004+sg*(.003+.026*np.sin(np.pi*t)*1.0*(.5+.5*t)+.010*t), y0+.004*np.sin(np.pi*t)-.006*t, .050+.020*t-.012*np.sin(2*np.pi*t)],1),.0028,4,4,.6); M.tube(np.stack([-.004+sg*(.002+.016*t),y0-.012*t**1.5,.052+.030*t],1),.0024,4,4,.6)
    v = np.array(M.v)*k; return v, M.f, np.array(M.uv), np.array(M.z,int)
