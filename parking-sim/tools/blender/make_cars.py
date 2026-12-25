"""
Builds the 3D cars for Realistic Car Parking Simulator and exports them as glTF binary.

Run (Blender 4.x, no window needed):  npm run model
or only some of the files:  npm run model -- wheels

Everything comes from numbers (car_specs.py), so the models can be rebuilt or tweaked without
any binary source files. The brand is invented.

wheels and parked are what the game uses. The former cars of the player (sedan, hatch, suv and so on, see
car_specs.py) are not in the game any more; they are built only when asked for by name:
    body            all fixed parts, several materials; custom properties hold its measures
    steering_wheel  turns around its column (custom property "axis")
wheels: "tyre", "caliper" and one "rim_NAME" for every design, shared by all cars.
parked: cars that stand in the car park (NAME, NAME_far, NAME_low).
Material names (see carlib.py) are the contract with the game, which swaps in its own materials.
"""
import bpy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parked_cars  # noqa: E402
import player_car  # noqa: E402
import wheels  # noqa: E402
from car_specs import PLAYERS  # noqa: E402
from carlib import reset_scene  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["."]
OUT = ARGS[0]
WANTED = ARGS[1:]


def export(name):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", export_apply=True, export_extras=True, export_attributes=True, export_yup=True, use_selection=False)
    for o in bpy.data.objects:
        if o.type == "MESH":
            print("EXPORTED", name, o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), "triangles")


BUILD = {name: (lambda spec=spec: player_car.build(spec)) for name, spec in PLAYERS.items()}
BUILD["wheels"] = wheels.build
BUILD["parked"] = parked_cars.build
for name in WANTED or ["wheels", "parked"]:
    reset_scene()
    BUILD[name]()
    export(name)
