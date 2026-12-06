const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-device-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const parsedSecretKeys = secretKeys ? JSON.parse(secretKeys) : null;
  const serviceKey = parsedSecretKeys?.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  console.log("Supabase server key configured:", Boolean(serviceKey), "using new secret map:", Boolean(parsedSecretKeys));
  if (!url || !serviceKey) return json({ error: "Server is not configured" }, 500);

  const rest = `${url}/rest/v1/helmet_telemetry`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };

  if (req.method === "GET") {
    const response = await fetch(`${rest}?select=*&order=received_at.desc&limit=300`, { headers });
    if (!response.ok) {
      const detail = await response.text();
      console.error("Telemetry database read failed:", response.status, detail);
      return json({ error: "Could not read telemetry" }, 502);
    }
    const rows = await response.json();
    const byMiner: Record<string, Array<Record<string, unknown>>> = {};
    const nodeIdFor = (id: string) => id === "HELMET_01" ? "H-01" : id === "HELMET_02" ? "H-02" : id === "HELMET_03" ? "H-03" : id;
    const floorForAnchor: Record<string, string> = {
      ANCHOR_01: "B1",
      ANCHOR_B1: "B1",
      ANCHOR_B2: "B2",
      ANCHOR_B3: "B3",
    };
    for (const row of rows) {
      const nodeId = nodeIdFor(String(row.miner_id || ""));
      (byMiner[nodeId] ||= []).push(row);
    }

    const latest: Record<string, unknown> = {};
    for (const [nodeId, samples] of Object.entries(byMiner)) {
      const newestMs = Math.max(...samples.map((row) => Date.parse(String(row.received_at)) || 0));
      // Each floor anchor forwards the same helmet packet. Use the strongest
      // RSSI from the newest burst to estimate which floor is nearest.
      const burst = samples.filter((row) => newestMs - (Date.parse(String(row.received_at)) || 0) <= 1200);
      const floorSamples = burst.filter((row) => floorForAnchor[String(row.anchor_id || "").toUpperCase()]);
      const candidates = floorSamples.length ? floorSamples : burst;
      candidates.sort((a, b) => Number(b.rssi ?? -120) - Number(a.rssi ?? -120));
      const row = candidates[0] || samples[0];
      const anchor = String(row.anchor_id || "");
      const floor = floorForAnchor[anchor.toUpperCase()] || null;
      latest[nodeId] = {
        packet_id: row.id,
        received_at: row.received_at,
        ch4: row.ch4_ppm,
        co: row.co_ppm,
        rssi: row.rssi,
        fall: row.fall_detected,
        alert: row.alert_type !== "NONE",
        alert_type: row.alert_type,
        last_anchor: anchor,
        floor,
        floor_label: floor ? `College building · Basement ${floor.slice(1)}` : null,
      };
    }
    return json({ latest, latest_event: null });
  }

  if (req.method === "POST") {
    const expectedToken = Deno.env.get("DEVICE_TOKEN");
    const suppliedToken = req.headers.get("x-device-token");
    if (!expectedToken || !suppliedToken || suppliedToken !== expectedToken) {
      return json({ error: "Unauthorized device" }, 401);
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    const asInt = (value: unknown, fallback: number) => {
      const number = Number(value);
      return Number.isFinite(number) ? Math.trunc(number) : fallback;
    };
    const row = {
      miner_id: String(body.miner_id || "HELMET_01").slice(0, 32),
      anchor_id: String(body.anchor_id || "ANCHOR_01").slice(0, 32),
      rssi: asInt(body.rssi, -60),
      ch4_ppm: asInt(body.ch4_ppm, 0),
      co_ppm: asInt(body.co_ppm, 0),
      fall_detected: Boolean(body.fall_detected),
      alert_type: String(body.alert_type || "NONE").slice(0, 32),
    };
    const response = await fetch(rest, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
    });
    if (!response.ok) return json({ error: "Could not save telemetry" }, 502);
    return json({ status: "ok" }, 201);
  }

  return json({ error: "Method not allowed" }, 405);
});
