"""Build a smooth, high-craft, rigged & animated Nailong GLB in Blender 4.5
matching docs/characters/nailong-turnaround-v1-approved.png."""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Euler, Vector

PROJECT_ROOT = Path(__file__).resolve().parents[2]
GLB_OUT = PROJECT_ROOT / "public" / "assets" / "characters" / "models" / "nailong-v2.glb"
BLEND_OUT = PROJECT_ROOT / "assets-source" / "blender" / "characters" / "nailong" / "nailong-v2-rigged.blend"
PREVIEW_DIR = Path("/Users/daniel/.gemini/antigravity/brain/5aa6cdc3-5931-4811-b6d4-be1f26a1cd26/scratch/nailong-preview")


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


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


def make_material(
    name: str,
    color: tuple[float, float, float, float],
    roughness: float = 0.55,
    specular: float = 0.35,
    emission: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = get_bsdf(mat)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_belly_texture(width: int = 512, height: int = 512) -> bpy.types.Image:
    """Generate a smooth front-projected texture with bright sunny Nailong yellow & crisp cream oval belly."""
    img = bpy.data.images.new("NailongBodyAlbedo", width=width, height=height, alpha=False)
    pixels = [0.0] * (width * height * 4)

    # Bright cheerful buttercup yellow (#FFD326) and soft warm cream (#FFF3C8) in linear space
    y_r, y_g, y_b = 1.0, 0.72, 0.032
    c_r, c_g, c_b = 1.0, 0.91, 0.58

    for py in range(height):
        v = py / (height - 1)  # 0=bottom, 1=top
        for px in range(width):
            u = px / (width - 1)  # 0..0.5 front, 0.5..1 back
            dx = (u - 0.25) / 0.118
            dy = (v - 0.325) / 0.185
            dist = math.sqrt(dx * dx + dy * dy)
            t = max(0.0, min(1.0, (1.0 - dist) / 0.055))
            t = t * t * (3.0 - 2.0 * t)
            if u > 0.48:
                t = 0.0

            r = y_r * (1.0 - t) + c_r * t
            g = y_g * (1.0 - t) + c_g * t
            b = y_b * (1.0 - t) + c_b * t

            idx = (py * width + px) * 4
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = 1.0

    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_body_material(texture: bpy.types.Image) -> bpy.types.Material:
    mat = bpy.data.materials.new(name="MAT_Nailong_Body")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = get_bsdf(mat)
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = texture
    tex_node.extension = "EXTEND"
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.62
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    return mat


def build_body_metaball() -> bpy.types.Object:
    """Sculpt Nailong's continuous chubby pear-shaped silhouette using smooth metaballs.
    Coordinate system: +Z up, -Y front (facing camera at -Y), +X right.
    Total height ~ 2.02 Blender units.
    """
    mball = bpy.data.metaballs.new("NailongMeta")
    mball.resolution = 0.032
    mball.render_resolution = 0.028
    mball.threshold = 0.62

    obj = bpy.data.objects.new("Nailong_Body", mball)
    bpy.context.collection.objects.link(obj)

    def add_ball(
        loc: tuple[float, float, float],
        radius: float,
        scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        elem_type: str = "ELLIPSOID",
        stiffness: float = 2.2,
    ) -> None:
        el = mball.elements.new(type=elem_type)
        el.co = loc
        el.radius = radius
        el.size_x, el.size_y, el.size_z = scale
        el.rotation = Euler(rot).to_quaternion()
        el.stiffness = stiffness

    # --- HEAD (smooth plump rounded dome + soft baby cheeks matching turnaround!) ---
    # Full round dome top (NOT pointy!)
    add_ball((0.0, 0.01, 1.56), 0.56, (0.98, 0.96, 0.92), stiffness=2.4)
    # Soft wide lower head / baby cheeks (gentle pear curve, no sharp lateral bumps)
    add_ball((0.0, -0.04, 1.35), 0.57, (1.05, 0.98, 0.82), stiffness=2.1)
    for side in (-1.0, 1.0):
        add_ball((side * 0.15, -0.07, 1.30), 0.34, (0.95, 0.92, 0.80), stiffness=1.9)
    # Gentle soft rounded snout curve in front
    add_ball((0.0, -0.22, 1.29), 0.26, (0.92, 0.78, 0.72), stiffness=1.9)

    # --- NECK WAIST (clean gentle tuck between chubby cheeks & torso) ---
    add_ball((0.0, 0.02, 1.07), 0.42, (0.96, 0.92, 0.66), stiffness=2.5)

    # --- TORSO & CHUBBY ROUND BELLY ---
    add_ball((0.0, 0.01, 0.87), 0.50, (1.04, 0.94, 0.84), stiffness=2.2)
    add_ball((0.0, -0.08, 0.58), 0.58, (1.04, 1.05, 0.94), stiffness=2.1)
    add_ball((0.0, 0.03, 0.43), 0.48, (1.08, 0.96, 0.78), stiffness=2.2)

    # --- SMOOTH OUTSTRETCHED CHUBBY ARMS (single smooth diagonal capsule per arm, zero bumps!) ---
    for side in (-1.0, 1.0):
        el = mball.elements.new(type="CAPSULE")
        el.co = (side * 0.60, -0.01, 0.76)
        el.radius = 0.22
        el.size_x = 0.31
        # Tilt capsule cleanly outward-downward ~44 deg just like turnaround sheet!
        el.rotation = Euler((0.0, side * 0.76, -side * 0.08)).to_quaternion()
        el.stiffness = 2.2

    # --- CHUBBY LEGS & STABLE FEET ---
    for side in (-1.0, 1.0):
        add_ball((side * 0.27, 0.01, 0.29), 0.265, (0.95, 0.98, 1.04), stiffness=2.5)
        add_ball((side * 0.27, -0.03, 0.14), 0.235, (0.96, 1.02, 0.82), stiffness=2.8)
        add_ball((side * 0.27, -0.14, 0.10), 0.215, (0.98, 1.15, 0.56), stiffness=3.0)

    # --- CUTE CHUBBY TAIL (short rounded nub curving gently up, matching turnaround!) ---
    add_ball((0.0, 0.42, 0.36), 0.185, (0.90, 1.06, 0.88), stiffness=2.4)
    add_ball((0.0, 0.54, 0.41), 0.145, (0.86, 1.10, 0.84), stiffness=2.6)

    # Convert metaball to mesh
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    body = bpy.context.active_object
    body.name = "Nailong_Body"

    # Flatten sole bottoms gently so Nailong stands cleanly on Z = 0
    min_z = min(v.co.z for v in body.data.vertices)
    for v in body.data.vertices:
        v.co.z -= min_z
        if v.co.z < 0.03:
            v.co.z *= 0.35

    # Smooth & gently decimate to crisp, lightweight ~5,500-7,000 tris for 60fps web!
    smooth = body.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.5
    smooth.iterations = 6
    bpy.ops.object.modifier_apply(modifier=smooth.name)

    decimate = body.modifiers.new("Decimate", "DECIMATE")
    decimate.ratio = 0.22
    bpy.ops.object.modifier_apply(modifier=decimate.name)

    for poly in body.data.polygons:
        poly.use_smooth = True

    # Project clean Front/Back UVs for the smooth cream oval belly texture!
    min_x = min(v.co.x for v in body.data.vertices)
    max_x = max(v.co.x for v in body.data.vertices)
    min_z = min(v.co.z for v in body.data.vertices)
    max_z = max(v.co.z for v in body.data.vertices)
    span_x = max(0.01, max_x - min_x)
    span_z = max(0.01, max_z - min_z)

    uv_layer = body.data.uv_layers.new(name="UVMap")
    for poly in body.data.polygons:
        # Strictly front-facing torso/head polygons only — zero belly leak onto tail or back!
        is_front = (poly.normal.y < -0.25) and (poly.center.y < -0.10)
        for loop_idx in poly.loop_indices:
            vert = body.data.vertices[body.data.loops[loop_idx].vertex_index]
            nx = (vert.co.x - min_x) / span_x
            nz = (vert.co.z - min_z) / span_z
            u = nx * 0.5 if is_front else 0.5 + nx * 0.5
            uv_layer.data[loop_idx].uv = (u, nz)

    return body


def add_uv_sphere(
    name: str,
    loc: tuple[float, float, float],
    scale: tuple[float, float, float],
    rot: tuple[float, float, float],
    mat: bpy.types.Material,
    segments: int = 20,
    rings: int = 14,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def build_facial_and_detail_parts(body: bpy.types.Object) -> dict[str, list[bpy.types.Object]]:
    """Build recessed glossy green Pixar eyes, soft eyelids, tiny cute smile, claws & paw pads."""
    mat_yellow = make_material("MAT_Nailong_Yellow_Lid", (1.0, 0.59, 0.028, 1.0), roughness=0.62, specular=0.28)
    mat_eye_white = make_material("MAT_Eye_White", (0.98, 0.98, 0.97, 1.0), roughness=0.12, specular=0.65)
    mat_iris_outer = make_material("MAT_Eye_Green_Dark", (0.015, 0.16, 0.035, 1.0), roughness=0.14, specular=0.6)
    mat_iris = make_material("MAT_Eye_Green", (0.04, 0.44, 0.09, 1.0), roughness=0.14, specular=0.65)
    mat_pupil = make_material("MAT_Eye_Black", (0.012, 0.01, 0.008, 1.0), roughness=0.06, specular=0.85)
    mat_highlight = make_material(
        "MAT_Eye_Highlight",
        (1.0, 1.0, 1.0, 1.0),
        roughness=0.05,
        emission=(1.0, 1.0, 1.0, 1.0),
        emission_strength=1.2,
    )
    mat_mouth = make_material("MAT_Mouth_Brown", (0.28, 0.10, 0.035, 1.0), roughness=0.55)
    mat_claw = make_material("MAT_Claw_Brown", (0.20, 0.085, 0.03, 1.0), roughness=0.45, specular=0.35)

    # Measure exact head surface depth at eye and mouth positions using raycast!
    depsgraph = bpy.context.evaluated_depsgraph_get()
    body_eval = body.evaluated_get(depsgraph)

    def sample_front_y(x: float, z: float, fallback: float) -> float:
        origin = Vector((x, -3.0, z))
        direction = Vector((0.0, 1.0, 0.0))
        hit, loc, _norm, _idx = body_eval.ray_cast(origin, direction)
        return loc.y if hit else fallback

    groups: dict[str, list[bpy.types.Object]] = {
        "Head": [],
        "Arm_L": [],
        "Arm_R": [],
        "Leg_L": [],
        "Leg_R": [],
    }

    # --- SNUG RECESSED GLOSSY GREEN EYES (zero protruding bulge in side view!) ---
    eye_z = 1.455
    eye_x_mag = 0.195
    for side in (-1.0, 1.0):
        tag = "L" if side < 0 else "R"
        ex = side * eye_x_mag
        surf_y = sample_front_y(ex, eye_z, -0.45)
        yaw = -side * 0.24

        # Oval glossy sclera tucked cleanly into the face curvature
        sclera = add_uv_sphere(
            f"Eye_Sclera_{tag}",
            (ex, surf_y + 0.022, eye_z),
            (0.098, 0.044, 0.118),
            (0.0, 0.0, yaw),
            mat_eye_white,
            20,
            14,
        )
        # Deep emerald iris rim
        iris_outer = add_uv_sphere(
            f"Eye_IrisRing_{tag}",
            (ex - side * 0.010, surf_y - 0.002, eye_z - 0.002),
            (0.078, 0.026, 0.094),
            (0.0, 0.0, yaw),
            mat_iris_outer,
            18,
            12,
        )
        # Bright emerald iris
        iris = add_uv_sphere(
            f"Eye_Iris_{tag}",
            (ex - side * 0.011, surf_y - 0.008, eye_z - 0.003),
            (0.068, 0.022, 0.084),
            (0.0, 0.0, yaw),
            mat_iris,
            18,
            12,
        )
        # Glossy black pupil
        pupil = add_uv_sphere(
            f"Eye_Pupil_{tag}",
            (ex - side * 0.012, surf_y - 0.016, eye_z - 0.002),
            (0.050, 0.018, 0.062),
            (0.0, 0.0, yaw),
            mat_pupil,
            16,
            12,
        )
        # Two crisp Pixar catchlight sparkles!
        hl_big = add_uv_sphere(
            f"Eye_HighlightBig_{tag}",
            (ex - side * 0.012 - 0.022, surf_y - 0.027, eye_z + 0.032),
            (0.021, 0.010, 0.023),
            (0.0, 0.0, yaw),
            mat_highlight,
            10,
            8,
        )
        hl_small = add_uv_sphere(
            f"Eye_HighlightSmall_{tag}",
            (ex - side * 0.012 + 0.018, surf_y - 0.027, eye_z - 0.024),
            (0.010, 0.007, 0.010),
            (0.0, 0.0, yaw),
            mat_highlight,
            8,
            6,
        )
        groups["Head"].extend([sclera, iris_outer, iris, pupil, hl_big, hl_small])

    # --- TINY GENTLE CUTE SMILE (tucked right into the soft snout surface) ---
    mouth_z = 1.295
    mouth_y = sample_front_y(0.0, mouth_z, -0.52)
    curve_data = bpy.data.curves.new("Nailong_Smile_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.009
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new("BEZIER")
    pts = [
        (-0.052, mouth_y + 0.012, mouth_z + 0.008),
        (0.0, mouth_y - 0.002, mouth_z - 0.007),
        (0.052, mouth_y + 0.012, mouth_z + 0.008),
    ]
    spline.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    smile_obj = bpy.data.objects.new("Nailong_Smile", curve_data)
    bpy.context.collection.objects.link(smile_obj)
    bpy.context.view_layer.objects.active = smile_obj
    bpy.ops.object.select_all(action="DESELECT")
    smile_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    smile_obj = bpy.context.active_object
    smile_obj.data.materials.append(mat_mouth)
    groups["Head"].append(smile_obj)

    # --- 3 NEAT BROWN CLAWS TUCKED INTO EACH HAND TIP ---
    for side in (-1.0, 1.0):
        arm_key = "Arm_L" if side < 0 else "Arm_R"
        for ci, (dx, dy, dz) in enumerate([
            (side * 0.77, -0.075, 0.51),
            (side * 0.83, -0.025, 0.53),
            (side * 0.86, 0.035, 0.56),
        ]):
            claw = add_uv_sphere(
                f"Hand_Claw_{arm_key}_{ci}",
                (dx, dy, dz),
                (0.028, 0.025, 0.034),
                (0.3, side * 0.4, 0.0),
                mat_claw,
                10,
                8,
            )
            groups[arm_key].append(claw)

    # --- 3 NEAT BROWN TOE CLAWS TUCKED INTO EACH FOOT + PAW PAD ---
    for side in (-1.0, 1.0):
        leg_key = "Leg_L" if side < 0 else "Leg_R"
        foot_cx = side * 0.27
        for ti, (tx_off, ty, tz) in enumerate([
            (-0.078, -0.285, 0.044),
            (0.0, -0.305, 0.046),
            (0.078, -0.285, 0.044),
        ]):
            toe = add_uv_sphere(
                f"Foot_Claw_{leg_key}_{ti}",
                (foot_cx + tx_off, ty, tz),
                (0.036, 0.044, 0.030),
                (0.15, 0.0, 0.0),
                mat_claw,
                10,
                8,
            )
            groups[leg_key].append(toe)

        # Cute brown paw pad on bottom of foot (visible when kicking feet back while running!)
        pad = add_uv_sphere(
            f"Foot_Pad_{leg_key}",
            (foot_cx, -0.10, 0.015),
            (0.11, 0.14, 0.018),
            (0.0, 0.0, 0.0),
            mat_claw,
            12,
            8,
        )
        groups[leg_key].append(pad)

    return groups


def rig_and_animate(body: bpy.types.Object, detail_groups: dict[str, list[bpy.types.Object]]) -> bpy.types.Object:
    """Create a clean game-ready Armature, skin Nailong smoothly, and bake 5 lively animations."""
    arm_data = bpy.data.armatures.new("Nailong_Armature")
    arm_obj = bpy.data.objects.new("Nailong_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    bones_spec = [
        ("Pelvis", (0.0, 0.0, 0.44), (0.0, 0.0, 0.72), None),
        ("Spine", (0.0, 0.0, 0.72), (0.0, 0.0, 1.08), "Pelvis"),
        ("Head", (0.0, 0.0, 1.08), (0.0, 0.0, 1.78), "Spine"),
        ("Tail", (0.0, 0.34, 0.35), (0.0, 0.64, 0.45), "Pelvis"),
        ("Arm_L", (-0.42, 0.0, 0.90), (-0.82, -0.04, 0.56), "Spine"),
        ("Arm_R", (0.42, 0.0, 0.90), (0.82, -0.04, 0.56), "Spine"),
        ("Leg_L", (-0.26, 0.0, 0.38), (-0.27, -0.08, 0.04), "Pelvis"),
        ("Leg_R", (0.26, 0.0, 0.38), (0.27, -0.08, 0.04), "Pelvis"),
    ]
    eb = arm_data.edit_bones
    created: dict[str, bpy.types.EditBone] = {}
    for name, head, tail, parent_name in bones_spec:
        b = eb.new(name)
        b.head = head
        b.tail = tail
        if parent_name:
            b.parent = created[parent_name]
        created[name] = b

    bpy.ops.object.mode_set(mode="OBJECT")

    # Skin the organic continuous body using automatic heat weights!
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    # Rigidly skin facial details & claws to their exact bones (zero distortion on eyes/claws!)
    for bone_name, objs in detail_groups.items():
        for obj in objs:
            vg = obj.vertex_groups.new(name=bone_name)
            vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
            mod = obj.modifiers.new("Armature", "ARMATURE")
            mod.object = arm_obj
            obj.parent = arm_obj

    # Bake 5 lively game actions as NLA tracks so glTF exports ALL clips cleanly!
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

    # 1. IDLE: cheerful breathing bounce + cute head tilt + friendly wave!
    def build_idle(pb, key):
        for f in (1, 16, 31, 46, 61):
            t = (f - 1) / 60.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.045
            pb["Spine"].rotation_euler.x = math.sin(t) * 0.04
            pb["Head"].rotation_euler.y = math.sin(t) * 0.07
            pb["Head"].rotation_euler.x = math.sin(t * 2.0) * 0.04
            pb["Tail"].rotation_euler.z = math.sin(t * 2.0) * 0.24
            # Friendly gentle right-hand wave
            pb["Arm_R"].rotation_euler.z = -0.35 + math.sin(t * 2.0) * 0.22
            pb["Arm_L"].rotation_euler.z = 0.08 - math.sin(t) * 0.08
            key(f)

    # 2. RUN: joyful toddler-dino sprint (pumping arms, alternating striding legs, bouncing hips, wagging tail!)
    def build_run(pb, key):
        for f in (1, 5, 9, 13, 17):
            t = (f - 1) / 16.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.11
            pb["Pelvis"].rotation_euler.x = 0.14  # eager forward sprint lean
            pb["Pelvis"].rotation_euler.z = math.sin(t) * 0.08
            pb["Spine"].rotation_euler.z = -math.sin(t) * 0.10
            pb["Head"].rotation_euler.x = -0.09 + math.sin(t * 2.0) * 0.04
            pb["Tail"].rotation_euler.z = math.sin(t) * 0.42
            # Alternating legs (showing those cute brown paw pads behind!)
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.68
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.68
            # Opposite pumping arms!
            pb["Arm_L"].rotation_euler.x = -math.sin(t) * 0.65
            pb["Arm_R"].rotation_euler.x = math.sin(t) * 0.65
            pb["Arm_L"].rotation_euler.z = 0.16
            pb["Arm_R"].rotation_euler.z = -0.16
            key(f)

    # 3. JUMP: arms raised cheerfully, legs tucked!
    def build_jump(pb, key):
        for f, phase in ((1, 0.0), (10, 1.0), (20, 0.0)):
            reset_pose()
            pb["Pelvis"].location.z = 0.08 * phase
            pb["Pelvis"].rotation_euler.x = -0.08 * phase
            pb["Arm_L"].rotation_euler.z = -0.62 - 0.12 * phase
            pb["Arm_R"].rotation_euler.z = 0.62 + 0.12 * phase
            pb["Leg_L"].rotation_euler.x = -0.45 - 0.15 * phase
            pb["Leg_R"].rotation_euler.x = 0.35 + 0.15 * phase
            pb["Tail"].rotation_euler.x = 0.25
            key(f)

    # 4. SLIDE: playful low forward tuck!
    def build_slide(pb, key):
        for f in (1, 15):
            reset_pose()
            pb["Pelvis"].location.z = -0.26
            pb["Pelvis"].rotation_euler.x = -0.52
            pb["Head"].rotation_euler.x = 0.32
            pb["Arm_L"].rotation_euler.x = -0.45
            pb["Arm_R"].rotation_euler.x = -0.45
            pb["Leg_L"].rotation_euler.x = -0.65
            pb["Leg_R"].rotation_euler.x = -0.65
            key(f)

    # 5. CELEBRATE: happy victory hops waving both hands!
    def build_celebrate(pb, key):
        for f in (1, 8, 15, 22, 29):
            t = (f - 1) / 28.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.22
            pb["Head"].rotation_euler.y = math.sin(t) * 0.12
            pb["Arm_L"].rotation_euler.z = -0.78 + math.sin(t * 2.0) * 0.18
            pb["Arm_R"].rotation_euler.z = 0.78 - math.sin(t * 2.0) * 0.18
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.25
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.25
            pb["Tail"].rotation_euler.z = math.sin(t * 2.0) * 0.45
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
    """Render front, 3/4, side, and back studio preview PNGs so we can visually inspect Nailong!"""
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.72, 0.78, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.9
    scene.world = world

    # Soft studio 3-point lighting
    for name, loc, energy, color in [
        ("Key", (2.6, -3.5, 3.8), 180.0, (1.0, 0.96, 0.88)),
        ("Fill", (-3.0, -2.5, 2.2), 70.0, (0.88, 0.95, 1.0)),
        ("Rim", (0.5, 3.2, 3.0), 110.0, (1.0, 0.92, 0.75)),
    ]:
        ldata = bpy.data.lights.new(name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = 2.6
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = loc
        direction = Vector((0.0, 0.0, 1.05)) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lobj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 52
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    views = {
        "front": (0.0, -4.4, 1.12),
        "three_quarter": (2.8, -3.5, 1.38),
        "side": (4.4, 0.0, 1.12),
        "back": (0.0, 4.4, 1.12),
    }
    for label, pos in views.items():
        cam_obj.location = pos
        direction = Vector((0.0, 0.0, 1.02)) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(PREVIEW_DIR / f"nailong-v2-{label}.png")
        bpy.ops.render.render(write_still=True)

    # Clean studio camera & lights before GLB export
    for obj in list(bpy.data.objects):
        if obj.type in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)


def main() -> None:
    clear_scene()
    body = build_body_metaball()
    tex = create_belly_texture(512, 512)
    body.data.materials.append(make_body_material(tex))
    detail_groups = build_facial_and_detail_parts(body)
    arm_obj = rig_and_animate(body, detail_groups)

    # Rotate root rig 180 deg around Z? In Blender -Y is front -> glTF exporter converts -Y to +Z.
    # Let's keep Blender -Y as front (standard Blender front) and rotate in Three.js or right here!
    render_previews()

    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT))

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for child in arm_obj.children_recursive:
        child.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_OUT),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_texcoords=True,
        export_normals=True,
    )
    tri_count = sum(
        len(o.data.polygons)
        for o in bpy.data.objects
        if o.type == "MESH"
    )
    print(f"EXPORTED {GLB_OUT} ({GLB_OUT.stat().st_size / 1024:.1f} KB, ~{tri_count} polys)")


if __name__ == "__main__":
    main()
