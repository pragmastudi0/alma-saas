import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionContext } from '@/lib/tenant';
import { createServerSupabase } from '@/lib/supabase/server';
import { TurnoCard, type TurnoCardData } from '@/components/turno-card';
import { EstadoBadge } from '@/components/estado-badge';
import { EmptyState } from '@/components/empty-state';
import { Fab, AccionNueva } from '@/components/fab';
import { nombrePaciente } from '@/lib/caja';
import { addDias, etiquetaDia, hoyISO } from '@/lib/fecha';
import { siteUrl } from '@/lib/mp';
import { cargarPlantillas, cuandoTexto, cuerpoPara, opcionesPara, renderPlantilla } from '@/lib/plantillas';
import { RecordarWhatsApp } from '@/components/recordar-whatsapp';
import { normalizarTelAR } from '@/lib/whatsapp';
import { horaCorta, pesos } from '@/lib/format';
import { senaModoDe } from '@/lib/sena';
import { cargarCumpleanos, type Cumpleanos } from '@/lib/cumpleanos';
import { CumpleanosCard } from '@/components/cumpleanos-card';

export default async function HoyPage() {
  const ctx = await getSessionContext();
  if (!ctx) redirect('/login');

  const supabase = await createServerSupabase();
  const { data: tenantFecha, error: tenantFechaError } = await supabase
    .from('alma_tenants').select('nombre, timezone, slug, settings').eq('id', ctx.tenantId).single();
  if (tenantFechaError || !tenantFecha) throw new Error('No pudimos cargar Hoy.');
  const dia = hoyISO(tenantFecha.timezone);
  let cumpleanosHoy: Cumpleanos[] = [];
  let cumpleanosError = false;
  try {
    cumpleanosHoy = await cargarCumpleanos(supabase, ctx.tenantId, tenantFecha.timezone, 0);
  } catch {
    cumpleanosError = true;
  }
  const manana = addDias(dia, 1);
  const [{ data }, { data: caja }, { data: futuros }, { data: aRecordar }, plantillas] = await Promise.all([
    supabase
      .from('alma_appointments')
      .select('id, hora, duracion_min, precio, estado, alma_patients(nombre, apellido), alma_employees(nombre)')
      .eq('fecha', dia)
      .order('hora', { ascending: true }),
    supabase.from('alma_cash_entries').select('tipo, monto').eq('fecha', dia),
    supabase
      .from('alma_appointments')
      .select('id, fecha, hora, estado, alma_patients(nombre, apellido), alma_employees(nombre)')
      .gt('fecha', dia)
      .not('estado', 'in', '("cancelado","ausente")')
      .order('fecha', { ascending: true })
      .order('hora', { ascending: true })
      .limit(6),
    // Para recordar: confirmados de hoy y mañana, con lo que pide la plantilla.
    supabase
      .from('alma_appointments')
      .select(
        'id, fecha, hora, recordatorio_at, patient_id, alma_patients(nombre, apellido, telefono), alma_services(nombre), alma_employees(nombre)',
      )
      .in('fecha', [dia, manana])
      .eq('estado', 'confirmado')
      .order('fecha', { ascending: true })
      .order('hora', { ascending: true }),
    cargarPlantillas(supabase),
  ]);

  const plantillaCumpleanos = cuerpoPara(
    plantillas,
    'cumpleanos',
    (tenantFecha.settings as { plantilla_cumpleanos?: string | null }).plantilla_cumpleanos,
  );

  // Cada turno a recordar con su mensaje ya armado (una opción por plantilla).
  const opcionesRec = opcionesPara(plantillas, 'recordatorio');
  const recordar = (aRecordar ?? []).map((r) => {
    const pac = (Array.isArray(r.alma_patients) ? r.alma_patients[0] : r.alma_patients) as
      | { nombre?: string; apellido?: string; telefono?: string }
      | null;
    const servicio = (r.alma_services as { nombre?: string } | null)?.nombre ?? '';
    const empleado = (r.alma_employees as { nombre?: string } | null)?.nombre ?? '';
    const datos = {
      nombre: pac?.nombre ?? 'Paciente',
      apellido: pac?.apellido ?? '',
      cuando: cuandoTexto(r.fecha, dia),
      fecha: etiquetaDia(r.fecha),
      hora: horaCorta(String(r.hora)),
      servicio,
      profesional: empleado || tenantFecha.nombre || '',
      consultorio: tenantFecha.nombre ?? '',
      link_turno: tenantFecha.slug ? `${siteUrl()}/t/${tenantFecha.slug}/turno/${r.id}` : '',
    };
    return {
      id: r.id,
      fecha: r.fecha,
      hora: datos.hora,
      patientId: r.patient_id as string,
      paciente: nombrePaciente(pac) || 'Paciente',
      telefono: pac?.telefono ?? '',
      recordado: Boolean(r.recordatorio_at),
      opciones: opcionesRec.map((o) => ({ nombre: o.nombre, mensaje: renderPlantilla(o.cuerpo, datos) })),
    };
  });
  const pendientesRecordar = recordar.filter((r) => !r.recordado).length;

  const senaModo = senaModoDe(tenantFecha.settings);

  const ingresosHoy = (caja ?? [])
    .filter((c) => c.tipo === 'ingreso')
    .reduce((s, c) => s + Number(c.monto), 0);
  const gastosHoy = (caja ?? [])
    .filter((c) => c.tipo === 'gasto')
    .reduce((s, c) => s + Number(c.monto), 0);
  const hayCaja = (caja ?? []).length > 0;

  const turnos: TurnoCardData[] = (data ?? []).map((r) => ({
    id: r.id,
    hora: r.hora,
    duracion_min: r.duracion_min,
    precio: Number(r.precio),
    estado: r.estado,
    paciente: nombrePaciente(r.alma_patients) || 'Paciente',
    empleado: (r.alma_employees as { nombre?: string } | null)?.nombre ?? undefined,
  }));

  const proximos = (futuros ?? []).map((r) => ({
    id: r.id,
    fecha: r.fecha,
    hora: String(r.hora).slice(0, 5),
    estado: r.estado as TurnoCardData['estado'],
    paciente: nombrePaciente(r.alma_patients) || 'Paciente',
    empleado: (r.alma_employees as { nombre?: string } | null)?.nombre ?? undefined,
  }));

  // Para la cifra del hero contamos los que siguen en pie.
  const enPie = turnos.filter((t) => t.estado !== 'cancelado' && t.estado !== 'ausente');
  const n = enPie.length;

  return (
    <main className="pb-24 md:pb-8">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="voice text-[32px] leading-[1.12]">
            {ctx.nombre ? (
              <>
                Hola, <em className="text-[var(--alma-voice)]">{ctx.nombre}</em>
              </>
            ) : (
              'Hola'
            )}
          </h1>
          <p className="mt-1.5 text-xs font-medium uppercase capitalize tracking-[.08em] text-[var(--alma-text-muted)]">
            {etiquetaDia(dia)}
          </p>
        </div>
        <AccionNueva href={`/agenda/nuevo?d=${dia}`} label="Nuevo turno" />
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl bg-gradient-to-br from-verde-600 to-verde-700 p-6 text-white shadow-brand">
        <p className="text-xs font-semibold uppercase tracking-[.1em] opacity-75">Hoy tenés</p>
        <p className="voice mt-1 text-[52px] leading-[1.05] tnum">
          {n} <span className="text-[21px] opacity-85">{n === 1 ? 'turno' : 'turnos'}</span>
        </p>
        <div className="mt-3 border-t border-white/20 pt-3">
          <Link
            href="/agenda"
            className="text-[13.5px] font-semibold opacity-90 transition-opacity duration-micro ease-alma hover:opacity-100"
          >
            Ver la agenda completa
          </Link>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--alma-border)] bg-[var(--alma-surface)] p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
            Caja de hoy
          </p>
          <Link
            href="/caja"
            className="text-xs font-semibold text-[var(--alma-action)] transition-opacity duration-micro ease-alma hover:opacity-80"
          >
            Ver caja
          </Link>
        </div>
        {hayCaja ? (
          <>
            <p className="tnum mt-1 text-[26px] font-semibold">{pesos(ingresosHoy - gastosHoy)}</p>
            <p className="mt-0.5 text-xs text-[var(--alma-text-muted)]">
              <span className="tnum">{pesos(ingresosHoy)}</span> ingresos ·{' '}
              <span className="tnum">{pesos(gastosHoy)}</span> gastos
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-[var(--alma-text-muted)]">Todavía no registraste nada hoy.</p>
        )}
      </section>
      </div>

      {recordar.length > 0 && (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
              Para recordar
            </h2>
            <p className="tnum text-xs text-[var(--alma-text-muted)]">
              {pendientesRecordar === 0
                ? 'Ya recordaste a todos'
                : `${pendientesRecordar} sin recordar`}
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recordar.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 rounded-lg border border-[var(--alma-border)] bg-[var(--alma-surface)] px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.paciente}</p>
                  <p className="mt-0.5 truncate text-xs text-[var(--alma-text-muted)]">
                    {r.fecha === dia ? 'Hoy' : 'Mañana'} · <span className="tnum">{r.hora}</span>
                    {r.recordado && <span> · Recordado</span>}
                  </p>
                </div>
                {normalizarTelAR(r.telefono) ? (
                  <RecordarWhatsApp
                    id={r.id}
                    telefono={r.telefono}
                    opciones={r.opciones}
                    recordado={r.recordado}
                    compacto
                  />
                ) : (
                  <Link
                    href={`/pacientes/${r.patientId}/editar`}
                    className="text-xs font-semibold text-[var(--alma-action)] transition-opacity duration-micro ease-alma hover:opacity-80"
                  >
                    Sin teléfono
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">Cumpleaños</h2>
          <Link href="/cumpleanos" className="text-xs font-semibold text-[var(--alma-action)]">Ver cumpleaños</Link>
        </div>
        {cumpleanosHoy.length > 0 && (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {cumpleanosHoy.map((c) => <CumpleanosCard key={c.id} cumple={c} plantilla={plantillaCumpleanos} />)}
          </ul>
        )}
        {cumpleanosError ? <p role="alert" className="text-sm text-[var(--error-600)]">No pudimos cargar los cumpleaños.</p> :
          cumpleanosHoy.length === 0 && <p className="text-sm text-[var(--alma-text-muted)]">Hoy no hay cumpleaños.</p>}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
          Turnos de hoy
        </h2>
        {turnos.length === 0 ? (
          <EmptyState
            mensaje="Hoy no tenés turnos. Disfrutá el día."
            ctaHref={`/agenda/nuevo?d=${dia}`}
            ctaLabel="Agendar un turno"
          />
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {turnos.map((t) => (
              <li key={t.id}>
                <TurnoCard t={t} senaModo={senaModo} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {proximos.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
              Próximos turnos
            </h2>
            <Link
              href="/agenda"
              className="text-xs font-semibold text-[var(--alma-action)] transition-opacity duration-micro ease-alma hover:opacity-80"
            >
              Ver agenda
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {proximos.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/agenda/${t.id}`}
                  className="flex items-center gap-3 rounded-lg border border-[var(--alma-border)] bg-[var(--alma-surface)] px-3.5 py-3 transition-colors duration-micro ease-alma hover:border-[var(--alma-text-muted)]"
                >
                  {/* El nombre se lleva la línea entera: el día y la hora van
                      abajo, si no en pantallas angostas quedaba recortado. */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.paciente}</p>
                    <p className="mt-0.5 truncate text-xs text-[var(--alma-text-muted)]">
                      <span className="capitalize">{etiquetaDia(t.fecha)}</span> ·{' '}
                      <span className="tnum">{t.hora}</span>
                      {t.empleado && <span> · {t.empleado}</span>}
                    </p>
                  </div>
                  <EstadoBadge estado={t.estado} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Fab href={`/agenda/nuevo?d=${dia}`} label="Nuevo turno" />
    </main>
  );
}
