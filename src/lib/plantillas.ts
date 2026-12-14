/**
 * Plantillas de mensajes de WhatsApp (recordatorio, cancelación, cumpleaños).
 * Viven en alma_message_templates: varias por tipo, una predeterminada.
 * Si el profesional no tiene ninguna, se usa el texto de fábrica.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { diasEntre, etiquetaDia } from '@/lib/fecha';

export const TIPOS_PLANTILLA = ['recordatorio', 'cancelacion', 'cumpleanos'] as const;
export type TipoPlantilla = (typeof TIPOS_PLANTILLA)[number];

export const ETIQUETA_TIPO: Record<TipoPlantilla, string> = {
  recordatorio: 'Recordatorio de turno',
  cancelacion: 'Cancelación',
  cumpleanos: 'Cumpleaños',
};

export const CUERPO_MAX = 500;

export type Plantilla = {
  id: string;
  tipo: TipoPlantilla;
  nombre: string;
  cuerpo: string;
  predeterminada: boolean;
};

export const PLANTILLA_RECORDATORIO_DEFAULT =
  'Hola {nombre}! Te recuerdo que tenés turno {cuando} a las {hora}. Si no podés venir, avisame por acá. ¡Nos vemos!';

export const PLANTILLA_CANCELACION_DEFAULT =
  'Hola {nombre}! Te escribo porque tengo que cancelar tu turno del {fecha} a las {hora}. Contestame por acá y lo reprogramamos. ¡Perdón por las molestias!';

export const PLANTILLA_CUMPLEANOS_DEFAULT =
  '¡Feliz cumpleaños, {nombre}! Que tengas un lindo día. ¡Un abrazo!';

export const PLANTILLA_DEFAULT: Record<TipoPlantilla, string> = {
  recordatorio: PLANTILLA_RECORDATORIO_DEFAULT,
  cancelacion: PLANTILLA_CANCELACION_DEFAULT,
  cumpleanos: PLANTILLA_CUMPLEANOS_DEFAULT,
};

export const VARIABLES = [
  'nombre',
  'apellido',
  'cuando',
  'fecha',
  'hora',
  'servicio',
  'profesional',
  'consultorio',
  'link_turno',
] as const;
export type Variable = (typeof VARIABLES)[number];

/** Qué variables tienen sentido en cada tipo (para la ayuda del editor). */
export const VARIABLES_POR_TIPO: Record<TipoPlantilla, readonly Variable[]> = {
  recordatorio: VARIABLES,
  cancelacion: ['nombre', 'apellido', 'fecha', 'hora', 'servicio', 'profesional', 'consultorio'],
  cumpleanos: ['nombre', 'apellido', 'consultorio'],
};

export type DatosPlantilla = Partial<Record<Variable, string>>;

/** Datos de ejemplo para la vista previa del editor. */
export const DATOS_EJEMPLO: Record<Variable, string> = {
  nombre: 'Valentina',
  apellido: 'Ríos',
  cuando: 'mañana',
  fecha: 'jueves 16 de julio',
  hora: '10:00',
  servicio: 'Consulta inicial',
  profesional: 'Laura',
  consultorio: 'Consultorio Laura',
  link_turno: 'https://alma.app/t/laura/turno/…',
};

/**
 * Completa las {variables} de la plantilla. Una variable conocida sin dato
 * queda vacía; una desconocida queda escrita tal cual (así se ve el error de tipeo).
 * Si el cuerpo está vacío, usa el texto de `fallback`.
 */
export function renderPlantilla(cuerpo: string, datos: DatosPlantilla, fallback = ''): string {
  const base = cuerpo.trim() || fallback;
  return base
    .replace(/\{(\w+)\}/g, (match, clave: string) =>
      (VARIABLES as readonly string[]).includes(clave) ? (datos[clave as Variable] ?? '') : match,
    )
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** "hoy", "mañana" o "el jueves 16 de julio", relativo a la fecha de hoy del profesional. */
export function cuandoTexto(fecha: string, hoy: string): string {
  const dias = diasEntre(hoy, fecha);
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'mañana';
  return `el ${etiquetaDia(fecha)}`;
}

/**
 * Cuerpo a usar para un tipo: la predeterminada, o la primera de ese tipo, o el
 * texto viejo guardado en settings (antes de F10), o el de fábrica.
 */
export function cuerpoPara(plantillas: Plantilla[], tipo: TipoPlantilla, legacy?: string | null): string {
  const delTipo = plantillas.filter((p) => p.tipo === tipo);
  const elegida = delTipo.find((p) => p.predeterminada) ?? delTipo[0];
  return elegida?.cuerpo || legacy?.trim() || PLANTILLA_DEFAULT[tipo];
}

/** Plantillas de un tipo con la predeterminada primero; si no hay, la de fábrica. */
export function opcionesPara(
  plantillas: Plantilla[],
  tipo: TipoPlantilla,
): { nombre: string; cuerpo: string }[] {
  const delTipo = plantillas
    .filter((p) => p.tipo === tipo)
    .sort((a, b) => Number(b.predeterminada) - Number(a.predeterminada));
  return delTipo.length
    ? delTipo.map((p) => ({ nombre: p.nombre, cuerpo: p.cuerpo }))
    : [{ nombre: 'Predeterminado', cuerpo: PLANTILLA_DEFAULT[tipo] }];
}

/** Plantillas del tenant (RLS). Si la consulta falla, lista vacía: rige el texto de fábrica. */
export async function cargarPlantillas(supabase: SupabaseClient): Promise<Plantilla[]> {
  const { data, error } = await supabase
    .from('alma_message_templates')
    .select('id, tipo, nombre, cuerpo, predeterminada')
    .order('created_at', { ascending: true });
  if (error) {
    console.error('[plantillas] No se pudieron leer:', error.message, error.code ?? '');
    return [];
  }
  return (data ?? []) as Plantilla[];
}
