# MineShield prototype

This repository contains the MineShield dashboard, ESP32 sketches, and a Supabase Edge Function for receiving helmet telemetry. The dashboard remains a demonstration interface: mine positions and route animation are illustrative, while the telemetry feed can display packets received from the ESP32 base station.

## Supabase setup

1. Apply `supabase/migrations/202612060001_create_telemetry.sql` in the Supabase SQL Editor.
2. Set the Edge Function secret `DEVICE_TOKEN` to the same value in `base_station/device_secrets.h`.
3. Deploy the `telemetry` Edge Function with `supabase/config.toml` so it accepts the ESP32 custom token header.
4. Ensure the Edge Function has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` available as server secrets. Never put the service role key in the website or firmware.
5. Open the project’s Edge Function URL in the dashboard. The website reads through that function using the publishable key in `public/config.js`.

The database has row level security enabled and no public table policies. Browser traffic only reaches the read-only Edge Function; device writes require `DEVICE_TOKEN`.

## ESP32 base station

Edit the local-only `base_station/device_secrets.h` to set `MINESHIELD_WIFI_SSID` and `MINESHIELD_WIFI_PASSWORD`. Its `MINESHIELD_DEVICE_TOKEN` is already generated locally and matches the Supabase `DEVICE_TOKEN` secret. Configure the matching ESP-NOW channel on all nodes.

`device_secrets.h` is ignored by Git. Do not commit it. The base station sends packets to the Supabase Edge Function over HTTPS.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the `public` directory when changes are pushed to `main`. In the repository settings, enable **Pages → Build and deployment → GitHub Actions**. The public dashboard URL can then be found in the workflow deployment result or repository Pages settings.

## Prototype status

The current page includes simulated helmets, telemetry, routes, and incident controls. Real gas, fall, and signal readings are passed through from the ESP32; battery, oxygen, precise positioning, and actual dispatch are not supplied by the current firmware and remain illustrative or unavailable.


## College building 3D map

The main map is an interactive 3D college-building model based on the supplied front-facing photo. It shows three above-ground floors, a single stairwell at the same front-left corner on every level, and one helmet marker. Drag the model to rotate it and scroll to zoom. Its proportions are a visual demo approximation, not an architectural survey.

### Direct connection without the anchor

The helmet can send ESP-NOW packets directly to the base station. In `helmet_node/helmet_node.ino`, `baseStationMac` must match the MAC printed by the base station at startup. `WIFI_CHANNEL` must also match the channel the base station is using. Flash the updated helmet sketch, and leave the base station connected to Wi-Fi so it can forward readings to Supabase. The base station code labels direct packets `BASE_STATION`.

This direct link provides sensor telemetry, but it does not determine which building floor the helmet is on. The current MPU-6500 sketch has no reliable floor or altitude measurement. To show live floor changes, add a barometric pressure sensor such as a BMP280/BME280 to the helmet and calibrate it at each floor, or repair/install an ESP32 receiver on every floor and use the anchor mode. RSSI from one stationary base station is not a dependable floor detector.
