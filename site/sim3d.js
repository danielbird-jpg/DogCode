// 3D view: builds the scene and the robot dog with Babylon.js and replays a
// simulated timeline. Sim coordinates (x east, y north, metres from the scene
// corner) map to Babylon (x, z); y is up.
(function () {
  const B = BABYLON;
  const c3 = (hex) => B.Color3.FromHexString(hex);
  const LED = { off: "#1a1d21", red: "#ff3b30", green: "#34d058", blue: "#2f81f7", yellow: "#ffd60a", white: "#f5f7fa", purple: "#a371f7" };
  const ROTZ = 1; // sign that maps the leg maths below (x forward, y up, angles counter-clockwise) onto Babylon's rotation.z

  // ---------- materials ----------
  function mat(scene, name, hex, { rough = 0.6, metal = 0, emissive = null, alpha = 1 } = {}) {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = c3(hex); m.roughness = rough; m.metallic = metal;
    if (emissive) m.emissiveColor = c3(emissive);
    if (alpha < 1) { m.alpha = alpha; m.transparencyMode = B.Material.MATERIAL_ALPHABLEND; }
    return m;
  }

  // ---------- robot dog ----------
  const L = 0.21;            // thigh and shin length
  const STAND_Y = 0.32;      // chassis height when standing
  const FOOT_R = 0.024;
  const HIPS = [             // [x forward, z left] in chassis frame
    { name: "FL", x: 0.215, z: 0.155, front: true }, { name: "FR", x: 0.215, z: -0.155, front: true },
    { name: "RL", x: -0.215, z: 0.155, front: false }, { name: "RR", x: -0.215, z: -0.155, front: false },
  ];

  function buildRobot(scene, shadows) {
    const M = {
      shell: mat(scene, "shell", "#f2f3f5", { rough: 0.32 }),
      panel: mat(scene, "panel", "#6b7178", { rough: 0.55, metal: 0.2 }),
      dark: mat(scene, "dark", "#2a2e33", { rough: 0.7 }),
      joint: mat(scene, "joint", "#8b9198", { rough: 0.35, metal: 0.55 }),
      shin: mat(scene, "shin", "#585e65", { rough: 0.65 }),
      rubber: mat(scene, "rubber", "#16181b", { rough: 0.95 }),
      glass: mat(scene, "glass", "#0b0d10", { rough: 0.08, metal: 0.4 }),
      lens: mat(scene, "lens", "#0b0d10", { rough: 0.1, emissive: "#0a3a66" }),
      led: mat(scene, "led", "#111", { rough: 0.3, emissive: LED.off }),
      speaker: mat(scene, "speaker", "#1d2126", { rough: 0.8 }),
      lidarWin: mat(scene, "lidarWin", "#120607", { rough: 0.15, emissive: "#000000" }),
      power: mat(scene, "power", "#202428", { rough: 0.4 }),
      powerRing: mat(scene, "powerRing", "#300", { emissive: "#ff3b30" }),
      gauge: [0, 1, 2, 3, 4].map((i) => mat(scene, "gauge" + i, "#15181b", { rough: 0.3, emissive: "#000000" })),
    };
    const root = new B.TransformNode("dog", scene);
    const chassis = new B.TransformNode("chassis", scene);
    chassis.parent = root; chassis.position.y = STAND_Y;
    const box = (name, w, h, d, m, p, parent = chassis) => {
      const b = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.material = m; b.parent = parent; b.position.set(...p); shadows.addShadowCaster(b); return b;
    };
    const cyl = (name, dia, h, m, p, parent, opts = {}) => {
      const c = B.MeshBuilder.CreateCylinder(name, { diameter: dia, height: h, tessellation: 28, ...opts }, scene);
      c.material = m; c.parent = parent; c.position.set(...p); shadows.addShadowCaster(c); return c;
    };
    const sph = (name, dia, m, p, parent, scale) => {
      const s = B.MeshBuilder.CreateSphere(name, { diameter: dia, segments: 20 }, scene);
      s.material = m; s.parent = parent; s.position.set(...p); if (scale) s.scaling.set(...scale); shadows.addShadowCaster(s); return s;
    };

    // torso: white upper shell over a grey core, like a real quadruped's armour
    box("core", 0.50, 0.10, 0.19, M.panel, [0, -0.015, 0]);
    box("shellTop", 0.46, 0.05, 0.21, M.shell, [0.0, 0.05, 0]);
    box("shellFront", 0.10, 0.11, 0.215, M.shell, [0.19, 0.01, 0]);
    box("shellRear", 0.10, 0.11, 0.215, M.shell, [-0.19, 0.01, 0]);
    // battery gauge: five lights along the spine
    box("gaugeBase", 0.24, 0.01, 0.07, M.panel, [-0.04, 0.0795, 0]);
    M.gauge.forEach((g, i) => box("gauge" + i, 0.034, 0.012, 0.05, g, [-0.12 + i * 0.04, 0.085, 0]));
    // lidar: a puck on the front of the back with a spinning sensor window
    cyl("lidarBase", 0.085, 0.03, M.dark, [0.15, 0.09, 0], chassis);
    const lidarSpin = new B.TransformNode("lidarSpin", scene);
    lidarSpin.parent = chassis; lidarSpin.position.set(0.15, 0.115, 0);
    cyl("lidarHead", 0.07, 0.025, M.dark, [0, 0, 0], lidarSpin);
    box("lidarWindow", 0.012, 0.016, 0.04, M.lidarWin, [0.034, 0, 0], lidarSpin);
    // power button at the back, with an invisible larger target so it is easy to click or tap
    cyl("powerButton", 0.042, 0.014, M.power, [-0.2, 0.082, 0], chassis);
    const powerRing = B.MeshBuilder.CreateTorus("powerRing", { diameter: 0.05, thickness: 0.008, tessellation: 32 }, scene);
    powerRing.parent = chassis; powerRing.position.set(-0.2, 0.083, 0); powerRing.material = M.powerRing;
    const powerTarget = B.MeshBuilder.CreateCylinder("powerTarget", { diameter: 0.1, height: 0.05, tessellation: 16 }, scene);
    powerTarget.parent = chassis; powerTarget.position.set(-0.2, 0.1, 0); powerTarget.visibility = 0;
    box("belly", 0.40, 0.03, 0.16, M.dark, [0, -0.075, 0]);
    for (const s of [1, -1]) {
      box("speaker" + s, 0.12, 0.05, 0.004, M.speaker, [-0.03, -0.005, 0.0975 * s]);
      for (let k = 0; k < 4; k++) box("speakerSlot" + s + k, 0.1, 0.004, 0.002, M.dark, [-0.03, -0.022 + k * 0.011, 0.0995 * s]);
      box("ledStrip" + s, 0.10, 0.008, 0.004, M.led, [0.08, 0.03, 0.108 * s]);
    }
    // head with dark sensor face and two round camera lenses
    const head = new B.TransformNode("head", scene);
    head.parent = chassis; head.position.set(0.285, 0.0, 0); head.rotation.z = ROTZ * -0.12;
    box("headShell", 0.11, 0.10, 0.17, M.shell, [0, 0, 0], head);
    box("face", 0.012, 0.075, 0.13, M.glass, [0.058, -0.005, 0], head);
    for (const z of [0.035, -0.035]) {
      const lens = cyl("lens" + z, 0.032, 0.012, M.lens, [0.066, -0.005, z], head);
      lens.rotation.z = Math.PI / 2;
    }
    box("chin", 0.06, 0.03, 0.12, M.dark, [0.03, -0.062, 0], head);
    box("headLed", 0.004, 0.008, 0.09, M.led, [0.0645, 0.03, 0], head);

    // legs: hip motor, white thigh, knee motor, dark shin, rubber foot
    const legs = HIPS.map((h) => {
      const side = Math.sign(h.z);
      const hipMotor = cyl("hip" + h.name, 0.085, 0.06, M.joint, [h.x, -0.02, h.z], chassis);
      hipMotor.rotation.x = Math.PI / 2;
      sph("shoulder" + h.name, 0.105, h.front ? M.panel : M.shell, [h.x, -0.01, h.z + side * 0.012], chassis, [1.05, 0.95, 0.75]);
      const hip = new B.TransformNode("hipPivot" + h.name, scene);
      hip.parent = chassis; hip.position.set(h.x, -0.02, h.z + side * 0.045);
      box("thigh" + h.name, 0.07, L, 0.05, M.shell, [0, -L / 2, 0], hip);
      box("thighStripe" + h.name, 0.024, L * 0.7, 0.052, M.panel, [-0.016, -L / 2, 0], hip);
      const knee = new B.TransformNode("knee" + h.name, scene);
      knee.parent = hip; knee.position.y = -L;
      const kneeMotor = cyl("kneeMotor" + h.name, 0.05, 0.05, M.joint, [0, 0, 0], knee);
      kneeMotor.rotation.x = Math.PI / 2;
      cyl("shin" + h.name, 0, L, M.shin, [0, -L / 2, 0], knee, { diameterTop: 0.048, diameterBottom: 0.03 });
      sph("foot" + h.name, FOOT_R * 2, M.rubber, [0, -L, 0], knee);
      return { ...h, hip, knee };
    });
    // Tag every mesh with the part it belongs to, for click-to-inspect.
    const PART_OF = [["power", /^power/], ["lidar", /^lidar/], ["battery", /^gauge/], ["speaker", /^speaker/], ["led", /^(ledStrip|headLed)/],
      ["camera", /^(lens|face|headShell|chin)/], ["legs", /^(hip|shoulder|thigh|kneeMotor|shin|foot)/], ["body", /./]];
    const parts = {};
    for (const mesh of root.getChildMeshes()) {
      const part = PART_OF.find(([, re]) => re.test(mesh.name))[0];
      mesh.metadata = { part };
      (parts[part] = parts[part] || []).push(mesh);
    }
    parts.power = parts.power.filter((m) => m !== powerTarget); // clickable, but never outlined on hover
    return { root, chassis, legs, M, parts, lidarSpin, gait: { phase: 0, amp: 0, sit: 0, lastX: null, lastY: null, lastH: null } };
  }

  // Two-link leg IK in the chassis plane (x forward, y up). Knees bend backward.
  function solveLeg(fx, fy) {
    let d = Math.hypot(fx, fy);
    const max = 2 * L * 0.999;
    if (d > max) { fx *= max / d; fy *= max / d; d = max; }
    const mx = fx / 2, my = fy / 2, h = Math.sqrt(Math.max(0, L * L - (d / 2) ** 2));
    const px = -fy / d, py = fx / d;
    const kx = mx - h * px, ky = my - h * py;
    const a = Math.atan2(kx, -ky);
    const b = Math.atan2(fx - kx, -(fy - ky));
    return [a, b - a];
  }

  const rot = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];

  // Pose the robot from sim state; dt in seconds of sim time.
  function poseRobot(robot, st, dt) {
    const g = robot.gait;
    const moved = g.lastX === null ? 0 : (st.x - g.lastX) * Math.cos(st.h * Math.PI / 180) + (st.y - g.lastY) * Math.sin(st.h * Math.PI / 180);
    let dh = g.lastH === null ? 0 : ((st.h - g.lastH + 540) % 360) - 180;
    g.lastX = st.x; g.lastY = st.y; g.lastH = st.h;
    const STRIDE = 0.14;
    const activity = Math.abs(moved) + Math.abs(dh) * Math.PI / 180 * 0.25;
    g.phase = (g.phase + (moved >= 0 ? 1 : -1) * activity / (2 * STRIDE) + 10) % 1;
    const targetAmp = activity > 1e-5 ? 1 : 0;
    g.amp += (targetAmp - g.amp) * Math.min(1, dt * 8);
    const targetSit = st.pose === "sit" ? 1 : 0;
    g.sit += Math.sign(targetSit - g.sit) * Math.min(Math.abs(targetSit - g.sit), dt * 1.1);
    const s = g.sit * g.sit * (3 - 2 * g.sit); // smoothstep

    robot.root.position.set(st.x, 0, st.y);
    robot.root.rotation.y = -st.h * Math.PI / 180;
    const pitch = s * 0.34;
    const bob = Math.abs(Math.sin(g.phase * Math.PI * 2)) * 0.008 * g.amp;
    const chassisY = STAND_Y - s * 0.075 + bob;
    robot.chassis.position.y = chassisY;
    robot.chassis.rotation.z = ROTZ * pitch;

    for (const leg of robot.legs) {
      const diagonal = (leg.name === "FL" || leg.name === "RR") ? 0 : 0.5;
      const p = (g.phase + diagonal) % 1;
      let off, lift;
      if (p < 0.5) { off = STRIDE / 2 - (p / 0.5) * STRIDE; lift = 0; }
      else { const q = (p - 0.5) / 0.5; off = -STRIDE / 2 + q * STRIDE; lift = Math.sin(q * Math.PI) * 0.055; }
      off *= g.amp; lift *= g.amp;
      // where the foot should be on the ground, relative to the root, in the body's forward/up plane
      const sitShift = leg.front ? 0.03 * s : 0.11 * s;
      const footX = leg.x + off + sitShift, footY = FOOT_R + lift;
      // hip position after body pitch
      const [hx, hy] = rot(leg.x, -0.02, pitch);
      const [vx, vy] = rot(footX - hx, footY - (chassisY + hy), -pitch);
      const [a, k] = solveLeg(vx, vy);
      leg.hip.rotation.z = ROTZ * a;
      leg.knee.rotation.z = ROTZ * k;
    }
  }

  function setLed(robot, color) {
    robot.M.led.emissiveColor = c3(LED[color] || LED.off);
  }

  // Lidar beam and camera field-of-view wedge, shown briefly whenever code reads those sensors.
  function buildSensorFx(scene, robot) {
    const beamM = new B.StandardMaterial("beamMat", scene);
    beamM.emissiveColor = c3("#ff3b30"); beamM.disableLighting = true; beamM.alpha = 0.85;
    const beam = B.MeshBuilder.CreateBox("lidarBeam", { width: 1, height: 0.008, depth: 0.008 }, scene);
    beam.material = beamM; beam.parent = robot.root; beam.isPickable = false; beam.visibility = 0;
    const dot = B.MeshBuilder.CreateSphere("lidarDot", { diameter: 0.04, segments: 12 }, scene);
    dot.material = beamM; dot.parent = robot.root; dot.isPickable = false; dot.visibility = 0;

    const R = 2.5, N = 24, half = Math.PI / 6; // 60 degree field of view, drawn 2.5 m long
    const positions = [0, 0, 0], indices = [];
    for (let k = 0; k <= N; k++) { const a = -half + (2 * half * k) / N; positions.push(Math.cos(a) * R, 0, Math.sin(a) * R); }
    for (let k = 1; k <= N; k++) indices.push(0, k, k + 1);
    const cone = new B.Mesh("cameraCone", scene);
    const vd = new B.VertexData(); vd.positions = positions; vd.indices = indices; vd.applyToMesh(cone);
    const coneM = new B.StandardMaterial("coneMat", scene);
    coneM.emissiveColor = c3("#ffffff"); coneM.disableLighting = true; coneM.backFaceCulling = false; coneM.alpha = 0.18;
    cone.material = coneM; cone.parent = robot.root; cone.position.set(0.3, 0.02, 0); cone.isPickable = false; cone.visibility = 0;
    return { beam, dot, cone, coneM, lidarT: 0, coneT: 0, lensT: 0, speakerT: 0 };
  }

  // ---------- world ----------
  function floorTexture(scene, w, d, base, line, accent) {
    const px = 128, tex = new B.DynamicTexture("floorTex", { width: w * px, height: d * px }, scene, true);
    const g = tex.getContext();
    g.fillStyle = base; g.fillRect(0, 0, w * px, d * px);
    g.strokeStyle = line; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 0.5) { g.globalAlpha = x % 1 ? 0.35 : 0.8; g.beginPath(); g.moveTo(x * px, 0); g.lineTo(x * px, d * px); g.stroke(); }
    for (let y = 0; y <= d; y += 0.5) { g.globalAlpha = y % 1 ? 0.35 : 0.8; g.beginPath(); g.moveTo(0, y * px); g.lineTo(w * px, y * px); g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = accent; g.lineWidth = 10; g.strokeRect(10, 10, w * px - 20, d * px - 20);
    tex.update();
    tex.anisotropicFilteringLevel = 8;
    return tex;
  }

  function labelPlane(scene, text, color) {
    const tex = new B.DynamicTexture("label" + text, { width: 256, height: 128 }, scene, true);
    tex.hasAlpha = true;
    const g = tex.getContext();
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = "rgba(13,17,23,0.85)"; g.beginPath(); g.roundRect(8, 24, 240, 80, 16); g.fill();
    g.strokeStyle = color; g.lineWidth = 4; g.stroke();
    g.fillStyle = "#e6edf3"; g.font = "600 44px 'IBM Plex Sans', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, 128, 66);
    tex.update();
    const m = new B.StandardMaterial("labelMat" + text, scene);
    m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.emissiveColor = B.Color3.White(); m.disableLighting = true; m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane("labelPlane" + text, { width: 0.34, height: 0.17 }, scene);
    p.material = m; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false;
    return p;
  }

  function buildWorld(scene, shadows, def) {
    const [w, d] = def.size, th = def.theme;
    const floor = B.MeshBuilder.CreateGround("floor", { width: w, height: d }, scene);
    floor.position.set(w / 2, 0, d / 2);
    const fm = new B.PBRMaterial("floorMat", scene);
    fm.albedoTexture = floorTexture(scene, w, d, th.floor, th.grid, th.edge);
    fm.roughness = th.floorRough ?? 0.75; fm.metallic = 0;
    floor.material = fm; floor.receiveShadows = true;

    // surrounding ground so the arena doesn't float in space
    const apron = B.MeshBuilder.CreateGround("apron", { width: w + 30, height: d + 30 }, scene);
    apron.position.set(w / 2, -0.005, d / 2);
    apron.material = mat(scene, "apronMat", th.apron, { rough: 0.9 });
    apron.receiveShadows = true;

    // low perimeter barrier (the sim treats the edge as a wall)
    const wallM = mat(scene, "perimeter", th.wall, { rough: 0.5 });
    const capM = mat(scene, "cap", th.edge, { rough: 0.4 });
    for (const [x, z, ww, dd] of [[w / 2, -0.05, w + 0.2, 0.1], [w / 2, d + 0.05, w + 0.2, 0.1], [-0.05, d / 2, 0.1, d], [w + 0.05, d / 2, 0.1, d]]) {
      const b = B.MeshBuilder.CreateBox("perim", { width: ww, height: 0.3, depth: dd }, scene);
      b.position.set(x, 0.15, z); b.material = wallM; b.receiveShadows = true; shadows.addShadowCaster(b);
      const cap = B.MeshBuilder.CreateBox("perimCap", { width: ww + 0.01, height: 0.03, depth: dd + 0.01 }, scene);
      cap.position.set(x, 0.315, z); cap.material = capM;
    }

    const M = {
      bench: mat(scene, "benchMat", "#d9dde2", { rough: 0.4 }), benchTop: mat(scene, "benchTop", "#3b4047", { rough: 0.6 }),
      wall: mat(scene, "wallMat", "#e4e7eb", { rough: 0.5 }), stripe: mat(scene, "stripe", "#f2c94c", { rough: 0.5 }),
      cone: mat(scene, "coneMat", "#ff6a13", { rough: 0.55 }), coneBand: mat(scene, "coneBand", "#f5f5f5", { rough: 0.4 }),
      crate: mat(scene, "crateMat", "#b98a55", { rough: 0.85 }), crateTape: mat(scene, "crateTape", "#d8b98a", { rough: 0.7 }),
      post: mat(scene, "postMat", "#2c5ea8", { rough: 0.45, metal: 0.5 }), beam: mat(scene, "beamMat", "#e8742a", { rough: 0.45, metal: 0.4 }),
      deck: mat(scene, "deckMat", "#9aa3ad", { rough: 0.6, metal: 0.3 }),
      ball: mat(scene, "ballMat", "#d7f23a", { rough: 0.8, emissive: "#2a3300" }),
      dock: mat(scene, "dockMat", "#1d2228", { rough: 0.4 }), dockGlow: mat(scene, "dockGlow", "#0b2530", { emissive: "#2bd4ff" }),
      barrel: mat(scene, "barrelMat", "#2f6fb5", { rough: 0.45 }),
    };
    const add = (mesh, m) => { mesh.material = m; shadows.addShadowCaster(mesh); mesh.receiveShadows = true; return mesh; };
    const boxAt = (o, ww, hh, dd, y, m) => { const b = add(B.MeshBuilder.CreateBox(o.kind, { width: ww, height: hh, depth: dd }, scene), m); b.position.set(o.x, y, o.y); return b; };

    for (const o of def.obstacles || []) {
      if (o.kind === "bench") {
        boxAt(o, o.w, o.h - 0.05, o.d, (o.h - 0.05) / 2, M.bench);
        boxAt(o, o.w + 0.04, 0.05, o.d + 0.04, o.h - 0.025, M.benchTop);
      } else if (o.kind === "barrier") {
        boxAt(o, o.w, o.h, o.d, o.h / 2, M.wall);
        boxAt(o, o.w + 0.005, 0.06, o.d + 0.005, o.h - 0.08, M.stripe);
      } else if (o.kind === "crate") {
        boxAt(o, o.w, o.h, o.d, o.h / 2, M.crate);
        boxAt(o, o.w + 0.004, 0.05, o.d * 0.3, o.h - 0.02, M.crateTape);
      } else if (o.kind === "shelf") {
        const levels = [0.08, 0.7, 1.35, 2.0];
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) boxAt({ ...o, x: o.x + sx * (o.w / 2 - 0.04), y: o.y + sy * (o.d / 2 - 0.04) }, 0.07, 2.1, 0.07, 1.05, M.post);
        for (const lv of levels) {
          for (const sy of [-1, 1]) boxAt({ ...o, y: o.y + sy * (o.d / 2 - 0.04) }, o.w, 0.07, 0.05, lv, M.beam);
          boxAt(o, o.w - 0.08, 0.02, o.d - 0.08, lv + 0.04, M.deck);
        }
        // a few boxes on the shelves
        const n = Math.max(2, Math.floor(Math.max(o.w, o.d) / 0.8));
        for (let i = 0; i < n; i++) for (const lv of levels.slice(0, 3)) {
          if ((i + lv * 10) % 3 < 1) continue;
          const along = -Math.max(o.w, o.d) / 2 + (i + 0.5) * Math.max(o.w, o.d) / n;
          const px = o.w >= o.d ? o.x + along : o.x, py = o.w >= o.d ? o.y : o.y + along;
          boxAt({ ...o, x: px, y: py }, 0.45, 0.4, 0.45, lv + 0.25, M.crate);
        }
      } else if (o.kind === "cone") {
        const c = add(B.MeshBuilder.CreateCylinder("cone", { diameterTop: 0.03, diameterBottom: o.r * 1.6, height: 0.45, tessellation: 24 }, scene), M.cone);
        c.position.set(o.x, 0.245, o.y);
        const base = add(B.MeshBuilder.CreateBox("coneBase", { width: o.r * 2, height: 0.025, depth: o.r * 2 }, scene), M.cone);
        base.position.set(o.x, 0.0125, o.y);
        const band = add(B.MeshBuilder.CreateCylinder("coneBand", { diameterTop: o.r * 0.78, diameterBottom: o.r * 0.98, height: 0.07, tessellation: 24 }, scene), M.coneBand);
        band.position.set(o.x, 0.26, o.y);
      } else if (o.kind === "barrel") {
        const b = add(B.MeshBuilder.CreateCylinder("barrel", { diameter: o.r * 2, height: 0.85, tessellation: 28 }, scene), M.barrel);
        b.position.set(o.x, 0.425, o.y);
      } else {
        boxAt(o, o.w || 0.4, o.h || 0.4, o.d || 0.4, (o.h || 0.4) / 2, M.wall);
      }
    }
    for (const o of def.objects || []) {
      if (o.kind === "ball") {
        const s = add(B.MeshBuilder.CreateSphere("ball", { diameter: o.r * 2, segments: 24 }, scene), M.ball);
        s.position.set(o.x, o.r, o.y);
      } else if (o.kind === "dock") {
        const pad = add(B.MeshBuilder.CreateCylinder("dock", { diameter: 0.7, height: 0.03, tessellation: 40 }, scene), M.dock);
        pad.position.set(o.x, 0.015, o.y);
        const ring = B.MeshBuilder.CreateTorus("dockRing", { diameter: 0.6, thickness: 0.02, tessellation: 48 }, scene);
        ring.material = M.dockGlow; ring.position.set(o.x, 0.032, o.y);
      }
    }
    const zones = {};
    for (const z of def.zones || []) {
      const zm = mat(scene, "zone" + z.name, "#2bd4ff", { emissive: "#0e5568", alpha: 0.28, rough: 1 });
      const disc = B.MeshBuilder.CreateDisc("zone" + z.name, { radius: z.r, tessellation: 48 }, scene);
      disc.rotation.x = Math.PI / 2; disc.position.set(z.x, 0.006, z.y); disc.material = zm;
      const ringM = mat(scene, "zoneRing" + z.name, "#2bd4ff", { emissive: "#2bd4ff" });
      const ring = B.MeshBuilder.CreateTorus("zoneRing" + z.name, { diameter: z.r * 2, thickness: 0.018, tessellation: 64 }, scene);
      ring.position.set(z.x, 0.01, z.y); ring.material = ringM;
      const label = labelPlane(scene, z.label || z.name, "#2bd4ff");
      label.position.set(z.x, 0.62, z.y);
      zones[z.name] = { zm, ringM };
    }
    return { zones };
  }

  function markZone(world, name, visited) {
    const z = world.zones[name];
    if (!z) return;
    const col = visited ? "#34d058" : "#2bd4ff";
    z.zm.albedoColor = c3(col); z.zm.emissiveColor = c3(visited ? "#0f4a1d" : "#0e5568");
    z.ringM.albedoColor = c3(col); z.ringM.emissiveColor = c3(col);
  }

  // ---------- viewer ----------
  class Viewer {
    constructor(canvas) {
      this.canvas = canvas;
      this.engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, adaptToDeviceRatio: true });
      this.mode = "follow";
      this.player = null;
      this.engine.runRenderLoop(() => this.frame());
      new ResizeObserver(() => this.engine.resize()).observe(canvas);
    }

    load(def, { powered = true } = {}) {
      this.scene?.dispose();
      this.player = null;
      this.powered = powered;
      this.boot = null;
      const scene = (this.scene = new B.Scene(this.engine));
      scene.clearColor = B.Color4.FromHexString(def.theme.sky + "ff");
      scene.environmentIntensity = 0.9;
      scene.createDefaultEnvironment({ createGround: false, createSkybox: false });
      scene.imageProcessingConfiguration.toneMappingEnabled = true;
      scene.imageProcessingConfiguration.exposure = 0.95;
      scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogStart = 14; scene.fogEnd = 34; scene.fogColor = c3(def.theme.sky);

      const hemi = new B.HemisphericLight("hemi", new B.Vector3(0.2, 1, 0.1), scene);
      hemi.intensity = 0.4; hemi.groundColor = c3("#30343a");
      const sun = new B.DirectionalLight("sun", new B.Vector3(-0.45, -1, 0.35), scene);
      sun.position = new B.Vector3(def.size[0] / 2 + 6, 12, def.size[1] / 2 - 5);
      sun.intensity = 1.7;
      const shadows = new B.ShadowGenerator(2048, sun);
      shadows.useBlurExponentialShadowMap = true; shadows.blurKernel = 24; shadows.darkness = 0.35;

      this.def = def;
      this.world = buildWorld(scene, shadows, def);
      this.robot = buildRobot(scene, shadows);
      this.fx = buildSensorFx(scene, this.robot);

      // hover highlights a part; a tap on the power button switches Boolean on or off, a tap elsewhere inspects
      const hl = (this.hl = new B.HighlightLayer("hl", scene, { blurHorizontalSize: 0.6, blurVerticalSize: 0.6 }));
      let hovered = null;
      this.clearHover = () => { hl.removeAllMeshes(); hovered = null; };
      const pickPart = () => scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.part)?.pickedMesh?.metadata.part || null;
      scene.onPointerObservable.add((pi) => {
        if (pi.type === B.PointerEventTypes.POINTERMOVE) {
          const part = pickPart();
          if (part === hovered) return;
          hl.removeAllMeshes();
          hovered = part;
          if (part) for (const m of this.robot.parts[part]) hl.addMesh(m, c3(part === "power" && !this.powered ? "#ff3b30" : "#2bd4ff"));
          this.canvas.style.cursor = part ? "pointer" : "";
        } else if (pi.type === B.PointerEventTypes.POINTERTAP) {
          const part = pickPart();
          if (!part) return;
          if (part === "power") this.togglePower();
          else this.onPartClick?.(part);
        }
      });

      const [w, d] = def.size;
      const cam = (this.camera = new B.ArcRotateCamera("cam", -Math.PI / 2 - 0.5, 1.0, 3.2, new B.Vector3(def.start.x, 0.25, def.start.y), scene));
      cam.lowerRadiusLimit = 1.2; cam.upperRadiusLimit = Math.max(w, d) * 2.2;
      cam.upperBetaLimit = 1.48; cam.wheelDeltaPercentage = 0.02; cam.panningSensibility = 600; cam.minZ = 0.05;
      cam.attachControl(this.canvas, true);
      this.setView(this.mode);
      const st = this.startState(def);
      this.poseWhenOn = st.pose;
      this.showState(powered ? st : { ...st, pose: "sit" });
      if (!powered && this.mode === "follow") cam.radius = 1.7; // close enough to spot the power button
    }

    startState(def) {
      return { t: 0, x: def.start.x, y: def.start.y, h: def.start.h, pose: def.start.pose || "stand", led: "off", battery: def.start.battery ?? 100 };
    }

    // Start the boot sequence: lights sweep on over 1.6 seconds, then Boolean is ready.
    powerOn() {
      if (this.powered || this.boot) return;
      this.boot = { t: 0 };
    }

    // Lights go out and Boolean settles into a sit until it is switched on again.
    powerOff() {
      if (!this.powered || this.boot) return;
      this.powered = false;
      this.onPowerOff?.(); // stops any running program first, so this.state is final
      this.poseWhenOn = this.state.pose;
      this.state = { ...this.state, pose: "sit", led: "off" };
      Object.assign(this.fx, { lidarT: 0, coneT: 0, lensT: 0, speakerT: 0 });
      this.clearHover();
      this.onState?.(this.state);
    }

    togglePower() { if (this.powered) this.powerOff(); else this.powerOn(); }

    // Screen position (CSS pixels within the canvas) of a robot part, for placing callouts.
    partScreenPos(part) {
      const meshes = this.robot?.parts[part];
      if (!meshes) return null;
      const c = meshes.reduce((acc, m) => acc.addInPlace(m.getBoundingInfo().boundingSphere.centerWorld), B.Vector3.Zero()).scale(1 / meshes.length);
      const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight();
      const p = B.Vector3.Project(c, B.Matrix.Identity(), this.scene.getTransformMatrix(), this.camera.viewport.toGlobal(w, h));
      const scale = this.canvas.clientWidth / w;
      return { x: p.x * scale, y: p.y * scale, visible: p.z > 0 && p.z < 1 };
    }

    // Lights, gauge, lidar spin, power ring and sensor effects for the current state.
    updateLights(st, dt) {
      const R = this.robot, M = R.M, fx = this.fx, t = performance.now() / 1000;
      let on = this.powered, bootK = 1;
      if (this.boot) {
        this.boot.t += dt; bootK = Math.min(1, this.boot.t / 1.6);
        on = true;
        if (bootK >= 1) {
          this.boot = null; this.powered = true; this.clearHover();
          this.state = { ...this.state, pose: this.poseWhenOn };
          this.onState?.(this.state); this.onPowerOn?.();
        }
      }
      const lit = on ? Math.ceil((st.battery ?? 100) / 20) : 0;
      const gaugeColor = (st.battery ?? 100) <= 20 ? "#ff3b30" : (st.battery ?? 100) <= 40 ? "#ffd60a" : "#34d058";
      M.gauge.forEach((g, i) => { g.emissiveColor = c3(i < lit && i < Math.ceil(bootK * 5) ? gaugeColor : "#000000"); });
      if (this.boot) {
        // sweep the colour lights during boot
        M.led.emissiveColor = c3(Math.sin(this.boot.t * 12) > 0 ? "#2bd4ff" : "#0a3a66");
      } else {
        setLed(R, on ? st.led : "off");
      }
      fx.lensT = Math.max(0, fx.lensT - dt);
      M.lens.emissiveColor = on ? B.Color3.Lerp(c3("#0a3a66"), c3("#7ee3ff"), fx.lensT / 0.6).scale(bootK) : c3("#000000");
      M.lidarWin.emissiveColor = on ? c3("#ff3b30").scale(0.6 * bootK) : c3("#000000");
      if (on) R.lidarSpin.rotation.y += dt * 6;
      M.powerRing.emissiveColor = on ? c3("#34d058") : c3("#ff3b30").scale(0.55 + 0.45 * Math.sin(t * 4));
      fx.speakerT = Math.max(0, fx.speakerT - dt);
      M.speaker.emissiveColor = c3("#2bd4ff").scale(fx.speakerT / 0.3 * 0.6);
      fx.lidarT = Math.max(0, fx.lidarT - dt);
      fx.beam.visibility = fx.dot.visibility = fx.lidarT / 0.5;
      fx.coneT = Math.max(0, fx.coneT - dt);
      fx.cone.visibility = fx.coneT / 0.5;
    }

    sensorEvent(ev) {
      const fx = this.fx;
      if (ev.kind === "lidar") {
        const start = 0.15, end = 0.3 + ev.d;
        fx.beam.scaling.x = end - start; fx.beam.position.set((start + end) / 2, 0.44, 0);
        fx.dot.position.set(end, 0.44, 0);
        fx.lidarT = 0.5;
      } else if (ev.kind === "camera") {
        fx.coneM.emissiveColor = c3(ev.seen ? "#34d058" : "#ffffff");
        fx.coneT = 0.5;
        if (ev.seen) fx.lensT = 0.6;
      } else if (ev.kind === "bark") {
        fx.speakerT = 0.3;
      }
    }

    showState(st) {
      this.state = st;
      this.robot.gait.lastX = null;
      this.robot.gait.sit = st.pose === "sit" ? 1 : 0;
      poseRobot(this.robot, st, 0);
      for (const name of Object.keys(this.world.zones)) markZone(this.world, name, false);
      this.onState?.(st);
    }

    setView(mode) {
      this.mode = mode;
      const cam = this.camera, [w, d] = this.def.size;
      if (mode === "overview") { cam.setTarget(new B.Vector3(w / 2, 0, d / 2)); cam.alpha = -Math.PI / 2 - 0.35; cam.beta = 0.82; cam.radius = Math.max(w, d) * 1.3; }
      else if (mode === "top") {
        cam.setTarget(new B.Vector3(w / 2, 0, d / 2)); cam.alpha = -Math.PI / 2; cam.beta = 0.0001;
        // far enough back that the whole floor fits the panel's width, even in a tall, narrow panel
        cam.radius = Math.max(w, d * 1.4, w / this.engine.getAspectRatio(cam) / (2 * Math.tan(cam.fov / 2))) * 1.05;
      }
      else {
        // start behind the dog, slightly to one side, so shelves and walls don't hide it
        const st = this.state || this.startState(this.def);
        cam.setTarget(new B.Vector3(st.x, 0.25, st.y));
        cam.alpha = st.h * Math.PI / 180 + Math.PI - 0.6; cam.radius = 2.6; cam.beta = 1.0;
      }
    }

    // Replay a simulated run. speed multiplies sim time.
    play(result, speed, hooks) {
      const frames = result.frames.map(([t, x, y, h, pose, led, battery]) => ({ t, x, y, h, pose, led, battery }));
      this.showState(frames[0]);
      this.player = { frames, events: result.events.slice(), i: 0, e: 0, t: 0, speed, hooks, end: frames[frames.length - 1].t };
    }

    stop() { this.player = null; }

    frame() {
      if (!this.scene) return;
      const dt = Math.min(0.1, this.engine.getDeltaTime() / 1000);
      const p = this.player;
      if (p) {
        p.t += dt * p.speed;
        while (p.i < p.frames.length - 2 && p.frames[p.i + 1].t <= p.t) p.i++;
        const a = p.frames[p.i], b = p.frames[Math.min(p.i + 1, p.frames.length - 1)];
        const k = b.t > a.t ? Math.min(1, Math.max(0, (p.t - a.t) / (b.t - a.t))) : 1;
        const dh = ((b.h - a.h + 540) % 360) - 180;
        const st = { t: Math.min(p.t, p.end), x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: (a.h + dh * k + 360) % 360, pose: a.pose, led: a.led, battery: a.battery };
        poseRobot(this.robot, st, dt * p.speed);
        this.state = st;
        this.onState?.(st);
        while (p.e < p.events.length && p.events[p.e].t <= p.t) {
          const ev = p.events[p.e++];
          if (ev.kind === "zone") markZone(this.world, ev.name, true);
          this.sensorEvent(ev);
          p.hooks.event?.(ev);
        }
        if (p.t >= p.end && p.e >= p.events.length) { this.player = null; p.hooks.done?.(); }
      } else if (this.robot) {
        poseRobot(this.robot, this.state, dt);
      }
      if (this.robot) this.updateLights(this.state, dt);
      if (this.mode === "follow" && this.robot) {
        const target = this.camera.target, r = this.robot.root.position;
        target.x += (r.x - target.x) * Math.min(1, dt * 4);
        target.z += (r.z - target.z) * Math.min(1, dt * 4);
        target.y = 0.25;
      }
      this.scene.render();
    }
  }

  window.DogSim = { Viewer };
})();
