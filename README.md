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

Copy `base_station/device_secrets.example.h` to `base_station/device_secrets.h`, then replace the placeholder with the `DEVICE_TOKEN` configured in Supabase. Set `WIFI_SSID` and `WIFI_PASSWORD` in `base_station.ino`, and configure the matching ESP-NOW channel on all nodes.

`device_secrets.h` is ignored by Git. Do not commit it. The base station sends packets to the Supabase Edge Function over HTTPS.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the `public` directory when changes are pushed to `main`. In the repository settings, enable **Pages → Build and deployment → GitHub Actions**. The public dashboard URL can then be found in the workflow deployment result or repository Pages settings.

## Prototype status

The current page includes simulated helmets, telemetry, routes, and incident controls. Real gas, fall, and signal readings are passed through from the ESP32; battery, oxygen, precise positioning, and actual dispatch are not supplied by the current firmware and remain illustrative or unavailable.
