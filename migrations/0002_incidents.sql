create table if not exists incidents (
  id text primary key,
  category text not null,
  lat double precision not null,
  lng double precision not null,
  note text not null default '',
  confirmations integer not null default 1,
  disputes integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists incidents_expires_idx on incidents (expires_at);
create index if not exists incidents_lat_idx on incidents (lat);
