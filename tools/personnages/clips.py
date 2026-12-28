"""Cycles prêts pour l'appli : rotations locales du haut du corps, bassin, chevilles, axes des genoux."""
import numpy as np, os, sys, json
from pose import *; import gait
SETS = {'marche35':['35_01','35_05'],'marche16':['16_15'],'marche07':['07_01'],'marche08':['08_01'],'trot16':['16_35','16_36'],'trot02':['02_03'],'course35a':['35_17','35_18'],'course35b':['35_20','35_22','35_24','35_26'],'course09':['09_02','09_03','09_04','09_05','09_06','09_07','09_08','09_09'],'course16':['16_45','16_46']}
# tangage moyen voulu (degrés, + vers le haut) : bassin, lombaires, dos, thorax, cou, tête
MARCHE = (-4,-4,-4,-3,-6,-3); COURSE = (-8,-10,-10,-9,-9,-4); VITE = (-10,-13,-13,-12,-11,-4)
SRC = ['Hips','LowerBack','Spine','Spine1',None,'Head']
# où regarde la paume gauche : en course pouce vers le haut, en marche vers la cuisse
PAUME = {True: None, False: np.array([-.93,-.08,-.36])}
def upper(c, post):
    r = c['r']; n = len(r['Hips']); inv = lambda R: np.swapaxes(R,-1,-2); W = {}; src = {}
    for b,s,m in zip(['hips','spine1','spine2','chest','neck','head'], SRC, post):
        R = r[s] if s else ortho(r['Neck']+r['Neck1']); src[b] = R; cur = np.degrees(pitch(R)).mean(); W[b] = rx(np.full(n, D(cur-m)))@R
    L = {'hips': W['hips'], 'spine1': inv(W['hips'])@W['spine1'], 'spine2': inv(W['spine1'])@W['spine2'], 'chest': inv(W['spine2'])@W['chest'], 'neck': inv(W['chest'])@W['neck'], 'head': inv(W['neck'])@W['head']}
    for e,s,m,ph in (('L','Left',np.eye(3),0),('R','Right',M3,0)):
        g = lambda R: m@R@m; chs = g(src['chest']); wc = g(W['chest']); Q = inv(chs)@g(r[s+'Shoulder']); cl = part(np.linalg.inv(mean(Q))@Q,.8); wcl = wc@cl
        A = wc@inv(chs)@g(r[s+'Arm'])@CARM; Fo = wc@inv(chs)@g(r[s+'ForeArm'])@CFORE; Fo = paume(Fo,PAUME[c['duty']<.45]); q = inv(g(r[s+'ForeArm']))@g(r[s+'Hand']); q = part(np.linalg.inv(mean(q))@q,.45); ha = CFORE.T@q@CFORE
        S1,T1 = swing(inv(wcl)@A,U); S2,T2 = swing(inv(A)@Fo,F); a1 = S1@part(T1,.4); f1 = S2@part(T2,.35)
        loc = {'clav': cl, 'arm1': a1, 'arm2': inv(a1)@inv(wcl)@A, 'fore1': f1, 'fore2': inv(f1)@inv(A)@Fo, 'hand': ha}
        for k,R in loc.items(): L[k+e] = m@R@m
        W['arm'+e] = m@A@m; W['fore'+e] = m@Fo@m
    return L, W, src
def legs(c):
    p,r,Lg = c['p'],c['r'],c['L']; ha = HA*Lg/.9; mid = (p['LeftUpLeg']+p['RightUpLeg'])/2*Lg; hw = np.linalg.norm(p['LeftUpLeg'][0]-p['RightUpLeg'][0])/2
    hs = np.array([np.cos(D(20)),np.sin(D(20)),0]); hl = np.einsum('nij,j->ni', r['LeftUpLeg'], hs)
    n = len(mid); half = lambda X: np.roll(X,n//2,0)
    o = np.array([mid[:,0].mean(),0,mid[:,2].mean()]); pel = mid-o; pel[:,1] += c['dyhip']-ha
    an = c['ankle']-o; an[:,1] -= ha; out = {'pelvis': pel/Lg, 'ankleL': an/Lg, 'footL': c['foot'], 'toeL': c['toe'], 'kneeL': hl, 'ankleR': half(an@M3)/Lg, 'footR': half(M3@c['foot']@M3), 'toeR': half(c['toe']), 'kneeR': half(hl)*[1,-1,-1]}
    return out
def soft(G, a=.965, b=.03):
    """la jambe ne se verrouille jamais : distance hanche-cheville adoucie près de l'extension"""
    for e in 'LR':
        s = 1 if e=='L' else -1; h = G['pelvis']+np.array([s*.105,0,0]); d = G['ankle'+e]-h; r = np.linalg.norm(d,axis=1); q = np.where(r>a, a+b*np.tanh((r-a)/b), r); G['ankle'+e] = h+d*(q/r)[:,None]
def build(cmu, name, post=None, files=None):
    c = gait.clip(cmu, files or SETS[name], .9); Lg = .9; run = c['duty'] < .45
    # hauteur du bassin : les longueurs de jambe de la capture, posées sur nos pieds
    st = np.arange(int(c['duty']*gait.N*.15), int(c['duty']*gait.N*.6)); c['dyhip'] = float(np.median((c['ankle']-c['p']['LeftFoot']*Lg)[st,1]))
    post = post or (MARCHE if not run else VITE if c['v']*3.6 > 14.5 else COURSE); L,W,src = upper(c, post); G = legs(c)
    for k in G: G[k] = np.asarray(G[k])
    G['pelvis'][:,2] -= (.036 if run else .008); G['pelvis'][:,1] += (0 if run else .022); soft(G); return dict(name=name, T=c['T'], v=c['v']/Lg, duty=c['duty'], L=L, W=W, G=G, post=post, src={k: float(np.degrees(pitch(x)).mean()) for k,x in src.items()}, c=c)
def pose_debout(cmu, n=128):
    """debout, détendu : respiration, léger balancement, regard qui se promène"""
    W = build(cmu,'marche35'); t = np.arange(n)/n*2*np.pi; one = lambda R: np.broadcast_to(R,(n,3,3)).copy(); L = {}; s,c = np.sin,np.cos; I = np.zeros(n)
    # bras le long du corps, coude à peine fléchi, paume vers la cuisse
    u = nz(np.array([.17,-1,-.035])); f = nz(np.array([.055,-1,.17])); A = fmap(U,HG,u,nz(np.cross(u,f))); Fo = fmap(F,P,f,np.array([-.93,0,-.36])); Ha = fmap(HD,P,nz(f+[-.05,0,.02]),np.array([-.93,0,-.36])); inv = np.transpose
    for e,m in (('L',np.eye(3)),('R',M3)):
        cl = m@mean(W['L']['clav'+e])@m; S1,T1 = swing(inv(cl)@A,U); S2,T2 = swing(inv(A)@Fo,F); a1 = S1@part(T1,.4); f1 = S2@part(T2,.35)
        for k,R in {'clav':cl,'arm1':a1,'arm2':inv(a1)@inv(cl)@A,'fore1':f1,'fore2':inv(f1)@inv(A)@Fo,'hand':inv(Fo)@Ha}.items(): L[k+e] = one(m@R@m)
    br = s(2*t); sw = s(t); L['hips'] = rx(I+D(1.5))@rz(D(.9)*sw); L['spine1'] = rx(I+D(1.)-D(.3)*br)@rz(-D(.5)*sw); L['spine2'] = rx(I+D(.5)-D(.4)*br)@rz(-D(.4)*sw); L['chest'] = rx(I-D(1.)-D(.6)*br); L['neck'] = rx(I+D(3)+D(.5)*br)@ry(D(3.)*s(t+.6)+D(1.2)*s(3*t)); L['head'] = rx(I-D(3)+D(.6)*s(2*t+1))@ry(D(4.5)*s(t+.4)+D(1.5)*s(3*t+.5))@rz(D(.8)*s(t))
    for e,g in (('L',1),('R',-1)): L['clav'+e] = rz(g*(D(.5)+D(.7)*br))@L['clav'+e]; L['arm1'+e] = rz(g*(-D(1.)-D(.8)*br))@L['arm1'+e]
    G = {}; ax = .128; zf = {'L':.022,'R':-.030}; px = .011*sw
    for e,g in (('L',1),('R',-1)): y = D(9)*g; G['ankle'+e] = np.stack([I+g*ax,I,I+zf[e]],1); G['foot'+e] = one(ry(np.array(y))); G['toe'+e] = I; G['knee'+e] = np.broadcast_to(ry(np.array(y*.7))@X,(n,3)).copy()
    G['pelvis'] = np.stack([px,.982-.5*px**2-.0012*(1-c(2*t)),I-.006+.003*s(2*t+.4)],1); return dict(name='debout',T=8.,v=0.,duty=1.,L=L,G=G,post=None)
# ---------- cinématique (la même que dans l'appli) ----------
class Body:
    def __init__(s, H):
        s.H = H; s.J = joints(H); s.W = H.weights(group); j = lambda n: s.J[IX[n]]; s.l1 = np.linalg.norm(j('shinL')-j('thighL')); s.l2 = np.linalg.norm(j('footL')-j('shinL')); s.Lg = s.l1+s.l2; s.ha = j('footL')[1]
        s.mid = (j('thighL')+j('thighR'))/2; s.fr = {}
        for e in 'LR':
            for a,b in (('thigh','shin'),('shin','foot')): s.fr[a+e] = frame(j(b+e)-j(a+e), X)
    def solve(s, L, G, i, k=1., grade=0.):
        """-> matrices monde (rotation, position) de chaque os à l'échantillon i"""
        n = len(NAMES); R = np.zeros((n,3,3)); P = np.zeros((n,3)); j = lambda a: s.J[IX[a]]
        R[0] = L['hips'][i]; hp = G['pelvis'][i]*s.Lg*[1,1,k]+[0,s.ha,0]; P[0] = hp-R[0]@(s.mid-j('hips'))
        for a in NAMES[1:]:
            if a[:-1] in ('thigh','shin','foot','toe'): continue
            p = IX[PAR[a]]; b = IX[a]; R[b] = R[p]@(L[a][i] if a in L else np.eye(3)); P[b] = P[p]+R[p]@(s.J[b]-s.J[p])
        s.over = 0
        for e in 'LR':
            t,sh,f,to = (IX[q+e] for q in ('thigh','shin','foot','toe')); P[t] = P[0]+R[0]@(s.J[t]-s.J[0]); A = G['ankle'+e][i]*s.Lg*[1,1,k]+[0,s.ha,0]; d = A-P[t]; l = np.linalg.norm(d); m = (s.l1+s.l2)*.999; s.over = max(s.over,l/m); l = min(l,m); d = d/np.linalg.norm(d); h = G['knee'+e][i]; h = nz(h-(h@d)*d); al = np.arccos(np.clip((s.l1**2+l*l-s.l2**2)/(2*s.l1*l),-1,1)); td = d*np.cos(al)+np.cross(d,h)*np.sin(al); K = P[t]+td*s.l1; A2 = P[t]+d*l
            R[t] = frame(td,h)@s.fr['thigh'+e].T; P[sh] = K; R[sh] = frame(A2-K,h)@s.fr['shin'+e].T; P[f] = A2; R[f] = G['foot'+e][i]; R[to] = R[f]@rx(np.array(-G['toe'+e][i])); P[to] = P[f]+R[f]@(s.J[to]-s.J[f])
        return R,P
    def skin(s, v, W, R, P):
        T = P-np.einsum('bij,bj->bi',R,s.J); return np.einsum('vb,bij,vj->vi',W,R,v,optimize=True)+W@T
    def rest(s): return s.H.v+[0,SOLE,0]
