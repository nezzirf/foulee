"""Aperçus rapides dans Blender (corps toujours habillé d'une combinaison)."""
import bpy, numpy as np, math, os, glob; from mathutils import Vector; from mh import Fit
class View:
    def __init__(s, bg=(.72,.8,.9), sun=(.8,.2,.7)):
        bpy.ops.wm.read_factory_settings(use_empty=True); s.sc = sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = w.node_tree.nodes['Background']; n.inputs[0].default_value = (*bg,1); n.inputs[1].default_value = .9
        l = bpy.data.objects.new('l', bpy.data.lights.new('l','SUN')); l.data.energy = 3.2; l.data.angle = .08; l.rotation_euler = sun; sc.collection.objects.link(l); s.cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(s.cam); sc.camera = s.cam; s.mats = {}
        sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
    def mat(s, key, col=(.5,.5,.5), img=None, rough=.6, alpha=False):
        if key in s.mats: return s.mats[key]
        m = s.mats[key] = bpy.data.materials.new(key); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough
        if img:
            t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
            if alpha: m.node_tree.links.new(t.outputs[1], b.inputs['Alpha'])
        else: b.inputs['Base Color'].default_value = (*col,1)
        return m
    def mesh(s, v, f, uv=None, m=None, sub=0, name='o', off=(0,0,0)):
        """v en repère appli (Y haut, +Z devant) -> Blender"""
        f = [tuple(dict.fromkeys(q)) for q in (f.tolist() if hasattr(f,'tolist') else f)]; me = bpy.data.meshes.new(name); me.from_pydata([(p[0]+off[0], -(p[2]+off[2]), p[1]+off[1]) for p in v], [], f)
        if uv is not None: l = me.uv_layers.new(); l.data.foreach_set('uv', np.asarray(uv,float).ravel())
        me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); o = bpy.data.objects.new(name, me); s.sc.collection.objects.link(o)
        if m: me.materials.append(m)
        if sub: d = o.modifiers.new('s','SUBSURF'); d.levels = d.render_levels = sub
        return o
    def loops(s, o, sel): return [o.t[b] for i in np.where(sel)[0] for a,b in dict(zip(o.f[i], o.ft[i])).items()]
    def cover(s, H, v=None):
        """faces de peau visibles hors combinaison"""
        o = H.o; t = np.unique(o.f[o.g=='helper-tights']); b = o.g=='body'; from mathutils.kdtree import KDTree; k = KDTree(len(t))
        for i,j in enumerate(t): k.insert(H.v[j], i)
        k.balance(); d = np.array([k.find(p)[2] if True else 0 for p in H.v]); hide = d < .03; return b & ~hide[o.f].all(1)
    def human(s, H, packs, kind='m', v=None, x=0, off=(0,0,0), suit=(.03,.13,.14), head=True, sub=1):
        o = H.o; vv = H.v if v is None else v; off = (off[0]+x, off[1], off[2]); AS = packs+'/makehuman_system_assets/x/'
        skin = AS+'skins/'+{'m':'young_caucasian_male/young_lightskinned_male_diffuse.png','f':'young_caucasian_female/young_lightskinned_female_diffuse.png'}[kind]
        if not hasattr(H,'cov'): H.cov = s.cover(H)
        s.mesh(vv, o.f[H.cov], s.loops(o,H.cov), s.mat('peau'+kind,img=skin,rough=.5), sub, off=off); ft = o.g=='helper-tights'; s.mesh(vv, o.f[ft], None, s.mat('tissu'+str(suit),suit,rough=.8), sub, off=off)
    def shot(s, path, pos, at, fov, w, h, samples=16):
        s.cam.location = pos; s.cam.rotation_euler = (Vector(at)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); s.cam.data.angle = math.radians(fov); r = s.sc.render; r.resolution_x, r.resolution_y = w, h; s.sc.cycles.samples = samples; r.filepath = path; bpy.ops.render.render(write_still=True)
