"""Peau du visage en haute définition (dans Blender) : couleur et relief sur le cadre vi.CADRE, sourcils brin par brin, ligne des cheveux sur toute la tête.
args : données paquets sortie corps(m|f)"""
import sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); A = sys.argv[sys.argv.index('--')+1:]
import people, visage as vi; from img import *; from mh import Fit; from rig import SOLE; from mathutils.bvhtree import BVHTree; ss,nz = vi.ss,vi.nz
import time; t0 = time.time(); dit = lambda *a: print(f'RES {time.time()-t0:.0f}s',*a,flush=True)
root, packs, out, kind = A[:4]; S = packs+'/makehuman_system_assets/x/skins/'; N = 1536; os.makedirs(out,exist_ok=True); rng = np.random.default_rng(7)
H = people.man(root) if kind=='m' else people.woman(root); o = H.o; body = o.g=='body'; y = H.v[:,1]; f = o.f[body]; ft = o.ft[body]; EY = {e: H.bones['eye.'+e][0] for e in 'LR'}
class B_: rest = lambda s: H.v+[0,SOLE,0]; W = None
from rig import group; import acc; b_ = B_(); b_.W = H.weights(group); hd = acc.Head(H,b_); C = hd.C-[0,SOLE,0]
def rast(T, n, cols):
    """interpole des colonnes par sommet de triangle : T (k,3,2) en pixels, cols (k,3,c)"""
    im = np.zeros((n,n,cols.shape[2])); ok = np.zeros((n,n),bool); lo = np.floor(T.min(1)).astype(int); hi = np.ceil(T.max(1)).astype(int)+1
    for t,c,a,b in zip(T,cols,np.maximum(lo,0),np.minimum(hi,n)):
        if (b <= a).any(): continue
        X,Y = np.meshgrid(np.arange(a[0],b[0])+.5,np.arange(a[1],b[1])+.5); d = (t[1,0]-t[0,0])*(t[2,1]-t[0,1])-(t[2,0]-t[0,0])*(t[1,1]-t[0,1])
        if abs(d) < 1e-9: continue
        u = ((X-t[0,0])*(t[2,1]-t[0,1])-(t[2,0]-t[0,0])*(Y-t[0,1]))/d; v = ((t[1,0]-t[0,0])*(Y-t[0,1])-(X-t[0,0])*(t[1,1]-t[0,1]))/d; m = (u >= -.02)&(v >= -.02)&(u+v <= 1.02)
        if m.any(): j,i = np.nonzero(m); w = np.stack([1-u[m]-v[m],u[m],v[m]],1); im[a[1]+j,a[0]+i] = w@c; ok[a[1]+j,a[0]+i] = True
    return im,ok
def comble(a, ok, r=(3,9,27,81)):
    """prolonge les bords pour éviter les coutures"""
    a = a.copy(); w = ok.astype('f4')[...,None]
    for k in r: b = blur(a*w,k); q = blur(w,k); m = (w[...,0] < .5)&(q[...,0] > 1e-3); a[m] = b[m]/q[m]; w = np.where(m[...,None],1,w)
    return a
dit('tete'); hv = y[f].min(1) > H.bones['neck01'][0][1]-.03; T0 = lambda F: np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]); L = [list(dict.fromkeys(q)) for q in f[hv].tolist()]; LU = [[dict(zip(q,t))[a] for a in dict.fromkeys(q)] for q,t in zip(f[hv].tolist(),o.t[ft[hv]].tolist())]; us = np.unique(np.concatenate(L)); mp = {a:i for i,a in enumerate(us)}
Sm,F2,U2 = vi.affiner([[mp[a] for a in q] for q in L],LU,len(us)); V = Sm(H.v[us]); F2 = np.array(F2); U2 = np.array(U2); Tr = T0(F2); n_ = np.cross(V[Tr[:,1]]-V[Tr[:,0]],V[Tr[:,2]]-V[Tr[:,0]]); Nv = np.zeros_like(V); [np.add.at(Nv,Tr[:,k],n_) for k in range(3)]; Nv = nz(Nv)
# creux : occlusion à courte portée
bt = BVHTree.FromPolygons([tuple(p) for p in V],F2.tolist()); q = rng.random((28,2)); th = np.arccos(np.sqrt(1-q[:,0]*.97)); ph = 2*np.pi*(np.arange(28)*.618+q[:,1]*.2); Dr = np.stack([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)],1); ao = np.ones(len(V)); near_ = V[:,2] > C[2]-.03
for i in np.nonzero(near_)[0]:
    n = Nv[i]; a = np.cross([0,1,0] if abs(n[1]) < .9 else [1,0,0],n); a /= np.linalg.norm(a); b = np.cross(n,a); p = V[i]+n*.0006; ao[i] = 1-sum(max(0,1-h[3]/.022) for d in Dr for h in [bt.ray_cast(tuple(p),tuple(a*d[0]+b*d[1]+n*d[2]),.022)] if h[0] is not None)/28
dit('creux'); E_ = np.concatenate([F2[:,[0,1]],F2[:,[1,2]]]); lap = np.zeros(len(V)); cnt = np.zeros(len(V)); d = V[E_[:,1]]-V[E_[:,0]]; l = np.maximum(np.linalg.norm(d,axis=1),1e-6); np.add.at(lap,E_[:,0],(d*Nv[E_[:,0]]).sum(1)/l); np.add.at(lap,E_[:,1],(-d*Nv[E_[:,1]]).sum(1)/l); np.add.at(cnt,E_[:,0],1); np.add.at(cnt,E_[:,1],1); lap /= np.maximum(cnt,1)
u0,v0,cs = vi.CADRE; P2 = lambda uv,n,c=(u0,v0,cs): np.stack([(uv[...,0]-c[0])/c[2]*n,(1-(uv[...,1]-c[1])/c[2])*n],-1); Tu = np.concatenate([U2[:,[0,1,2]],U2[:,[0,2,3]]]); inn = ((Tu-[u0,v0])/cs); sel = (inn.max((1,2)) > 0)&(inn.min((1,2)) < 1); cols = np.concatenate([V[Tr],Nv[Tr],ao[Tr][...,None],lap[Tr][...,None]],-1)
M,ok = rast(P2(Tu[sel],N),N,cols[sel]); M = comble(M,ok); pos,nor,AO,LP = M[...,:3],nz(M[...,3:6]),np.clip(blur(M[...,6:7],7),0,1),blur(M[...,7:8],5)[...,0]; X,Y_,Z_ = pos[...,0],pos[...,1],pos[...,2]
dit('cadre'); def_ = 0
def crop(p): a = read(p)[...,:3]; n = a.shape[0]; x0,x1 = u0*n,(u0+cs)*n; yy0,yy1 = (1-v0-cs)*n,(1-v0)*n; c = a[int(round(yy0)):int(round(yy1)),int(round(x0)):int(round(x1))]; return np.clip(resize(c,N),0,1)
g = lambda c,s: np.exp(-(((pos-np.asarray(c))/np.asarray(s))**2).sum(-1))
# repères
E0 = (EY['L']+EY['R'])/2; fr = V[(abs(V[:,0]) < .006)&(V[:,1] < E0[1]-.01)&(V[:,1] > E0[1]-.075)]; nez = fr[fr[:,2].argmax()]; base = crop(S+('young_caucasian_male/young_lightskinned_male_diffuse.png' if kind=='m' else 'young_caucasian_female/young_lightskinned_female_diffuse.png')); lb = lin(base); red = lb[...,0]/np.maximum(lb[...,1],.02); fz = (abs(X) < .035)&(Y_ < nez[1]-.012)&(Y_ > nez[1]-.052)&(Z_ > nez[2]-.045)&ok; tr = np.quantile(red[fz],.80); lev = blur(np.clip((red-tr*.90)/(tr*.12),0,1)[...,None]*fz[...,None],9)[...,0]; w = lev*(lev > .4); bou = np.array([0,(Y_*w).sum()/w.sum(),(Z_*w).sum()/w.sum()]); dit(kind,'nez',nez.round(4),'bouche',bou.round(4),'levres',float((lev>.5).mean().round(4)),'yeux',E0.round(4))
lev *= ss(1.25,1.0,np.sqrt((X/.030)**2+((Y_-bou[1])/.0155)**2)); front = ss(.2,.7,nor[...,2])
# sourcils : brins posés sur la peau
nb = {'m':'08','f':'03'}[kind]; Fb = Fit(f'{packs}/eyebrows01/plus/eyebrows/mindfront_eyebrows_{nb}/mindfront_eyebrows_{nb}.mhclo'); st = vi.brins(Fb.o,Fb.verts(H)); tri2 = [(Tr[i],Tu[i]) for i in range(len(Tr))]; bt3 = BVHTree.FromPolygons([tuple(p) for p in V],Tr.tolist()); q = st.reshape(-1,3); uv = np.zeros((len(q),2))
for i,p in enumerate(q):
    h,_,k,_ = bt3.find_nearest(tuple(p)); a,b,c = V[Tr[k]]; s = np.linalg.lstsq(np.array([b-a,c-a]).T,np.array(h)-a,rcond=None)[0]; uv[i] = Tu[k][0]*(1-s.sum())+Tu[k][1]*s[0]+Tu[k][2]*s[1]
px = P2(uv,N); zone = np.zeros((N,N),'f4'); q = np.clip(px.astype(int),0,N-1); zone[q[:,1],q[:,0]] = 1; zone = blur(zone[...,None],13)[...,0]; zone /= np.quantile(zone[zone > zone.max()*.05],.7); zone = np.clip(zone,0,1); BR = np.zeros((N,N)); Jx = np.stack([np.gradient(blur(pos[...,:2],7)[...,i],axis=a) for i in (0,1) for a in (1,0)],-1).reshape(N,N,2,2)
for s in (1,-1):
    jj,ii = np.nonzero((zone > .22)&(X*s > .004)&(front > .05)); xs = X[jj,ii]*s; ys = Y_[jj,ii]; x0,x1 = np.quantile(xs,[.004,.996]); B_n = 26; bi = np.clip(((xs-x0)/(x1-x0)*B_n).astype(int),0,B_n-1); lo = np.array([np.quantile(ys[bi==k],.06) if (bi==k).sum() > 8 else np.nan for k in range(B_n)]); hi = np.array([np.quantile(ys[bi==k],.94) if (bi==k).sum() > 8 else np.nan for k in range(B_n)]); gk = np.arange(B_n); okb = np.isfinite(lo); lo = np.interp(gk,gk[okb],lo[okb]); hi = np.interp(gk,gk[okb],hi[okb]); lis = lambda v: np.convolve(np.pad(v,3,'edge'),np.ones(7)/7,'valid'); lo,hi = lis(lo),lis(hi); n_ = 520 if kind=='m' else 430
    for _ in range(n_):
        u = rng.random()**.95; h = rng.beta(1.1,1.5); l_ = np.interp(u*(B_n-1),gk,lo); H_ = np.interp(u*(B_n-1),gk,hi); H_ = l_+(H_-l_)*(1 if kind=='m' else .82)*(.45+.55*float(ss(0,.12,u)))*(1-.45*float(ss(.72,1,u))); xx = x0+u*(x1-x0); yy = l_+h*(H_-l_); k = np.argmin((xs-xx)**2+(ys-yy)**2); r0 = np.array([ii[k]+rng.random(),jj[k]+rng.random()]); Ji = np.linalg.pinv(Jx[jj[k],ii[k]])
        a0 = np.radians(np.interp(u,[0,.12,.35,.7,1],[82,58,30,6,-22])+rng.normal(0,9)-h*26*(1-u)+(1-h)*8); L_ = rng.uniform(.0050,.0082)*(1-.35*float(ss(.75,1,u)))*(.8+.2*float(ss(0,.15,u))); t = np.linspace(0,1,24); an = a0-np.radians(16)*t; d = np.cumsum(np.stack([np.cos(an)*s,np.sin(an)],1)*L_/24,axis=0); c = r0+d@Ji.T; wd = (.95 if kind=='m' else .80)*(1-t)**.55+.05; kk = rng.uniform(.50,.92)*(.55+.45*float(ss(0,.10,u)))
        a_,b_ = np.floor(c.min(0)).astype(int)-3,np.ceil(c.max(0)).astype(int)+3
        if a_.min() < 0 or b_.max() >= N: continue
        gx,gy = np.meshgrid(np.arange(a_[0],b_[0])+.5,np.arange(a_[1],b_[1])+.5); d2 = np.hypot(gx[...,None]-c[:,0],gy[...,None]-c[:,1])-wd; al = np.clip(.5-d2.min(-1),0,1)*kk; q = (slice(a_[1],b_[1]),slice(a_[0],b_[0])); BR[q] = 1-(1-BR[q])*(1-al)
fond = np.clip(blur(BR[...,None],15)[...,0]*.75,0,.45); BR = np.clip(np.maximum(BR,fond)*(.92 if kind=='m' else .80),0,1)
# cheveux : ligne d'implantation adoucie par de petits cheveux
bruit = lambda n,a,b: resize(rng.random((max(2,n//a),max(2,n//b),1)).astype('f4'),n)[...,0]
def calotte(p, n): d = vi.dedans(kind,p,C); return np.clip((d+.0025+(bruit(n,3,14)-.5)*.0075+(bruit(n,2,5)-.5)*.004)/.0075,0,1)
SC = calotte(pos,N)
# ---------- relief : pores, grain, plis des lèvres ----------
mm = 1000*np.linalg.norm(np.diff(pos,axis=1),axis=-1); mm = float(np.median(mm[ok[:,1:]&(front[:,1:]>.8)])); dit('mm par pixel',round(mm,3))
joue = np.clip(g(nez+[0,.004,-.012],(.020,.026,.03))+g(nez+[.030,.004,-.03],(.024,.026,.04))+g(nez+[-.030,.004,-.03],(.024,.026,.04))+.55*g(E0+[0,.045,.02],(.05,.022,.06))+.5*g(bou+[0,-.026,0],(.022,.014,.03)),0,1.3); h_ = np.zeros((N,N),'f4'); np_ = int(N*N*mm*mm*.85); pp = (rng.random((np_,2))*(N-12)+6); r_ = rng.uniform(.20,.42,np_)/mm*.62; amp = rng.uniform(.4,1,np_)*(.35+.65*joue[pp[:,1].astype(int),pp[:,0].astype(int)])
G5 = np.arange(-4,5); gx,gy = np.meshgrid(G5,G5); ix = pp.astype(int); 
for s in range(0,np_,20000):
    j = slice(s,s+20000); d2 = (gx[None]+.5-(pp[j,0]-ix[j,0])[:,None,None])**2+(gy[None]+.5-(pp[j,1]-ix[j,1])[:,None,None])**2; np.add.at(h_,(ix[j,1][:,None,None]+gy[None],ix[j,0][:,None,None]+gx[None]),-(amp[j][:,None,None]*np.exp(-d2/(2*r_[j][:,None,None]**2))).astype('f4'))
grain = (bruit(N,2,3)+bruit(N,3,2)-1)*.55+(bruit(N,7,7)-.5)*.5+(bruit(N,22,22)-.5)*.35; pli = np.sin(X*1000*4.6+2.2*(bruit(N,30,30)-.5)*6)*lev; h_ = np.maximum(h_,-1.2)*.050+grain*.030*(1-.7*lev)+pli*.045-BR*.0; h_ = blur(h_[...,None],3)[...,0]
Ak = read(packs+'/skins02/x/skins/mindfront_aksel_skin/Aksel_Skin_NRM.png')[...,:3]; n = Ak.shape[0]; Ak = resize(Ak[int(round((1-v0-cs)*n)):int(round((1-v0)*n)),int(round(u0*n)):int(round((u0+cs)*n))],N)*2-1; lisse = 1-.9*ss(.0,.5,g(EY['L']+[0,0,.01],(.026,.022,.03))+g(EY['R']+[0,0,.01],(.026,.022,.03)))
lisse = lisse*(.25+.75*ss(bou[1]-.075,bou[1]-.045,Y_)); gy_,gx_ = np.gradient(h_); nx = -gx_/mm*1.15+Ak[...,0]*.32*lisse; ny = gy_/mm*1.15+Ak[...,1]*.32*lisse; gras = np.clip(.30+.42*g(nez+[0,.012,-.01],(.014,.030,.03))+.30*g(E0+[0,.050,.02],(.034,.020,.05))+.18*joue+.55*lev+.25*g(bou+[0,-.026,0],(.016,.010,.03))-.6*np.maximum(BR,SC)+(bruit(N,5,5)-.5)*.10,0,1)
if kind == 'm': write(f'{out}/visage_n.webp',resize(np.stack([nx*.5+.5,ny*.5+.5,gras],-1),1024),88); dit('relief',os.path.getsize(f'{out}/visage_n.webp')//1024,'Ko')
dit('relief')
def peindre(src, sombre):
    a = lin(crop(src)); lum = a@np.array([.35,.5,.15]); ch = a/np.maximum(lum,.01)[...,None]; okk = (ok&(np.maximum(BR,SC) < .3)&(lev < .2)); w = okk.astype('f4')[...,None]; mo = lambda im,r: blur(im*w,r)/np.maximum(blur(w,r),1e-3); med = np.median(lum[okk&(front>.6)]); chm = np.median(ch[okk&(front>.6)],axis=0)
    # teinte régulière : les taches de la photo d'origine sont estompées, les zones du visage sont redonnées ensuite
    lg = mo(lum[...,None],121)[...,0]; fin = lum/np.maximum(mo(lum[...,None],25)[...,0],.01); L_ = med*(np.clip(lg/med,.6,1.3)**.30)*np.clip(fin,.78,1.15)**.75; c = L_[...,None]*(chm*.80+.20*np.clip(mo(ch,61),0,3)); k = 1. if not sombre else .55
    m = lambda z,col,q: np.exp(np.log(np.array(col))[None,None]*(np.clip(z,0,1)*q*k)[...,None])
    c = c*m(g(nez+[.034,-.002,-.030],(.021,.017,.04))+g(nez+[-.034,-.002,-.030],(.021,.017,.04)),(1.03,.80,.78),.85 if kind=='f' else .7)*m(g(nez+[0,.0,-.004],(.015,.013,.02)),(1.03,.80,.78),.75)*m(g(bou+[0,-.027,0],(.016,.011,.03)),(1.02,.88,.86),.5)*m(ss(.066,.078,abs(X))*ss(.05,.03,abs(Y_-E0[1]+.015)),(1.05,.80,.76),.8)
    c = c*m(g(E0+[0,.052,.02],(.050,.022,.06)),(1.03,1.02,.93),.8)
    for e,s in (('L',1),('R',-1)):  # paupières et cernes, à peine
        c = c*m(g(EY[e]+[0,.010,.012],(.019,.0062,.02)),(.86,.74,.70),.62 if kind=='m' else .85)*m(g(EY[e]+[-s*.006,-.0135,.010],(.016,.0060,.02)),(.93,.82,.86),.55)*m(g(EY[e]+[-s*.0165,-.002,.006],(.0040,.0040,.01)),(1.05,.70,.66),.8)
    if kind == 'm':  # barbe rasée du matin
        zb = np.clip(ss(nez[1]-.006,nez[1]-.016,Y_+.55*np.maximum(abs(X)-.028,0)*-1)*ss(.0,.006,.080-abs(X))*(1-.0*X),0,1)*ss(C[2]-.02,C[2]+.02,Z_)*ss(bou[1]-.095,bou[1]-.060,Y_)*(1-ss(.15,.5,lev))*(1-.65*(g(nez+[.040,-.012,-.03],(.020,.016,.05))+g(nez+[-.040,-.012,-.03],(.020,.016,.05)))); zb = blur(zb[...,None],31)[...,0]; po = np.clip((bruit(N,2,2)-.60)*4,0,1); zb = blur(zb[...,None],61)[...,0]; c = c*m(zb,(.86,.845,.86),.42)*(1-(.13*zb*po)[...,None])
    ref = np.median(c[okk&(front>.6)],axis=0); lv = ref*(np.array([.86,.50,.48]) if kind=='f' else np.array([.80,.565,.53])); 
    if sombre: lv = ref*np.array([.98,.80,.86])
    gl = (.90+.20*bruit(N,3,9))*(1-.16*ss(bou[1]+.0012,bou[1]+.004,Y_)); c = c*(1-lev*.80)[...,None]+(lv*gl[...,None])*(lev*.80)[...,None]
    c = c*(1-.10*(bruit(N,44,44)-.5)-.08*(bruit(N,11,11)-.5)-.05*(bruit(N,3,3)-.5))[...,None]*np.array([1,1,1.])
    cr = np.clip(AO[...,0],0,1); c = c*np.stack([cr**.55,cr**.85,cr**.95],-1)*np.clip(1-LP*.55*ss(bou[1]-.075,bou[1]-.045,Y_),.80,1.10)[...,None]
    # ombre au ras des cils
    for t,q in ((cil_h,.62),(cil_b,.26)): c = c*(1-q*t)[...,None]
    a0 = lin(crop(src)); wo = ok.astype('f4')[...,None]; a0 = blur(a0*wo,33)/np.maximum(blur(wo,33),1e-3); bord = np.minimum(np.arange(N)[None],np.minimum(np.arange(N)[:,None],np.arange(N)[::-1][:,None])); w = ss(12,150,bord)[...,None]*ss(C[2]-.045,C[2]-.005,Z_)[...,None]; q0 = a0*np.clip(1-.0*SC,0,1)[...,None]
    if sombre: q0 = q0*(1-SC[...,None])+ref*.8*SC[...,None]
    return np.clip(srgb(np.clip(c*w+q0*(1-w),0,1)),0,1)
# racines des cils
Fc = Fit(packs+'/eyelashes01/plus/eyelashes/mindfront_eyelashes_01/mindfront_eyelashes_01.mhclo'); ra = vi.brins(Fc.o,Fc.verts(H))[:,0]; cil_h,cil_b = np.zeros((N,N)),np.zeros((N,N))
for tgt,hh in ((cil_h,1),(cil_b,0)):
    p = np.array([r for r in ra if (r[1] > EY['L'][1]-.0015) == bool(hh)]); lo = np.array([bt3.find_nearest(tuple(x))[0][:] for x in p]); zx = (abs(abs(X)-EY['L'][0]) < .024)&(abs(Y_-EY['L'][1]) < .02)&(Z_ > EY['L'][2]-.01); jj,ii = np.nonzero(zx); Q = pos[jj,ii]; dm = np.full(len(Q),9.); 
    for s in range(0,len(lo),24): dm = np.minimum(dm,np.linalg.norm(Q[:,None]-lo[s:s+24][None],axis=-1).min(1))
    tgt[jj,ii] = np.exp(-(dm/(.0010 if hh else .0008))**2)
dit('cils'); SRC = {1:S+('young_caucasian_male/young_lightskinned_male_diffuse.png' if kind=='m' else 'young_caucasian_female/young_lightskinned_female_diffuse.png'),2:S+('young_african_male/young_darkskinned_male_diffuse.png' if kind=='m' else 'young_african_female/young_darkskinned_female_diffuse.png')}
for i in (1,2): c = peindre(SRC[i],i==2); al = 1-.5*np.maximum(SC,BR); write(f'{out}/visage_{kind}{i}.webp',np.concatenate([c,al[...,None]],-1),86); dit(kind,i,os.path.getsize(f'{out}/visage_{kind}{i}.webp')//1024,'Ko')
# même ligne de cheveux sur l'image du corps entier
n = 2048; M,ok = rast(np.stack([Tu[...,0]*n,(1-Tu[...,1])*n],-1),n,V[Tr]); M = comble(M,ok,(3,9)); sc = calotte(M,n)*np.clip(blur(ok.astype('f4')[...,None],5)[...,0]*2,0,1); np.save(f'{out}/calotte_{kind}.npy',sc.astype('f2')); dit('calotte',float(sc.mean().round(4)))
