// Runs student Python (Pyodide) and a 2D kinematic simulation of the robot dog
// off the main thread. The whole run is simulated first and returned as a
// timeline that the page replays in 3D. Terminating this worker stops a stuck run.
importScripts("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js");

const PRELUDE = String.raw`
import json, math, sys, traceback

DT = 0.05            # simulation step, seconds
WALK_SPEED = 0.6     # metres per second
TURN_SPEED = 120.0   # degrees per second
RADIUS = 0.30        # robot footprint radius, metres
LIDAR_MAX = 5.0      # metres
CAM_FOV = 60.0       # degrees, full width
CAM_RANGE = 6.0      # metres
MAX_SIM_TIME = 600.0 # seconds
LED_COLORS = ("off", "red", "green", "blue", "yellow", "white", "purple")
DRAIN_PER_METER = 2.0  # battery percent used per metre walked
CHARGE_RATE = 10.0     # battery percent gained per second on the dock
DOCK_RADIUS = 0.35     # metres from the dock centre that count as "on the dock"


class SimLimit(Exception):
    pass


def _ray_box(ox, oy, dx, dy, b):
    """Distance along ray to an axis-aligned box, or None."""
    tmin, tmax = -1e9, 1e9
    for o, d, lo, hi in ((ox, dx, b["x"] - b["w"] / 2, b["x"] + b["w"] / 2),
                         (oy, dy, b["y"] - b["d"] / 2, b["y"] + b["d"] / 2)):
        if abs(d) < 1e-12:
            if o < lo or o > hi:
                return None
        else:
            t1, t2 = (lo - o) / d, (hi - o) / d
            if t1 > t2:
                t1, t2 = t2, t1
            tmin, tmax = max(tmin, t1), min(tmax, t2)
            if tmin > tmax:
                return None
    if tmax < 0:
        return None
    return max(tmin, 0.0)


def _ray_circle(ox, oy, dx, dy, c):
    fx, fy = ox - c["x"], oy - c["y"]
    b = fx * dx + fy * dy
    disc = b * b - (fx * fx + fy * fy - c["r"] ** 2)
    if disc < 0:
        return None
    t = -b - math.sqrt(disc)
    if t < 0:
        t = -b + math.sqrt(disc)
    return t if t >= 0 else None


class Camera:
    """The dog's front camera. It recognises objects by name."""

    def __init__(self, dog):
        self._dog = dog

    def _visible(self, name, want_angle=False):
        dog = self._dog
        best, best_ang = None, None
        for o in dog._things:
            if o["kind"] != name:
                continue
            vx, vy = o["x"] - dog._x, o["y"] - dog._y
            dist = math.hypot(vx, vy)
            if dist > CAM_RANGE or dist < 1e-6:
                continue
            ang = (math.degrees(math.atan2(vy, vx)) - dog._h + 180) % 360 - 180
            if abs(ang) > CAM_FOV / 2:
                continue
            blocked = dog._cast(vx / dist, vy / dist, skip=o, origin=(dog._x, dog._y))
            if blocked is not None and blocked < dist - o.get("r", 0.2):
                continue
            if best is None or dist < best:
                best, best_ang = dist, ang
        return best_ang if want_angle else best

    def sees(self, name):
        """True if an object called name is in view, e.g. dog.camera.sees("ball")."""
        self._dog._tick_sensor()
        seen = self._visible(name) is not None
        self._dog._event("camera", name=name, seen=seen)
        return seen

    def range(self, name):
        """Distance in metres to the nearest visible object called name, or None."""
        self._dog._tick_sensor()
        d = self._visible(name)
        self._dog._event("camera", name=name, seen=d is not None)
        return None if d is None else round(d, 2)

    def angle(self, name):
        """Degrees to turn to face the nearest visible object called name (left is positive), or None."""
        self._dog._tick_sensor()
        a = self._visible(name, want_angle=True)
        self._dog._event("camera", name=name, seen=a is not None)
        return None if a is None else round(a, 1)


class IMU:
    """Inertial measurement unit."""

    def __init__(self, dog):
        self._dog = dog

    def heading(self):
        """Degrees turned since the start, 0-359. Turning left increases it."""
        return round((self._dog._h - self._dog._h0) % 360) % 360


class Dog:
    """Your robot dog."""

    def __init__(self, scene):
        self._scene = scene
        s = scene["start"]
        self._x, self._y, self._h = s["x"], s["y"], s["h"]
        self._h0 = self._h
        self._pose = s.get("pose", "stand")
        self._led = "off"
        self._t = 0.0
        self._battery = float(s.get("battery", 100))
        self._obstacles = scene.get("obstacles", [])
        self._things = scene.get("obstacles", []) + scene.get("objects", [])
        self._zones = scene.get("zones", [])
        self._visited = []
        self._frames = []
        self._events = []
        self.camera = Camera(self)
        self.imu = IMU(self)
        self._frame()
        self._check_zones()

    # ----- internals -----
    def _frame(self):
        self._frames.append([round(self._t, 3), round(self._x, 4), round(self._y, 4),
                             round(self._h, 2), self._pose, self._led, round(self._battery)])

    def _event(self, kind, **data):
        self._events.append(dict(t=round(self._t, 3), kind=kind, **data))

    def _advance(self, dt):
        self._t += dt
        if self._t > MAX_SIM_TIME:
            raise SimLimit("The simulation reached 10 minutes. Is there a loop that never stops?")

    def _tick_sensor(self):
        # Reading a sensor takes a moment of simulated time, so sensor loops can't spin forever.
        self._advance(0.01)

    def _collides(self, x, y):
        w, d = self._scene["size"]
        if x - RADIUS < 0 or y - RADIUS < 0 or x + RADIUS > w or y + RADIUS > d:
            return "wall"
        for o in self._obstacles:
            if o["shape"] == "circle":
                if math.hypot(x - o["x"], y - o["y"]) < RADIUS + o["r"]:
                    return o["kind"]
            else:
                cx = min(max(x, o["x"] - o["w"] / 2), o["x"] + o["w"] / 2)
                cy = min(max(y, o["y"] - o["d"] / 2), o["y"] + o["d"] / 2)
                if math.hypot(x - cx, y - cy) < RADIUS:
                    return o["kind"]
        return None

    def _cast(self, dx, dy, skip=None, origin=None):
        ox, oy = origin if origin else (self._x, self._y)
        w, d = self._scene["size"]
        best = None
        for t in ((-ox / dx) if dx < 0 else ((w - ox) / dx) if dx > 0 else None,
                  (-oy / dy) if dy < 0 else ((d - oy) / dy) if dy > 0 else None):
            if t is not None and t >= 0 and (best is None or t < best):
                best = t
        for o in self._obstacles:
            if o is skip:
                continue
            t = _ray_circle(ox, oy, dx, dy, o) if o["shape"] == "circle" else _ray_box(ox, oy, dx, dy, o)
            if t is not None and (best is None or t < best):
                best = t
        return best

    def _check_zones(self):
        for z in self._zones:
            if z["name"] not in self._visited and math.hypot(self._x - z["x"], self._y - z["y"]) <= z["r"]:
                self._visited.append(z["name"])
                self._event("zone", name=z["name"])

    def _need_standing(self, what):
        if self._pose != "stand":
            raise RuntimeError(f"Boolean is sitting. Call dog.stand() before dog.{what}().")

    # ----- movement -----
    def stand(self):
        """Stand up. Takes 1 second."""
        if self._pose != "stand":
            self._pose = "stand"
            for _ in range(20):
                self._advance(DT)
                self._frame()

    def sit(self):
        """Sit down. Takes 1 second."""
        if self._pose != "sit":
            self._pose = "sit"
            for _ in range(20):
                self._advance(DT)
                self._frame()

    def walk(self, meters):
        """Walk forward this many metres (negative walks backward)."""
        if not isinstance(meters, (int, float)) or isinstance(meters, bool):
            raise TypeError("walk() needs a number of metres, like dog.walk(1.5)")
        self._need_standing("walk")
        if self._battery <= 0:
            raise RuntimeError("Battery empty! Boolean can't move until it is charged with dog.charge().")
        direction = 1 if meters >= 0 else -1
        speed = WALK_SPEED if direction > 0 else WALK_SPEED / 2
        remaining = abs(meters)
        rad = math.radians(self._h)
        while remaining > 1e-9:
            step = min(speed * DT, remaining)
            nx = self._x + math.cos(rad) * step * direction
            ny = self._y + math.sin(rad) * step * direction
            hit = self._collides(nx, ny)
            if hit:
                self._event("bump", what=hit)
                self._frame()
                raise RuntimeError(f"Collision! Boolean bumped into a {hit} and stopped.")
            self._x, self._y = nx, ny
            self._battery = max(0.0, self._battery - step * DRAIN_PER_METER)
            remaining -= step
            self._advance(step / speed)
            self._frame()
            self._check_zones()
            if self._battery <= 0:
                self._event("battery_empty")
                raise RuntimeError("Battery empty! Boolean has stopped. Walk less, or charge on the dock with dog.charge() first.")

    def turn(self, degrees):
        """Turn on the spot. Positive turns left, negative turns right."""
        if not isinstance(degrees, (int, float)) or isinstance(degrees, bool):
            raise TypeError("turn() needs a number of degrees, like dog.turn(90)")
        self._need_standing("turn")
        remaining = abs(degrees)
        sign = 1 if degrees >= 0 else -1
        while remaining > 1e-9:
            step = min(TURN_SPEED * DT, remaining)
            self._h = (self._h + step * sign) % 360
            remaining -= step
            self._advance(step / TURN_SPEED)
            self._frame()

    # ----- outputs -----
    def bark(self):
        """Play a bark on the speaker."""
        self._event("bark")
        self._advance(0.3)
        self._frame()

    def led(self, color):
        """Set the head light: off, red, green, blue, yellow, white or purple."""
        if color not in LED_COLORS:
            raise ValueError(f"Unknown LED colour {color!r}. Use one of: {', '.join(LED_COLORS)}")
        self._led = color
        self._event("led", color=color)
        self._frame()

    # ----- sensors -----
    def distance(self):
        """Lidar: metres to the nearest obstacle straight ahead (max 5.0)."""
        self._tick_sensor()
        rad = math.radians(self._h)
        t = self._cast(math.cos(rad), math.sin(rad))
        d = LIDAR_MAX if t is None else min(LIDAR_MAX, max(0.0, t - RADIUS))
        self._event("lidar", d=round(d, 2))
        return round(d, 2)

    def position(self):
        """(x, y) position in metres from the scene's corner."""
        return (round(self._x, 2), round(self._y, 2))

    def battery(self):
        """Battery level in percent. Walking uses power."""
        return round(self._battery)

    def charge(self):
        """Charge to 100%. Only works while Boolean is on the charging dock."""
        docks = [o for o in self._scene.get("objects", []) if o["kind"] == "dock"]
        if not any(math.hypot(self._x - o["x"], self._y - o["y"]) <= DOCK_RADIUS for o in docks):
            raise RuntimeError("dog.charge() only works when Boolean is standing on the charging dock.")
        self._event("charge")
        while self._battery < 100:
            self._battery = min(100.0, self._battery + CHARGE_RATE * DT)
            self._advance(DT)
            self._frame()

    def _sleep(self, seconds):
        if not isinstance(seconds, (int, float)) or seconds < 0:
            raise ValueError("sleep() needs a number of seconds, like time.sleep(1)")
        steps = int(round(seconds / DT))
        for _ in range(steps):
            self._advance(DT)
            self._frame()


class _Out:
    def __init__(self, dog):
        self.dog = dog
        self.buf = ""

    def write(self, s):
        self.buf += s
        while "\n" in self.buf:
            line, self.buf = self.buf.split("\n", 1)
            self.dog._event("print", text=line)
        return len(s)

    def flush(self):
        if self.buf:
            self.dog._event("print", text=self.buf)
            self.buf = ""


def _run(code, scene_json):
    import time as _time_mod
    dog = Dog(json.loads(scene_json))
    out = _Out(dog)
    real_sleep, real_stdout = _time_mod.sleep, sys.stdout
    _time_mod.sleep = dog._sleep
    sys.stdout = out
    err = None
    try:
        exec(compile(code, "main.py", "exec"), {"dog": dog, "time": _time_mod, "__name__": "__main__"})
    except SyntaxError as e:
        err = f"main.py, line {e.lineno}: SyntaxError: {e.msg}"
    except Exception as e:
        mine = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == "main.py"]
        where = f"main.py, line {mine[-1].lineno}: " if mine else ""
        err = f"{where}{type(e).__name__}: {e}"
    finally:
        out.flush()
        _time_mod.sleep, sys.stdout = real_sleep, real_stdout
    if err:
        dog._event("error", text=err)
    return json.dumps({
        "frames": dog._frames, "events": dog._events, "error": err,
        "visited": dog._visited,
        "final": {"x": dog._x, "y": dog._y, "h": dog._h, "heading": dog.imu.heading(),
                  "pose": dog._pose, "led": dog._led, "t": dog._t, "battery": dog.battery()},
    })
`;

const ready = (async () => {
  const py = await loadPyodide();
  py.runPython(PRELUDE);
  return py;
})();

ready.then(() => postMessage({ type: "ready" }), (e) => postMessage({ type: "loadError", error: String(e) }));

onmessage = async ({ data }) => {
  const py = await ready;
  const run = py.globals.get("_run");
  try {
    postMessage({ type: "result", id: data.id, ...JSON.parse(run(data.code, JSON.stringify(data.scene))) });
  } catch (e) {
    postMessage({ type: "result", id: data.id, frames: [], events: [], visited: [], final: null, error: "Simulator error: " + String(e).split("\n").pop() });
  } finally {
    run.destroy();
  }
};
