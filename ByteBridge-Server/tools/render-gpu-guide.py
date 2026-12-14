"""Render ByteBridge's simplified installation diagrams with Blender.

Run blender -b -t 4 --python tools/render-gpu-guide.py -- OUTPUT_DIRECTORY.
Frames are rendered as PNG sequences for encoding with FFmpeg.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1])
graphite = (0.075, 0.090, 0.13, 1)
metal = (0.31, 0.37, 0.44, 1)
lime = (0.68, 0.95, 0.28, 1)
gold = (0.96, 0.65, 0.20, 1)


def box(name, location, size, color, bevel=0.035, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.color = color
    if bevel:
        modifier = obj.modifiers.new("Rounded edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
    return obj


def root(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    return obj


def cylinder(name, location, radius, depth, color, parent):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=depth, location=location, rotation=(math.pi / 2, 0, 0))
    obj = bpy.context.object
    obj.name, obj.parent, obj.color = name, parent, color
    return obj


def stage(camera_at, look_at, scale, background):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.object.camera_add(location=camera_at)
    camera = bpy.context.object
    camera.rotation_euler = (Vector(look_at) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = scale
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 720
    scene.render.resolution_y = 408
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.fps = 16
    scene.frame_start, scene.frame_end = 1, 64
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "OBJECT"
    shading.background_type = "WORLD"
    scene.world.color = background
    shading.show_cavity = True
    shading.cavity_type = "BOTH"
    shading.show_shadows = True
    scene.display.render_aa = "8"
    return scene


def gpu():
    card = root("Graphics card")
    box("PCB", (0, 0, 0.89), (6.6, 0.14, 1.58), graphite, parent=card)
    box("Heatsink", (0, -0.29, 0.93), (6.29, 0.52, 1.45), metal, parent=card)
    box("Shroud", (0, -0.59, 0.93), (6.15, 0.14, 1.52), graphite, 0.08, card)
    box("Case bracket", (-3.38, -0.08, 0.87), (0.13, 1.03, 1.89), metal, parent=card)
    for x in (-2.0, 0, 2.0):
        cylinder("Fan surround", (x, -0.68, 0.94), 0.64, 0.08, metal, card)
        cylinder("Fan recess", (x, -0.73, 0.94), 0.56, 0.08, graphite, card)
        for i in range(8):
            angle = i * math.tau / 8
            blade = box("Fan blade", (x + 0.28 * math.sin(angle), -0.78, 0.94 + 0.28 * math.cos(angle)), (0.14, 0.04, 0.47), metal, 0.02, card)
            blade.rotation_euler.y = angle + 0.3
        cylinder("Fan hub", (x, -0.81, 0.94), 0.20, 0.07, graphite, card)
    for n in range(38):
        x = -2.95 + n * 0.133
        if n not in (7, 8):
            box("PCIe edge contact", (x, 0, 0.074), (0.10, 0.10, 0.24), gold, 0.008, card)
    return card


def plug(parent, columns, label, grouped=False, sense=False):
    """Build the keyed front face as open cavities with metal contacts."""
    width, pitch = columns * 0.29 + 0.09, 0.29
    box(label, (0, 0, 0.23), (width, 0.69, 0.46), graphite, 0.03, parent)
    for i in range(columns + 1):
        gap = grouped and i == columns - (1 if columns == 4 and label == "PCIe 6+2" else 2)
        box("Keyed divider", ((i - columns / 2) * pitch, 0, -0.10), (0.067 if gap else 0.042, 0.68, 0.20), lime if gap else metal, 0.009, parent)
    for y in (-0.33, 0, 0.33):
        box("Divider", (0, y, -0.10), (width, 0.05, 0.20), metal, 0.009, parent)
    for i in range(columns):
        x = (i - (columns - 1) / 2) * pitch
        for y in (-0.165, 0.165):
            box("Recessed contact", (x, y, -0.021), (0.075, 0.065, 0.035), gold, 0.007, parent)
        box("Cable sleeve", (x, 0.01, 0.81), (0.15, 0.22, 0.75), graphite, 0.065, parent)
    box("Retention clip", (0, 0.39, 0.19), (0.39, 0.133, 0.31), lime, 0.033, parent)
    if sense:
        box("Sense contact rail", (0, -0.42, -0.09), (0.82, 0.15, 0.13), metal, 0.02, parent)
        for i in range(4):
            box("Sense contact", ((i - 1.5) * 0.16, -0.46, -0.16), (0.06, 0.055, 0.02), gold, 0.006, parent)


def slide(obj, high, seated):
    for frame, z in ((1, high), (14, high), (49, seated), (64, seated)):
        obj.location.z = z
        obj.keyframe_insert(data_path="location", frame=frame)


def render(scene, name, animation=True):
    path = output / name
    path.parent.mkdir(parents=True, exist_ok=True)
    scene.frame_set(1)
    scene.render.filepath = str(path) + ("/" if animation else "")
    bpy.ops.render.render(animation=animation, write_still=not animation)


scene = stage((7, -11, 8), (0, 0.03, 1.45), 10.6, (0.025, 0.03, 0.055))
box("Motherboard", (0, 0.78, -0.11), (8.3, 5.2, 0.24), (0.10, 0.17, 0.16, 1))
box("CPU heatsink", (-0.94, 2.2, 0.22), (2, 1.3, 0.46), metal)
for i in range(4):
    box("RAM slot", (0.7 + 0.28 * i, 2.11, 0.13), (0.12, 1.9, 0.28), graphite)
for y in (-0.13, 0.13):
    box("PCIe x16 wall", (-0.49, y, 0.15), (5.4, 0.08, 0.28), lime)
box("PCIe key", (-1.95, 0, 0.11), (0.23, 0.23, 0.21), lime)
latch = root("PCIe retention latch")
latch.location = (2.18, 0, 0.16)
box("Latch", (0.18, 0, 0.045), (0.42, 0.32, 0.19), lime, parent=latch)
for frame, angle in ((1, -22), (42, -22), (51, 0), (64, 0)):
    latch.rotation_euler.y = math.radians(angle)
    latch.keyframe_insert(data_path="rotation_euler", frame=frame)
card = gpu()
slide(card, 2.0, 0.12)
render(scene, "slot/")

scene = stage((6, -8, 8), (1.72, -0.05, 2.52), 5.5, (0.025, 0.03, 0.055))
gpu()
box("Graphics card 8-pin power socket", (1.7, 0, 1.72), (1.40, 0.85, 0.24), lime, 0.055)
box("Power socket opening", (1.7, 0, 1.845), (1.21, 0.61, 0.045), graphite, 0.02)
connector = root("PCIe 6+2 power plug")
connector.location.x = 1.7
plug(connector, 4, "PCIe 6+2", grouped=True)
slide(connector, 3.5, 1.99)
render(scene, "power/")

for name, label, columns, grouped, sense in (
    ("pcie", "PCIe 6+2", 4, True, False),
    ("eps", "EPS 4+4", 4, True, False),
    ("16pin", "16-pin", 6, False, True),
):
    scene = stage((2.3, -3, -3.4), (0, 0, 0.24), 2.85, (0.025, 0.03, 0.055))
    plug(root(label), columns, label, grouped, sense)
    scene.render.resolution_x = 480
    scene.render.resolution_y = 300
    render(scene, name + ".png", animation=False)
