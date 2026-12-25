"""Simule un vêtement sur un cycle de foulée réel. args : données paquets captures corps vêtement cycle sortie"""
import bpy, sys, os, struct, time, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); A = sys.argv[sys.argv.index('--')+1:]
import people, pose, clips, garment as g; from rig import *
root, packs, cmu, kind, what, clip, out = A[:7]; N = 32; PRE = 28; CY = int(A[7]) if len(A) > 7 else 4; t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; H = pose.repose(people.man(root) if kind=='m' else people.woman(root)); B = clips.Body(H); K = clips.pose_debout(cmu) if clip=='debout' else clips.build(cmu, clip); T = .8 if clip=='debout' else K['T']; sc.render.fps = 32; sc.render.fps_base = T; nf = PRE+N*CY+1; sc.frame_start, sc.frame_end = 1, nf
bm = {'tee':g.tee,'short':g.short,'jupe':g.jupe}[what](H,B,packs); v,f,uv,W,Nm = g.from_bm(bm); body = B.rest(); bf = H.o.f[H.o.g=='body']; ha = B.W[:,[IX[n+e] for e in 'LR' for n in (('fore1','fore2','hand') if what=='tee' else ('clav','arm1','arm2','fore1','fore2','hand'))]].sum(1) > .3; bf = bf[~ha[bf].any(1)]; use = np.unique(bf); mp = -np.ones(len(body),int); mp[use] = np.arange(len(use))
to = lambda p: np.stack([p[:,0],-p[:,2],p[:,1]],1)
# mise en mouvement : de la pose de liaison vers la foulée, puis cycles
def mats(i):
    """matrices de peau à l'image i (0 = liaison)"""
    ph = 0 if clip=='debout' else ((i-PRE)*128//N)%128; R,P = B.solve(K['L'],K['G'],int(ph)); k = min(1,i/PRE); k = k*k*(3-2*k)
    if k < 1: R = pose.exp(pose.log(R)*k); P = B.J*(1-k)+P*k
    return R,P
def pc2(path, frames):
    with open(path,'wb') as h: h.write(struct.pack('<12siiffi',b'POINTCACHE2\0',1,frames.shape[1],0,1,frames.shape[0])); h.write(frames.astype('<f4').tobytes())
M = [mats(i) for i in range(nf)]; os.makedirs(out,exist_ok=True); tag = f'{kind}_{what}_{clip}'
C = np.stack([to(B.skin(body,B.W,*m)[use]) for m in M]); G = np.stack([to(B.skin(v,W,*m)) for m in M]); pc2(f'{out}/{tag}_c.pc2',C); pc2(f'{out}/{tag}_g.pc2',G)
def ob(name, p, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in p],[],faces); o = bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def cache(o, path): c = o.modifiers.new('mc','MESH_CACHE'); c.cache_format = 'PC2'; c.filepath = path; c.frame_start = 1; c.interpolation = 'LINEAR'
bo = ob('corps', to(body[use]), [tuple(dict.fromkeys(mp[q].tolist())) for q in bf]); cache(bo,f'{out}/{tag}_c.pc2'); bo.modifiers.new('col','COLLISION'); bo.collision.thickness_outer = .004; bo.collision.cloth_friction = 9; bo.collision.damping = .6
if what=='tee':
    q = np.load(f'{out}/{kind}_short_{clip}.npz',allow_pickle=True); so = ob('short', to(q['S'][0]), [list(map(int,x)) for x in q['f']]); pc2(f'{out}/{tag}_s.pc2', np.stack([to(x) for x in q['S']])); cache(so,f'{out}/{tag}_s.pc2'); so.modifiers.new('col','COLLISION'); so.collision.thickness_outer = .005; so.collision.cloth_friction = 6
go = ob('tissu', to(v), f); cache(go,f'{out}/{tag}_g.pc2'); vg = go.vertex_groups.new(name='pin'); L = g.loops(bm); bm.verts.index_update(); L = [[x.index for x in l] for l in L]; my = [v[l][:,1].mean() for l in L]; top = L[int(np.argmax(my))]
adj = [set() for _ in v]
for q in f:
    for a in q: adj[a].update(q)
ring = np.full(len(v),99); ring[top] = 0; cur = set(top)
for r in range(1,7):
    cur = {b for a in cur for b in adj[a] if ring[b]==99}; ring[list(cur)] = r
pw = {'tee':[1,.6,.25,.1,.05,.03,.02],'short':[1,1,.7,.3,.12,.05,.02],'jupe':[1,1,.4,.12,.05,.02,.01]}[what]
for i,r in enumerate(ring):
    w = pw[r] if r < 7 else 0
    if what=='tee' and w < .06 and v[i,1] > B.J[IX['arm1L']][1]: w = .05
    if w: vg.add([i],w,'REPLACE')
cl = go.modifiers.new('cl','CLOTH'); s = cl.settings; s.quality = 9; s.mass = {'tee':.16,'short':.13,'jupe':.24}[what]; s.tension_stiffness = 18; s.compression_stiffness = 7 if what=='tee' else 14; s.shear_stiffness = 4 if what=='tee' else 6; s.bending_stiffness = {'tee':.05,'short':.07,'jupe':.12}[what]; s.tension_damping = s.compression_damping = 4; s.shear_damping = 3; s.bending_damping = .4; s.air_damping = 1.8 if what=='jupe' else 1.2; s.vertex_group_mass = 'pin'; s.pin_stiffness = 2.; s.shrink_min = {'tee':-.012,'short':-.025,'jupe':0}[what]
c = cl.collision_settings; c.use_collision = True; c.collision_quality = 4; c.distance_min = .003; c.use_self_collision = False; cl.point_cache.frame_start, cl.point_cache.frame_end = 1, nf
# le vent de la course
w = bpy.data.objects.new('vent',None); sc.collection.objects.link(w); bpy.context.view_layer.objects.active = w; w.select_set(True); bpy.ops.object.forcefield_toggle(); w.field.type = 'WIND'; w.field.strength = 0 if clip=='debout' else 55*(K['v']*B.Lg/3.3)**2*(.12 if what=='jupe' else .35); w.field.flow = 0; w.field.noise = .5; w.rotation_euler = (np.radians(-90),0,0); w.location = (0,0,1)
from mathutils import Vector
S = []
for i in range(1,nf+1):
    sc.frame_set(i); e = go.evaluated_get(bpy.context.evaluated_depsgraph_get()); a = np.empty(len(v)*3,'f4'); e.data.vertices.foreach_get('co',a); S.append(a.reshape(-1,3))
S = np.stack(S); S = np.stack([S[...,0],S[...,2],-S[...,1]],-1); last = S[PRE:PRE+N*CY].reshape(CY,N,len(v),3); per = np.linalg.norm(last[-1]-last[-2],axis=-1)
# déplacements dans le repère de liaison
D = np.zeros((2,N,len(v),3)); 
for ci in range(2):
    for i in range(N):
        R,P = M[PRE+N*(CY-2+ci)+i]; Tt = P-np.einsum('bij,bj->bi',R,B.J); X = np.einsum('vb,bij->vij',W,R); D[ci,i] = np.linalg.solve(X,(last[CY-2+ci,i]-W@Tt)[...,None])[...,0]-v
np.savez_compressed(f'{out}/{tag}.npz',v=v,f=np.array(f,dtype=object) if len(set(map(len,f)))>1 else np.array(f),uv=np.array(uv,dtype=object) if len(set(map(len,f)))>1 else np.array(uv),W=W,D=D.astype('f4'),T=T,clip=clip,ring=ring,S=S.astype('f4') if what=='short' else 0)
for x in ('c','g')+(('s',) if what=='tee' else ()): os.remove(f'{out}/{tag}_{x}.pc2')
print(f"RES {tag} {len(v)} sommets {time.time()-t0:.0f}s ; écart entre 2 cycles {per.mean()*1000:.1f} mm (max {per.max()*1000:.0f}) ; déplacement moyen {np.linalg.norm(D[1],axis=-1).mean()*1000:.0f} mm max {np.linalg.norm(D[1],axis=-1).max()*1000:.0f} ; amplitude {np.linalg.norm(D[1]-D[1].mean(0),axis=-1).mean()*1000:.1f} mm")
