-- Auditoría de ingestas por portal para observabilidad ETL (solo server-side).
begin;
create table if not exists public.ingestion_runs (
    id bigserial primary key,
    portal text not null,
    origen text not null check (origen in ('importacion_csv', 'scraper')),
    estado text not null check (estado in ('ok', 'fallo')),
    ejecutada_en timestamptz not null default now(),
    recibidas integer check (recibidas is null or recibidas >= 0),
    nuevas integer check (nuevas is null or nuevas >= 0),
    duplicadas integer check (duplicadas is null or duplicadas >= 0),
    descartadas_prefiltro integer check (descartadas_prefiltro is null or descartadas_prefiltro >= 0),
    error_resumen text
);
alter table public.ingestion_runs enable row level security;
revoke all on table public.ingestion_runs from public, anon, authenticated;
grant select, insert on table public.ingestion_runs to service_role;
grant usage, select on sequence public.ingestion_runs_id_seq to service_role;
create index if not exists ingestion_runs_portal_fecha_idx
    on public.ingestion_runs (portal, ejecutada_en desc);
create index if not exists ingestion_runs_fecha_idx
    on public.ingestion_runs (ejecutada_en desc);
notify pgrst, 'reload schema';
commit;
