# Les connecteurs de la piste « Monter le PC », modélisés dans Blender (4.3, sans interface) et
# exportés en GLB : prise et port VGA (D-sub 15 HD), prise et port PS/2 (mini-DIN 6), prise et
# connecteur ATX 24 broches. Unités : celles de la scène (1 = 5 cm), aux tailles des pièces
# dessinées qu'ils remplacent. Vers le haut = +Z dans Blender (le GLB sort en +Y vers le haut).
#   blender -b -P connecteurs.py -- <dossier de sortie>
import bpy, bmesh, math, sys
from mathutils import Vector

SORTIE = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."

def nettoyer():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def materiau(nom, couleur, metal=0.0, rugosite=0.5):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*couleur, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rugosite
    return m

def poser_mat(o, m): o.data.materials.clear(); o.data.materials.append(m)

def cube(nom, dims, pos, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos); o = bpy.context.object; o.name = nom; o.scale = (dims[0], dims[1], dims[2])
    bpy.ops.object.transform_apply(scale=True); poser_mat(o, mat)
    if bevel: md = o.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = 3; md.limit_method = "ANGLE"
    return o

def cylindre(nom, r, h, pos, mat, sommets=32, axe="Z"):
    rot = (0, 0, 0) if axe == "Z" else ((math.pi / 2, 0, 0) if axe == "Y" else (0, math.pi / 2, 0))
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=sommets, location=pos, rotation=rot); o = bpy.context.object; o.name = nom; poser_mat(o, mat); return o

# Un « D » (trapèze aux coins ronds) extrudé : haut (grand côté) en -Y, bas en +Y, hauteur h.
def trapeze_d(nom, haut, bas, prof, h, pos, mat, rayon=0.06, n=6):
    pts = []
    coins = [(-haut / 2, -prof / 2, 180, 270), (haut / 2, -prof / 2, 270, 360), (bas / 2, prof / 2, 0, 90), (-bas / 2, prof / 2, 90, 180)]
    for (cx, cy, a0, a1) in coins:
        cx += rayon if cx < 0 else -rayon; cy += rayon if cy < 0 else -rayon
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n); pts.append((cx + rayon * math.cos(a), cy + rayon * math.sin(a)))
    me = bpy.data.meshes.new(nom); bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for (x, y) in pts]; f = bm.faces.new(vs)
    bmesh.ops.extrude_face_region(bm, geom=[f]);
    for v in bm.verts:
        if v.co.z > -1e-6 and v.link_faces and any(ff is not f for ff in v.link_faces) and v not in f.verts: pass
    # déplace les sommets extrudés
    sommets_haut = [v for v in bm.verts if v not in f.verts]
    for v in sommets_haut: v.co.z = h
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nom, me); bpy.context.collection.objects.link(o); o.location = pos; poser_mat(o, mat)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth();
    for p in o.data.polygons: p.use_smooth = False
    return o

def soustraire(o, outil):
    md = o.modifiers.new("bool", "BOOLEAN"); md.operation = "DIFFERENCE"; md.object = outil; md.solver = "EXACT"
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=md.name); bpy.data.objects.remove(outil, do_unlink=True)

def exporter(nom):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=f"{SORTIE}/{nom}.glb", export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    print("exporté", nom, len(bpy.data.objects), "objets")

METAL = lambda: materiau("metal", (0.75, 0.77, 0.8), 1.0, 0.3)
OR = lambda: materiau("or", (0.95, 0.75, 0.3), 1.0, 0.35)
NOIR = lambda: materiau("noir", (0.05, 0.05, 0.06), 0.0, 0.6)

# ── La prise VGA (mâle) : coque D métal avec 15 broches, capot plastique gris biseauté, deux vis moletées, sortie de câble.
def prise_vga():
    nettoyer(); bleu = materiau("bleu", (0.12, 0.42, 0.85), 0.0, 0.45); gris = materiau("gris", (0.33, 0.35, 0.4), 0.0, 0.7)
    coque = trapeze_d("coque", 0.70, 0.52, 0.26, 0.22, (0, 0, 0), METAL(), rayon=0.05)
    creux = trapeze_d("creux", 0.62, 0.44, 0.19, 0.20, (0, 0, -0.01), bleu, rayon=0.04); soustraire(coque, creux)
    fond = trapeze_d("fond", 0.62, 0.44, 0.19, 0.03, (0, 0, 0.17), bleu, rayon=0.04)
    for r in range(3):
        for i in range(5):
            cylindre(f"broche{r}{i}", 0.014, 0.19, (-0.24 + i * 0.12 + (r - 1) * 0.03, -0.075 + r * 0.075, 0.095), OR(), 8)
    cube("capot", (1.0, 0.52, 0.34), (0, 0, 0.39), gris, bevel=0.05)
    cube("serre", (0.5, 0.3, 0.2), (0, 0, 0.66), gris, bevel=0.04)
    cylindre("cable", 0.085, 0.5, (0, 0, 0.95), NOIR(), 24)
    cylindre("boot", 0.12, 0.18, (0, 0, 0.78), NOIR(), 24)
    for x in (-0.6, 0.6):
        cylindre(f"vis{x}", 0.06, 0.34, (x, 0, 0.25), METAL(), 12)
        tete = cylindre(f"tete{x}", 0.09, 0.14, (x, 0, 0.5), materiau("moleté", (0.55, 0.57, 0.62), 1.0, 0.5), 10)
    exporter("prise-vga")

# ── Le port VGA (femelle, sur la carte) : coque métal en D, insert bleu à 15 trous, deux colonnettes hexagonales.
def port_vga():
    nettoyer(); bleu = materiau("bleu", (0.12, 0.42, 0.85), 0.0, 0.45)
    embase = cube("embase", (1.4, 0.56, 0.05), (0, 0, 0.025), METAL())
    coque = trapeze_d("coque", 0.92, 0.72, 0.44, 0.12, (0, 0, 0.05), METAL(), rayon=0.07)
    creux = trapeze_d("creux", 0.80, 0.60, 0.32, 0.13, (0, 0, 0.055), bleu, rayon=0.05); soustraire(coque, creux)
    insert = trapeze_d("insert", 0.79, 0.59, 0.31, 0.11, (0, 0, 0.05), bleu, rayon=0.05)
    for r in range(3):
        for i in range(5):
            t = cylindre(f"trou{r}{i}", 0.022, 0.2, (-0.24 + i * 0.12 + (r - 1) * 0.03, -0.075 + r * 0.075, 0.12), NOIR(), 8); soustraire(insert, t)
            cylindre(f"fondtrou{r}{i}", 0.02, 0.02, (-0.24 + i * 0.12 + (r - 1) * 0.03, -0.075 + r * 0.075, 0.08), NOIR(), 8)
    for x in (-0.6, 0.6): cylindre(f"colonnette{x}", 0.065, 0.16, (x, 0, 0.13), materiau("acier", (0.8, 0.82, 0.86), 1.0, 0.35), 6)
    exporter("port-vga")

# ── La prise PS/2 (mini-DIN 6 mâle) : fût métal avec la clé, six broches, surmoulage violet, sortie de câble.
def prise_ps2():
    nettoyer(); violet = materiau("violet", (0.45, 0.3, 0.85), 0.0, 0.5)
    fut = cylindre("fut", 0.2, 0.24, (0, 0, 0.12), METAL(), 40)
    creux = cylindre("creux", 0.17, 0.25, (0, 0, 0.115), violet, 40); soustraire(fut, creux)
    fond = cylindre("fond", 0.17, 0.03, (0, 0, 0.015), violet, 40)
    cube("cle", (0.08, 0.05, 0.22), (0.15, 0, 0.12), METAL())
    for i in range(6):
        a = math.radians(30 + 60 * i); cylindre(f"broche{i}", 0.014, 0.2, (0.12 * math.cos(a), 0.12 * math.sin(a), 0.1), OR(), 8)
    cylindre("collerette", 0.3, 0.12, (0, 0, 0.3), violet, 40)
    cube("corps", (0.56, 0.56, 0.36), (0, 0, 0.53), violet, bevel=0.1)
    cylindre("boot", 0.13, 0.22, (0, 0, 0.8), violet, 24)
    cylindre("cable", 0.085, 0.4, (0, 0, 1.05), NOIR(), 24)
    exporter("prise-ps2")

# ── Le port PS/2 (sur la carte) : blindage métal carré à ouverture ronde, insert violet à six trous et ergot.
def port_ps2():
    nettoyer(); violet = materiau("violet", (0.45, 0.3, 0.85), 0.0, 0.5)
    blindage = cube("blindage", (0.64, 0.64, 0.3), (0, 0, 0.15), METAL(), bevel=0.04)
    ouverture = cylindre("ouverture", 0.21, 0.4, (0, 0, 0.25), NOIR(), 40); soustraire(blindage, ouverture)
    insert = cylindre("insert", 0.205, 0.22, (0, 0, 0.14), violet, 40)
    for i in range(6):
        a = math.radians(30 + 60 * i); t = cylindre(f"trou{i}", 0.022, 0.3, (0.12 * math.cos(a), 0.12 * math.sin(a), 0.2), NOIR(), 8); soustraire(insert, t)
    cube("ergot", (0.07, 0.05, 0.16), (0.16, 0, 0.19), OR())
    exporter("port-ps2")

# ── La prise ATX 24 broches : boîtier nylon blanc cassé à 2 × 12 alvéoles chanfreinées, loquet, 24 départs de fils.
def prise_atx():
    nettoyer(); nylon = materiau("nylon", (0.92, 0.9, 0.84), 0.0, 0.6)
    corps = cube("corps", (1.02, 0.42, 0.34), (0, 0, 0.17), nylon, bevel=0.02)
    for r in range(2):
        for i in range(12):
            t = cube(f"alv{r}{i}", (0.05, 0.05, 0.4), (-0.41 + i * 0.075, -0.1 + r * 0.2, 0.2), NOIR()); soustraire(corps, t)
    cube("loquet", (0.3, 0.06, 0.36), (0, 0.23, 0.2), nylon, bevel=0.015)
    cube("languette", (0.3, 0.1, 0.05), (0, 0.27, 0.36), nylon)
    couleurs = [(0.95, 0.75, 0.1), (0.85, 0.15, 0.15), (0.05, 0.05, 0.06), (0.95, 0.5, 0.1)]
    for r in range(2):
        for i in range(12):
            c = couleurs[(i + r) % 4]; m = materiau(f"fil{(i + r) % 4}", c, 0.0, 0.6)
            cylindre(f"fil{r}{i}", 0.017, 0.24, (-0.41 + i * 0.075, -0.1 + r * 0.2, 0.46), m, 8)
    exporter("prise-atx")

# ── Le connecteur ATX de la carte : embase nylon à 2 × 12 broches dorées carrées, le crochet du loquet.
def port_atx():
    nettoyer(); nylon = materiau("nylon", (0.92, 0.9, 0.84), 0.0, 0.6)
    embase = cube("embase", (1.1, 0.5, 0.14), (0, 0, 0.07), nylon, bevel=0.015)
    for r in range(2):
        for i in range(12):
            cube(f"broche{r}{i}", (0.03, 0.03, 0.2), (-0.45 + i * 0.082, -0.1 + r * 0.2, 0.2), OR())
    cube("crochet", (0.3, 0.08, 0.26), (0, 0.27, 0.16), OR())
    exporter("port-atx")

for f in (prise_vga, port_vga, prise_ps2, port_ps2, prise_atx, port_atx): f()
