"""Range les deux coureurs et les cycles de foulée dans un seul fichier compact. args : exp captures sortie [sans-foulees]"""
import sys, os, json, gzip, pickle, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import clips; from rig import NAMES
exp, cmu, out = sys.argv[1:4]; blob = bytearray(); S = 16000
def add(a):
    while len(blob)%4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return o
def soa(a, t, delta=True):
    """canaux séparés, différences successives (se compresse mieux)"""
    a = np.asarray(a); a = a.reshape(len(a),-1).T; u = {'int16':np.int32,'uint16':np.int32,'int8':np.int32,'uint8':np.int32,'uint32':np.int64}[t]; b = a.astype(u); d = np.diff(b,axis=1,prepend=0) if delta else b; w = np.dtype(t); d = np.mod(d,2**(8*w.itemsize)).astype(w.str.replace('i','u')); return add(d.reshape(-1))
def split(p):
    """un sommet par couple (sommet, uv, zone)"""
    F,U,z = p['f'],np.round(np.clip(p['uv'],0,1)*65535).astype(int),p['z']; k = np.stack([F.reshape(-1),U[...,0].reshape(-1),U[...,1].reshape(-1),np.repeat(z,3)],1); u,first,inv = np.unique(k,axis=0,return_index=True,return_inverse=True); inv = inv.reshape(-1); o = np.argsort(first,kind='stable'); rk = np.empty(len(o),int); rk[o] = np.arange(len(o)); return u[o],rk[inv].reshape(-1,3)
def order(F, v):
    """triangles rangés de proche en proche"""
    c = v[F].mean(1); q = np.floor((c-c.min(0))/max(np.ptp(c,axis=0).max(),1e-6)*63).astype(int); m = np.zeros(len(F),int)
    for b in range(6):
        for a in range(3): m |= ((q[:,a]>>b)&1)<<(3*b+a)
    return np.argsort(m,kind='stable')
def part(p, name):
    q = np.arange(len(p['f'])) if p.get('ordre') else order(p['f'],p['v']); p = {**p,'f':p['f'][q],'uv':p['uv'][q],'z':p['z'][q]}; k,F = split(p); ix = k[:,0]; W = p['W'][ix]; top = np.argsort(-W,axis=1)[:,:4]; w = np.take_along_axis(W,top,1); w /= w.sum(1,keepdims=True); b = np.round(w*255).astype(int); b[:,0] += 255-b.sum(1); top = np.where(b>0,top,0); n = len(ix); h = dict(n=n,t=len(F))
    h['p'] = soa(np.round(p['v'][ix]*S),'int16'); h['no'] = soa(np.round(p['N'][ix]*127),'int8'); h['uv'] = soa(k[:,1:3],'uint16'); h['bi'] = soa(top,'uint8'); h['bw'] = soa(b,'uint8'); h['z'] = soa(k[:,3:4],'uint8'); h['ao'] = soa(np.round(p['ao'][ix]*255)[:,None],'uint8'); h['i'] = soa(F.reshape(-1,1),'uint16')
    if p.get('M') is not None:
        a,b = p['M']; sa = np.maximum(abs(a).reshape(len(a),-1).max(1),1e-9); sb = np.maximum(abs(b).reshape(len(b),-1).max(1),1e-9); h['m'] = len(a); h['ms'] = [float(f'{x:.5g}') for x in sa]; h['ns'] = [float(f'{x:.5g}') for x in sb]; h['mp'] = soa(np.concatenate([np.round(x[ix]/s*127) for x,s in zip(a,sa)],1),'int8'); h['mn'] = soa(np.concatenate([np.round(x[ix]/s*127) for x,s in zip(b,sb)],1),'int8')
    return h
def quat(R):
    """matrices -> quaternions continus (x,y,z,w)"""
    q = np.empty(R.shape[:-2]+(4,)); t = np.trace(R,axis1=-2,axis2=-1); q[...,3] = np.sqrt(np.maximum(0,1+t))/2; q[...,0] = np.copysign(np.sqrt(np.maximum(0,1+R[...,0,0]-R[...,1,1]-R[...,2,2]))/2,R[...,2,1]-R[...,1,2]); q[...,1] = np.copysign(np.sqrt(np.maximum(0,1-R[...,0,0]+R[...,1,1]-R[...,2,2]))/2,R[...,0,2]-R[...,2,0]); q[...,2] = np.copysign(np.sqrt(np.maximum(0,1-R[...,0,0]-R[...,1,1]+R[...,2,2]))/2,R[...,1,0]-R[...,0,1]); q /= np.linalg.norm(q,axis=-1,keepdims=True)
    for i in range(1,len(q)):
        if q[i]@q[i-1] < 0: q[i] = -q[i]
    return q
ROT = [a for a in NAMES if a[:-1] not in ('thigh','shin','foot','toe') and a != 'tail']; N = 64
head = dict(rot=ROT,n=N,clips=[],body={},doigts=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/doigts.json'))); 
CL = [clips.pose_debout(cmu)]+[clips.build(cmu,c) for c in clips.SETS]
def clip(K):
    s = slice(None,None,128//N); a = [quat(K['L'][r][s])*32767 for r in ROT]+[quat(K['G']['foot'+e][s])*32767 for e in 'LR']+[K['G'][k][s]*16384 for k in ('pelvis','ankleL','ankleR','kneeL','kneeR')]+[K['G']['toe'+e][s][:,None]*8192 for e in 'LR']
    A = np.concatenate(a,1); assert abs(A).max() < 32768, (K['name'],abs(A).max()); return dict(name=K['name'],T=round(K['T'],4),v=round(K['v'],4),duty=round(K['duty'],3),o=soa(np.round(A),'int16'),w=A.shape[1])
head['clips'] = [clip(K) for K in CL]
for k in 'mf':
    d = pickle.load(open(f'{exp}/{k}.pkl','rb')); r = lambda a,n=4: np.round(a,n).tolist(); b = dict(nb=d['nb'],axe=r(d['axe']),j=r(d['J'],5),names=d['names'],par=d['par'],l1=round(float(d['l1']),5),l2=round(float(d['l2']),5),ha=round(float(d['ha']),5),h=round(float(d['h']),4),ro=r(d['ro'],5),eye=r(np.array(d['eye']),5),hat=d['hat'],coef={n:{q:r(c,3) for q,c in v.items()} for n,v in d['coef'].items()},hi={},lo={})
    for l in ('hi','lo'):
        a0 = len(blob)
        for n,p in d[l].items(): b[l][n] = part(p,n)
        print(k,l,(len(blob)-a0)//1024,'Ko bruts')
    head['body'][k] = b
J = json.dumps(head,separators=(',',':')).encode(); J += b' '*((4-len(J)%4)%4); raw = np.array([len(J)],'<u4').tobytes()+J+bytes(blob); z = gzip.compress(raw,9); open(out,'wb').write(z); print('total',len(raw)//1024,'Ko ->',len(z)//1024,'Ko ; en-tête',len(J)//1024,'Ko')
