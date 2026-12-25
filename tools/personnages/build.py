"""Assemble un coureur complet (peau visible, vêtements simulés, chaussures, cheveux, accessoires) en deux niveaux de détail.
args : données paquets captures simulations sortie corps(m|f)"""
import bpy, bmesh, sys, os, time, pickle, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); A = sys.argv[sys.argv.index('--')+1:]
import people, pose, clips, garment as g, shoe, acc, dress; from rig import *; from mh import Fit; from mathutils.bvhtree import BVHTree; from mathutils.kdtree import KDTree
root, packs, cmu, sim, out, kind = A[:6]; AS = packs+'/makehuman_system_assets/x/'; t0 = time.time(); NC = 10; NT = NAMES+['tail2']; NBONE = len(NT)
H = pose.repose(people.man(root) if kind=='m' else people.woman(root)); B = clips.Body(H); J = np.vstack([B.J, B.J[IX['tail']]]); body = B.rest(); o = H.o; W0 = np.hstack([B.W,np.zeros((len(body),1))]); X = lambda n: NT.index(n); j = lambda n: J[X(n)]
ss = acc.ss; nz = acc.nz; P = {}  # parties : dict v f(triangles) uv(par coin) W N z(par face) m(morphs)
def tri(v, f, uv, z=None):
    """quadrilatères -> triangles (diagonale la plus courte)"""
    F,U,Zz = [],[],[]
    for i,(q,t) in enumerate(zip(f,uv)):
        a = list(dict.fromkeys(q)); d = dict(zip(q,t)); c = z[i] if z is not None else 0
        if len(a) == 4 and np.linalg.norm(v[a[1]]-v[a[3]]) < np.linalg.norm(v[a[0]]-v[a[2]]): a = a[1:]+a[:1]
        for k in range(1,len(a)-1): T = [a[0],a[k],a[k+1]]; F.append(T); U.append([d[x] for x in T]); Zz.append(c)
    return np.array(F,int),np.array(U,float),np.array(Zz,int)
def normals(v, F):
    n = np.cross(v[F[:,1]]-v[F[:,0]],v[F[:,2]]-v[F[:,0]]); N = np.zeros_like(v); [np.add.at(N,F[:,k],n) for k in range(3)]; return nz(N)
def put(name, v, f, uv, W, z=None, N=None, M=None, extra=None):
    F,U,Z_ = tri(v,f,uv,z); P[name] = dict(v=v,f=F,uv=U,W=W,z=Z_,N=normals(v,F) if N is None else N,M=M,src=None,**(extra or {}))
# ---------- peau : coupes nettes aux chaussettes et au collant ----------
f = o.f[o.g=='body']; ft = o.ft[o.g=='body']; bm = g.to_bm(body,f,[[o.t[b] for b in q] for q in ft],B.W); hy = j('thighL')[1]; ky = j('shinL')[1]; an = j('footL')[1]
YS = an+.105*B.Lg/.9; YT = an+.030; YI = hy-.155*B.Lg/.9  # haut de chaussette, bas de collant, bas du cuissard
for y in (YS,YS-.014,YT,YI): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0,y,0), plane_no=(0,1,0), dist=1e-5)
# les coupes à hauteur de cuisse touchent aussi les mains : sans effet visible
bv,bf,bu,bW,bN = g.from_bm(bm); nb = len(bv); bW = np.hstack([bW,np.zeros((nb,1))]); cy = np.array([bv[q][:,1].mean() for q in bf]); wl = bW[:,[X(n+e) for e in 'LR' for n in ('thigh','shin','foot','toe')]].sum(1)+bW[:,0]; leg = np.array([wl[q].mean() > .5 for q in bf]); wa = bW[:,[X(n+e) for e in 'LR' for n in ('arm1','arm2','fore1','fore2','hand')]].sum(1); arm = np.array([wa[q].mean() > .5 for q in bf])
def hidden(items):
    hid = np.zeros(nb,bool); ha = bW[:,[X(n+e) for e in 'LR' for n in ('fore1','fore2','hand')]].sum(1) > .3
    for it in items:
        z = np.load(f'{sim}/{kind}_{it}.npz',allow_pickle=True); gf = [list(map(int,q)) for q in z['f']]; gv = z['v']+z['D'][1].mean(0); bd = dress.border(gf,len(gv)); gw = z['W'][:,[X(n+e) for e in 'LR' for n in ('arm1','arm2')]].sum(1); k = KDTree(len(gv)); [k.insert(p,i) for i,p in enumerate(gv)]; k.balance(); lim = {}
        for e,s in (('L',1),('R',-1)): a = j('fore1'+e)-j('arm1'+e); L2 = a@a; q = (gv-j('arm1'+e))@a/L2; h = (bd==0)&(gw>.6)&(gv[:,0]*s>0); lim[s] = (j('arm1'+e),a/L2,(q[h].min()-.030/np.sqrt(L2)) if h.any() else -9)
        for i in range(nb):
            if ha[i]: continue
            if wa[i] > .5: a = lim[1 if bv[i,0]>0 else -1]; hid[i] |= (bv[i]-a[0])@a[1] < a[2]; continue
            p,q,d = k.find(bv[i]); hid[i] |= d < .07 and bd[q] >= 3
    return np.array([hid[q].all() for q in bf])
hs = hidden(['tee_course35a','short_course35a']); hj = hidden(['tee_course35a']); jz = np.load(f'{sim}/{kind}_jupe_course35a.npz',allow_pickle=True); hj |= leg & (cy > jz['v'][:,1].min()+.07)
def skin(name, sel): 
    ix = np.nonzero(sel)[0]; use = np.unique([a for i in ix for a in bf[i]]); mp = {a:i for i,a in enumerate(use)}; put(name,bv[use],[[mp[a] for a in bf[i]] for i in ix],[bu[i] for i in ix],bW[use],N=bN[use]); P[name]['ob'] = use
up = ~leg; skin('tete',up&~arm&~hs); skin('bras',up&arm&~hs); lo = leg&(cy > YS-.014); skin('jambes',lo&~hs); skin('jambesj',lo&~hj&(cy<YI))
def rim(v, F, uv, W, z, zr, M=None, deep=.007, th=.0016, N=None):
    """ourlet : épaisseur et retour intérieur le long des bords ouverts. F quads/tri en listes"""
    from collections import Counter; N = normals(v,tri(v,F,uv)[0]) if N is None else N; ed = {}; uvv = {}
    for q,t in zip(F,uv):
        for a,b in zip(q,q[1:]+q[:1]): ed.setdefault((min(a,b),max(a,b)),[]).append((a,b))
        for a,b in zip(q,t): uvv[a] = b
    B_ = [e[0] for e in ed.values() if len(e)==1]; vs = sorted({a for e in B_ for a in e}); adj = {a:[] for a in vs}; S = set(vs)
    for q in F:
        for a in q:
            if a in S: adj[a] += [b for b in q if b not in S]
    n = len(v); id1 = {a:n+i for i,a in enumerate(vs)}; id2 = {a:n+len(vs)+i for i,a in enumerate(vs)}; inn = []
    for a in vs: d = (v[adj[a]].mean(0)-v[a]) if adj[a] else np.zeros(3); d -= (d@N[a])*N[a]; inn.append(d/max(np.linalg.norm(d),1e-9))
    inn = np.array(inn); r1 = v[vs]-N[vs]*th+inn*.0008; TF = tri(v,F,uv)[0]; T_ = BVHTree.FromPolygons([tuple(x) for x in v],TF.tolist()); BI = np.zeros((len(vs),3),int); BL = np.zeros((len(vs),3)); r2 = np.zeros((len(vs),3))
    for i,a in enumerate(vs):
        h,_,kf,_ = T_.find_nearest(tuple(v[a]+inn[i]*deep)); x,y,zq = v[TF[kf]]; s,_,_,_ = np.linalg.lstsq(np.array([y-x,zq-x]).T,np.array(h)-x,rcond=None); l = np.clip([1-s.sum(),s[0],s[1]],0,1); l /= l.sum(); BI[i] = TF[kf]; BL[i] = l; r2[i] = np.array(h)-nz((N[BI[i]]*l[:,None]).sum(0))*(th+.0006)
    src = np.r_[np.arange(n),vs,vs].astype(int); rim.last = (n+len(vs),BI,BL); V = np.vstack([v,r1,r2]); F2 = list(F); U2 = list(uv); z2 = list(z)
    for a,b in B_:
        for q in ([b,a,id1[a],id1[b]],[id1[b],id1[a],id2[a],id2[b]]): F2.append(q); U2.append([uvv[b],uvv[a],uvv[a],uvv[b]]); z2.append(zr)
    e = nz(-inn); N2 = np.vstack([N,nz(e*.8-N[vs]*.4),-N[vs]]); return V,F2,U2,W[src],z2,N2,src
def shell(name, sel, off, zone, bulge=None):
    ix = np.nonzero(sel)[0]; use = np.unique([a for i in ix for a in bf[i]]); mp = {a:i for i,a in enumerate(use)}; v = bv[use]+bN[use]*(off if bulge is None else (off+bulge(bv[use][:,1]))[:,None]); F = [[mp[a] for a in bf[i]] for i in ix]; U = [bu[i] for i in ix]; V,F,U,W,z,N,src = rim(v,F,U,bW[use],[zone]*len(F),zone,N=bN[use],deep=.005,th=off*.9); put(name,V,F,U,W,z,N=N)
foot = bW[:,[X(n+e) for e in 'LR' for n in ('foot','toe')]].sum(1); fz = np.array([(bv[q][:,2].mean()-an*0-j('footL')[2]) for q in bf])
sock = leg&(cy < YS)&(cy > an-.018)&(fz < .058); shell('chaussette',sock,.0017,9,lambda y: .0010*ss(YS-.016,YS-.010,y))
tr = ~arm; TOP = hy+.150*B.Lg/.9; shell('collant',tr&(cy > YT)&(cy < TOP),.0014,7); shell('dessous',tr&(cy > YI)&(cy < TOP),.0014,7); shell('ceinture',tr&(cy > hy+.02)&(cy < TOP),.0014,7)
# ---------- vêtements simulés : formes principales ----------
COEF = {}
wa_ = B.W[:,[IX[n+e] for e in 'LR' for n in ('arm1','arm2','fore1')]].sum(1); ff_ = o.f[o.g=='body']; BB = {'sk': BVHTree.FromPolygons([tuple(p) for p in body],[tuple(dict.fromkeys(q)) for q in ff_[wa_[ff_].min(1)>.35].tolist()])}
def tidy(what, v, F, W, Y):
    n = len(v); bd = np.minimum(dress.border(F,n),9); ed = {}
    for q in F:
        for a,b in zip(q,q[1:]+q[:1]): ed[(min(a,b),max(a,b))] = 1
    E = np.array(list(ed)); same = E[bd[E[:,0]]==bd[E[:,1]]]; same = same[bd[same[:,0]]<5]; k = np.array([.5,.5,.42,.3,.15,0,0,0,0,0])[bd]; cnt = np.zeros(n); np.add.at(cnt,same[:,0],1); np.add.at(cnt,same[:,1],1); ok = cnt > 0; sw = W[:,[X(a+e) for e in 'LR' for a in ('arm1','arm2')]].sum(1); sl = np.nonzero(sw>.45)[0] if what=='tee' else []
    for t in range(len(Y)):
        p = v+Y[t]
        for i in sl:
            h,nn,_,d = BB['sk'].find_nearest(tuple(p[i]))
            if h is None: continue
            h,nn = np.array(h),np.array(nn); d = (p[i]-h)@nn; r = p[i]-h-nn*d; w = float(ss(.45,.8,sw[i])); hi = .0075+.0035*float(ss(6,0,bd[i]))+.004*max(0,-nn[1]); dd = np.clip(d,.0022,None); dd = hi-.004+.004*np.tanh((dd-hi+.004)/.004) if dd > hi-.004 else dd; p[i] = p[i]*(1-w)+(h+r+nn*dd)*w
        for it in range(60 if what=='tee' else 44):
            s = np.zeros_like(p); np.add.at(s,same[:,0],p[same[:,1]]); np.add.at(s,same[:,1],p[same[:,0]]); q = p.copy(); q[ok] += ((s[ok]/cnt[ok,None])-p[ok])*k[ok,None]*(1 if it%2==0 else -1.045); p = q
        Y[t] = p-v
    return Y
def cloth(name, what, z0, zr):
    S = []; per = []
    for c in ('course35a','marche07','debout'):
        q = np.load(f'{sim}/{kind}_{what}_{c}.npz',allow_pickle=True); D = q['D'].astype(float)
        if c == 'debout': S.append(np.repeat(D[1][-1:],8,0)); continue
        w = ss(20,32,np.arange(32))[:,None,None]; S.append(D[1]*(1-w)+D[0]*w)
    v = q['v'].astype(float); F = [list(map(int,x)) for x in q['f']]; U = [[tuple(t) for t in x] for x in q['uv']]; W = np.hstack([q['W'],np.zeros((len(v),1))]); Y = tidy(what,v,F,W,np.concatenate(S)); m = Y.mean(0); Z = (Y-m).reshape(len(Y),-1); u,s,vt = np.linalg.svd(Z,full_matrices=False); ev = (s**2).cumsum()/(s**2).sum(); C = u[:,:NC]*s[:NC]; K = vt[:NC].reshape(NC,-1,3); sd = abs(C).max(0); C /= sd; K *= sd[:,None,None]
    base = v+m; tf = tri(base,F,U)[0]; N = normals(base,tf); V,F2,U2,W2,z2,N2,src = rim(base,F,U,W,[z0]*len(F),zr,N=N,deep=.009)
    dN = np.stack([(normals(base+k*.7,tf)-normals(base-k*.7,tf))/1.4 for k in K]); at,BI,BL = rim.last; KS = K[:,src]; KS[:,at:] = np.einsum('mnkc,nk->mnc',K[:,BI],BL); M = (KS,dN[:,src]*np.where(np.arange(len(src))<len(v),1,0)[None,:,None])
    put(name,V,F2,U2,W2,z2,N=N2,M=M); COEF[name] = dict(run=C[:32],walk=C[32:64],stand=C[64]); err = np.linalg.norm((Z-(C*sd)@vt[:NC]).reshape(len(Y),-1,3),axis=-1); print(f'RES {kind} {name} variance {ev[NC-1]*100:.1f} % ; erreur moyenne {err.mean()*1000:.1f} mm ; {len(V)} sommets')
cloth('maillot','tee',5,6); cloth('short','short',7,8); cloth('jupe','jupe',7,8)
# ---------- chaussures ----------
k = 1. if kind=='m' else .875; sv,sf,su,sz = shoe.build(k); zf = [int(np.median(sz[q])) for q in sf]; dz = 0. if kind=='m' else -.002; V,F,U,WW,Zs = [],[],[],[],[]
for e,s in (('L',1),('R',-1)):
    a = j('foot'+e); p = sv*[s,1,1]+[a[0],0,a[2]+dz]; w = np.zeros((len(p),NBONE)); tz = j('toe'+e)[2]; q = ss(tz-.034,tz+.030,p[:,2]); w[:,X('toe'+e)] = q; w[:,X('foot'+e)] = 1-q; b = len(V)*len(sv); V.append(p); WW.append(w); F += [[x+b for x in (y if s==1 else y[::-1])] for y in sf]; U += [[tuple(su[x]) for x in (y if s==1 else y[::-1])] for y in sf]; Zs += [10+c for c in zf]
put('chaussure',np.vstack(V),F,U,np.vstack(WW),Zs)
# ---------- tête : yeux, sourcils, cils, cheveux ----------
one = lambda name: np.eye(NBONE)[[X(name)]]
def one_(name): w = np.zeros((1,NBONE)); w[0,X(name)] = 1; return w
def comps(F, n): return g.comps(F,n)
def fit(path): F = Fit(AS+path); return pose.fitted(H,F)+[0,SOLE,0],F
v,F = fit('eyes/high-poly/high-poly.mhclo'); c = comps(F.o.f,len(v)); ok = np.array([F.o.t[q][:,0].mean() < .87 or F.o.t[q][:,1].mean() > .2 for q in F.o.ft]); use = np.unique(F.o.f[ok]); mp = -np.ones(len(v),int); mp[use] = np.arange(len(use)); ev = v[use]; en = ev.copy()
for s in (1,-1): q = ev[:,0]*s > 0; cen = ev[q]; cen = (cen.min(0)+cen.max(0))/2; en[q] = nz(ev[q]-cen)
put('yeux',ev,[list(map(int,mp[q])) for q in F.o.f[ok]],[[tuple(F.o.t[b]) for b in q] for q in F.o.ft[ok]],np.repeat(one('head'),len(ev),0),[1]*ok.sum(),N=en)
EYE = {e: H.bones['eye.'+e][0]+[0,SOLE,0] for e in 'LR'}
def lid(v, wu, wd):
    """paupière fermée"""
    d = np.zeros_like(v)
    for e in 'LR':
        for w,a in ((wu[e],27.),(wd[e],-7.)): t = np.radians(a)*w; p = v-EYE[e]; d[:,1] += p[:,1]*np.cos(t)-p[:,2]*np.sin(t)-p[:,1]; d[:,2] += p[:,1]*np.sin(t)+p[:,2]*np.cos(t)-p[:,2]
    return d
def lw(b): w = np.zeros(len(H.v)); a = np.array(H.w[b]); w[a[:,0].astype(int)] = a[:,1]; return w
LU = {e: lw('orbicularis03.'+e) for e in 'LR'}; LD = {e: lw('orbicularis04.'+e) for e in 'LR'}; kd = KDTree(len(H.body)); [kd.insert(body[i],int(i)) for i in H.body]; kd.balance(); hb = np.array([kd.find(p)[1] for p in P['tete']['v']]); T = P['tete']; dv = lid(T['v'],{e:LU[e][hb] for e in 'LR'},{e:LD[e][hb] for e in 'LR'}); T['M'] = (dv[None],((normals(T['v']+dv,T['f'])-normals(T['v'],T['f']))*(np.linalg.norm(dv,axis=1)>1e-5)[:,None])[None])
def near(F): ix,w = F.near(); w = np.clip(w,0,None); return ix,w/np.maximum(w.sum(1,keepdims=True),1e-9)
for name,path,zz in (('sourcils','eyebrows/eyebrow001/eyebrow001.mhclo',2),('cils','eyelashes/eyelashes01/eyelashes01.mhclo',3)):
    v,F = fit(path); ix,w = near(F); at = lambda q: (q[ix]*w).sum(1); M = None
    if name == 'cils':
        up_ = {e: at(LU[e]) for e in 'LR'}; dn = {e: at(LD[e]) for e in 'LR'}; c = comps(F.o.f,len(v))
        for u_ in np.unique(c):  # chaque rangée suit sa paupière d'un bloc
            q = c==u_
            for e in 'LR': up_[e][q] = up_[e][q].max(); dn[e][q] = dn[e][q].max()
            for e in 'LR': (dn if up_[e][q].max() >= dn[e][q].max() else up_)[e][q] = 0
        dv = lid(v,up_,dn); M = (dv[None],dv[None]*0)
    nn = nz(v-[0,EYE['L'][1],EYE['L'][2]-.09]); put(name,v,[list(map(int,q)) for q in F.o.f],[[tuple(F.o.t[b]) for b in q] for q in F.o.ft],np.repeat(one('head'),len(v),0),[zz]*len(F.o.f),N=nn,M=M)
hd = acc.Head(H,B); H.hd = hd
def hair(name, path, pick=None, zz=4, soft=.55):
    v,F = fit(path); ix,w = near(F); WW = np.einsum('nk,nkb->nb',w,W0[ix]); WW /= np.maximum(WW.sum(1,keepdims=True),1e-9); keep = np.ones(len(F.o.f),bool) if pick is None else pick(v,F); use = np.unique(F.o.f[keep]); mp = -np.ones(len(v),int); mp[use] = np.arange(len(use)); p = v[use]; fs = [list(map(int,mp[q])) for q in F.o.f[keep]]; uv = [[tuple(F.o.t[b]) for b in q] for q in F.o.ft[keep]]; n = normals(p,tri(p,fs,uv)[0]); r = nz(p-hd.C-[0,-.01,0]); n = np.where((n*r).sum(1,keepdims=True)<0,-n,n); put(name,p,fs,uv,WW[use],[zz]*len(fs),N=nz(n*(1-soft)+r*soft)); return p
hair('h_court','hair/short02/short02.mhclo'); 
def afro(name, levels, ratio=None):
    """coque de cheveux : le cuir chevelu poussé vers l'extérieur en couches"""
    T = P['tete']; v = T['v']; F = T['f']; hc = P['h_court']; t_ = BVHTree.FromPolygons([tuple(x) for x in hc['v']],hc['f'].tolist()); s = np.zeros(len(v)); ad = [set() for _ in v]
    for x,p in enumerate(v):
        if p[1] < hd.C[1]-.13: continue
        r = nz(p-hd.C); h = t_.ray_cast(tuple(p-r*.004),tuple(r),.09); s[x] = h[0] is not None or t_.find_nearest(tuple(p))[3] < .004
    for q in F.tolist():
        for x in q: ad[x].update(q)
    for _ in range(4): s = np.array([1. if s[i] > .5 and np.mean([s[k] for k in ad[i]]) > .35 or np.mean([s[k] for k in ad[i]] or [0]) > .62 else 0. for i in range(len(v))])
    fs = F[s[F].min(1) > .5]; use = np.unique(fs); mp = -np.ones(len(v),int); mp[use] = np.arange(len(use)); fs = mp[fs]; p = v[use]; u0 = np.zeros((len(p),2))
    if ratio:
        me = bpy.data.meshes.new('a'); me.from_pydata([tuple(x) for x in p],[],fs.tolist()); ob = bpy.data.objects.new('a',me); bpy.context.scene.collection.objects.link(ob); w = ob.modifiers.new('w','WELD'); w.merge_threshold = 1e-4; d = ob.modifiers.new('d','DECIMATE'); d.ratio = min(1,ratio/len(fs)); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); p = np.array([x.co for x in m2.vertices]); fs = np.array([list(q.vertices) for q in m2.polygons]); bpy.data.objects.remove(ob)
    ed = {}; adj = [set() for _ in p]
    for t in fs.tolist():
        for x,y in zip(t,t[1:]+t[:1]): ed[(min(x,y),max(x,y))] = ed.get((min(x,y),max(x,y)),0)+1; adj[x].add(y); adj[y].add(x)
    D = np.full(len(p),9.); D[[x for e,k in ed.items() if k==1 for x in e]] = 0
    for _ in range(40):
        D2 = D.copy()
        for (x,y) in ed: l = np.linalg.norm(p[x]-p[y]); D2[x] = min(D2[x],D[y]+l); D2[y] = min(D2[y],D[x]+l)
        if np.allclose(D,D2): break
        D = D2
    c0 = hd.C+[0,-.025,-.005]; r = nz(p-c0); L = .007+.036*ss(0,.050,D)+.006*ss(.2,1,r[:,1]); 
    for _ in range(3): L = np.array([.5*L[i]+.5*np.mean([L[k] for k in adj[i]]) if adj[i] else L[i] for i in range(len(p))])
    ax = nz(np.array([0,1,-.25])); e1 = np.array([1.,0,0]); e2 = np.cross(ax,e1); th = np.arccos(np.clip(r@ax,-1,1)); ph = np.arctan2(r@e1,r@e2); uv = np.stack([np.sin(ph),np.cos(ph)],1)*(th*.115/.062)[:,None]/8+.5; V,FF,UU,ZZ = [],[],[],[]
    for i,k in enumerate(levels): t = k/7; V.append(p+r*(L*t+.0015)[:,None]); FF += (fs+i*len(p)).tolist(); UU += uv[fs].tolist(); ZZ += [24+k]*len(fs)
    V = np.vstack(V); N = np.tile(nz(r+np.array([0,.12,0])),(len(levels),1)); put(name,V,FF,UU,np.repeat(one('head'),len(V),0),ZZ,N=N); P[name]['edge'] = np.tile(np.clip(D/.014,0,1),len(levels))
afro('h_afro',range(8)); afro('h_afro_lo',(3,5,6,7),190)
yk = hd.C[1]
def tail(v, F): c = comps(F.o.f,len(v)); lo = {u: v[c==u][:,1].min() for u in np.unique(c)}; return np.array([lo[c[q[0]]] < yk-.09*(1 if kind=='m' else .95) and v[c==c[q[0]]][:,2].max() < hd.C[2]-.02 for q in F.o.f])
hair('h_long','hair/ponytail01/ponytail01.mhclo',lambda v,F: ~tail(v,F)); q = hair('h_queue','hair/ponytail01/ponytail01.mhclo',tail,soft=.25); knot = q[q[:,1] > np.quantile(q[:,1],.985)].mean(0); T = P['h_queue']; d = np.linalg.norm(T['v']-knot,axis=1); w2 = ss(.09,.21,d); w1 = ss(.004,.055,d)*(1-w2); T['W'] = np.zeros((len(d),NBONE)); T['W'][:,X('head')] = 1-w1-w2; T['W'][:,X('tail')] = w1; T['W'][:,X('tail2')] = w2; dirt = nz(np.array([0,-1,-.28])); J[X('tail')] = knot; J[X('tail2')] = knot+dirt*.125
v,F,U,z = acc.bun(knot); put('h_chignon',v,F,U,np.repeat(one('head'),len(v),0),z)
for n in ('casquette','visiere','bandeau','bonnet'): v,F,U,z = acc.hat(H,B,n); put(n,v,F,U,np.repeat(one('head'),len(v),0),z)
v,F,U,z = acc.watch(H,B); kw = KDTree(nb); [kw.insert(p,i) for i,p in enumerate(bv)]; kw.balance(); wW = np.zeros((1,NBONE)); wW[0,X('fore2L')] = 1; put('montre',v,F,U,np.repeat(wW,len(v),0),z)
# ---------- ombre propre (occlusion ambiante) ----------
def bvh(names): V,F,n = [],[],0; [(V.append(P[a]['v']),F.append(P[a]['f']+k_)) for a,k_ in zip(names,np.cumsum([0]+[len(P[a]['v']) for a in names[:-1]]))]; return BVHTree.FromPolygons([tuple(p) for p in np.vstack(V)],np.vstack(F).tolist())
rng = np.random.default_rng(3); q = rng.random((40,2)); th = np.arccos(np.sqrt(1-q[:,0]*.96)); ph = 2*np.pi*(np.arange(40)*.61803+q[:,1]*.2); DIR = np.stack([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)],1)
def ao(name, t, far=.30, eps=.0025):
    p = P[name]; r = np.zeros(len(p['v']))
    for i,(v,n) in enumerate(zip(p['v'],p['N'])):
        a = np.cross([0,1,0] if abs(n[1])<.9 else [1,0,0],n); a /= np.linalg.norm(a); b = np.cross(n,a); s = 0; q = v+n*eps
        for d in DIR:
            h = t.ray_cast(tuple(q),tuple(a*d[0]+b*d[1]+n*d[2]),far)
            if h[0] is not None: s += 1-h[3]/far
        r[i] = 1-s/len(DIR)
    p['ao'] = p['edge'] if 'edge' in p else np.clip(r,0,1)
base = ['tete','bras','chaussette','maillot','chaussure','yeux']; t1 = bvh(base+['jambes','short','ceinture']); t2 = bvh(base+['jambesj','jupe','dessous']); t3 = bvh(base+['collant'])
for n in P: ao(n, t2 if n in ('jupe','jambesj','dessous') else t3 if n=='collant' else t1, .16 if n.startswith('h_') or n in ('yeux','cils','sourcils','casquette','visiere','bandeau','bonnet') else .30)
P['maillot']['ao'] = np.where(np.isin(np.arange(len(P['maillot']['ao'])),P['maillot']['f'][P['maillot']['z']==6]),P['maillot']['ao']*.75,P['maillot']['ao'])
print(f'occlusion {time.time()-t0:.0f}s')
# ---------- niveau allégé pour les autres coureurs ----------
def decim(name, target):
    p = P[name]; me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in p['v']],[],p['f'].tolist()); ul = me.uv_layers.new(); ul.data.foreach_set('uv',p['uv'].reshape(-1)); 
    for i in range(24): me.materials.append(None)
    me.polygons.foreach_set('material_index',p['z'].tolist()); ob = bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); d = ob.modifiers.new('d','DECIMATE'); d.ratio = min(1,target/len(p['f'])); d.use_collapse_triangulate = True; m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); n = len(m2.vertices); v = np.empty(n*3); m2.vertices.foreach_get('co',v); v = v.reshape(-1,3); F = np.array([list(q.vertices) for q in m2.polygons]); z = np.array([q.material_index for q in m2.polygons]); u = np.empty(len(m2.loops)*2); m2.uv_layers.active.data.foreach_get('uv',u); u = u.reshape(-1,3,2); bpy.data.objects.remove(ob)
    t = BVHTree.FromPolygons([tuple(x) for x in p['v']],p['f'].tolist()); I = np.zeros((n,3),int); L = np.zeros((n,3))
    for i,x in enumerate(v):
        h,_,k,_ = t.find_nearest(tuple(x)); a,b,c = p['v'][p['f'][k]]; T = np.array([b-a,c-a]).T; s,_,_,_ = np.linalg.lstsq(T,np.array(h)-a,rcond=None); l = np.clip([1-s.sum(),s[0],s[1]],0,1); I[i] = p['f'][k]; L[i] = l/l.sum()
    at = lambda q: np.einsum('nk,nk...->n...',L,q[I]); r = dict(v=v,f=F,uv=u,z=z,W=at(p['W']),N=nz(at(p['N'])),ao=at(p['ao']),M=None)
    if p['M'] is not None and name in COEF: r['M'] = tuple(np.stack([at(c) for c in m[:5]]) for m in p['M'])
    return r
LOD = {'tete':900,'bras':620,'jambes':520,'jambesj':560,'chaussette':150,'collant':620,'dessous':260,'ceinture':120,'maillot':900,'short':420,'jupe':420,'chaussure':1100,'yeux':60,'sourcils':40,'h_court':620,'h_long':460,'h_queue':420,'h_chignon':260,'h_afro':760,'casquette':420,'visiere':320,'bandeau':200,'bonnet':420}
A_ = P.pop('h_afro_lo'); Q = {n: decim(n,k) for n,k in LOD.items() if n != 'h_afro'}; Q['h_afro'] = {**A_,'M':None}
HT = {'C':hd.C.tolist(),'r':hd.r.round(4).tolist(),'p0':hd.p0,'dp':hd.dp,'rim':acc.RIM}
pickle.dump(dict(hi=P,lo=Q,J=J,names=NT,par=[-1 if a=='hips' else NT.index(PAR[a]) for a in NAMES]+[NT.index('tail')],coef=COEF,hat=HT,l1=B.l1,l2=B.l2,ha=B.ha,h=H.h,eye=[EYE['L'].tolist(),EYE['R'].tolist()]),open(f'{out}/{kind}.pkl','wb'))
nt = lambda d: sum(len(p['f']) for p in d.values()); print(f'RES {kind} détaillé {nt(P)} triangles, allégé {nt(Q)} ; {time.time()-t0:.0f}s ;', {n:(len(p['v']),len(p['f'])) for n,p in P.items()})
