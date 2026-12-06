(() => {
  const mount = document.getElementById("college-building-map");
  if (!mount) return;

  const floors = [
    { id: "B1", name: "Basement 1", use: "Entry - helmet check-in", rooms: ["Helmet check-in", "Project demo lab", "Stair landing"] },
    { id: "B2", name: "Basement 2", use: "Sensor - integration labs", rooms: ["Sensor test lab", "Helmet integration", "Stair landing"] },
    { id: "B3", name: "Basement 3", use: "Monitoring - rescue zone", rooms: ["Control room", "Rescue drill zone", "Equipment store"] },
  ];

  const anchorFloor = {
    ANCHOR_01: "B1",
    ANCHOR_B1: "B1",
    ANCHOR_B2: "B2",
    ANCHOR_B3: "B3",
  };

  const escapeHtml = (value) => String(value - "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);

  mount.innerHTML = `
    <div class="cb-map-head">
      <div>
    <div class="cb-map-kicker">COLLEGE BUILDING - 3 UNDERGROUND FLOORS</div>
        <h2>Helmet floor tracker</h2>
        <p>All three floor plans share one stairwell on the left. Markers follow the floor anchor heard most clearly.</p>
      </div>
      <div class="cb-live-badge" id="cb-live-status">DEMO PREVIEW</div>
    </div>
    <div class="cb-floor-stack">
      ${floors.map((floor) => `
        <section class="cb-floor-row" data-floor-row="${floor.id}" aria-label="${floor.name}">
          <div class="cb-stair-cell" aria-label="Shared stairwell, same left-side position on every floor">
            <span class="cb-stair-tag">STAIRS - ${floor.id}</span>
            <svg viewBox="0 0 100 60" aria-hidden="true"><path d="M12 49h16V39h15V29h15V19h15V9h15"/><path d="M12 53h76" opacity=".35"/></svg>
            <small>UP / DOWN</small>
          </div>
          <div class="cb-floor-card">
            <div class="cb-floor-info">
              <span class="cb-floor-code">${floor.id} - UNDERGROUND</span>
              <strong>${floor.name}</strong>
              <small>${floor.use}</small>
              <span class="cb-anchor-label" id="cb-anchor-${floor.id}">Waiting for ${floor.id} anchor</span>
            </div>
            <div class="cb-floor-plan">
              <div class="cb-room">${floor.rooms[0]}</div>
              <div class="cb-room lab">${floor.rooms[1]}</div>
              <div class="cb-room">${floor.rooms[2]}</div>
              <div class="cb-room corridor">MAIN CORRIDOR - CONNECTED TO LEFT STAIRWELL</div>
              <div class="cb-marker-bay" id="cb-markers-${floor.id}" aria-live="polite"><span class="cb-empty">No helmet marker</span></div>
            </div>
          </div>
        </section>`).join("")}
    </div>
    <div class="cb-map-foot">
      <span id="cb-floor-note">Demo markers move between floors. Live floor changes need one ESP-NOW anchor on each floor.</span>
      <span class="cb-unlocated" id="cb-unlocated" hidden></span>
    </div>`;

  function floorFor(node, source) {
    if (source === "demo") {
      const depth = Number(node.depth);
      return depth >= 65 ? "B3" : depth >= 35 ? "B2" : "B1";
    }
    const declared = String(node.floor || "").toUpperCase();
    if (floors.some((floor) => floor.id === declared)) return declared;
    
    return anchorFloor[String(node.anchor || "").toUpperCase()] || null;
  }

  function render() {
    const state = window.__MINE_BRIDGE?.getState?.();
    if (!state?.nodes) return;
    const source = state.source || "demo";
    const assigned = Object.fromEntries(floors.map((floor) => [floor.id, []]));
    const unknown = [];

    for (const [id, node] of Object.entries(state.nodes)) {
      const floor = floorFor(node, source);
      if (floor) assigned[floor].push({ id, node });
      else if ((source === "hardware" || source === "stale") && node.lastSeen) unknown.push(id);
    }

    let liveMarkers = 0;
    for (const floor of floors) {
      const row = mount.querySelector(`[data-floor-row="${floor.id}"]`);
      const bay = document.getElementById(`cb-markers-${floor.id}`);
      const anchorLabel = document.getElementById(`cb-anchor-${floor.id}`);
      const occupants = assigned[floor.id];
      row.classList.toggle("is-live", source === "hardware" && occupants.length > 0);
      bay.replaceChildren();
      if (!occupants.length) {
        const empty = document.createElement("span");
        empty.className = "cb-empty";
        empty.textContent = source === "hardware" ? `No recent ${floor.id} reading` : source === "stale" ? `No last-known ${floor.id} marker` : "No helmet marker";
        bay.append(empty);
        anchorLabel.textContent = source === "hardware" ? `No recent ${floor.id} anchor` : `Demo floor · ${floor.id}`;
        continue;
      }

      const anchors = new Set();
      for (const { id, node } of occupants) {
        const marker = document.createElement("button");
        marker.type = "button";
        marker.className = "cb-worker-marker";
        if (source === "hardware" || source === "stale") {
          marker.classList.add("live");
          if (source === "hardware") liveMarkers++;
        }
        if (source === "stale") marker.classList.add("stale");
        if (node.status === "danger") marker.classList.add("danger");
        const markerStatus = source === "hardware" ? "LIVE" : source === "stale" ? "LAST KNOWN" : "DEMO";
        marker.setAttribute("aria-label", `${id}, ${markerStatus}, ${floor}, ${node.zone || "building area"}`);
        marker.innerHTML = `<span class="cb-marker-dot"></span><strong>${escapeHtml(id)}</strong><small>${markerStatus} - ${escapeHtml(node.anchor || floor)}</small>`;
        marker.addEventListener("click", () => window.__MINE_BRIDGE?.selectNode?.(id));
        bay.append(marker);
        if (node.anchor) anchors.add(node.anchor);
      }
      anchorLabel.textContent = (source === "hardware" || source === "stale") && anchors.size ? `Anchor: ${Array.from(anchors).join(", ")}` : "Demo floor marker";
    }

    const badge = document.getElementById("cb-live-status");
    badge.classList.toggle("live", source === "hardware" && liveMarkers > 0);
    badge.classList.toggle("stale", source === "stale");
    badge.textContent = source === "hardware" ? (liveMarkers ? `LIVE · ${liveMarkers} HELMET${liveMarkers === 1 ? "" : "S"}` : "LIVE · FLOOR UNKNOWN") : source === "stale" ? "STALE · LAST KNOWN" : "DEMO PREVIEW";
    document.getElementById("cb-floor-note").textContent = source === "hardware"
      ? "Floor is an anchor-level estimate, not room-level GPS. Install and label one anchor on each floor for live stair transitions."
      : source === "stale" ? "Showing last known floor from telemetry. The marker is not current until a fresh helmet packet arrives."
        : "Demo markers move between floors. Live floor changes need one ESP-NOW anchor on each floor.";
    const unknownLabel = document.getElementById("cb-unlocated");
    unknownLabel.hidden = unknown.length === 0;
    unknownLabel.textContent = unknown.length ? `Floor unknown: ${unknown.join(", ")}` : "";
  }

  render();
  setInterval(render, 1000);
})();
