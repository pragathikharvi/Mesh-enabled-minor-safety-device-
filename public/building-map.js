(() => {
  const mount = document.getElementById("college-building-map");
  const holder = document.getElementById("fullMapHolder");
  if (!mount || !holder) return;

  const layerSwitcher = document.querySelector(".layer-switcher");
  const viewButtons = Array.from(document.querySelectorAll("[data-map-view]"));
  const setMapView = (view) => {
    const blueprint = view === "blueprint";
    holder.classList.toggle("is-blueprint", blueprint);
    if (layerSwitcher) layerSwitcher.hidden = blueprint;
    for (const button of viewButtons) {
      const active = button.dataset.mapView === view;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };
  for (const button of viewButtons) button.addEventListener("click", () => setMapView(button.dataset.mapView));
  setMapView(holder.classList.contains("is-blueprint") ? "blueprint" : "3d");

  const floors = [
    { id: "B1", name: "Basement 1", use: "Entrance and helmet check-in", rooms: ["Entry lobby", "Helmet project lab", "Service room"] },
    { id: "B2", name: "Basement 2", use: "Sensor and integration labs", rooms: ["Sensor test lab", "Helmet integration lab", "Electrical room"] },
    { id: "B3", name: "Basement 3", use: "Monitoring and rescue area", rooms: ["Control room", "Rescue practice lab", "Equipment room"] },
  ];

  const anchorFloor = {
    ANCHOR_01: "B1",
    ANCHOR_B1: "B1",
    ANCHOR_B2: "B2",
    ANCHOR_B3: "B3",
  };

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);

  mount.innerHTML = `
    <div class="cb-map-head">
      <div>
    <div class="cb-map-kicker">COLLEGE BUILDING - 3 UNDERGROUND FLOORS</div>
        <h2>Helmet floor tracker</h2>
        <p>Blueprint view - all three floors share the same left-side stairwell. One helmet is shown.</p>
      </div>
      <div class="cb-live-badge" id="cb-live-status">DEMO - 1 HELMET</div>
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
              <span class="cb-anchor-label" id="cb-anchor-${floor.id}">Floor plan - ${floor.id}</span>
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
      <span id="cb-floor-note">Demo preview shows one helmet. Direct base-station telemetry cannot identify its floor without a floor sensor or floor anchors.</span>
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

    // This project currently has one physical helmet. Ignore the extra simulated
    // dashboard nodes so the building blueprint always shows only H-01.
    const node = state.nodes["H-01"] || Object.values(state.nodes)[0];
    const id = "H-01";
    if (node) {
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
        empty.textContent = source === "hardware" ? "No floor reading from direct link" : source === "stale" ? "Floor not in last-known data" : "No helmet assigned to this floor";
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
        const markerDetail = source === "demo" ? floor : (node.anchor || floor);
        marker.innerHTML = `<span class="cb-marker-dot"></span><strong>${escapeHtml(id)}</strong><small>${markerStatus} - ${escapeHtml(markerDetail)}</small>`;
        marker.addEventListener("click", () => window.__MINE_BRIDGE?.selectNode?.(id));
        bay.append(marker);
        if (node.anchor) anchors.add(node.anchor);
      }
      anchorLabel.textContent = (source === "hardware" || source === "stale") && anchors.size ? `Anchor: ${Array.from(anchors).join(", ")}` : "Demo floor marker";
    }

    const badge = document.getElementById("cb-live-status");
    badge.classList.toggle("live", source === "hardware" && liveMarkers > 0);
    badge.classList.toggle("stale", source === "stale");
    badge.textContent = source === "hardware" ? (liveMarkers ? `LIVE · ${liveMarkers} HELMET${liveMarkers === 1 ? "" : "S"}` : "LIVE · FLOOR UNKNOWN") : source === "stale" ? "STALE · LAST KNOWN" : "DEMO - 1 HELMET";
    document.getElementById("cb-floor-note").textContent = source === "hardware"
      ? "Direct base-station link is live. Without floor anchors or an elevation sensor, the helmet floor cannot be determined."
      : source === "stale" ? "Showing last known floor from telemetry. The marker is not current until a fresh helmet packet arrives."
        : "Demo preview shows one helmet. Direct base-station telemetry cannot identify its floor without a floor sensor or floor anchors.";
    const unknownLabel = document.getElementById("cb-unlocated");
    unknownLabel.hidden = unknown.length === 0;
    unknownLabel.textContent = unknown.length ? `H-01 is connected to the base station, but its floor is unknown without a floor sensor or floor anchors.` : "";
  }

  render();
  setInterval(render, 1000);
})();
