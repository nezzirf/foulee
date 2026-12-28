"""Patrons des vêtements, coupés à partir d'objets MakeHuman (CC0) et mis à l'aise. Repère appli."""
import numpy as np, bmesh, bpy; import pose; from mh import Fit; from rig import group, NAMES, IX, SOLE
def comps(f, n):
    p = np.arange(n)
    def g(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for q in f:
        for b in q[1:]:
            x,y = g(q[0]),g(b)
            if x != y: p[x] = y
    return np.array([g(i) for i in range(n)])
def pick(H, mhclo, which):
    """une pièce d'un ensemble : positions, faces, uv, poids"""
    F = Fit(mhclo); v = pose.fitted(H,F)+[0,SOLE,0]; c = comps(F.o.f, len(F.o.v)); u,n = np.unique(c,return_counts=True); big = u[n>300]; big = sorted(big, key=lambda j: -v[c==j][:,1].mean()); s = c==big[which]
    ix,w = F.near(); w = np.clip(w,0,None); w /= np.maximum(w.sum(1,keepdims=True),1e-9); W = np.einsum('nk,nkb->nb',w,H.weights(group)[ix]); keep = s[F.o.f].all(1); mp = np.cumsum(s)-1
    return v[s], mp[F.o.f[keep]], [[F.o.t[b] for b in q] for q in F.o.ft[keep]], W[s]
def to_bm(v, f, uv, W):
    bm = bmesh.new(); dl = bm.verts.layers.deform.verify(); ul = bm.loops.layers.uv.new(); vs = []
    for p,w in zip(v,W):
        x = bm.verts.new(p); vs.append(x)
        for i in np.nonzero(w>1e-4)[0]: x[dl][int(i)] = float(w[i])
    for q,t in zip(f,uv):
        a = list(dict.fromkeys(q.tolist()))
        if len(a) < 3: continue
        try: fc = bm.faces.new([vs[i] for i in a])
        except ValueError: continue
        d = dict(zip(q.tolist(),t))
        for l,i in zip(fc.loops,a): l[ul].uv = d[i]
    bm.normal_update(); return bm
def from_bm(bm, nw=None):
    bm.verts.index_update(); bm.normal_update(); dl = bm.verts.layers.deform.active; ul = bm.loops.layers.uv.active; v = np.array([x.co[:] for x in bm.verts]); N = np.array([x.normal[:] for x in bm.verts]); W = np.zeros((len(v),nw or len(NAMES)))
    for i,x in enumerate(bm.verts):
        for k,w in x[dl].items(): W[i,k] = w
    W /= np.maximum(W.sum(1,keepdims=True),1e-9); f = [[x.index for x in q.verts] for q in bm.faces]; uv = [[tuple(l[ul].uv) for l in q.loops] for q in bm.faces]; return v,f,uv,W,N
def subdivide(bm, n=1):
    """Catmull-Clark avec poids et uv, via un modificateur"""
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); o = bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o)
    for n0 in NAMES: o.vertex_groups.new(name=n0)
    d = o.modifiers.new('s','SUBSURF'); d.levels = n; d.uv_smooth = 'PRESERVE_BOUNDARIES'; dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); b2 = bmesh.new(); b2.from_mesh(m2); bpy.data.objects.remove(o); b2.normal_update(); return b2
def cut(bm, p, n):
    """garde le côté opposé à n"""
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=p, plane_no=n, clear_outer=True, dist=1e-5); bmesh.ops.remove_doubles(bm, verts=[x for x in bm.verts if x.is_boundary], dist=.004); bm.normal_update()
def loops(bm):
    """bords ouverts : liste de listes de sommets"""
    B = [e for e in bm.edges if e.is_boundary]; seen, out = set(), []; adj = {}
    for e in B:
        for a,b in ((e.verts[0],e.verts[1]),(e.verts[1],e.verts[0])): adj.setdefault(a,[]).append(b)
    for s in adj:
        if s in seen: continue
        st,l = [s],[]
        while st:
            x = st.pop()
            if x in seen: continue
            seen.add(x); l.append(x); st += adj[x]
        out.append(l)
    return out
ss = lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def hug(H, B, bm):
    """épaules et manches au plus près du corps, ourlet de manche un peu ample"""
    from mathutils.bvhtree import BVHTree; o = H.o; v = B.rest(); t = BVHTree.FromPolygons([tuple(p) for p in v],[tuple(dict.fromkeys(q)) for q in o.f[o.g=='body'].tolist()]); J = B.J
    for x in bm.verts:
        p = np.array(x.co); e = 'L' if p[0] > 0 else 'R'; k = float(ss(J[IX['arm1L']][0]*.55, J[IX['arm1L']][0]*.85, abs(p[0]))*ss(J[IX['arm1L']][1]-.13, J[IX['arm1L']][1]-.07, p[1])); s,u = J[IX['arm1'+e]],J[IX['fore1'+e]]; a = u-s; q = float((p-s)@a/(a@a)); k = max(k, float(ss(.02,.12,q))) if abs(p[0]) > J[IX['arm1L']][0]*.8 else k
        if k <= 0: continue
        h,n,_,d = t.find_nearest(tuple(p))
        if h is None: continue
        cu = float(ss(.15,.55,q)); under = max(0,-float(n[1])); want = .0035+.004*cu+.007*cu*under; w = np.array(h)+np.array(n)*min(d,want); x.co = p*(1-k)+w*k
def tee(H, B, packs):
    v,f,uv,W = pick(H, packs+'/makehuman_system_assets/x/clothes/male_casualsuit04/male_casualsuit04.mhclo', 0); bm = to_bm(v,f,uv,W); J = B.J; hip = J[IX['thighL']][1]; sh = J[IX['arm1L']][1]
    for _ in range(3): bmesh.ops.smooth_vert(bm, verts=[x for x in bm.verts if not x.is_boundary], factor=.35, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update(); n = {x: np.array(x.normal) for x in bm.verts}
    for x in bm.verts:
        p = np.array(x.co); arm = ss(J[IX['arm1L']][0]*.93, J[IX['arm1L']][0]*1.12, abs(p[0])); lo = 1-ss(hip+.02, sh-.12, p[1]); q = n[x].copy(); cu = ss(J[IX['arm1L']][0]+.02, J[IX['arm1L']][0]+.09, abs(p[0])); a = (.003+.010*lo)*(1-arm)+arm*(-.002+.009*cu*(1-.6*max(0,q[1]))); q[1] *= .3+.5*arm; x.co = p+q*a
        if arm < .5: x.co.y -= .03*lo
    hug(H,B,bm); return subdivide(bm,1)
def bas(H, B, packs, long=.30):
    """short de course : haut du pantalon, coupé et évasé"""
    v,f,uv,W = pick(H, packs+'/makehuman_system_assets/x/clothes/male_casualsuit04/male_casualsuit04.mhclo', 1); bm = to_bm(v,f,uv,W); J = B.J; hy = J[IX['thighL']][1]; ky = J[IX['shinL']][1]; y0 = hy-(hy-ky)*long*1.55
    cut(bm, (0,y0,0), (0,-1,0)); return bm, y0
def short(H, B, packs, long=.30):
    bm,y0 = bas(H,B,packs,long); J = B.J; hy = J[IX['thighL']][1]; cr = hy-.085*B.Lg/.9; bm.normal_update()
    for x in bm.verts:
        p = np.array(x.co); e = 'L' if p[0] > 0 else 'R'; t = np.clip((hy-p[1])/(hy-J[IX['shin'+e]][1]),0,1); ax = J[IX['thigh'+e]]*(1-t)+J[IX['shin'+e]]*t; r = p-ax; r[1] = 0; l = np.linalg.norm(r)+1e-9; r /= l; inn = max(0,-r[0]*(1 if e=='L' else -1)); lo = ss(hy+.05, y0, p[1]); a = (.004+.026*lo)*(1-.72*inn*lo)
        n = np.array(x.normal); n[1] *= .2; q = n*(1-lo)+r*lo; x.co = p+q/max(1e-6,np.linalg.norm(q))*a
        if inn > .2 and p[1] < cr: x.co.x = max(x.co.x,.007) if e=='L' else min(x.co.x,-.007)
    return subdivide(bm,1)
def jupe(H, B, packs, long=.34, n=96, m=18):
    """jupe de course : taille ajustée, évasée, plis souples"""
    from mathutils.bvhtree import BVHTree; o = H.o; arm = B.W[:,[IX[a+e] for e in 'LR' for a in ('clav','arm1','arm2','fore1','fore2','hand')]].sum(1) > .3; bf = o.f[(o.g=='body')&~arm[o.f].any(1)]; v = B.rest(); t = BVHTree.FromPolygons([tuple(p) for p in v],[tuple(dict.fromkeys(q)) for q in bf.tolist()]); J = B.J; hy = J[IX['thighL']][1]; ky = J[IX['shinL']][1]; yt = hy+.085*B.Lg/.9; yb = hy-(hy-ky)*long*1.35; q0 = v[H.body][~arm[H.body]]; cz = q0[abs(q0[:,1]-yt)<.03][:,2]; cz = (cz.min()+cz.max())/2
    def rad(y,a):
        d = np.array([np.sin(a),0,np.cos(a)]); h = t.ray_cast(tuple(np.array([0,y,cz])+d*.6), tuple(-d)); return .6-h[3] if h[0] else .1
    P = np.zeros((m,n,3)); prev = np.zeros(n)
    for i in range(m):
        k = i/(m-1); y = yt+(yb-yt)*k
        for j in range(n):
            a = j/n*2*np.pi; r = (rad(y,a) if y > hy-.06 else 0)+.004+.003*k; r = max(r, prev[j]+.0016*k); prev[j] = r; f = r+ .030*k**1.2; P[i,j] = [np.sin(a)*f, y, cz+np.cos(a)*f]
    V = P.reshape(-1,3); F = [[i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n] for i in range(m-1) for j in range(n)]; UV = [[(q%n/n if q%n or jj<2 else 1., 1-(q//n)/(m-1)) for jj,q in enumerate(f)] for f in F]; W = np.zeros((len(V),len(NAMES)))
    for i in range(m):
        k = i/(m-1); w = ss(.15,.75,k)*.5
        for j in range(n): x = np.sin(j/n*2*np.pi); s = .5+.5*np.clip(x*2.2,-1,1); W[i*n+j,0] = 1-w; W[i*n+j,IX['thighL']] = w*s; W[i*n+j,IX['thighR']] = w*(1-s)
    return to_bm(V,np.array(F),UV,W)
