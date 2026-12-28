"""Mèches, boucles et tissu pour l'appli ; planche réduite (peaux avec leur visage, cheveux, yeux) pour les autres coureurs.
args : paquets textures sortie dossier-de-peau_visage"""
import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from img import *
from visage import CADRE; packs, ph, out, vis_ = sys.argv[1:5]; A = packs+'/makehuman_system_assets/x/'; P = {}
def hair(name, path, n, k=1.):
    a = resize(read(A+path),n); al = np.clip(a[...,3:],0,1) if a.shape[2] > 3 else np.ones((n,n,1)); l = lin(a[...,:3])@np.array([.35,.45,.2]); l = l[...,None]; m = al > .5; q = np.percentile(l[m],[8,50,96]); x = np.clip((l-q[0]*.6)/(q[2]-q[0]*.6),0,1.15)**k; x *= .50/max(x[m].mean(),1e-3); x = np.clip(x,0.02,1)
    w = al+1e-4; f = x
    for r in (5,17,65): b = blur(x*w,r)/np.maximum(blur(w,r),1e-5); f = np.where(al>.25,x,b) if r==5 else np.where(blur(al,5)>.02,f,b)
    f = srgb(np.clip(f,0,1)); P[name] = np.concatenate([f,f,f,al],-1); print(name,'percentiles',q.round(3),'alpha moyen',float(al.mean().round(3)))
hair('court','hair/short02/short02_diffuse.png',1024,.9); hair('long','hair/ponytail01/ponytail01_diffuse.png',1024,.85); 
# queue de cheval : mèches plus marquées (elles suivent la hauteur de l'image)
rng = np.random.default_rng(5); L = P['long']; n = L.shape[0]; X = np.arange(n); Yv = np.arange(n)[:,None]; q = rng.random((1,n,1)); s = sum((blur(np.repeat(q,3,0) if r==0 else np.repeat(rng.random((1,n,1)),3,0),2*r+1)[1:2]-.5)*w for r,w in ((1,.9),(3,1.6),(8,2.4))); s = s[0,:,0]; warp = (X[None]+3.5*np.sin(Yv/61.)+2*np.sin(Yv/23.+X[None]/90.)).round().astype(int)%n; m = np.clip((Yv/n-.50)/.03,0,1); g_ = np.clip(1+s[warp]*1.5,.30,1.55); lv = lin(L[...,0]); L[...,:3] = srgb(np.clip(lv*(1-m)+np.minimum(lv,.62)*g_*m,0,1))[...,None]
# afro : tuile de boucles, l'opacité donne la hauteur de chaque boucle
def curls(n=512, k=2300, seed=4):
    rng = np.random.default_rng(seed); H = np.zeros((n,n)); C = np.full((n,n),.18)
    for h in np.sort(rng.random(k)**1.15):
        r = rng.uniform(9,24); a0 = rng.uniform(0,6.283); L_ = rng.uniform(2.2,6.0)*(1 if rng.random()<.5 else -1); c = rng.random(2)*n; u = np.linspace(0,1,int(abs(L_)*r*1.3)+4); a = a0+L_*u; rr = r*(1-.35*u); b = rng.uniform(.36,.74); th = rng.uniform(1.1,2.1); z = h*(.45+.55*np.sin(np.pi*np.clip(u*1.05,0,1))); R_ = int(th+1.5); dy,dx = np.mgrid[-R_:R_+1,-R_:R_+1]
        px,py = c[0]+rr*np.cos(a),c[1]+rr*np.sin(a); ix,iy = np.floor(px).astype(int),np.floor(py).astype(int); X = (ix[:,None,None]+dx); Y = (iy[:,None,None]+dy); d = np.hypot(X+.5-px[:,None,None],Y+.5-py[:,None,None]); q = np.clip(1.25-d/th,0,1); hh = z[:,None,None]*np.minimum(q*1.6,1); X,Y = X%n,Y%n; o = np.argsort(hh.ravel()); yy,xx,hh,cc = Y.ravel()[o],X.ravel()[o],hh.ravel()[o],(b*(.45+.55*np.sqrt(q))*(.8+.35*z[:,None,None])).ravel()[o]; ok = hh > H[yy,xx]; H[yy[ok],xx[ok]] = hh[ok]; C[yy[ok],xx[ok]] = cc[ok]
    H = H/np.quantile(H,.995); print('afro couverture',[(t,round(float((H>t).mean()),2)) for t in (.1,.3,.5,.7,.9)]); return np.concatenate([np.repeat(srgb(np.clip(C,0,1))[...,None],3,-1),np.clip(H,0,1)[...,None]],-1)
P['afro'] = curls()
write(f'{out}/chev_afro.webp',P['afro'],64)
def meches(n=1024, c=8, seed=9):
    """planche de mèches, racine en haut : colonnes 0-1 pleines (chignon), 2-5 fournies, 6-7 clairsemées"""
    rng = np.random.default_rng(seed); w = n//c; C,A,Z = np.full((n,n),.34),np.zeros((n,n)),np.zeros((n,n)); X = np.arange(w)[None]+.5; t = (np.arange(n)[:,None]+.5)/n
    for k in range(c):
        plein,fin = k < 2,k > 5; m = 150 if plein else 26 if fin else 74; o = slice(k*w,k*w+w); ph = rng.uniform(0,6.28,2)
        for i in range(m):
            x0 = rng.uniform(-4,w+4) if plein else w*(.5+(rng.beta(1.6,1.6)-.5)*(.86 if not fin else .92)); L = 9. if plein else rng.uniform(.52,1.0)**.8; dv = rng.normal(0,5 if plein else 9)*(1.6 if fin else 1); am = rng.normal(0,3.); fr = rng.uniform(3,7); xx = x0+dv*t+am*np.sin(fr*t+ph[0]+i*.13)*t; xx = xx if plein else np.clip(xx,3.5,w-3.5); e = np.clip((L-t)/.30,0,1)**.7; th = rng.uniform(.75,1.7)*(1.25 if plein else 1)*(.35+.65*e)*(t < L); q = np.clip(th+.5-abs(X-xx),0,1); z = rng.random(); lu = np.exp(rng.normal(-.86,.34))*(.72+.28*np.clip(1-abs(X-xx)/np.maximum(th,.4),0,1))*(.80+.30*np.sin(np.pi*np.clip(t*1.05,0,1)))
            a = q*np.clip(t/.012,0,1); d = (a > .35)&(z > Z[:,o]); C[:,o] = np.where(a > 0,np.where(z >= Z[:,o],C[:,o]*(1-a)+lu*a,C[:,o]),C[:,o]); Z[:,o] = np.where(d,z,Z[:,o]); A[:,o] = 1-(1-A[:,o])*(1-a)
        if plein: A[:,o] = 1
    return np.concatenate([np.repeat(srgb(np.clip(C,.02,1))[...,None],3,-1),A[...,None]],-1)
M_ = meches(); write(f'{out}/meches.webp',M_,80); print('mèches',os.path.getsize(f'{out}/meches.webp')//1024,'Ko',[round(float(M_[:,k*128:k*128+128,3].mean()),2) for k in range(8)])
e = resize(read(A+'eyes/materials/brown_eye.png')[...,:3],512); h = 512; eb = resize(read(A+'eyebrows/eyebrow001/eyebrow001.png'),h); import glob; lp = [p for p in glob.glob(A+'eyelashes/eyelashes01/*.png')]; print(lp); el = resize(read(lp[0]),h)
g = lambda a: np.concatenate([np.repeat(np.clip(srgb(lin(np.clip(a[...,:3],0,1)).mean(-1,keepdims=True)*1.),0,1),3,-1),a[...,3:4]],-1); V = np.zeros((1024,1024,4)); V[:h,:h,:3] = e; V[:h,:h,3] = 1; V[:h,h:] = g(eb); V[h:,:h] = g(el); V[h:,h:] = 1
# planche des autres coureurs
F = np.zeros((1024,2048,4)); 
for i,k in enumerate(('m1','m2','f1','f2')): s = read(f'{out}/peau_{k}.webp'); n = s.shape[0]; x0,y0,c_ = int(round(CADRE[0]*n)),int(round((1-CADRE[1]-CADRE[2])*n)),int(round(CADRE[2]*n)); c_ = min(c_,n-x0); s[y0:y0+c_,x0:x0+c_] = np.clip(resize(read(f'{vis_}/visage_{k}.webp'),c_),0,1); F[(i//2)*512:(i//2)*512+512,(i%2)*512:(i%2)*512+512] = np.clip(resize(s,512),0,1)
for i,k in enumerate(('court','long','afro')): F[(i//2)*512:(i//2)*512+512,1024+(i%2)*512:1024+(i%2)*512+512] = np.clip(resize(P[k],512),0,1)
F[512:,1536:] = np.clip(resize(V,512),0,1); write(out+'/foule.webp',F,84); print('foule',os.path.getsize(out+'/foule.webp')//1024,'Ko')
b = ph+'/bi_stretch/'; f = {k:[x for x in os.listdir(b) if k in x][0] for k in ('nor','diff')}; N = resize(read(b+f['nor'])[...,:3],512); d = resize(read(b+f['diff'])[...,:3],512).mean(-1,keepdims=True); d = np.clip(.5+(d-d.mean())/max(d.std(),1e-4)*.13,0,1); write(out+'/tissu.webp',np.concatenate([N[...,:2],d],-1),88); print('tissu',os.path.getsize(out+'/tissu.webp')//1024,'Ko')
