# The hall of the demo, modelled and lit here: a crowd from behind, 87 raised phones, one light, the wall itself.
#   WALL=demo/background.jpg blender -b --factory-startup -P scripts/demo-hall.py -- <wide|tall> <out folder> [samples] [scale]
# Writes room.png and crowd.png (lit by the wall's own blue), crowd-light.png (the crowd in white light, which the page
# tints), and phones.json: every phone's place and size, in widths of the wall from its bottom left corner.
import bpy, bmesh, json, math, os, random, sys
from mathutils import Euler, Matrix, Vector, noise

shape, out = sys.argv[sys.argv.index("--") + 1:][:2]
rest = sys.argv[sys.argv.index("--") + 3:]
SAMPLES, SCALE = int(rest[0]) if rest else 160, float(rest[1]) if len(rest) > 1 else 1
random.seed(7)

W, H, D = 16.0, 9.0, 22.0  # the wall, and how far away the camera stands
WALL_Z = 2.15  # its lower edge
# the camera: its height, how far right of the wall's middle; what it sees around the wall in widths of it: left, right, top, bottom
F = {
    "wide": dict(eye=2.42, off=2.2, left=.12, right=.75, top=.15, bottom=.42, near=3.9, far=19.3, n=360, px=1040, seats=(.0, 1.0)),
    "tall": dict(eye=2.6, off=0.0, left=.06, right=.06, top=.24, bottom=.92, near=1.75, far=19.3, n=330, px=780, seats=(.03, .97)),
}[shape]
CAM = Vector((F["off"], 0, F["eye"]))
def seen(p):  # a point of the hall in the picture
    return (p.x - CAM.x) / p.y * D / W + F["off"] / W + .5, (p.z - CAM.z) / p.y * D / W - (WALL_Z - CAM.z) / W

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
FOG = []  # the haze takes the colour of the light

def material(name, color, rough=.7, sheen=0., spec=.3):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; new, link = t.nodes.new, t.links.new
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED"); end = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Sheen Weight"].default_value = sheen; b.inputs["Specular IOR Level"].default_value = spec
    # haze: things far away fade into the light of the hall
    far, k, neg, one = new("ShaderNodeCameraData"), new("ShaderNodeMath"), new("ShaderNodeMath"), new("ShaderNodeMath")
    k.operation, neg.operation, one.operation = "MULTIPLY", "EXPONENT", "SUBTRACT"
    k.inputs[1].default_value = -1 / 75; one.inputs[0].default_value = 1
    link(far.outputs["View Z Depth"], k.inputs[0]); link(k.outputs[0], neg.inputs[0]); link(neg.outputs[0], one.inputs[1])
    air, mix = new("ShaderNodeEmission"), new("ShaderNodeMixShader"); FOG.append(air)
    link(one.outputs[0], mix.inputs[0]); link(b.outputs[0], mix.inputs[1]); link(air.outputs[0], mix.inputs[2]); link(mix.outputs[0], end.inputs[0])
    return m
cloth = [material(f"cloth{i}", c, .8, .6) for i, c in enumerate([(.10, .10, .12), (.20, .20, .23), (.05, .06, .10), (.34, .32, .30), (.13, .07, .07), (.50, .50, .52), (.06, .06, .07)])]
hair = material("hair", (.03, .025, .02), .38, .3, .7)
skin = material("skin", (.38, .22, .15), .5)
black = material("black", (.012, .013, .016), .35)
floor = material("floor", (.012, .013, .016), .85, 0, .1)
dark = material("dark", (.06, .063, .07), .8)

# ---------- people ----------
def loft(rings, seg=28):  # a body from its cross-sections: height, half width, half depth, middle (front to back), squareness
    m = bmesh.new(); loops = []
    for r in rings:
        z, w, d, y, q = (*r, 2.0)[:5] if len(r) == 4 else r
        loop = []
        for i in range(seg):
            a = 2 * math.pi * i / seg; c, s = math.cos(a), math.sin(a)
            loop.append(m.verts.new((w * math.copysign(abs(c) ** (2 / q), c), y + d * math.copysign(abs(s) ** (2 / q), s), z)))
        loops.append(loop)
    for a, b in zip(loops, loops[1:]):
        for i in range(seg): m.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    m.faces.new(loops[0][::-1]); m.faces.new(loops[-1]); return m
def ball(at, size, turn=(0, 0, 0)):
    m = bmesh.new(); bmesh.ops.create_uvsphere(m, u_segments=20, v_segments=14, radius=1)
    m.transform(Matrix.LocRotScale(Vector(at), Euler(turn), Vector(size))); return m
def limb(a, b, r1, r2):  # a tapered bone
    a, b = Vector(a), Vector(b); d = b - a; m = bmesh.new()
    bmesh.ops.create_cone(m, cap_ends=True, segments=16, radius1=r1, radius2=r2, depth=d.length)
    m.transform(Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()); return m
def arm(*joints):  # shoulder to wrist: a bone between two joints, a ball in every joint
    parts = []
    for (a, r1), (b, r2) in zip(joints, joints[1:]): parts += [limb(a, b, r1, r2), ball(b, (r2,) * 3)]
    return parts
def one_skin(name, parts, voxel, smooth, grain, deep):  # grain: how fine the folds run across and along; deep: how deep
    mesh = bpy.data.meshes.new(name); whole = bmesh.new()
    for p in parts:
        t = bpy.data.meshes.new("t"); p.to_mesh(t); p.free(); whole.from_mesh(t); bpy.data.meshes.remove(t)
    whole.to_mesh(mesh); whole.free(); o = bpy.data.objects.new(name, mesh); scene.collection.objects.link(o)
    r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = voxel
    s = o.modifiers.new("s", "SMOOTH"); s.factor = .5; s.iterations = smooth
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    normals = [v.normal.copy() for v in done.vertices]
    for v, n in zip(done.vertices, normals): v.co += n * deep * (noise.noise(Vector((v.co.x * grain[0], v.co.y * grain[0], v.co.z * grain[1]))) + .5 * noise.noise(Vector((v.co.x * grain[0] * 2.3, v.co.y * grain[0] * 2.3, v.co.z * grain[1] * 2.3 + 9))))
    done.shade_smooth(); done.materials.append(None); return done

HAND = Vector((.215, .31, 1.83))
def body(up, k, top):  # k: how broad
    s = .186 * k  # shoulder joint
    torso = loft([(.50, .17, .11, 0, 2.4), (.78, .180 * k, .125, 0, 2.5), (.98, .168 * k, .118, 0, 2.5), (1.14, .172 * k, .118, 0, 2.4), (1.28, .190 * k, .124, -.004, 2.5),
                  (1.36, .199 * k, .122, -.010, 2.4), (1.405, .194 * k, .110, -.014, 2.3), (1.436, .172 * k, .098, -.016, 2.1), (1.460, .135 * k, .088, -.014), (1.482, .098, .078, -.010), (1.505, .074, .070, -.002), (1.535, .062, .066, .006), (1.58, .058, .062, .012)])
    parts = [torso, limb((-.09, 0, .8), (-.10, 0, .02), .085, .06), limb((.09, 0, .8), (.10, 0, .02), .085, .06)]
    parts += [ball((-s, -.008, 1.395), (.066, .070, .064)), ball((s, -.008, 1.395), (.066, .070, .064))]
    if top == "collar": parts += [loft([(1.468, .100, .088, -.012), (1.50, .083, .083, -.008), (1.532, .075, .079, -.002)])]
    if top == "hood": parts += [ball((0, -.088, 1.462), (.118, .058, .062)), loft([(1.45, .125, .095, -.012), (1.485, .098, .090, -.008), (1.515, .080, .080, 0)])]
    low = lambda m: arm(((m * s, -.004, 1.39), .061), ((m * (s + .052), -.03, 1.11), .047), ((m * (s - .02), .18, 1.03), .034))
    parts += low(-1)
    if up: parts += arm(((s, -.004, 1.40), .062), ((s + .080, .235, 1.525), .049), ((HAND.x - .005, HAND.y + .005, HAND.z - .075), .031)) + [ball(HAND + Vector((-.002, .012, -.02)), (.043, .026, .058), (0, -.1, 0))]
    else: parts += low(1)
    return parts
SKULL = [(1.535, .045, .05, .03), (1.565, .058, .074, .022), (1.60, .068, .087, .014), (1.64, .075, .095, .008), (1.68, .077, .097, .004), (1.715, .071, .09, .002), (1.745, .055, .07, .002), (1.765, .03, .04, .002), (1.772, .008, .01, .002)]
ears = lambda: [ball((-.077, .012, 1.635), (.010, .018, .030)), ball((.077, .012, 1.635), (.010, .018, .030))]
grown = lambda by, frm=0, back=0.: [(z + (by * .5 if z > 1.7 else 0), w + by, d + by, y - back) for z, w, d, y in SKULL[frm:]]
HAIR = {
    "short": lambda: [loft(grown(.007, 3, .006)), loft([(1.585, .055, .05, -.035), (1.62, .068, .07, -.022), (1.66, .078, .088, -.008)])],
    "crop": lambda: [loft(grown(.004, 3, .004))],
    "long": lambda: [loft(grown(.013, 3, .008)), loft([(1.33, .085, .022, -.115), (1.40, .10, .035, -.105), (1.48, .10, .055, -.075), (1.56, .096, .075, -.04), (1.64, .092, .09, -.015), (1.70, .085, .09, -.005)])],
    "bob": lambda: [loft(grown(.014, 3, .008)), loft([(1.53, .088, .06, -.035), (1.57, .098, .082, -.025), (1.64, .095, .095, -.012), (1.70, .086, .092, -.006)])],
    "bun": lambda: [loft(grown(.008, 2, .008)), ball((0, -.085, 1.745), (.044, .042, .040))],
    "tail": lambda: [loft(grown(.008, 2, .008)), ball((0, -.105, 1.69), (.03, .03, .03)), limb((0, -.115, 1.68), (0, -.13, 1.45), .032, .014)],
    "curls": lambda: [ball((.05 * math.cos(a), -.005 + .06 * math.sin(a), 1.70 + .015 * math.sin(3 * a)), (.058, .058, .056)) for a in [i * math.pi / 4 for i in range(8)]] + [loft(grown(.018, 2, .01))],
    "cap": lambda: [loft(grown(.010, 4, .002)), loft([(1.665, .088, .108, .002), (1.685, .088, .108, .002)]), ball((0, .13, 1.672), (.062, .055, .007))],
    # a headscarf: close around the head, falling over neck and shoulders
    "scarf": lambda: [loft([(1.36, .175, .125, -.012), (1.41, .15, .118, -.012), (1.46, .112, .102, -.008), (1.51, .09, .092, 0), (1.56, .083, .094, .006), (1.61, .086, .104, .008), (1.66, .089, .11, .006), (1.71, .084, .104, .003), (1.75, .066, .082, .002), (1.778, .036, .046, .002), (1.786, .01, .012, .002)])],
}
BROAD = {"scarf": .88, "long": .88, "bob": .88, "bun": .9, "tail": .88}
made = {}
def person(style, up, top):
    if (style, up, top) not in made:
        k = BROAD.get(style, 1)
        made[style, up, top] = [one_skin("body", body(up, k, top), .014, 5, (9, 4), .011), one_skin("head", [loft(SKULL)] + ears(), .009, 3, (9, 9), 0), one_skin("hair", HAIR[style](), .009, 4, *(((10, 4), .007) if style in ("scarf", "cap") else ((55, 12), .006)))]
    return made[style, up, top]
STYLES = ["short"] * 5 + ["crop"] * 2 + ["scarf"] * 5 + ["long", "bob", "bun", "tail", "curls", "cap"]
slab = bpy.data.meshes.new("phone"); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.transform(Matrix.Diagonal((.078, .009, .162, 1))); b.to_mesh(slab); b.free(); slab.materials.append(black)

crowd, phones, taken = [], [], []
def put(mesh, place, mat, to):
    o = bpy.data.objects.new("o", mesh); scene.collection.objects.link(o); o.matrix_world = place
    if mat: o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = mat
    to.append(o)
def stand(x, y, up, tall, side):
    style, wear = random.choice(STYLES), random.choice(cloth)
    turn = random.gauss(0, .10) + math.atan2(x, D - y) * .4  # towards the middle of the wall
    place = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn if not up else 0, 4, "Z") @ Matrix.Rotation(random.gauss(0, .02) * (not up), 4, "Y") @ Matrix.Diagonal((side * tall, tall, tall, 1))
    # the head turns on its neck: this way and that, and up to the wall
    look = Euler((math.atan2(4.6, D - y) * .55 + random.gauss(0, .05), random.gauss(0, .06), random.gauss(0, .26) * (.5 if style in ("scarf", "long", "bob") else 1)))
    head = place @ Matrix.Translation((0, 0, 1.52)) @ look.to_matrix().to_4x4() @ Matrix.Translation((0, 0, -1.52))
    for i, (mesh, mat) in enumerate(zip(person(style, up, "plain" if style == "scarf" else random.choice(("plain", "plain", "collar", "collar", "hood"))), (wear, skin, random.choice(cloth) if style in ("scarf", "cap") else hair))): put(mesh, head if i else place, mat, crowd)
    if up:
        hold = place @ Matrix.Translation(HAND + Vector((-.004, .035, .045))) @ Matrix.Rotation(random.gauss(0, .07), 4, "Y") @ Matrix.Rotation(-.12, 4, "X")
        put(slab, hold, None, crowd)
        l, r, lo, hi = [seen(hold @ Vector(p)) for p in ((-.039, 0, 0), (.039, 0, 0), (0, 0, -.081), (0, 0, .081))]
        phones.append([round((lo[0] + hi[0]) / 2, 4), round(-(lo[1] + hi[1]) / 2, 4), round(math.dist(l, r), 5), round(math.degrees(math.atan2(hi[0] - lo[0], hi[1] - lo[1])))])
def hides(who, spot):  # does this person stand between the camera and that phone?
    x, y, up, tall, side = who; far, z = spot[1], spot[2]
    if y >= far: return False
    dx, h = CAM.x + (spot[0] - CAM.x) * y / far - x, (CAM.z + (z - CAM.z) * y / far) / tall; room_ = .055 * y / far
    return h < 1.86 and abs(dx) < .115 + room_ or h < 1.5 and abs(dx) < .27 + room_ or up and h < 2.0 and abs(dx - side * .215 * tall) < .075 + room_
spots = []
def scatter(n, up, left, right, gap, near=F["near"]):
    tries = 0
    while n and tries < 400000:
        tries += 1
        y = math.sqrt(random.uniform(near ** 2, F["far"] ** 2)); u = random.uniform(left, right); x = (u - .5 - F["off"] / W) * y * W / D + CAM.x
        if any((x - q[0]) ** 2 + (y - q[1]) ** 2 < gap ** 2 for q in taken): continue
        who = (x, y, up, min(1.1, max(.9, random.gauss(1, .045))), random.choice((-1, 1)))
        spot = (x + who[4] * .21 * who[3], y + .34, 1.875 * who[3])
        if any(hides(who, s) for s in spots) or up and any(hides(q, spot) for q in taken): continue
        taken.append(who); stand(*who); n -= 1
        if up: spots.append(spot)
    if n: print("NOT PLACED", n)
scatter(87, True, *F["seats"], .5, max(F["near"] + 1.2, 4.2))
scatter(F["n"], False, -F["left"] - .08, 1 + F["right"] + .02, .48)
print("phones", len(phones), "people", len(taken))

# ---------- the room ----------
room = []
cube = bpy.data.meshes.new("cube"); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.to_mesh(cube); b.free(); cube.materials.append(None)
block = lambda at, size, mat, turn=0: put(cube, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Diagonal((*size, 1)), mat, room)
block((0, 10, -.05), (70, 60, .1), floor)
block((0, D + 1.4, 7), (70, .2, 22), black)  # behind the wall
block((0, D - .4, .5), (W + 5, 2.6, 1.0), black)  # the stage
for side in (-1, 1):
    block((side * 17.5, 8, 7), (.2, 44, 18), dark)
    for i in range(24): block((side * 17.2, i * 1.05, 6.5), (.5, .2, 13), dark)
    for i in range(9): block((side * 11.3, D - 1.2 - .05 * i * i * .4, 11.4 - i * .62), (1.5, .8, .56), black)  # loudspeakers
    block((side * 11.3, D - 1.2, 13.2), (.12, .12, 3), black)
for y in (6, 12, 18):  # lighting bars
    for z in (12.6, 13.1): block((0, y, z), (34, .07, .07), dark)
    for i in range(35): block((-17 + i, y, 12.85), (.05, .05, .5), dark, .3)
    for i in range(-5, 6): block((i * 2.6, y, 12.2), (.34, .34, .5), black)

# ---------- the light: the wall ----------
wall = bpy.data.meshes.new("wall"); x0, x1, z0, z1 = -W / 2, W / 2, WALL_Z, WALL_Z + H
wall.from_pydata([(x0, D, z0), (x1, D, z0), (x1, D, z1), (x0, D, z1)], [], [(0, 1, 2, 3)]); uv = wall.uv_layers.new()
for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[i].uv = c
glow = bpy.data.materials.new("glow"); glow.use_nodes = True; nt = glow.node_tree; nt.nodes.clear()
em, end = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(em.outputs[0], end.inputs[0])
wall.materials.append(glow); lamp = bpy.data.objects.new("wall", wall); scene.collection.objects.link(lamp); lamp.visible_camera = False
picture = nt.nodes.new("ShaderNodeTexImage"); picture.image = bpy.data.images.load(os.path.abspath(os.environ["WALL"]))

# ---------- the camera: square to the wall, so the wall stays a rectangle; sharp at the wall, soft up close ----------
cam = bpy.data.cameras.new("c"); eye = bpy.data.objects.new("c", cam); scene.collection.objects.link(eye); scene.camera = eye
eye.location = CAM; eye.rotation_euler = (math.pi / 2, 0, 0)
fw, fh = 1 + F["left"] + F["right"], H / W + F["top"] + F["bottom"]
r = scene.render; r.resolution_x, r.resolution_y, r.resolution_percentage = round(fw * F["px"]), round(fh * F["px"]), round(100 * SCALE)
cam.sensor_fit = "HORIZONTAL"; cam.sensor_width = 36; cam.lens = 36 * (D / W) / fw
cam.shift_x = ((1 + F["right"] - F["left"]) / 2 - .5 - F["off"] / W) / fw
cam.shift_y = ((H / W + F["top"] - F["bottom"]) / 2 + (WALL_Z - CAM.z) / W) / fw
cam.dof.use_dof = True; cam.dof.focus_distance = 14; cam.dof.aperture_fstop = float(os.environ.get("STOP", .9))
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 0

r.engine = "CYCLES"; cy = scene.cycles; cy.samples = SAMPLES; cy.use_denoising = True; cy.max_bounces = 4
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices: d.use = True
    cy.device = "GPU"
except Exception as e: print("CPU:", e)
r.film_transparent = True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
json.dump(phones, open(f"{out}/phones.json", "w"), separators=(",", ":"))

BLUE, WHITE = float(os.environ.get("BLUE", 95)), float(os.environ.get("WHITE", 5))
def shoot(name, who, blue):
    for o in room: o.visible_camera = who == "room"
    for o in crowd: o.visible_camera = who == "crowd"
    if blue: nt.links.new(picture.outputs[0], em.inputs[0]); em.inputs[1].default_value = BLUE
    else:
        for l in list(em.inputs[0].links): nt.links.remove(l)
        em.inputs[0].default_value = (1, 1, 1, 1); em.inputs[1].default_value = WHITE
    for f in FOG: f.inputs[0].default_value = (.010, .055, .16, 1) if blue else (.05, .05, .05, 1); f.inputs[1].default_value = 1
    r.filepath = f"{out}/{name}.png"; bpy.ops.render.render(write_still=True)
for name, who, blue in (("crowd", "crowd", True), ("room", "room", True), ("crowd-light", "crowd", False)):
    if name in os.environ.get("ONLY", name): shoot(name, who, blue)
