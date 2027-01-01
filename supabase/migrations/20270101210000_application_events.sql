-- Registro privado de acontecimientos de candidaturas, independiente de ofertas y puntuación IA.
-- No almacena mensajes, direcciones personales, credenciales ni enlaces de seguimiento.
create table if not exists public.application_events (
    event_key text primary key check (event_key ~ '^[0-9a-f]{64}$'),
    process_key text not null check (length(process_key) between 3 and 300),
    source text not null check (source in ('indeed','linkedin','kitempleo','hibob','ciklum','manual')),
    event_type text not null check (event_type in ('sent','ack','review','reply','test','interview','offer','rejected','withdrawn','pending')),
    employer text not null check (length(employer) between 1 and 200),
    job_title text not null check (length(job_title) between 1 and 300),
    job_url text,
    occurred_at timestamptz not null,
    review_required boolean not null default false,
    inserted_at timestamptz not null default now()
);
create index if not exists application_events_process_time on public.application_events(process_key, occurred_at);
alter table public.application_events enable row level security;
-- La tabla solo es accesible mediante el backend con service role. No hay políticas públicas.
revoke all on table public.application_events from anon, authenticated, public;
grant select, insert on table public.application_events to service_role;
