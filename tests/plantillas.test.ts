/** Plantillas de mensajes: variables, {cuando} relativo y elección de la plantilla. Funciones puras. */
import { describe, expect, it } from 'vitest';
import {
  PLANTILLA_CANCELACION_DEFAULT,
  PLANTILLA_RECORDATORIO_DEFAULT,
  cuandoTexto,
  cuerpoPara,
  opcionesPara,
  renderPlantilla,
  type Plantilla,
} from '../src/lib/plantillas';

const DATOS = {
  nombre: 'Valentina',
  apellido: 'Ríos',
  cuando: 'mañana',
  fecha: 'jueves 16 de julio',
  hora: '10:00',
  servicio: 'Consulta inicial',
  profesional: 'Laura',
};

describe('renderPlantilla', () => {
  it('completa todas las variables conocidas, todas las veces que aparecen', () => {
    expect(renderPlantilla('{nombre} {nombre}, {cuando} a las {hora} con {profesional}', DATOS)).toBe(
      'Valentina Valentina, mañana a las 10:00 con Laura',
    );
  });

  it('una variable conocida sin dato queda vacía y no deja espacios dobles', () => {
    expect(renderPlantilla('Hola {nombre} {apellido} hoy', { nombre: 'Ana' })).toBe('Hola Ana hoy');
  });

  it('una variable desconocida queda escrita tal cual', () => {
    expect(renderPlantilla('Hola {nombr}!', DATOS)).toBe('Hola {nombr}!');
  });

  it('con cuerpo vacío usa el fallback', () => {
    const msg = renderPlantilla('   ', DATOS, PLANTILLA_RECORDATORIO_DEFAULT);
    expect(msg).toBe(
      'Hola Valentina! Te recuerdo que tenés turno mañana a las 10:00. Si no podés venir, avisame por acá. ¡Nos vemos!',
    );
    expect(msg).not.toContain('{');
  });
});

describe('cuandoTexto', () => {
  it('dice hoy, mañana o la fecha con artículo', () => {
    expect(cuandoTexto('2026-07-16', '2026-07-16')).toBe('hoy');
    expect(cuandoTexto('2026-07-17', '2026-07-16')).toBe('mañana');
    expect(cuandoTexto('2026-07-23', '2026-07-16')).toBe('el jueves 23 de julio');
  });

  it('cruza fin de mes y de año', () => {
    expect(cuandoTexto('2027-01-01', '2026-12-31')).toBe('mañana');
  });
});

const P = (p: Partial<Plantilla> & Pick<Plantilla, 'tipo' | 'cuerpo'>): Plantilla => ({
  id: crypto.randomUUID(),
  nombre: p.nombre ?? 'x',
  predeterminada: false,
  ...p,
});

describe('cuerpoPara', () => {
  it('prefiere la predeterminada del tipo', () => {
    const lista = [
      P({ tipo: 'recordatorio', cuerpo: 'primera' }),
      P({ tipo: 'recordatorio', cuerpo: 'la buena', predeterminada: true }),
      P({ tipo: 'cancelacion', cuerpo: 'otra', predeterminada: true }),
    ];
    expect(cuerpoPara(lista, 'recordatorio')).toBe('la buena');
  });

  it('sin predeterminada usa la primera del tipo', () => {
    expect(cuerpoPara([P({ tipo: 'recordatorio', cuerpo: 'primera' })], 'recordatorio')).toBe('primera');
  });

  it('sin plantillas del tipo usa la de settings y si no, la de fábrica', () => {
    expect(cuerpoPara([], 'cancelacion', 'vieja de settings')).toBe('vieja de settings');
    expect(cuerpoPara([], 'cancelacion', '  ')).toBe(PLANTILLA_CANCELACION_DEFAULT);
    expect(cuerpoPara([], 'cancelacion', null)).toBe(PLANTILLA_CANCELACION_DEFAULT);
  });
});

describe('opcionesPara', () => {
  it('pone la predeterminada primero', () => {
    const lista = [
      P({ tipo: 'recordatorio', nombre: 'A', cuerpo: 'a' }),
      P({ tipo: 'recordatorio', nombre: 'B', cuerpo: 'b', predeterminada: true }),
    ];
    expect(opcionesPara(lista, 'recordatorio').map((o) => o.nombre)).toEqual(['B', 'A']);
  });

  it('sin plantillas ofrece la de fábrica', () => {
    expect(opcionesPara([], 'recordatorio')).toEqual([
      { nombre: 'Predeterminado', cuerpo: PLANTILLA_RECORDATORIO_DEFAULT },
    ]);
  });
});
