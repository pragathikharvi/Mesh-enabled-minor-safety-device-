(() => {
  const mount = document.getElementById("college-building-map");
  if (!mount) return;

  mount.innerHTML = `
    <div class="b3d-heading">
      <div>
        <span class="b3d-kicker">COLLEGE BUILDING - PHOTO-BASED DEMO MODEL</span>
        <h2>Three-floor building map</h2>
        <p>Stairwell at the same front-left corner on every floor. Drag to rotate; scroll to zoom.</p>
      </div>
      <span class="b3d-state" id="b3d-state">DEMO - ONE HELMET</span>
    </div>
    <div class="b3d-stage">
      <canvas id="building3d-canvas" role="img" aria-label="Interactive 3D model of a three-floor college building with one helmet marker and a stairwell at the front-left corner.">
        Three-floor college building with a stairwell at the front-left corner.
      </canvas>
      <button class="b3d-helmet-marker demo" id="b3d-helmet-marker" type="button" aria-label="Open H-01 helmet details">
        <span class="b3d-helmet-icon">H</span><span class="b3d-helmet-label" id="b3d-helmet-label">H-01</span>
      </button>
      <section class="b3d-detail-panel" id="b3d-detail-panel" role="dialog" aria-label="Current helmet details" aria-live="polite" hidden>
        <header><div><small>HELMET TELEMETRY</small><h3>H-01 current details</h3></div><button type="button" id="b3d-detail-close" aria-label="Close helmet details">×</button></header>
        <div class="b3d-detail-grid" id="b3d-detail-grid"></div>
        <p class="b3d-detail-note" id="b3d-detail-note"></p>
      </section>
      <div class="b3d-help">DRAG TO ROTATE <span>•</span> SCROLL TO ZOOM</div>
      <button class="b3d-reset" id="b3d-reset" type="button">Reset view</button>
    </div>
    <div class="b3d-floor-key" aria-label="Building floors">
      <span><i></i>Floor 1 - Ground</span><span><i></i>Floor 2</span><span><i></i>Floor 3</span>
      <small id="b3d-location-note">Demo marker moves between floors for presentation.</small>
    </div>`;

  const canvas = document.getElementById("building3d-canvas");
  const markerElement = document.getElementById("b3d-helmet-marker");
  const markerLabel = document.getElementById("b3d-helmet-label");
  const detailPanel = document.getElementById("b3d-detail-panel");
  const detailGrid = document.getElementById("b3d-detail-grid");
  const detailNote = document.getElementById("b3d-detail-note");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const faces = [];
  const lines = [];
  const box = (x, y, z, w, h, d, color) => {
    const x0 = x - w / 2, x1 = x + w / 2;
    const y0 = y - h / 2, y1 = y + h / 2;
    const z0 = z - d / 2, z1 = z + d / 2;
    const v = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
    const colors = [color.back || "#74482f", color.front || color.base || "#a96e4b", color.left || "#805137", color.right || "#bd815a", color.top || "#d2a078", color.bottom || "#5f422f"];
    const sides = [[4,5,6,7],[1,0,3,2],[0,4,7,3],[5,1,2,6],[3,7,6,2],[0,1,5,4]];
    sides.forEach((indices, i) => faces.push({ points: indices.map(k => v[k]), color: colors[i] }));
  };
  const beam = (a, b, width, color) => {
    lines.push({ a, b, width, color });
  };
  const building = {
    width: 10,
    depth: 4.6,
    floorHeight: 1.78,
    front: 2.32,
  };

  // Ground apron and the raised foundation.
  box(0, -0.20, 0, 13.2, 0.18, 8.0, { base: "#71817a", top: "#aeb8aa", front: "#65736d", left: "#59655f", right: "#7c8980" });
  box(0, 0.02, 0, 10.45, 0.32, 5.05, { base: "#8a745f", top: "#ccb89b", front: "#765d49", left: "#624c3b", right: "#94755b" });

  // Three structural floor plates, side walls and the rear wall. The front is
  // deliberately open between columns so the model reads as a cutaway diorama.
  for (let floor = 0; floor < 3; floor++) {
    const baseY = 0.18 + floor * building.floorHeight;
    const midY = baseY + building.floorHeight / 2;
    box(0, baseY, 0, 10.0, 0.16, 4.72, { base: "#95745e", top: "#e2c7a3", front: "#88664e", left: "#6a503d", right: "#a47b5a" });
    box(0, midY, -2.13, 9.9, 1.62, 0.24, { base: "#9b6245", front: "#9b6245", left: "#774b37", right: "#aa7050" });
    box(-4.84, midY, 0, 0.30, 1.62, 4.45, { base: "#8f5b40", front: "#a66d4d", left: "#744a36", right: "#b07956" });
    box(4.84, midY, 0, 0.30, 1.62, 4.45, { base: "#8f5b40", front: "#a66d4d", left: "#744a36", right: "#b07956" });

    // Warm brick piers frame broad blue-tinted windows like the reference photo.
    for (const x of [-4.72, -3.64, -2.22, -0.78, 0.68, 2.14, 3.60, 4.72]) {
      box(x, midY, building.front, 0.22, 1.62, 0.24, { base: "#985f42", front: "#b77a55", left: "#805139", right: "#c18862" });
    }
    for (let bay = 0; bay < 5; bay++) {
      const x = -2.93 + bay * 1.43;
      box(x, midY + 0.02, building.front + 0.045, 1.22, 1.05, 0.07, { base: "#254c5a", front: "#528091", left: "#305a69", right: "#6f9cac", top: "#abc5c6" });
      box(x, midY + 0.02, building.front + 0.09, 0.055, 1.05, 0.035, { base: "#d9d0bb", front: "#eee4cc", top: "#fff3d9" });
      box(x, midY + 0.02, building.front + 0.10, 1.22, 0.055, 0.04, { base: "#d9d0bb", front: "#eee4cc", top: "#fff3d9" });
      box(x, midY - 0.51, building.front + 0.13, 1.30, 0.09, 0.18, { base: "#d8d0bd", front: "#eee4d4", top: "#fff8e9" });
      box(x, midY + 0.56, building.front + 0.12, 1.34, 0.08, 0.16, { base: "#d8d0bd", front: "#eee4d4", top: "#fff8e9" });
    }
    box(0, baseY + 0.06, building.front + 0.08, 9.8, 0.12, 0.16, { base: "#c08a64", front: "#d19a70", top: "#e3b088" });
  }

  // Flat roof cap and a compact rooftop parapet.
  box(0, 5.60, 0, 10.45, 0.23, 5.05, { base: "#94745e", top: "#d5c2a8", front: "#aa7250", left: "#78513c", right: "#bd825d" });
  box(0, 5.82, -2.1, 10.2, 0.24, 0.24, { base: "#8d6048", front: "#a97555", top: "#d7b395" });
  box(-4.95, 5.82, 0, 0.24, 0.24, 4.2, { base: "#8d6048", front: "#a97555", top: "#d7b395" });
  box(4.95, 5.82, 0, 0.24, 0.24, 4.2, { base: "#8d6048", front: "#a97555", top: "#d7b395" });

  // One exposed stair tower at the front-left corner; each flight rises at the
  // same corner and lands at the next floor.
  const stairX = -4.10;
  const stairFront = 2.64;
  const stairBack = 0.78;
  for (let floor = 0; floor < 3; floor++) {
    const baseY = 0.22 + floor * building.floorHeight;
    box(stairX, baseY + 0.035, 1.68, 1.18, 0.09, 1.82, { base: "#786149", front: "#9d8063", top: "#c1a27f" });
    for (let step = 0; step < 9; step++) {
      const t = (step + 1) / 9;
      box(stairX, baseY + 0.14 + t * 1.34, stairFront - t * 1.57, 0.91, 0.075, 0.30, { base: "#554536", front: "#c3a17a", top: "#dfc09a" });
    }
    const railA = [stairX + 0.56, baseY + 0.18, stairFront - 0.06];
    const railB = [stairX + 0.56, baseY + 1.56, stairBack + 0.05];
    const railC = [stairX - 0.56, baseY + 0.18, stairFront - 0.06];
    const railD = [stairX - 0.56, baseY + 1.56, stairBack + 0.05];
    beam(railA, railB, 3, "#e4c99f");
    beam(railC, railD, 3, "#e4c99f");
    for (let post = 0; post <= 4; post++) {
      const t = post / 4;
      for (const [x, a, b] of [[stairX + 0.56, railA, railB], [stairX - 0.56, railC, railD]]) {
        const y = a[1] + (b[1] - a[1]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        beam([x, y - 0.16, z], [x, y, z], 1.5, "#cfb18a");
      }
    }
    box(stairX, baseY + 1.70, 0.90, 1.15, 0.08, 1.70, { base: "#786149", front: "#9d8063", top: "#c1a27f" });
  }
  for (const x of [stairX - 0.62, stairX + 0.62]) {
    beam([x, 0.12, 2.68], [x, 5.58, 2.68], 5, "#d6b28a");
  }
  beam([stairX - 0.62, 5.58, 2.68], [stairX + 0.62, 5.58, 2.68], 5, "#d6b28a");

  // Low entry steps and a small campus sign echo details visible in the photo.
  for (let step = 0; step < 4; step++) {
    box(0.15, -0.02 - step * 0.075, 2.85 + step * 0.25, 3.5, 0.10, 0.42, { base: "#777b73", front: "#a5a69c", top: "#c6c4b5" });
  }
  box(1.65, 2.56, 2.64, 1.00, 0.60, 0.10, { base: "#087eac", front: "#0c9bc9", top: "#53c8e6" });

  let yaw = -0.48;
  let pitch = 0.18;
  let zoom = 1;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let frame = 0;
  let lastSize = "";
  let currentFloorIndex = null;
  const markerMap = { ANCHOR_01: 0, ANCHOR_B1: 0, ANCHOR_B2: 1, ANCHOR_B3: 2 };

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch]);
  const formatted = (value, unit = "") => Number.isFinite(Number(value)) && value !== null && value !== ""
    ? `${Number(value)}${unit}` : "Not available";
  function openDetails() {
    const state = window.__MINE_BRIDGE?.getState?.();
    const node = state?.nodes?.["H-01"] || {};
    const live = state?.source === "hardware";
    const stale = state?.source === "stale";
    const floorName = currentFloorIndex === null ? "Floor unknown" : ["Floor 1 - Ground", "Floor 2", "Floor 3"][currentFloorIndex] + (live ? " (estimated)" : " (demo)");
    const alertType = node.alertType || (node.fallDetected ? "FALL" : node.status === "danger" ? "Alert active" : state?.source === "demo" ? "Demo - none" : "None reported");
    const ch4Label = live ? "CH4" : "CH4 demo value";
    const coLabel = live ? "CO" : "CO demo value";
    const rows = [
      ["Helmet", "H-01"],
      ["Connection", live ? "LIVE" : stale ? "STALE - last packet" : "DEMO"],
      ["Current floor", floorName],
      ["Zone", node.zone || "Not available"],
      [ch4Label, live ? formatted(node.ch4, " ppm") : formatted(node.ch4)],
      [coLabel, live ? formatted(node.co, " ppm") : formatted(node.co)],
      ["Fall detected", live ? (node.fallDetected === true ? "Yes" : node.fallDetected === false ? "No" : "Not available") : "Demo data"],
      ["Alert", alertType],
      ["Signal strength", formatted(node.rssi, " dBm")],
      ["Last receiver", node.anchor || "Not available"],
      ["Last packet time", node.receivedAt || node.lastSeen || "Not available"],
      ["Packet ID", node.packetId || "Not available"],
      ["Radio route", live ? (node.anchor === "BASE_STATION" ? "Direct to base station" : `${formatted(node.hop)} hop(s)`) : "Demo route"],
      ["Battery", live ? formatted(node.battery, "%") : "Not supplied by current firmware"],
      ["Oxygen", live ? formatted(node.o2, "%") : "Not supplied by current firmware"],
    ];
    detailGrid.innerHTML = rows.map(([label, value]) => `<div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`).join("");
    detailNote.textContent = live
      ? "Live values are from the most recent packet. Direct connection to one base station does not identify the building floor."
      : "DEMO values and floor animation are illustrative. Real floor location needs a floor sensor or working floor anchors.";
    detailPanel.hidden = false;
  }
  markerElement.addEventListener("click", openDetails);
  document.getElementById("b3d-detail-close").addEventListener("click", () => { detailPanel.hidden = true; markerElement.focus(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !detailPanel.hidden) detailPanel.hidden = true; });
  setInterval(() => { if (!detailPanel.hidden) openDetails(); }, 1000);

  function project(point, width, height, scale) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x = point[0] * cy - point[2] * sy;
    const z = point[0] * sy + point[2] * cy;
    const y = point[1] * cp - z * sp;
    const depth = point[1] * sp + z * cp;
    return { x: width * 0.50 + x * scale, y: height * 0.58 - y * scale, depth };
  }

  function hexRgb(color) {
    const c = color.replace("#", "");
    return [parseInt(c.slice(0,2),16), parseInt(c.slice(2,4),16), parseInt(c.slice(4,6),16)];
  }

  function draw() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sizeKey = `${Math.round(bounds.width*dpr)}x${Math.round(bounds.height*dpr)}`;
    if (sizeKey !== lastSize) {
      canvas.width = Math.round(bounds.width*dpr);
      canvas.height = Math.round(bounds.height*dpr);
      lastSize = sizeKey;
    }
    const width = bounds.width, height = bounds.height;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const gradient = ctx.createLinearGradient(0,0,0,height);
    gradient.addColorStop(0,"#172f43");
    gradient.addColorStop(1,"#091a2a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,width,height);

    const scale = Math.min(width/16.0, height/9.1) * zoom;
    // Blueprint-like floor grid and soft ground shadow.
    ctx.strokeStyle = "#67a2c31a";
    ctx.lineWidth = 1;
    for (let x = -width; x < width*2; x += 30) {
      ctx.beginPath(); ctx.moveTo(x,height*0.78); ctx.lineTo(width/2+(x-width/2)*0.65,height); ctx.stroke();
    }
    ctx.fillStyle = "#030a1280";
    ctx.beginPath(); ctx.ellipse(width*0.51,height*0.81,width*0.27,height*0.055,-0.04,0,Math.PI*2); ctx.fill();

    const projected = faces.map(face => {
      const points = face.points.map(point => project(point,width,height,scale));
      return { points, depth: points.reduce((sum,p)=>sum+p.depth,0)/points.length, color: face.color };
    }).sort((a,b)=>a.depth-b.depth);
    for (const face of projected) {
      const [r,g,b] = hexRgb(face.color);
      ctx.beginPath();
      ctx.moveTo(face.points[0].x,face.points[0].y);
      for (let i=1;i<face.points.length;i++) ctx.lineTo(face.points[i].x,face.points[i].y);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill();
      ctx.strokeStyle = "#33251e70";
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // Stair rails are drawn above the open stair flight so the corner location is clear.
    for (const item of lines) {
      const a = project(item.a,width,height,scale), b = project(item.b,width,height,scale);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
    }

    const floors = [
      { name: "FLOOR 1 - GROUND", y: 1.02 },
      { name: "FLOOR 2", y: 2.80 },
      { name: "FLOOR 3", y: 4.58 },
    ];
    ctx.font = "800 10px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    for (let i=0;i<floors.length;i++) {
      const p = project([4.25,floors[i].y,2.48],width,height,scale);
      ctx.fillStyle = "#0b2639e8";
      ctx.fillRect(p.x-54,p.y-11,108,22);
      ctx.strokeStyle = "#78b7d5";
      ctx.strokeRect(p.x-54,p.y-11,108,22);
      ctx.fillStyle = "#e2f5ff";
      ctx.textAlign = "center";
      ctx.fillText(floors[i].name,p.x,p.y+0.5);
    }

    const state = window.__MINE_BRIDGE?.getState?.();
    const node = state?.nodes?.["H-01"];
    let floorIndex = null;
    let isDemo = !state || state.source === "demo";
    const isStale = state?.source === "stale";
    if (isDemo) floorIndex = Math.floor(Date.now()/6500)%3;
    else if (node) {
      const floor = String(node.floor || "").toUpperCase();
      if (["F1","FLOOR 1","1","B1","ANCHOR_01","ANCHOR_B1"].includes(floor)) floorIndex = 0;
      else if (["F2","FLOOR 2","2","B2","ANCHOR_B2"].includes(floor)) floorIndex = 1;
      else if (["F3","FLOOR 3","3","B3","ANCHOR_B3"].includes(floor)) floorIndex = 2;
      else floorIndex = markerMap[String(node.anchor || "").toUpperCase()] ?? null;
    }

    currentFloorIndex = floorIndex;
    const markerPoint = floorIndex === null ? [5.7,0.45,2.45] : [0.3,[0.98,2.76,4.54][floorIndex],2.62];
    const marker = project(markerPoint,width,height,scale);
    markerElement.style.left = `${marker.x}px`;
    markerElement.style.top = `${marker.y}px`;
    markerElement.classList.toggle("demo", isDemo);
    markerElement.classList.toggle("live", !isDemo && floorIndex !== null);
    markerElement.classList.toggle("stale", isStale);
    markerElement.classList.toggle("unknown", floorIndex === null);
    markerLabel.textContent = floorIndex === null ? "H-01 - FLOOR UNKNOWN" : `H-01 - ${isDemo ? "DEMO" : isStale ? "LAST KNOWN" : "LIVE"}`;
    markerElement.setAttribute("aria-label", `Open H-01 details. ${floorIndex === null ? "Floor unknown" : `Floor ${floorIndex+1}`}. ${isDemo ? "Demo data" : isStale ? "Last known data" : "Live data"}.`);
    markerElement.hidden = false;
    if (floorIndex !== null) {
      document.getElementById("b3d-state").textContent = isDemo ? `DEMO - FLOOR ${floorIndex+1}` : `LIVE - FLOOR ${floorIndex+1}`;
      document.getElementById("b3d-location-note").textContent = isDemo
        ? "Demo marker cycles between floors; actual floor needs a floor sensor or floor anchors."
        : "Live sensor link; floor is estimated only when a floor sensor or floor anchor reports it.";
    } else {
      document.getElementById("b3d-state").textContent = state?.source === "hardware" ? "LIVE DATA - FLOOR UNKNOWN" : "LAST KNOWN - FLOOR UNKNOWN";
      document.getElementById("b3d-location-note").textContent = "H-01 is connected to the base station, but the current hardware cannot identify its floor.";
    }
    // Corner callout for the shared stairwell.
    const stairLabel = project([stairX,5.35,2.78],width,height,scale);
    ctx.font="900 9px system-ui,sans-serif";ctx.textAlign="center";ctx.fillStyle="#dff8ff";
    ctx.fillText("STAIRS - SAME CORNER",stairLabel.x,stairLabel.y-19);
    frame = requestAnimationFrame(draw);
  }

  canvas.addEventListener("pointerdown", event => { dragging=true; lastX=event.clientX;lastY=event.clientY;canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener("pointermove", event => { if(!dragging)return; const dx=event.clientX-lastX,dy=event.clientY-lastY;lastX=event.clientX;lastY=event.clientY;yaw+=dx*0.008;pitch=Math.max(-0.02,Math.min(0.62,pitch-dy*0.004)); });
  const stopDrag=()=>{dragging=false;};
  canvas.addEventListener("pointerup",stopDrag);canvas.addEventListener("pointercancel",stopDrag);
  canvas.addEventListener("wheel",event=>{event.preventDefault();zoom=Math.max(0.65,Math.min(1.6,zoom*(event.deltaY>0?0.93:1.07)));},{passive:false});
  document.getElementById("b3d-reset").addEventListener("click",()=>{yaw=-0.48;pitch=0.18;zoom=1;});
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  draw();
})();
