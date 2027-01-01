-- Registro privado de acontecimientos de candidaturas, independiente de ofertas y puntuación IA.
-- No almacena mensajes, direcciones personales, credenciales ni enlaces de seguimiento.
create table if not exists public.application_events (
    event_key text primary key check (event_key ~ '^[0-9a-f]{64}$'),
    process_key text not null check (length(process_key) between 3 and 300),
    source text not null check (source in ('indeed','linkedin','kitempleo','hibob','ciklum','manual')),
    event_type text not null check (event_type in ('sent','ack','review','reply','test','interview','offer','rejected','withdrawn','closed_unknown','pending','linked')),
    employer text not null check (length(employer) between 1 and 200),
    job_title text not null check (length(job_title) between 1 and 300),
    job_url text,
    occurred_at timestamptz not null,
    review_required boolean not null default false,
    portal text check (portal in ('indeed','linkedin','infojobs','tecnoempleo','jooble','kitempleo','hibob','ciklum','openclaw','direct','other','manual')),
    rejection_reason text check (rejection_reason is null or (length(rejection_reason) <= 300 and event_type in ('rejected','withdrawn','closed_unknown'))),
    inserted_at timestamptz not null default now(),
    check (event_type <> 'linked' or (source = 'manual' and job_url is not null and not review_required))
);
create index if not exists application_events_process_time on public.application_events(process_key, occurred_at);
alter table public.application_events enable row level security;
-- La tabla solo es accesible mediante el backend con service role. No hay políticas públicas.
revoke all on table public.application_events from anon, authenticated, public, service_role;
grant select, insert on table public.application_events to service_role;
