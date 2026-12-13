-- alma · F10 — Plantillas de mensajes + marca de turno recordado
-- Las plantillas de WhatsApp pasan a una tabla propia: varias por tipo, una
-- predeterminada por tipo. El recordatorio (antes un texto fijo en código) ahora
-- es editable. Las plantillas de cancelación y cumpleaños que vivían en
-- alma_tenants.settings se copian acá; settings queda como respaldo de lectura.
-- `recordatorio_at` marca cuándo el profesional abrió el recordatorio de un turno.

-- ============================================================
-- alma_message_templates
-- ============================================================
create table if not exists public.alma_message_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.alma_tenants (id) on delete cascade,
  tipo text not null check (tipo in ('recordatorio', 'cancelacion', 'cumpleanos')),
  nombre text not null check (char_length(nombre) between 1 and 60),
  cuerpo text not null check (char_length(cuerpo) between 1 and 500),
  predeterminada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists alma_message_templates_tenant_tipo_idx
  on public.alma_message_templates (tenant_id, tipo);

-- Una sola predeterminada por tipo y tenant.
create unique index if not exists alma_message_templates_una_predeterminada_idx
  on public.alma_message_templates (tenant_id, tipo) where predeterminada;

drop trigger if exists alma_message_templates_updated_at on public.alma_message_templates;
create trigger alma_message_templates_updated_at
  before update on public.alma_message_templates
  for each row execute function public.alma_set_updated_at();

-- ============================================================
-- RLS (mismo patrón que F0/F9)
-- ============================================================
alter table public.alma_message_templates enable row level security;

revoke all on public.alma_message_templates from anon;

do $$
declare
  t text := 'alma_message_templates';
begin
  execute format('drop policy if exists %I on public.%I', t || '_select', t);
  execute format('create policy %I on public.%I for select to authenticated using (tenant_id = public.alma_current_tenant_id())', t || '_select', t);
  execute format('drop policy if exists %I on public.%I', t || '_insert', t);
  execute format('create policy %I on public.%I for insert to authenticated with check (tenant_id = public.alma_current_tenant_id())', t || '_insert', t);
  execute format('drop policy if exists %I on public.%I', t || '_update', t);
  execute format('create policy %I on public.%I for update to authenticated using (tenant_id = public.alma_current_tenant_id()) with check (tenant_id = public.alma_current_tenant_id())', t || '_update', t);
  execute format('drop policy if exists %I on public.%I', t || '_delete', t);
  execute format('create policy %I on public.%I for delete to authenticated using (tenant_id = public.alma_current_tenant_id())', t || '_delete', t);
end;
$$;

-- ============================================================
-- Copia de las plantillas que ya existían en settings
-- ============================================================
insert into public.alma_message_templates (tenant_id, tipo, nombre, cuerpo, predeterminada)
select id, 'cancelacion', 'Cancelación', left(settings ->> 'plantilla_cancelacion', 500), true
from public.alma_tenants
where coalesce(trim(settings ->> 'plantilla_cancelacion'), '') <> ''
  and not exists (
    select 1 from public.alma_message_templates m
    where m.tenant_id = alma_tenants.id and m.tipo = 'cancelacion'
  );

insert into public.alma_message_templates (tenant_id, tipo, nombre, cuerpo, predeterminada)
select id, 'cumpleanos', 'Cumpleaños', left(settings ->> 'plantilla_cumpleanos', 500), true
from public.alma_tenants
where coalesce(trim(settings ->> 'plantilla_cumpleanos'), '') <> ''
  and not exists (
    select 1 from public.alma_message_templates m
    where m.tenant_id = alma_tenants.id and m.tipo = 'cumpleanos'
  );

-- ============================================================
-- Turno recordado
-- ============================================================
alter table public.alma_appointments
  add column if not exists recordatorio_at timestamptz;
