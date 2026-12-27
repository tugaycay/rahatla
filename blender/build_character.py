"""RAHATLA temel karakterini MPFB ile üretir.

Kullanım:
  Blender --background --python build_character.py -- <erkek|kadin> <cikti_klasoru>

Çıktı: oyunun yüklediği <cinsiyet>.glb ve kontrol için <cinsiyet>.png
"""
import math
import os
import sys

import bpy
from mathutils import Vector, noise

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

BODY_PRESETS = {
    # age 0.5 yetişkin (yaklaşık 25 yaş) demektir
    "erkek": {"gender": 1.0, "muscle": 0.6, "height": 0.55},
    "kadin": {"gender": 0.0, "muscle": 0.5, "height": 0.5},
}

# Göz, diş ve dil ayrı parçalar olarak kalır; diğer yardımcı yüzeyler silinir.
KEEP_GROUPS = ("body", "helper-l-eye", "helper-r-eye",
               "helper-upper-teeth", "helper-lower-teeth", "helper-tongue")

ARM_BONES = ("Arm", "ForeArm", "Hand")

# Oyunun kullandığı ifade adı -> toplanacak MPFB yüz birimleri
EXPRESSIONS = {
    "blinkL": ["eye-left-closure"],
    "blinkR": ["eye-right-closure"],
    "jawOpen": ["mouth-open"],
    "smile": ["mouth-corner-puller"],
    "frown": ["mouth-depression"],
    "pucker": ["mouth-pursing"],
    "browDown": ["eyebrows-left-down", "eyebrows-right-down"],
    "browUp": ["eyebrows-left-up", "eyebrows-right-up"],
    "browSad": ["eyebrows-left-inner-up", "eyebrows-right-inner-up"],
}


def make_material(name, color, roughness=0.7):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def keep_vertices(obj, keep):
    """keep(vertex) False dönen köşeleri siler."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    doomed = [bm.verts[v.index] for v in obj.data.vertices if not keep(v)]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()


def dominant_bone(obj, vertex, bone_groups):
    best = max((g for g in vertex.groups if g.group in bone_groups),
               key=lambda g: g.weight, default=None)
    return bone_groups[best.group] if best else None


def bone_lookup(obj, rig):
    bone_names = {b.name for b in rig.data.bones}
    return {g.index: g.name.split(":")[-1] for g in obj.vertex_groups if g.name in bone_names}


def smooth(obj, steps):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for _ in range(steps):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data)
    bm.free()


def apply_modifier(obj, kind, **settings):
    mod = obj.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(mod, key, value)
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        if kind == "DATA_TRANSFER":
            bpy.ops.object.datalayout_transfer(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)


def make_shell(body, name, color, voxel, smooth_steps, offset, cuts, region, roughness=0.95):
    """Vücuttan eşit ağlı, yumuşatılmış bir kabuk üretir (giysi, saç, ayakkabı).

    region(kemik, co): kabaca hangi bölge kalsın.
    cuts: (nokta, yön, seçici) listesi. Seçicinin tuttuğu yüzeyde düzlemin
    yön tarafında kalan kısım düz bir çizgiyle kesilir.
    """
    import bmesh
    shell = body.copy()
    shell.data = body.data.copy()
    shell.name = shell.data.name = name
    bpy.context.collection.objects.link(shell)
    if shell.data.shape_keys:
        shell.shape_key_clear()
    shell.modifiers.clear()
    shell.vertex_groups.clear()

    apply_modifier(shell, "REMESH", mode="VOXEL", voxel_size=voxel)
    smooth(shell, smooth_steps)
    shell.data.update()
    normals = [v.normal.copy() for v in shell.data.vertices]
    for v, n in zip(shell.data.vertices, normals):
        push = offset(v.co, n) if callable(offset) else offset
        v.co += n * push
    apply_modifier(shell, "DATA_TRANSFER", object=body, use_vert_data=True,
                   data_types_verts={"VGROUP_WEIGHTS"},
                   vert_mapping="POLYINTERP_NEAREST")
    groups = bone_lookup(shell, body.parent)
    keep_vertices(shell, lambda v: region(dominant_bone(shell, v, groups), v.co))

    for point, direction, picks in cuts:
        chosen = {v.index for v in shell.data.vertices
                  if picks(dominant_bone(shell, v, groups), v.co)}
        bm = bmesh.new()
        bm.from_mesh(shell.data)
        faces = [f for f in bm.faces if any(v.index in chosen for v in f.verts)]
        geom = set(faces) | {e for f in faces for e in f.edges} | {v for f in faces for v in f.verts}
        bmesh.ops.bisect_plane(bm, geom=list(geom), plane_co=point, plane_no=direction,
                               clear_outer=True)
        bm.to_mesh(shell.data)
        bm.free()

    shell.modifiers.new("Armature", "ARMATURE").object = body.parent
    shell.data.materials.clear()
    shell.data.materials.append(make_material(name, color, roughness))
    for p in shell.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    return shell


def fit_cloth(obj, body, gap, rounds=3):
    """Kumaşı vücuda oturtur: her köşenin tene uzaklığını gap(co) -> (en az, en çok) aralığına çeker."""
    links = [[] for _ in obj.data.vertices]
    for e in obj.data.edges:
        a, b = e.vertices
        links[a].append(b)
        links[b].append(a)
    counts = {}
    for p in obj.data.polygons:
        for key in p.edge_keys:
            counts[key] = counts.get(key, 0) + 1
    border = {i for key, n in counts.items() if n == 1 for i in key}
    for step in range(rounds):
        for v in obj.data.vertices:
            hit, where, normal, _ = body.closest_point_on_mesh(v.co)
            if not hit:
                continue
            away = v.co - where
            signed = away.length if away.dot(normal) >= 0 else -away.length
            low, high = gap(v.co)
            wanted = min(max(signed, low), high)
            if wanted == signed:
                continue
            direction = away.normalized() if signed > 0.002 else normal
            moved = where + direction * wanted
            if v.index in border:
                moved.z = v.co.z  # etek, paça ve yaka çizgisi düz kalsın
            v.co = moved
        if step < rounds - 1:
            for _ in range(3):
                old = [v.co.copy() for v in obj.data.vertices]
                for v in obj.data.vertices:
                    if v.index not in border and links[v.index]:
                        mean = sum((old[j] for j in links[v.index]), Vector()) / len(links[v.index])
                        v.co = old[v.index].lerp(mean, 0.5)
    obj.data.update()


HAIR_STYLES = ("kisa", "kivircik", "kabarik", "kut", "atkuyrugu", "topuz", "uzun")
TIP_BONE = "SacUcu"


def smoothstep(t):
    t = min(max(t, 0), 1)
    return t * t * (3 - 2 * t)


def add_hair_bone(rig, eye, face):
    """Saç uçlarının kafanın ardından sallanması için ek kemik."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    head = next(b for b in rig.data.edit_bones if b.name.split(":")[-1] == "Head")
    tip = rig.data.edit_bones.new(TIP_BONE)
    tip.head = (0, eye.y + face * 1.5, eye.z + face * 0.35)
    tip.tail = (0, eye.y + face * 1.6, eye.z - face * 0.8)
    tip.parent = head
    bpy.ops.object.mode_set(mode="OBJECT")


def tube(points, radii, sides=10, flat=1.0):
    """Nokta dizisi boyunca kapalı uçlu boru: (köşeler, yüzeyler)."""
    verts, faces = [], []
    for i, p in enumerate(points):
        ahead = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        side = ahead.cross(Vector((0, 0, 1)) if abs(ahead.normalized().z) < 0.9 else Vector((1, 0, 0))).normalized()
        up = side.cross(ahead).normalized()
        for k in range(sides):
            a = k / sides * 2 * math.pi
            verts.append(p + side * math.cos(a) * radii[i] + up * math.sin(a) * radii[i] * flat)
    for i in range(len(points) - 1):
        for k in range(sides):
            n = (k + 1) % sides
            faces.append((i * sides + k, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + k))
    last = (len(points) - 1) * sides
    faces.append(tuple(range(sides - 1, -1, -1)))
    faces.append(tuple(last + k for k in range(sides)))
    return verts, faces


def attach(name, verts, faces, material, rig, tip_weight=None, solid=0.0, uvs=None):
    """Ağı oluşturur, kafa kemiğine (ve istenirse saç ucu kemiğine) bağlar."""
    import bmesh
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if uvs:
        # u: tutamın yeri, v: kökten uca. Oyun saç tellerini bu koordinatlarla çizer.
        layer = mesh.uv_layers.new(name="Tel")
        for p in mesh.polygons:
            us = [uvs[i][0] for i in p.vertices]
            for loop, i, u in zip(p.loop_indices, p.vertices, us):
                layer.data[loop].uv = (u + 1 if max(us) - u > 0.5 else u, uvs[i][1])
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    if solid:
        apply_modifier(obj, "SOLIDIFY", thickness=solid, offset=-1)
    mesh = obj.data
    mesh.materials.append(material)
    for p in mesh.polygons:
        p.use_smooth = True
    head_name = next(b.name for b in rig.data.bones if b.name.split(":")[-1] == "Head")
    head = obj.vertex_groups.new(name=head_name)
    tip = obj.vertex_groups.new(name=TIP_BONE)
    for v in mesh.vertices:
        w = tip_weight(v.co) if tip_weight else 0.0
        head.add([v.index], 1 - w, "REPLACE")
        if w > 0:
            tip.add([v.index], w, "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    return obj


def make_hair(body, style, eye, face, neck_z, material):
    """Kafanın çevresini tarayarak düzgün kenarlı bir saç modeli üretir."""
    long_hair = style in ("kut", "uzun")
    pulled = style in ("atkuyrugu", "topuz")
    center = Vector((0, eye.y + face * 0.95, eye.z + face * 0.15))
    columns, rows = 64 if long_hair else 96, 15
    front_z = eye.z + face * (0.50 if long_hair else 0.68 if pulled else 0.58)
    nape_z = eye.z - face * (0.42 if not pulled else 0.30)

    # Kulağın yeri: göz hizasında kafanın en dışarı taşan yeri
    around = [v.co for v in body.data.vertices if abs(v.co.z - eye.z) < face * 0.7 and abs(v.co.y - eye.y - face) < face * 0.6]
    widest = max(abs(c.x) for c in around)
    ear = [c for c in around if abs(c.x) > widest - 0.007]
    ear_front, ear_back = min(c.y for c in ear) - 0.010, max(c.y for c in ear) + 0.004
    ear_top = max(c.z for c in ear) + 0.006

    def hairline(co):
        """Verilen derinlikte (önden arkaya) saçın başladığı yükseklik."""
        side = abs(co.x) / face
        burn = ear_front - face * 0.24
        low = ear_top if pulled else eye.z - face * 0.22
        # (derinlik, yükseklik): alın, şakak, favori, kulak üstü, ense
        line = ((burn - face * 0.34, front_z), (burn - face * 0.10, front_z - face * 0.10), (burn, eye.z + face * 0.12), (burn + face * 0.05, low),
                (ear_front - face * 0.03, low), (ear_front + face * 0.05, ear_top), (ear_back - face * 0.02, ear_top),
                (ear_back + face * 0.10, eye.z - face * 0.12), (ear_back + face * 0.45, nape_z))
        z = line[-1][1]
        if co.y <= line[0][0]:
            z = front_z + face * 0.06 * math.exp(-((side - 0.46) / 0.13) ** 2)
        else:
            for (y0, z0), (y1, z1) in zip(line, line[1:]):
                if y0 < co.y <= y1:
                    z = z0 + (z1 - z0) * smoothstep((co.y - y0) / (y1 - y0))
                    break
        return z + noise.noise(co * 60) * face * 0.03

    def surface(theta, elevation):
        """theta=0 yüzün önü; elevation=pi/2 tepe."""
        d = Vector((math.sin(theta) * math.cos(elevation),
                    -math.cos(theta) * math.cos(elevation), math.sin(elevation)))
        hit, where, _, _ = body.ray_cast(center + d * 0.5, -d)
        return (where if hit else center + d * face), d

    def thickness(theta, el, point):
        if style == "kivircik":
            lumps = noise.noise(point * 42) * 0.013 + noise.noise(point * 85) * 0.006
            return 0.007 + lumps * 0.5
        if style == "kabarik":
            front = max(0.0, math.cos(theta)) ** 1.5 * smoothstep((el - 0.45) / 0.5)
            comb = math.sin(point.x * 260 + noise.noise(point * 20) * 3) * 0.0022
            return 0.004 + 0.026 * front + comb
        if pulled:
            return 0.003 + math.sin(theta * 34) * 0.0006
        strand = math.sin(theta * 31) * 0.0012 + math.sin(theta * 13 + 1) * 0.0018
        return (0.015 if long_hair else 0.0025) + strand * (1 if long_hair else 0.4)

    grid = []
    for c in range(columns + 1):
        u = c / columns  # 0 ve 1 yüzün ortası
        theta = u * 2 * math.pi
        column = []
        low = 0.0
        if not long_hair:
            low = math.pi / 2
            while low > -0.9 and surface(theta, low)[0].z > hairline(surface(theta, low)[0]):
                low -= 0.02
        for k in range(rows + 1):
            t = k / rows
            el = math.pi / 2 + (low - math.pi / 2) * t
            angle = theta
            if long_hair:
                z_here = center.z + math.sin(el) * face * 0.95
                opening = math.radians(56) * smoothstep((front_z + face * 0.12 - z_here) / (face * 0.55))
                angle = opening + u * (2 * math.pi - 2 * opening)
            point, d = surface(angle, el)
            rim = 1.0 if long_hair else smoothstep((1 - t) / (0.12 if pulled else 0.2))
            # Tepede sütunlar birleşir; doku orada düz bir değere yaklaşır.
            blend = smoothstep(t / 0.15)
            base = {"kivircik": 0.008, "kabarik": 0.010, "kut": 0.015, "uzun": 0.015, "kisa": 0.003}.get(style, 0.003)
            thick = base + (thickness(angle, el, point) - base) * blend
            column.append(point + d * (0.0012 + thick * rim))
        if long_hair:
            last = column[-1]
            axis = Vector((0, center.y, 0))
            end_z = neck_z + 0.02
            flat = Vector((last.x, last.y, 0)) - axis
            for k in range(1, 15 if style == "uzun" else 0):
                # Omuzların arkasına dökülüp sırta yaslanır
                t = k / 14
                z = last.z + (neck_z - 0.17 - last.z) * t
                drift = smoothstep(t * 1.25)
                bent = math.pi + (angle - math.pi) * (1 - 0.5 * drift)
                d = Vector((math.sin(bent), -math.cos(bent), 0))
                origin = Vector((0, center.y, z))
                hit, where, _, _ = body.ray_cast(origin + d * 0.24, -d, distance=0.24)
                reach = flat.length * (1 + 0.08 * math.sin(t * math.pi))
                if hit:
                    reach = max(reach, (where - origin).length + 0.030)
                column.append(origin + d * reach)
            for k in range(1, 8 if style == "kut" else 0):
                t = k / 7
                width = 1.0 + 0.03 * math.sin(t * math.pi * 0.8) - 0.12 * t * t
                column.append(axis + flat * width + Vector((0, 0, last.z + (end_z - last.z) * t)))
        grid.append(column)

    if long_hair:
        # Kulağın olduğu sütunlar dışarı fırlamasın; saç kulağın üstünden düz iner.
        for k in range(len(grid[0])):
            if grid[columns // 2][k].z > ear_top + face * 0.45:
                continue
            flats = [Vector((col[k].x, col[k].y - center.y, 0)) for col in grid]
            reach = [f.length for f in flats]
            wide = [max(reach[max(0, c - 5):c + 6]) for c in range(columns + 1)]
            for _ in range(3):
                wide = [sum(wide[max(0, c - 3):c + 4]) / len(wide[max(0, c - 3):c + 4]) for c in range(columns + 1)]
            ease = smoothstep((ear_top + face * 0.45 - grid[columns // 2][k].z) / (face * 0.45))
            for c, col in enumerate(grid):
                if flats[c].length > 1e-5:
                    col[k] = col[k] + flats[c] * ((max(wide[c], reach[c]) / flats[c].length - 1) * ease)

    if long_hair:
        # Tepeden yana dönüşte kırık bir çizgi kalmasın.
        for _ in range(5):
            old = [[p.copy() for p in col] for col in grid]
            for c, col in enumerate(grid):
                for k in range(4, len(col) - 1):
                    col[k] = old[c][k] * 0.4 + (old[c][k - 1] + old[c][k + 1]) * 0.3

    height = len(grid[0])
    verts = [p for column in grid for p in column]
    uvs = [(c / columns, k / (height - 1)) for c in range(columns + 1) for k in range(height)]
    faces = [(c * height + k, c * height + k + 1, (c + 1) * height + k + 1, (c + 1) * height + k)
             for c in range(columns) for k in range(height - 1)]

    def add(part, sides):
        base = len(verts)
        verts.extend(part[0])
        faces.extend(tuple(i + base for i in f) for f in part[1])
        rings = len(part[0]) // sides
        uvs.extend(((i % sides) / sides, (i // sides) / (rings - 1)) for i in range(len(part[0])))

    weight = None
    if long_hair:
        weight = lambda co: 0.75 * smoothstep((eye.z - co.z) / (face * 1.1))
    if style == "atkuyrugu":
        root, d = surface(math.pi, 0.42)
        root = root + d * 0.012
        path = [root + Vector((0, y * face, z * face)) for y, z in
                ((-0.05, 0), (0.16, 0.06), (0.36, 0.02), (0.50, -0.16), (0.56, -0.42), (0.55, -0.75), (0.50, -1.1), (0.44, -1.45), (0.40, -1.7))]
        shape = (0.20, 0.13, 0.20, 0.25, 0.26, 0.24, 0.20, 0.13, 0.03)
        add(tube(path, [face * w for w in shape], 14, 0.8), 14)
        weight = lambda co: smoothstep((co.y - root.y - face * 0.1) / (face * 0.4))
    if style == "topuz":
        root, d = surface(math.pi, 0.85)
        middle = root + d * face * 0.30
        rings = []
        for i in range(13):
            lat = -math.pi / 2 + math.pi * i / 12
            for k in range(20):
                lon = k / 20 * 2 * math.pi
                twist = 1 + 0.05 * math.sin(lon * 3 + lat * 5)
                size = face * 0.40 * twist
                rings.append(middle + Vector((math.cos(lat) * math.cos(lon) * size,
                                              math.cos(lat) * math.sin(lon) * size, math.sin(lat) * size * 0.88)))
        add((rings, [(i * 20 + k, i * 20 + (k + 1) % 20, (i + 1) * 20 + (k + 1) % 20, (i + 1) * 20 + k)
                     for i in range(12) for k in range(20)]), 20)
    return attach("Sac_" + style, verts, faces, material, body.parent, weight, 0.010 if long_hair else 0.0, uvs)


def make_cloth(name, verts, faces, color, body, thickness=0.0, weigh=None):
    """Elle kurulan giysi parçası. Ağırlıklar vücuttan ya da weigh(co) -> {kemik: pay} işlevinden gelir."""
    import bmesh
    rig = body.parent
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    if thickness:
        apply_modifier(obj, "SOLIDIFY", thickness=thickness, offset=0)
    if weigh:
        full = {b.name.split(":")[-1]: b.name for b in rig.data.bones}
        for v in obj.data.vertices:
            for short, w in weigh(v.co).items():
                group = obj.vertex_groups.get(full[short]) or obj.vertex_groups.new(name=full[short])
                group.add([v.index], w, "REPLACE")
    else:
        apply_modifier(obj, "DATA_TRANSFER", object=body, use_vert_data=True,
                       data_types_verts={"VGROUP_WEIGHTS"}, vert_mapping="POLYINTERP_NEAREST")
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    obj.data.materials.append(make_material(name, color, 0.95))
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def make_collar(body, neck, color):
    """Gömlek ve polo yakası: ensede dik durur, önde iki uç aşağı döner."""
    axis = Vector((0, neck.y + 0.004, 0))
    verts, faces = [], []
    columns, gap = 40, math.radians(7)
    for c in range(columns + 1):
        theta = gap + (2 * math.pi - 2 * gap) * c / columns
        d = Vector((math.sin(theta), -math.cos(theta), 0))
        front = max(0.0, math.cos(theta))
        z = neck.z + 0.018 + 0.42 * (-math.cos(theta) * 0.06)
        hit, where, _, _ = body.ray_cast(Vector((0, axis.y, z + 0.015)), d)
        reach = min((where - Vector((0, axis.y, z + 0.015))).length, 0.085) if hit else 0.06
        for out, up in ((0.012, -0.010), (0.007, 0.024), (0.011, 0.030), (0.017, 0.022), (0.026 + 0.006 * front, -0.004 - 0.030 * front ** 4)):
            verts.append(axis + d * (reach + out) + Vector((0, 0, z + up)))
    for c in range(columns):
        for k in range(4):
            a = c * 5 + k
            faces.append((a, a + 1, a + 6, a + 5))
    return make_cloth("Yaka", verts, faces, color, body, 0.003)


def make_hood(body, neck, color):
    """Sırta düşen kapüşon."""
    verts, faces = [], []
    columns, sides = 30, 12
    for c in range(columns + 1):
        t = c / columns
        theta = math.radians(38) + math.radians(284) * t
        back = (1 - math.cos(theta)) / 2
        d = Vector((math.sin(theta), -math.cos(theta), 0))
        thick = (0.013 + 0.030 * smoothstep(back)) * smoothstep(min(t, 1 - t) / 0.10 + 0.25)
        middle = Vector((0, neck.y + 0.012, neck.z + 0.028 - 0.040 * (1 - back))) + d * (0.074 + 0.028 * back)
        for k in range(sides):
            a = k / sides * 2 * math.pi
            drop = 0.045 * back ** 3 * max(0.0, -math.sin(a))
            verts.append(middle + d * math.cos(a) * thick + Vector((0, 0, math.sin(a) * thick * 0.95 - drop)))
    for c in range(columns):
        for k in range(sides):
            n = (k + 1) % sides
            faces.append((c * sides + k, c * sides + n, (c + 1) * sides + n, (c + 1) * sides + k))
    faces.append(tuple(range(sides)))
    faces.append(tuple(columns * sides + k for k in range(sides)))
    return make_cloth("Kapuson", verts, faces, color, body)


def make_skirt(body, top, bottom, hips, color):
    """Belden dize inen, pileli etek."""
    verts, faces = [], []
    columns, rows = 56, 10
    for c in range(columns):
        theta = c / columns * 2 * math.pi
        d = Vector((math.sin(theta), -math.cos(theta), 0))
        widest = 0.0
        for k in range(rows + 1):
            t = k / rows
            origin = Vector((0, hips.y, top + (bottom - top) * t))
            hit, where, _, _ = body.ray_cast(origin + d * 0.30, -d, distance=0.30)
            widest = max(widest, (where - origin).length if hit else 0.0)
            pleat = math.sin(theta * 14) * 0.007 * t
            verts.append(origin + d * (widest + 0.004 + 0.012 * smoothstep(t * 4) + 0.045 * t * t + pleat))
    for c in range(columns):
        n = (c + 1) % columns
        for k in range(rows):
            faces.append((c * (rows + 1) + k, c * (rows + 1) + k + 1, n * (rows + 1) + k + 1, n * (rows + 1) + k))

    def weigh(co):
        legs = 0.65 * smoothstep((top - 0.10 - co.z) / 0.25)
        left = smoothstep(co.x / 0.16 + 0.5)
        return {"Hips": 1 - legs, "LeftUpLeg": legs * left, "RightUpLeg": legs * (1 - left)}

    return make_cloth("Etek", verts, faces, color, body, 0.0, weigh)


def make_glasses(body, eyes, face):
    """Gözlük çerçevesi ve ayrı, koyu güneş gözlüğü camları."""
    rig = body.parent
    left = [co for co in eyes if co.x > 0]
    middle = sum(left, Vector()) / len(left)
    front = min(co.y for co in eyes) - face * 0.145
    half_w, half_h = face * 0.265, face * 0.215

    def rim(side, steps=28):
        points = []
        for i in range(steps):
            a = i / steps * 2 * math.pi
            c, n = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** 0.6, c) * half_w
            z = math.copysign(abs(n) ** 0.6, n) * half_h
            points.append(Vector((side * middle.x + x, front + (x * side / half_w + 1) * face * 0.03, middle.z - face * 0.03 + z)))
        return points

    verts, faces, lens_v, lens_f = [], [], [], []

    def add(part):
        base = len(verts)
        verts.extend(part[0])
        faces.extend(tuple(i + base for i in f) for f in part[1])

    thin = face * 0.024
    for side in (1, -1):
        loop = rim(side)
        add(tube(loop + [loop[0], loop[1]], [thin] * (len(loop) + 2), 6))
        base = len(lens_v)
        lens_v.extend(loop)
        lens_f.append(tuple(base + i for i in range(len(loop))))
        hinge = Vector((side * (middle.x + half_w), front + face * 0.06, middle.z + face * 0.05))
        ear_y = middle.y + face * 0.95
        hit, where, _, _ = body.ray_cast(Vector((side * 0.5, ear_y - face * 0.2, hinge.z)), Vector((-side, 0, 0)))
        width = abs(where.x) + 0.003 if hit else face * 0.75
        add(tube([hinge, Vector((side * width, front + face * 0.22, hinge.z)), Vector((side * width, ear_y - face * 0.15, hinge.z)),
                  Vector((side * (width - 0.002), ear_y + face * 0.12, hinge.z - face * 0.12))], [thin] * 3 + [thin * 0.7], 6))
    inner = middle.x - half_w
    add(tube([Vector((inner, front, middle.z)), Vector((0, front - face * 0.02, middle.z + face * 0.04)), Vector((-inner, front, middle.z))], [thin] * 3, 6))
    frame = attach("Gozluk", verts, faces, make_material("Gozluk", (0.03, 0.03, 0.035), 0.35), rig)
    lens = attach("Cam", lens_v, lens_f, make_material("Cam", (0.02, 0.02, 0.03), 0.08), rig)
    return frame, lens


def weight_offsets(body, macro):
    """Aynı kişinin çok kilolu ve çok zayıf hâline göre köşe farkları."""
    result = {}
    for name, weight in (("kilolu", 1.0), ("zayif", 0.0)):
        other = HumanService.create_human(macro_detail_dict={**macro, "weight": weight})
        TargetService.bake_targets(other)
        top = max(v.co.z for v in body.data.vertices if v.index < 13380)
        moves = []
        for a, b in zip(body.data.vertices, other.data.vertices):
            # Yüz az, gövde belirgin değişsin; MPFB'nin kendi aralığı oyun için fazla ılımlı.
            low = smoothstep((top * 0.87 - a.co.z) / (top * 0.06))
            move = (b.co - a.co) * ((1.7 + 0.5 * low) if name == "kilolu" else (1.0 + 0.4 * low))
            if name == "kilolu" and abs(a.co.x) < top * 0.13:
                # Göbek: gövdenin ön ve yanlarında yumuşak bir çıkıntı
                belly = math.exp(-((a.co.z - top * 0.60) / (top * 0.085)) ** 2) * (1 - smoothstep((abs(a.co.x) - top * 0.07) / (top * 0.06)))
                front = smoothstep((0.04 - a.co.y) / 0.10)
                move += Vector((a.co.x * 0.25 * belly, -top * 0.050 * belly * front, 0))
            moves.append(move)
        result[name] = moves
        bpy.data.objects.remove(other)
    return result


def follow_weight(body, obj):
    """Giysi, saç ve gözlük de vücutla birlikte kilo alıp verir."""
    from mathutils.kdtree import KDTree
    keys = body.data.shape_keys.key_blocks
    points = [k.co for k in keys["Basis"].data]
    tree = KDTree(len(points))
    for i, co in enumerate(points):
        tree.insert(co, i)
    tree.balance()
    near = [tree.find_n(v.co, 8) for v in obj.data.vertices]
    links = [[] for _ in obj.data.vertices]
    for e in obj.data.edges:
        a, b = e.vertices
        links[a].append(b)
        links[b].append(a)
    obj.shape_key_add(name="Basis")
    for name in ("kilolu", "zayif"):
        delta = [k.co - p for k, p in zip(keys[name].data, points)]
        moves = []
        for found in near:
            total, weights = Vector(), 0.0
            for _, i, d in found:
                w = 1 / (d + 0.004)
                total += delta[i] * w
                weights += w
            moves.append(total / weights)
        for _ in range(8):
            moves = [(m + sum((moves[j] for j in link), Vector())) / (len(link) + 1) for m, link in zip(moves, links)]
        key = obj.shape_key_add(name=name)
        for i, m in enumerate(moves):
            key.data[i].co = obj.data.vertices[i].co + m
        key.value = 0


def add_expressions(body, extra):
    """MPFB yüz birimlerini oyunun ifade adları altında birleştirir."""
    root = LocationService.get_mpfb_data("targets")
    folder = os.path.join(root, "expression", "units", "caucasian")
    basis = [v.co.copy() for v in body.data.vertices]
    offsets = {}
    for name, units in EXPRESSIONS.items():
        total = [Vector() for _ in basis]
        for unit in units:
            key = TargetService.load_target(body, os.path.join(folder, unit + ".target.gz"), name="gecici")
            for i, point in enumerate(key.data):
                total[i] += point.co - basis[i]
            body.shape_key_remove(key)
        offsets[name] = total
    offsets.update(extra)
    if body.data.shape_keys:
        body.shape_key_clear()
    body.shape_key_add(name="Basis")
    for name, total in offsets.items():
        key = body.shape_key_add(name=name)
        for i, delta in enumerate(total):
            key.data[i].co = basis[i] + delta
        key.value = 0


def mark_materials(body, mouth):
    """Göz, diş ve ağız içine ayrı malzeme verir."""
    def verts_of(*names):
        ids = {body.vertex_groups[n].index for n in names}
        return {v.index for v in body.data.vertices if any(g.group in ids for g in v.groups)}

    eyes = verts_of("helper-l-eye", "helper-r-eye")
    teeth = verts_of("helper-upper-teeth", "helper-lower-teeth")
    tongue = verts_of("helper-tongue")
    for p in body.data.polygons:
        first = p.vertices[0]
        if first in eyes:
            p.material_index = 1
        elif first in teeth:
            p.material_index = 3
        elif first in tongue:
            p.material_index = 2
        else:
            p.material_index = 0
    # Dudakların arkasında, önden görünmeyen yüzeyler ağız içidir.
    for p in body.data.polygons:
        d = p.center - mouth
        if p.material_index == 0 and abs(d.x) < 0.04 and abs(d.z) < 0.045 and -0.09 < d.y < 0.06:
            start = p.center + Vector((0, -0.5, 0))
            hit, where, _, index = body.ray_cast(start, Vector((0, 1, 0)))
            behind = body.ray_cast(p.center + Vector((0, 0.5, 0)), Vector((0, -1, 0)))[3]
            # Arkadan görünen yüzey ensedir, ağız içi değildir.
            if hit and index != p.index and behind != p.index and where.y < p.center.y - 0.004:
                p.material_index = 2


def remove_hidden_skin(body, covers, margin):
    """Giysinin altındaki cildi siler; açıklıklarda margin sıra cilt bırakır."""
    groups = bone_lookup(body, body.parent)
    hidden = {v.index for v in body.data.vertices
              if covers(dominant_bone(body, v, groups), v.co)}
    edges = [tuple(e.vertices) for e in body.data.edges]
    for _ in range(margin):
        border = {i for a, b in edges if (a in hidden) != (b in hidden) for i in (a, b)}
        hidden -= border
    keep_vertices(body, lambda v: v.index not in hidden)


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def render_check(path, height):
    """Önden ve arkadan görünümü yan yana değil, iki ayrı dosyaya çizer."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_backface_culling = False
    scene.render.resolution_x, scene.render.resolution_y = 540, 960
    cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
    scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    scene.camera = cam
    views = {"": (20, 0.5, 1.15), "_yakin": (35, 0.88, 0.42), "_arka": (150, 0.5, 1.15)}
    for suffix, (degrees, middle, scale) in views.items():
        target = Vector((0, 0, height * middle))
        cam.data.ortho_scale = height * scale
        angle = math.radians(degrees)
        cam.location = target + Vector((math.sin(angle), -math.cos(angle), 0)) * height * 4
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = path + suffix + ".png"
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def main():
    kind, out, checks = sys.argv[sys.argv.index("--") + 1:][:3]
    out, checks = os.path.abspath(out), os.path.abspath(checks)
    os.makedirs(out, exist_ok=True)
    os.makedirs(checks, exist_ok=True)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)

    macro = TargetService.get_default_macro_info_dict()
    macro.update(BODY_PRESETS[kind])
    body = HumanService.create_human(macro_detail_dict=macro)
    TargetService.bake_targets(body)
    heavier = weight_offsets(body, macro)
    rig = HumanService.add_builtin_rig(body, "mixamo_unity")
    assert rig is not None, "İskelet eklenemedi"
    add_expressions(body, heavier)

    mouth_group = body.vertex_groups["joint-mouth"].index
    mouth_verts = [v.co for v in body.data.vertices if any(g.group == mouth_group for g in v.groups)]
    mouth = sum(mouth_verts, Vector()) / len(mouth_verts)

    for mod in [m for m in body.modifiers if m.type == "MASK"]:
        body.modifiers.remove(mod)
    keep = {body.vertex_groups[n].index for n in KEEP_GROUPS if n in body.vertex_groups}
    keep_vertices(body, lambda v: any(g.group in keep for g in v.groups))

    body.name = body.data.name = "Vucut"
    body.data.materials.clear()
    for name, color, rough in (("Ten", (0.72, 0.48, 0.36), 0.6), ("Goz", (0.92, 0.92, 0.92), 0.2),
                               ("AgizIci", (0.25, 0.04, 0.05), 0.7), ("Dis", (0.95, 0.93, 0.86), 0.3)):
        body.data.materials.append(make_material(name, color, rough))
    mark_materials(body, mouth)

    height = max(v.co.z for v in body.data.vertices)

    def bone(name, end="head"):
        b = next(b for b in rig.data.bones if b.name.split(":")[-1] == name)
        return (b.head_local if end == "head" else b.tail_local).copy()

    # --- Tişört
    neck, hips = bone("Neck"), bone("Hips")
    hem = hips.z - height * 0.015
    cuts = [(neck + Vector((0, 0, 0.018)), Vector((0, -0.42, 1)).normalized(),
             lambda b, co: not (b or "").endswith(ARM_BONES)),
            (Vector((0, 0, hem)), Vector((0, 0, -1)), lambda b, co: abs(co.x) < height * 0.16)]
    for side in ("Left", "Right"):
        a, e = bone(side + "Arm"), bone(side + "ForeArm")
        hand = bone(side + "Hand")
        cuts.append((e.lerp(hand, 0.95), (hand - e).normalized(),
                     lambda b, co, side=side: b in (side + "ForeArm", side + "Hand")))

    def shirt_region(b, co):
        b = b or ""
        # Parmaklar atılır, bileğin kendisi kol ağzı kesilene kadar kalır.
        return co.z > hem - 0.05 and not ("Hand" in b and not b.endswith("Hand")) and not b.startswith("Head")

    def shirt_cloth(co, n):
        # Bele doğru bollaşan kumaş ve yatay ağırlıklı kıvrımlar
        low = smoothstep((neck.z - 0.12 - co.z) / (neck.z - hem))
        fold = noise.noise(Vector((co.x * 7, co.y * 7, co.z * 19))) * 0.012
        return 0.022 + 0.008 * low + fold * (0.25 + 0.75 * low)

    def shirt_gap(co):
        # Yaka ve omuz tene yakın, bel ve kol ağzı rahat
        low = smoothstep((neck.z - 0.10 - co.z) / 0.30)
        sleeve = smoothstep((abs(co.x) - height * 0.13) / 0.08)
        # Göğüste kumaş gergin durmaz, serbest düşer
        chest = smoothstep((0.02 - co.y) / 0.06) * smoothstep(1 - abs(co.z - neck.z + 0.20) / 0.17)
        return 0.009 + 0.003 * low + 0.006 * chest, 0.012 + 0.017 * low + 0.008 * sleeve + 0.016 * chest

    shirt_color = (0.10, 0.30, 0.55) if kind == "erkek" else (0.60, 0.15, 0.25)
    shirt = make_shell(body, "Tisort", shirt_color, 0.019, 16, shirt_cloth, cuts, shirt_region)
    fit_cloth(shirt, body, shirt_gap)

    # --- Pantolon
    ankle = bone("LeftFoot").z + 0.015
    waist = hips.z + height * 0.03
    knee = bone("LeftLeg").z

    def pants_cloth(co, n):
        # Dizde ve paçada kıvrılan, aşağı doğru düz inen bol kesim
        down = smoothstep((hips.z - 0.12 - co.z) / 0.3)
        bunch = max(smoothstep(1 - abs(co.z - ankle - 0.04) / 0.13), 0.6 * smoothstep(1 - abs(co.z - knee) / 0.10))
        fold = noise.noise(Vector((co.x * 9, co.y * 9, co.z * 26))) * 0.014 * bunch
        return 0.022 + 0.014 * down + 0.008 * smoothstep(1 - (co.z - ankle) / 0.2) + fold

    pants = make_shell(
        body, "Pantolon", (0.10, 0.11, 0.15), 0.024, 9, pants_cloth,
        [(Vector((0, 0, waist)), Vector((0, 0, 1)), lambda b, co: True),
         (Vector((0, 0, ankle)), Vector((0, 0, -1)), lambda b, co: True)],
        lambda b, co: abs(co.x) < height * 0.2 and "Hand" not in (b or "") and not (b or "").endswith(ARM_BONES))

    def pants_gap(co):
        # Kalça ve üst bacak oturur, dizden aşağı düz iner
        down = smoothstep((hips.z - 0.10 - co.z) / 0.35)
        cuff = smoothstep(1 - (co.z - ankle) / 0.10)  # paça ayakkabının üstüne düşer
        return 0.006 + 0.004 * down + 0.022 * cuff, 0.010 + 0.024 * down + 0.010 * cuff

    fit_cloth(pants, body, pants_gap)

    # --- Ayakkabı
    shoes = make_shell(
        body, "Ayakkabi", (0.80, 0.80, 0.82), 0.012, 34, 0.023,
        [(Vector((0, 0, ankle + 0.02)), Vector((0, 0, 1)), lambda b, co: True)],
        lambda b, co: co.z < ankle + 0.06)
    for v in shoes.data.vertices:
        # Taban: alta yakın kısım dışa taşar ve düz biter.
        if v.co.z < 0.022:
            side = 1 if v.co.x > 0 else -1
            axis = bone("LeftFoot" if side > 0 else "RightFoot")
            v.co.x += (v.co.x - axis.x) * 0.10
            v.co.y += (v.co.y - axis.y + 0.05) * 0.035
        v.co.z = max(v.co.z, -0.014)

    # --- Saç
    eye_ids = {body.vertex_groups[n].index for n in ("helper-l-eye", "helper-r-eye")}
    eyes = [v.co for v in body.data.vertices if any(g.group in eye_ids for g in v.groups)]
    eye = sum(eyes, Vector()) / len(eyes)
    top = height
    face = top - eye.z  # göz ile tepe arası; saç ve gözlük ölçüleri buna göre
    add_hair_bone(rig, eye, face)
    hair_material = make_material("Sac", (0.045, 0.028, 0.02), 0.6)
    hairs = [make_hair(body, style, eye, face, neck.z, hair_material) for style in HAIR_STYLES]
    frame, lens = make_glasses(body, eyes, face)

    collar = make_collar(body, neck, shirt_color)
    hood = make_hood(body, neck, shirt_color)
    skirt = make_skirt(body, hem + 0.03, knee + height * 0.035, hips, (0.10, 0.11, 0.15))
    extras = (collar, hood, skirt)

    for obj in (shirt, pants, *hairs, frame, lens, *extras):
        follow_weight(body, obj)

    def is_arm(b):
        return b is not None and (b.endswith(ARM_BONES) or "Shoulder" in b or "Hand" in b)

    # Kol ve bacak teni kalır: atlet, şort ve etekte görünür, uzun giyside oyun gizler.
    remove_hidden_skin(body, lambda b, co: not is_arm(b) and (co.z < ankle - 0.005 or hips.z - height * 0.07 < co.z < neck.z - 0.075), 1)

    for p in body.data.polygons:
        p.use_smooth = True
    meshes = (body, shirt, pants, shoes, *hairs, frame, lens, *extras)
    base = os.path.join(out, kind)
    for obj in (body, shirt, pants, shoes, frame, lens, *extras):
        while obj.data.uv_layers:
            obj.data.uv_layers.remove(obj.data.uv_layers[0])
    for style in HAIR_STYLES:
        for h in hairs:
            h.hide_render = h.name != "Sac_" + style
        lens.hide_render = style != "topuz"
        collar.hide_render = style not in ("kisa", "atkuyrugu")
        hood.hide_render = style not in ("kivircik", "topuz")
        skirt.hide_render = style not in ("kut", "topuz")
        pants.hide_render = not skirt.hide_render
        frame.hide_render = style not in ("topuz", "kisa")
        render_check(os.path.join(checks, f"{kind}_{style}"), height)
    pants.hide_render = False
    for h in (*hairs, frame, lens, *extras):
        h.hide_render = h.name != "Sac_uzun"
    for weight in ("kilolu", "zayif"):
        for obj in meshes:
            if obj.data.shape_keys:
                obj.data.shape_keys.key_blocks[weight].value = 1
        render_check(os.path.join(checks, f"{kind}_{weight}"), height)
        for obj in meshes:
            if obj.data.shape_keys:
                obj.data.shape_keys.key_blocks[weight].value = 0
    for h in (*hairs, frame, lens, *extras):
        h.hide_render = False

    if bpy.data.objects.get("Camera"):
        bpy.data.objects.remove(bpy.data.objects["Camera"])
    bpy.ops.export_scene.gltf(filepath=base + ".glb", export_format="GLB", export_yup=True,
                              export_animations=False, export_morph=True, export_morph_normal=False,
                              export_try_sparse_sk=True, export_texcoords=True, export_skins=True,
                              export_all_influences=False, export_apply=False)
    total = sum(triangles(o) for o in meshes)
    print(f"SONUC {kind}: boy={height:.2f} kemik={len(rig.data.bones)} ucgen={total} "
          f"glb={os.path.getsize(base + '.glb') / 1e6:.2f}MB "
          + " ".join(f"{o.name}={triangles(o)}" for o in meshes))


main()
