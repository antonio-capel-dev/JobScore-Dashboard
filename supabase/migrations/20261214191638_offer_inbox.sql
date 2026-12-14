-- Offers are captured before contacting the scoring provider. The raw advert stays server-side.
begin;
create table if not exists public.offer_inbox (
    clave text primary key,
    oferta jsonb not null check (jsonb_typeof(oferta) = 'object'),
    prioridad integer not null,
    preferida boolean not null default false,
    recibida_en timestamptz not null default now(),
    puntuada_en timestamptz
);
alter table public.offer_inbox enable row level security;
revoke all on table public.offer_inbox from public, anon, authenticated;
grant select, insert, update on table public.offer_inbox to service_role;
create index if not exists offer_inbox_pendientes_idx
    on public.offer_inbox (prioridad desc, preferida desc, recibida_en, clave)
    where puntuada_en is null;
create index if not exists offer_inbox_recibida_idx on public.offer_inbox (recibida_en desc);
notify pgrst, 'reload schema';
commit;
