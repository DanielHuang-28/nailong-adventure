"""Optimize existing public/assets/characters/models/dongdongyao-development.glb
from ~60k tris down to ~5,200 tris, rig with smooth analytical bones, and bake
idle, run, and look_back animations in < 5 seconds."""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_GLB = PROJECT_ROOT / "public" / "assets" / "characters" / "models" / "dongdongyao-development.glb"
OUT_GLB = PROJECT_ROOT / "src" / "assets" / "dongdongyao-opt.glb"


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC_GLB))

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()

    obj = bpy.context.active_object
    obj.name = "Dongdongyao_Mesh"
    obj.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    height = max(0.001, max_z - min_z)
    scale = 1.85 / height
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale
    obj.data.update()

    # Decimate 60k tris -> ~5,400 tris while keeping all 13 materials crisp!
    dec = obj.modifiers.new("DecimateFast", "DECIMATE")
    dec.ratio = 0.09
    bpy.ops.object.modifier_apply(modifier=dec.name)
    for p in obj.data.polygons:
        p.use_smooth = True

    # Enhance material colors/sheen (glowing cyan jetpack thrusters!)
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        mname = mat.name.lower()
        if "tech_cyan" in mname:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (0.15, 0.92, 1.0, 1.0)
                bsdf.inputs["Emission Strength"].default_value = 2.2
        elif "tech_" in mname:
            bsdf.inputs["Metallic"].default_value = 0.55
            bsdf.inputs["Roughness"].default_value = 0.28
        else:
            bsdf.inputs["Roughness"].default_value = 0.58

    # Build Armature (-Y is front in glTF import when exported standard; let's check backpack Y!)
    mid_ys = [v.co.y for v in obj.data.vertices if 0.6 < v.co.z < 1.1 and abs(v.co.x) < 0.35]
    min_my, max_my = min(mid_ys), max(mid_ys)
    # Backpack sticks out further on back (+Y if front is -Y)
    if abs(min_my) > abs(max_my) + 0.05:
        obj.rotation_euler.z = math.pi
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    arm_data = bpy.data.armatures.new("Dong_Armature")
    arm_obj = bpy.data.objects.new("Dong_Rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    bones_spec = [
        ("Pelvis", (0.0, 0.0, 0.40), (0.0, 0.0, 0.72), None),
        ("Spine", (0.0, 0.0, 0.72), (0.0, 0.0, 1.06), "Pelvis"),
        ("Head", (0.0, 0.0, 1.06), (0.0, 0.0, 1.78), "Spine"),
        ("Arm_L", (-0.36, 0.0, 0.88), (-0.68, -0.02, 0.52), "Spine"),
        ("Arm_R", (0.36, 0.0, 0.88), (0.68, -0.02, 0.52), "Spine"),
        ("Leg_L", (-0.24, 0.0, 0.34), (-0.25, -0.04, 0.03), "Pelvis"),
        ("Leg_R", (0.24, 0.0, 0.34), (0.25, -0.04, 0.03), "Pelvis"),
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

    obj.parent = arm_obj
    arm_mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj
    vgroups = {name: obj.vertex_groups.new(name=name) for name, _, _, _ in bones_spec}

    def seg_dist_sq(p: Vector, a: Vector, b: Vector) -> float:
        ab = b - a
        denom = ab.length_squared
        if denom < 1e-8:
            return (p - a).length_squared
        t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
        return (p - (a + ab * t)).length_squared

    bone_vecs = {name: (Vector(h), Vector(t)) for name, h, t, _ in bones_spec}
    sigmas = {"Pelvis": 0.32, "Spine": 0.34, "Head": 0.42, "Arm_L": 0.17, "Arm_R": 0.17, "Leg_L": 0.18, "Leg_R": 0.18}

    for v in obj.data.vertices:
        p = v.co
        raw = {}
        for name, (a, b) in bone_vecs.items():
            if name == "Leg_L" and (p.x > 0.02 or p.z > 0.45):
                continue
            if name == "Leg_R" and (p.x < -0.02 or p.z > 0.45):
                continue
            if name == "Arm_L" and (p.x > -0.28 or p.z < 0.36 or p.z > 1.05):
                continue
            if name == "Arm_R" and (p.x < 0.28 or p.z < 0.36 or p.z > 1.05):
                continue
            if name == "Head" and p.z < 0.96:
                continue
            w = math.exp(-seg_dist_sq(p, a, b) / (sigmas[name] ** 2))
            if w > 0.01:
                raw[name] = w
        if not raw:
            raw["Spine"] = 1.0
        top4 = sorted(raw.items(), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(w for _, w in top4)
        for name, w in top4:
            vgroups[name].add([v.index], w / tot, "REPLACE")

    bpy.context.scene.render.fps = 30
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    def reset_pose():
        for pb in arm_obj.pose.bones:
            pb.rotation_mode = "XYZ"
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)

    def key_all(frame: int):
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert(data_path="location", frame=frame)
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)

    def push_action(name: str, end_frame: int, fn):
        act = bpy.data.actions.new(name=name)
        if not arm_obj.animation_data:
            arm_obj.animation_data_create()
        arm_obj.animation_data.action = act
        reset_pose()
        fn(arm_obj.pose.bones, key_all)
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, 1, act)
        st.action_frame_start = 1
        st.action_frame_end = end_frame
        arm_obj.animation_data.action = None

    def build_idle(pb, key):
        for f in (1, 15, 29):
            t = (f - 1) / 28.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.05
            pb["Head"].rotation_euler.y = math.sin(t) * 0.14
            key(f)

    def build_run(pb, key):
        for f in (1, 5, 9, 13, 17):
            t = (f - 1) / 16.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.13
            pb["Pelvis"].rotation_euler.x = 0.18
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.65
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.65
            pb["Arm_L"].rotation_euler.x = -math.sin(t) * 0.58
            pb["Arm_R"].rotation_euler.x = math.sin(t) * 0.58
            key(f)

    def build_look_back(pb, key):
        for f in (1, 5, 9, 13, 17):
            t = (f - 1) / 16.0 * math.tau
            reset_pose()
            pb["Pelvis"].location.z = abs(math.sin(t)) * 0.13
            pb["Pelvis"].rotation_euler.x = 0.16
            pb["Head"].rotation_euler.z = 0.55 + math.sin(t * 0.5) * 0.15
            pb["Leg_L"].rotation_euler.x = math.sin(t) * 0.65
            pb["Leg_R"].rotation_euler.x = -math.sin(t) * 0.65
            pb["Arm_L"].rotation_euler.x = -math.sin(t) * 0.55
            pb["Arm_R"].rotation_euler.x = math.sin(t) * 0.55
            key(f)

    push_action("idle", 29, build_idle)
    push_action("run", 17, build_run)
    push_action("look_back", 17, build_look_back)
    reset_pose()
    bpy.ops.object.mode_set(mode="OBJECT")

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for ch in arm_obj.children_recursive:
        ch.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB, {len(obj.data.polygons)} tris)")


if __name__ == "__main__":
    main()
