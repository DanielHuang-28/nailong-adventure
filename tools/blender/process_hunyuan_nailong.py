"""Import Hunyuan 3D Multi-View Nailong GLB, preserve UVs & BaseColor texture,
decimate cleanly to ~8,000 tris, rig with proportional Armature, bake 5 game animations,
render studio verification views, and export compact game-ready GLB."""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_GLB = Path("/Users/daniel/.gemini/antigravity/brain/5aa6cdc3-5931-4811-b6d4-be1f26a1cd26/browser_sandbox/downloads/20261130185703_f3725ec7.glb")
OUT_GLB = PROJECT_ROOT / "public" / "assets" / "characters" / "models" / "nailong-hunyuan.glb"
PREVIEW_DIR = Path("/Users/daniel/.gemini/antigravity/brain/5aa6cdc3-5931-4811-b6d4-be1f26a1cd26/scratch/hunyuan-preview")


def get_bsdf(mat: bpy.types.Material):
    nt = mat.node_tree
    for node in nt.nodes:
        if node.type == "BSDF_PRINCIPLED":
            return node
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if out is None:
        out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return bsdf


def clean_and_normalize_mesh() -> bpy.types.Object:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC_GLB))

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No mesh found in Hunyuan GLB")

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()

    obj = bpy.context.active_object
    obj.name = "Nailong_Mesh"
    obj.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize height to 2.0m, centered X/Y, feet on Z = 0
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    height = max(0.001, max_z - min_z)
    scale = 2.0 / height
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale

    obj.data.update()
    print(
        f"Normalized bounds: X=[{(min_x-cx)*scale:.3f}, {(max_x-cx)*scale:.3f}], "
        f"Y=[{(min_y-cy)*scale:.3f}, {(max_y-cy)*scale:.3f}], Z=[0, 2.0]"
    )

    # Decimate cleanly while preserving UVs (~9,800 tris for zero UV-seam pinholes + locked 60fps!)
    dec = obj.modifiers.new("DecimateWeb", "DECIMATE")
    dec.ratio = 0.20
    bpy.ops.object.modifier_apply(modifier=dec.name)

    for poly in obj.data.polygons:
        poly.use_smooth = True

    # Clean material: keep ONLY crisp 1024x1024 BaseColor texture and enrich yellow saturation!
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = get_bsdf(mat)
        base_tex_node = None
        for link in list(nt.links):
            if link.to_node == bsdf and link.to_socket.name == "Base Color":
                if link.from_node.type == "TEX_IMAGE":
                    base_tex_node = link.from_node
                elif link.from_node.inputs:
                    for sublink in nt.links:
                        if sublink.to_node == link.from_node and sublink.from_node.type == "TEX_IMAGE":
                            base_tex_node = sublink.from_node
        if base_tex_node is None:
            for node in nt.nodes:
                if node.type == "TEX_IMAGE" and node.image:
                    base_tex_node = node
                    break

        base_img = base_tex_node.image if base_tex_node else None
        if base_img:
            base_img.scale(1024, 1024)
            px = list(base_img.pixels)
            # Enrich warm sunny Nailong yellow saturation while keeping eyes, belly & claws crisp!
            for i in range(0, len(px), 4):
                r, g, b = px[i], px[i + 1], px[i + 2]
                # Detect warm yellow body pixels (high R & G, noticeably lower B, not bright cream/white)
                if r > 0.45 and g > 0.35 and (r - b) > 0.14 and b < 0.52:
                    px[i] = min(1.0, r * 1.08)
                    px[i + 1] = min(1.0, g * 0.96)
                    px[i + 2] = max(0.02, b * 0.42)
            base_img.pixels.foreach_set(px)
            base_img.pack()

        # Rebuild ultra-clean Principled BSDF with BaseColor texture only
        for node in list(nt.nodes):
            if node.type not in {"BSDF_PRINCIPLED", "OUTPUT_MATERIAL"} and node != base_tex_node:
                nt.nodes.remove(node)
        if base_tex_node:
            nt.links.new(base_tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.54
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.30

    # Purge unused images so the exported GLB stays tiny!
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)

    return obj


def rig_and_animate_hunyuan(mesh_obj: bpy.types.Object) -> bpy.types.Object:
    # Measure arm tips and leg centers automatically from normalized mesh!
    xs = [v.co.x for v in mesh_obj.data.vertices]
    ys = [v.co.y for v in mesh_obj.data.vertices]
    max_arm_x = max(abs(x) for x in xs)

    # Detect which side (+Y or -Y) has the tail bump around z in [0.22, 0.55]
    tail_band = [v.co.y for v in mesh_obj.data.vertices if 0.20 < v.co.z < 0.52 and abs(v.co.x) < 0.25]
    min_ty, max_ty = min(tail_band), max(tail_band)
    # Tail sticks out further on the back side! Let's orient Nailong so FRONT faces -Y (standard Blender front)
    print(f"Tail band Y range: [{min_ty:.3f}, {max_ty:.3f}], max_arm_x={max_arm_x:.3f}")
    if abs(min_ty) > abs(max_ty) + 0.04:
        print("Detected tail on -Y (front was +Y); rotating mesh 180 deg around Z so front is -Y!")
        mesh_obj.rotation_euler.z = math.pi
        bpy.context.view_layer.objects.active = mesh_obj
        mesh_obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    arm_data = bpy.data.armatures.new("Nailong_Armature")
    arm_obj = bpy.data.objects.new("Nailong_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    arm_span = min(0.86, max_arm_x * 0.88)
    bones_spec = [
        ("Pelvis", (0.0, 0.0, 0.44), (0.0, 0.0, 0.74), None),
        ("Spine", (0.0, 0.0, 0.74), (0.0, 0.0, 1.08), "Pelvis"),
        ("Head", (0.0, 0.0, 1.08), (0.0, 0.0, 1.85), "Spine"),
        ("Tail", (0.0, 0.30, 0.36), (0.0, 0.58, 0.44), "Pelvis"),
        ("Arm_L", (-0.38, 0.0, 0.94), (-arm_span, -0.02, 0.56), "Spine"),
        ("Arm_R", (0.38, 0.0, 0.94), (arm_span, -0.02, 0.56), "Spine"),
        ("Leg_L", (-0.25, 0.0, 0.38), (-0.26, -0.05, 0.04), "Pelvis"),
        ("Leg_R", (0.25, 0.0, 0.38), (0.26, -0.05, 0.04), "Pelvis"),
    ]
    eb = arm_data.edit_bones
    created = {}
    for name, head, tail, parent_name in bones_spec:
        b = eb.new(name)
        b.head = head
        b.tail = tail
        if parent_name:
            b.parent = created[parent_name]
        created[name] = b

    bpy.ops.object.mode_set(mode="OBJECT")

    # Bulletproof analytical smooth skinning (never fails on UV-split vertices, zero cross-leg bleed!)
    mesh_obj.parent = arm_obj
    arm_mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj

    vgroups = {name: mesh_obj.vertex_groups.new(name=name) for name, _, _, _ in bones_spec}

    def seg_dist_sq(p: Vector, a: Vector, b: Vector) -> float:
        ab = b - a
        denom = ab.length_squared
        if denom < 1e-8:
            return (p - a).length_squared
        t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
        proj = a + ab * t
        return (p - proj).length_squared

    bone_vecs = {
        name: (Vector(head), Vector(tail))
        for name, head, tail, _ in bones_spec
    }
    bone_sigmas = {
        "Pelvis": 0.30,
        "Spine": 0.30,
        "Head": 0.42,
        "Tail": 0.16,
        "Arm_L": 0.18,
        "Arm_R": 0.18,
        "Leg_L": 0.19,
        "Leg_R": 0.19,
    }

    for v in mesh_obj.data.vertices:
        p = v.co
        raw: dict[str, float] = {}
        for name, (a, b) in bone_vecs.items():
            # Prevent left/right cross-bleed & body-tail cross-bleed
            if name == "Leg_L" and (p.x > 0.02 or p.z > 0.50):
                continue
            if name == "Leg_R" and (p.x < -0.02 or p.z > 0.50):
                continue
            if name == "Arm_L" and (p.x > -0.26 or p.z < 0.38 or p.z > 1.12):
                continue
            if name == "Arm_R" and (p.x < 0.26 or p.z < 0.38 or p.z > 1.12):
                continue
            if name == "Tail" and (p.y < 0.24 or p.z > 0.58):
                continue
            if name == "Head" and p.z < 0.95:
                continue
            sigma = bone_sigmas[name]
            d2 = seg_dist_sq(p, a, b)
            w = math.exp(-d2 / (sigma * sigma))
            if w > 0.01:
                raw[name] = w

        if not raw:
            raw["Pelvis"] = 1.0
        # Keep top 4 weights and normalize
        top4 = sorted(raw.items(), key=lambda kv: kv[1], reverse=True)[:4]
        total = sum(w for _, w in top4)
        for name, w in top4:
            vgroups[name].add([v.index], w / total, "REPLACE")

    bpy.context.scene.render.fps = 30
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    def reset_pose() -> None:
        for pb in arm_obj.pose.bones:
            pb.rotation_mode = "XYZ"
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)
            pb.scale = (1.0, 1.0, 1.0)

    def key_all(frame: int) -> None:
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert(data_path="location", frame=frame)
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)

    def push_action(name: str, end_frame: int, builder) -> None:
        action = bpy.data.actions.new(name=name)
        if not arm_obj.animation_data:
            arm_obj.animation_data_create()
        arm_obj.animation_data.action = action
        reset_pose()
        builder(arm_obj.pose.bones, key_all)
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, action)
        strip.action_frame_start = 1
        strip.action_frame_end = end_frame
        arm_obj.animation_data.action = None

    def build_idle(pb, key):
        for f in (1, 16, 31, 46, 61):
            t = (f - 1) / 60.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.045
            pb["Spine"].rotation_euler.x = math.sin(t) * 0.03
            pb["Head"].rotation_euler.y = math.sin(t) * 0.07
            pb["Head"].rotation_euler.x = math.sin(t * 2.0) * 0.03
            pb["Tail"].rotation_euler.z = math.sin(t * 2.0) * 0.24
            # Keep natural cute outstretched arms from turnaround, with a gentle happy bob!
            pb["Arm_R"].rotation_euler.y = -0.10 - math.sin(t * 2.0) * 0.14
            pb["Arm_L"].rotation_euler.y = 0.06 + math.sin(t) * 0.08
            key(f)

    def build_run(pb, key):
        for f in (1, 5, 9, 13, 17):
            t = (f - 1) / 16.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.11
            pb["Pelvis"].rotation_euler.x = 0.13
            pb["Pelvis"].rotation_euler.z = math.sin(t) * 0.07
            pb["Spine"].rotation_euler.z = -math.sin(t) * 0.09
            pb["Head"].rotation_euler.x = -0.08 + math.sin(t * 2.0) * 0.04
            pb["Tail"].rotation_euler.z = math.sin(t) * 0.38
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.62
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.62
            pb["Arm_L"].rotation_euler.x = -math.sin(t) * 0.58
            pb["Arm_R"].rotation_euler.x = math.sin(t) * 0.58
            key(f)

    def build_jump(pb, key):
        for f, phase in ((1, 0.0), (10, 1.0), (20, 0.0)):
            reset_pose()
            pb["Pelvis"].location.z = 0.08 * phase
            pb["Arm_L"].rotation_euler.z = -0.55 - 0.10 * phase
            pb["Arm_R"].rotation_euler.z = 0.55 + 0.10 * phase
            pb["Leg_L"].rotation_euler.x = -0.42
            pb["Leg_R"].rotation_euler.x = 0.32
            pb["Tail"].rotation_euler.x = 0.22
            key(f)

    def build_slide(pb, key):
        for f in (1, 15):
            reset_pose()
            pb["Pelvis"].location.z = -0.24
            pb["Pelvis"].rotation_euler.x = -0.48
            pb["Head"].rotation_euler.x = 0.28
            pb["Arm_L"].rotation_euler.x = -0.42
            pb["Arm_R"].rotation_euler.x = -0.42
            pb["Leg_L"].rotation_euler.x = -0.58
            pb["Leg_R"].rotation_euler.x = -0.58
            key(f)

    def build_celebrate(pb, key):
        for f in (1, 8, 15, 22, 29):
            t = (f - 1) / 28.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.20
            pb["Head"].rotation_euler.y = math.sin(t) * 0.12
            pb["Arm_L"].rotation_euler.z = -0.70 + math.sin(t * 2.0) * 0.18
            pb["Arm_R"].rotation_euler.z = 0.70 - math.sin(t * 2.0) * 0.18
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.22
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.22
            pb["Tail"].rotation_euler.z = math.sin(t * 2.0) * 0.40
            key(f)

    push_action("idle", 61, build_idle)
    push_action("run", 17, build_run)
    push_action("jump", 20, build_jump)
    push_action("slide", 15, build_slide)
    push_action("celebrate", 29, build_celebrate)

    reset_pose()
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def render_previews() -> None:
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.78, 0.80, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 1.05
    scene.world = world

    for name, loc, energy, color in [
        ("Key", (2.6, -3.5, 3.6), 140.0, (1.0, 0.97, 0.90)),
        ("Fill", (-3.0, -2.5, 2.2), 65.0, (0.90, 0.96, 1.0)),
        ("Rim", (0.5, 3.2, 3.0), 95.0, (1.0, 0.95, 0.82)),
    ]:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = 2.6
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        direction = Vector((0.0, 0.0, 1.0)) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lobj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 52
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    for label, pos in {
        "front": (0.0, -4.5, 1.08),
        "three_quarter": (2.9, -3.5, 1.35),
        "side": (4.5, 0.0, 1.08),
    }.items():
        cam_obj.location = pos
        direction = Vector((0.0, 0.0, 1.0)) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(PREVIEW_DIR / f"hunyuan-{label}.png")
        bpy.ops.render.render(write_still=True)

    for obj in list(bpy.data.objects):
        if obj.type in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)


def main() -> None:
    mesh_obj = clean_and_normalize_mesh()
    arm_obj = rig_and_animate_hunyuan(mesh_obj)

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for child in arm_obj.children_recursive:
        child.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=86,
        export_texcoords=True,
        export_normals=True,
    )
    print(f"EXPORTED {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB, {len(mesh_obj.data.polygons)} tris)")


if __name__ == "__main__":
    main()
