# "WELCOME" for the lobby: seven letters with round bevels, each one its own object around its own centre, 1 unit high.  blender -b --factory-startup -P welcome.py -- <out.glb> <font file>; then node pack_welcome.mjs <out.glb>
import bpy, sys
out, font = sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); F = bpy.data.fonts.load(font)
def text(s):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = F; c.size = 1; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); return o
def width(s):
    o = text(s); bpy.context.view_layer.update(); w = o.dimensions.x; bpy.data.objects.remove(o); return w
x = 0; W = 'WELCOME'; items = []
for i, ch in enumerate(W):
    o = text(ch); c = o.data; c.extrude = .105; c.bevel_depth = .022; c.bevel_resolution = 2; c.resolution_u = 7; c.offset = -.004
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    xs = [v.co.x for v in m.vertices]; w = max(xs)-min(xs); cx = (max(xs)+min(xs))/2; items.append((ch, m, w, cx)); 
gap = .085; total = sum(i[2] for i in items)+gap*(len(W)-1); x = -total/2; H = max(v.co.y for v in items[1][1].vertices); tri = 0
import bmesh
for i, (ch, m, w, cx) in enumerate(items):
    bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bmesh.ops.triangulate(bm, faces=bm.faces); 
    for f in bm.faces: f.smooth = True
    bm.to_mesh(m); bm.free(); m.materials.clear()
    for v in m.vertices: v.co = ((v.co.x-cx)/H, (v.co.y-H/2)/H, v.co.z/H)
    m.set_sharp_from_angle(angle=.7); o = bpy.data.objects.new('L%d' % i, m); bpy.context.collection.objects.link(o); o.rotation_euler = (1.5707963, 0, 0); o.location = ((x+w/2)/H, 0, 0); x += w+gap; tri += len(m.polygons)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_normals=True, export_texcoords=False, export_materials='NONE', export_yup=True)
print('TOTAL width', total/H, 'tris', tri)
