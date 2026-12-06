create table if not exists public.helmet_telemetry (
  id bigint generated always as identity primary key,
  miner_id text not null,
  anchor_id text not null,
  rssi integer,
  ch4_ppm integer,
  co_ppm integer,
  fall_detected boolean not null default false,
  alert_type text not null default 'NONE',
  received_at timestamptz not null default now()
);

create index if not exists helmet_telemetry_miner_received_idx
  on public.helmet_telemetry (miner_id, received_at desc);

alter table public.helmet_telemetry enable row level security;

-- Browser clients receive no direct table access. The Edge Function uses the
-- server-side service role and authenticates device writes with DEVICE_TOKEN.
