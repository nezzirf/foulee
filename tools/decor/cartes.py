"""Photographie des bouquets de feuilles, des palmes de sapin et des bandes d'herbe à partir de vrais modèles (Poly Haven, CC0).
args : genre (feuillu|buisson|sapin|herbe), dossier des téléchargements, sortie, [rayon]"""
import bpy, sys, os, glob, math, numpy as np
from mathutils import Matrix, Vector
A = sys.argv[sys.argv.index('--')+1:]; kind, dl, out = A[:3]; RAD = float(A[3]) if len(A) > 3 else .8; rng = np.random.default_rng(11)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
SRC = dict(feuillu=['tree_small_02'], buisson=['searsia_lucida'], sapin=['fir_sapling_medium'], herbe=['grass_medium_01', 'dandelion_01', 'celandine_01'])[kind]
for d in SRC: bpy.ops.import_scene.gltf(filepath=glob.glob(f'{dl}/{d}/*.gltf')[0])
for m in bpy.data.materials:
    if not m.node_tree: continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            for k, v in (('Specular IOR Level', 0.), ('Roughness', 1.), ('Metallic', 0.)):
                for l in list(n.inputs[k].links): m.node_tree.links.remove(l)
                n.inputs[k].default_value = v
for m in bpy.data.materials: # les images ont un fond noir : la découpe vient de la clarté
    if not m.node_tree or not any(k in m.name for k in ('lea', 'twig', 'grass', 'dandelion', 'celandine')): continue
    nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b or not b.inputs['Base Color'].links: continue
    sp = nt.nodes.new('ShaderNodeSeparateColor'); mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .007; mr.inputs['From Max'].default_value = .018
    nt.links.new(b.inputs['Base Color'].links[0].from_socket, sp.inputs[0]); nt.links.new(sp.outputs[0], mx.inputs[0]); nt.links.new(sp.outputs[1], mx.inputs[1]); nt.links.new(mx.outputs[0], mr.inputs['Value']); [nt.links.remove(l) for l in list(b.inputs['Alpha'].links)]; nt.links.new(mr.outputs[0], b.inputs['Alpha'])
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.
S.render.engine = 'CYCLES'; S.cycles.samples = 40; S.cycles.use_denoising = False; S.cycles.transparent_max_bounces = 48; S.cycles.max_bounces = 5
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'HIP'; p.get_devices(); [setattr(x, 'use', True) for x in p.devices]; S.cycles.device = 'GPU'
S.render.film_transparent = True; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); cam.data.type = 'ORTHO'; S.camera = cam
def shot(name, c, B, size, res=(1024, 1024)):
    """B : colonnes = droite, haut, vers la caméra ; size = largeur vue"""
    M4 = np.eye(4); M4[:3, :3] = B; M4[:3, 3] = np.asarray(c)+B[:, 2]*size*3; cam.matrix_world = Matrix(M4.tolist()); cam.data.ortho_scale = size; cam.data.clip_end = size*8; S.render.resolution_x, S.render.resolution_y = res; S.render.filepath = f'{out}/{name}_c.exr'; bpy.ops.render.render(write_still=True)
    keep = []
    for m in bpy.data.materials:
        if not m.node_tree: continue
        nt = m.node_tree; o = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None); b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not o or not b or not o.inputs[0].links: continue
        old = o.inputs[0].links[0].from_socket; g = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; ma = nt.nodes.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = (.5, .5, -.5); ma.inputs[2].default_value = (.5, .5, .5); e = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader'); a = b.inputs['Alpha']; src = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else g.outputs['Normal']
        nt.links.new(src, vt.inputs[0]); nt.links.new(vt.outputs[0], ma.inputs[0]); nt.links.new(ma.outputs[0], e.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); mx.inputs[0].default_value = 1.
        if a.links: nt.links.new(a.links[0].from_socket, mx.inputs[0])
        nt.links.new(mx.outputs[0], o.inputs[0]); keep.append((nt, o, old, [g, vt, ma, e, tr, mx]))
    n0 = S.cycles.samples; S.cycles.samples = 12; S.render.filepath = f'{out}/{name}_n.exr'; bpy.ops.render.render(write_still=True); S.cycles.samples = n0
    for nt, o, old, new in keep: nt.links.new(old, o.inputs[0]); [nt.nodes.remove(n) for n in new]
    print('RES', name, 'taille', round(float(size), 2), flush=True)
def basis(fw, up): z = -fw/np.linalg.norm(fw); x = np.cross(up, z); x /= np.linalg.norm(x); return np.stack([x, np.cross(z, x), z], 1)
FRONT = basis(np.array([0, 1., 0]), np.array([0, 0, 1.]))

if kind == 'herbe':
    src = {o.name: o for o in S.objects if o.type == 'MESH'}; [setattr(o, 'hide_render', True) for o in src.values()]; name = lambda *k: [o for n, o in src.items() if all(x in n for x in k) and ('LOD' not in n or 'LOD0' in n)]
    big = name('grass', 'large'); mid = name('grass', 'mid'); sm = name('grass', 'small'); tall = name('grass', 'tall'); tiny = name('grass', 'tiny'); dan = name('dandelion'); cel = name('celandine'); print('touffes', len(big), len(mid), len(sm), len(tall), len(tiny), len(dan), len(cel))
    # bande : 1 m de large, 25 cm de haut
    ROW = [([(big, 9, .55, .8), (sm, 16, .7, 1.1), (tiny, 14, .8, 1.3)], .125), ([(big, 12, .8, 1.15), (sm, 12, .9, 1.3), (mid, 3, .7, .95)], .25), ([(big, 8, .9, 1.2), (tall, 7, .7, .85), (mid, 7, .8, 1.05), (sm, 8, 1., 1.3)], .25), ([(big, 9, .65, .95), (sm, 12, .8, 1.2), (dan, 6, .9, 1.25), (cel, 5, .8, 1.1)], .25)]
    for i, (row, H) in enumerate(ROW):
        made = []
        for pool, n, lo, hi in row:
            for j in range(n):
                if not pool: continue
                o = pool[int(rng.integers(len(pool)))]; q = o.copy(); S.collection.objects.link(q); q.hide_render = False; s = rng.uniform(lo, hi); c = np.mean([o.matrix_world@Vector(b) for b in o.bound_box], 0); base = min((o.matrix_world@Vector(b)).z for b in o.bound_box); q.matrix_world = Matrix.Translation((((j+.5+rng.uniform(-.45, .45))/n-.5)*.9, rng.uniform(-.13, .13), 0))@Matrix.Rotation(rng.uniform(0, 6.28), 4, 'Z')@Matrix.Scale(s*(H/.25)**.55, 4)@Matrix.Translation((-c[0], -c[1], -base))@o.matrix_world; made.append(q)
        bpy.context.view_layer.update(); shot(f'h{i}', [0, 0, H/2-.004], FRONT, 1., (2048, int(2048*H))); [bpy.data.objects.remove(o) for o in made]
    sys.exit()

class M_: pass
def grab(o):
    m = o.data; m.calc_loop_triangles(); r = M_(); n = len(m.vertices); r.v = np.empty(n*3, 'f4'); m.vertices.foreach_get('co', r.v); W = np.array(o.matrix_world); r.v = r.v.reshape(-1, 3)@W[:3, :3].T+W[:3, 3]; k = len(m.loop_triangles); r.t = np.empty(k*3, int); m.loop_triangles.foreach_get('vertices', r.t); r.t = r.t.reshape(-1, 3); r.lo = np.empty(k*3, int); m.loop_triangles.foreach_get('loops', r.lo); r.uvs = []
    for l in m.uv_layers: uv = np.empty(len(m.loops)*2, 'f4'); l.data.foreach_get('uv', uv); r.uvs.append((l.name, uv.reshape(-1, 2)[r.lo].reshape(-1, 3, 2)))
    r.m = np.empty(k, int); m.loop_triangles.foreach_get('material_index', r.m); r.names = [x.name for x in m.materials]; r.mats = list(m.materials); r.c = r.v[r.t].mean(1); r.name = o.name; return r
O = [grab(o) for o in S.objects if o.type == 'MESH']; [bpy.data.objects.remove(o) for o in list(S.objects) if o.type == 'MESH']
def mesh(r, sel):
    t = r.t[sel]; use, inv = np.unique(t, return_inverse=True); me = bpy.data.meshes.new('x'); me.from_pydata(r.v[use].tolist(), [], inv.reshape(-1, 3).tolist())
    for n, uv in r.uvs: me.uv_layers.new(name=n).data.foreach_set('uv', uv[sel].reshape(-1))
    [me.materials.append(m) for m in r.mats]; me.polygons.foreach_set('material_index', r.m[sel].tolist()); me.polygons.foreach_set('use_smooth', [True]*len(t)); me.update(); return me
def put(me, M=Matrix()): o = bpy.data.objects.new('x', me); S.collection.objects.link(o); o.matrix_world = M; return o
if kind in ('feuillu', 'buisson'):
    r = max(O, key=lambda r: len(r.t)) if kind == 'feuillu' else O[0]; leaf = np.array(['lea' in n for n in r.names])[r.m]; P = r.c[leaf][::max(1, int(leaf.sum())//150000)]; cen = np.median(P, 0); ext = np.quantile(np.linalg.norm(P-cen, axis=1), .9); best = []
    def cover(c, B, n=36): q = ((P[(abs(P-c) < RAD).all(1)]-c)@B[:, :2]/(2*RAD)+.5)*n; q = q[(q > 0).all(1) & (q < n).all(1)].astype(int); g = np.zeros((n, n), bool); g[q[:, 0], q[:, 1]] = 1; return g
    for _ in range(320):
        q = P[rng.integers(len(P))]; dr = q-cen; l = np.linalg.norm(dr)
        if l < ext*.55: continue
        u = dr/l+[0, 0, .2]; u /= np.linalg.norm(u); c = q-u*RAD*.30; B = basis(-u, np.array([0, 0, 1.])); g = cover(c, B); yy, xx = np.mgrid[0:36, 0:36]; rr = np.hypot(yy-17.5, xx-17.5)/18
        if g.sum() < 60: continue
        off = np.hypot(*(np.array([yy[g].mean(), xx[g].mean()])-17.5))/18; best.append((g[rr < .82].mean()-off, c, u))
    best.sort(key=lambda x: -x[0]); pick = []
    for s, c, u in best:
        if all(np.linalg.norm(c-q[1]) > RAD*.75 for q in pick): pick.append((s, c, u))
        if len(pick) == (6 if kind == 'feuillu' else 2): break
    for i, (s, c, u) in enumerate(pick):
        d = r.c-c; l = np.linalg.norm(d, axis=1); e = d/np.maximum(l, 1e-6)[:, None]; ph = rng.uniform(0, 6, 4); edge = .80+.11*np.sin(e[:, 0]*5+ph[0])*np.sin(e[:, 2]*4+ph[1])+.09*np.sin(e[:, 1]*9+e[:, 2]*8+ph[2]); sel = np.nonzero((l < RAD*edge*np.where(leaf, 1, .9))&~np.array(['trunk' in n for n in r.names])[r.m])[0]; o = put(mesh(r, sel)); shot(f'{"f" if kind == "feuillu" else "c"}{i}', c, basis(-u, np.array([0, 0, 1.])), 2*RAD*.93); bpy.data.objects.remove(o); print('note', round(float(s), 2), len(sel), 'triangles', flush=True)
if kind == 'sapin':
    r = max(O, key=lambda r: len(r.t)); tw = np.array(['twig' in n for n in r.names])[r.m]; dead = np.array(['dead' in n for n in r.names])[r.m]; bi = np.nonzero(~tw & ~dead)[0]; _, wid = np.unique(np.round(r.v, 4), axis=0, return_inverse=True); wid = wid.reshape(-1); par = np.arange(wid.max()+1)
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in wid[r.t[bi]]:
        a = f(t[0])
        for b in t[1:]: par[f(b)] = a
    from mathutils.kdtree import KDTree
    root = np.array([f(a) for a in wid[r.t[bi, 0]]]); ax = np.median(r.c[bi][:, :2], 0); info = []
    for k in np.unique(root): c = r.v[r.t[bi[root == k]]].reshape(-1, 3); h = np.hypot(*(c[:, :2]-ax).T); info.append((k, h.max(), np.ptp(c[:, 2])))
    trunk = max(info, key=lambda x: x[2])[0]; lat = sorted([x for x in info if x[0] != trunk], key=lambda x: -x[1]); kd = KDTree(len(bi)); [kd.insert(r.c[b], i) for i, b in enumerate(bi)]; kd.balance(); ti = np.nonzero(tw)[0]; uq, iv = np.unique(np.round(r.c[ti]*40).astype(int), axis=0, return_inverse=True); iv = iv.reshape(-1); cen = np.zeros((len(uq), 3)); np.add.at(cen, iv, r.c[ti]); cen /= np.bincount(iv)[:, None]; own = np.array([root[kd.find(x)[1]] for x in cen])[iv]
    # chaque rameau est remis à plat, base à l'origine et pointe vers +Y, longueur 1
    spr = []
    for x in lat[:26]:
        sel = np.r_[bi[root == x[0]], ti[own == x[0]]]; c = r.c[sel]; h = np.hypot(*(c[:, :2]-ax).T); a = c[h < np.quantile(h, .05)].mean(0); b = c[h > np.quantile(h, .98)].mean(0); d = b-a; L = np.linalg.norm(d); d /= L; s = np.cross(d, [0, 0, 1.]); s /= np.linalg.norm(s); z = np.cross(s, d); q = (c-a)@np.stack([s, d, z], 1)/L; g = np.zeros((40, 40), bool); m = (abs(q[:, 0]) < .5)&(q[:, 1] > 0)&(q[:, 1] < 1); g[((q[m, 0]+.5)*40).astype(int), (q[m, 1]*40).astype(int)] = 1; bal = abs(q[:, 0].mean()); spr.append((g.mean()-bal*1.5-.6*(abs(q[:, 0]) > .55).mean(), sel, np.stack([s, d, z], 0), a, L))
    spr.sort(key=lambda x: -x[0]); base = []
    for sc, sel, Rm, a, L in spr[:4]: me = mesh(r, sel); T = np.eye(4); T[:3, :3] = Rm/L; T[:3, 3] = -Rm@a/L; me.transform(Matrix(T.tolist())); base.append(me); print('rameau', round(float(sc), 2), 'longueur', round(float(L), 2), len(sel))
    for i in range(3): # palme : un axe et ses rameaux de côté, de plus en plus courts vers la pointe
        made = [put(base[i % 4], Matrix.Scale(.98, 4))]; n = 6+i
        for j in range(n):
            t = .06+.80*(j/(n-1))**.95
            for sd in (-1, 1):
                k = (1-t)*.60*rng.uniform(.85, 1.12)+.06; made.append(put(base[int(rng.integers(4))], Matrix.Translation((0, t+rng.uniform(-.03, .03), rng.uniform(-.012, .012)))@Matrix.Rotation(-sd*math.radians(rng.uniform(44, 58)-12*t), 4, 'Z')@Matrix.Rotation(rng.uniform(-.25, .25), 4, 'Y')@Matrix.Scale(k, 4)@Matrix.Diagonal((sd, 1, 1, 1))))
        bpy.context.view_layer.update(); shot(f's{i}', [0, .5, 0], np.eye(3), 1.03); [bpy.data.objects.remove(o) for o in made]
    # flèche : petites palmes étagées autour de la cime
    made = [put(base[0], Matrix.Rotation(math.pi/2, 4, 'X')@Matrix.Scale(.55, 4))]; made[0].matrix_world = Matrix.Translation((0, 0, .46))@Matrix.Rotation(math.pi/2, 4, 'X')@Matrix.Scale(.52, 4)
    for j in range(9):
        z = .02+.62*j/8; l = .50*(1-j/9.5)+.05
        for q in range(7): made.append(put(base[int(rng.integers(4))], Matrix.Translation((0, 0, z))@Matrix.Rotation(q/7*6.283+j*.9, 4, 'Z')@Matrix.Rotation(math.radians(rng.uniform(8, 30)), 4, 'X')@Matrix.Scale(l*rng.uniform(.85, 1.1), 4)))
    bpy.context.view_layer.update(); shot('s3', [0, 0, .5], FRONT, 1.03)
