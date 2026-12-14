'use client';

import { useActionState, useRef, useState } from 'react';
import { inputCls, labelCls } from '@/components/ui/field';
import type { AjustesState } from '@/lib/ajustes';
import {
  CUERPO_MAX,
  DATOS_EJEMPLO,
  ETIQUETA_TIPO,
  TIPOS_PLANTILLA,
  VARIABLES_POR_TIPO,
  renderPlantilla,
  type Plantilla,
  type TipoPlantilla,
} from '@/lib/plantillas';

type Accion = (prev: AjustesState, formData: FormData) => Promise<AjustesState>;

type Edicion = { tipo: TipoPlantilla; plantilla?: Plantilla; cuerpoInicial: string };

/**
 * Plantillas de mensajes agrupadas por tipo. Un tipo sin plantillas muestra el
 * texto que se usa hoy (el de fábrica), listo para personalizar.
 */
export function PlantillasList({
  plantillas,
  sinPlantilla,
  onGuardar,
  onEliminar,
}: {
  plantillas: Plantilla[];
  /** Texto que rige para cada tipo cuando no hay ninguna plantilla cargada. */
  sinPlantilla: Record<TipoPlantilla, string>;
  onGuardar: Accion;
  onEliminar: Accion;
}) {
  const [edicion, setEdicion] = useState<Edicion | null>(null);

  if (edicion) {
    const delTipo = plantillas.filter((p) => p.tipo === edicion.tipo);
    return (
      <PlantillaForm
        key={edicion.plantilla?.id ?? `nueva-${edicion.tipo}`}
        edicion={edicion}
        esUnica={delTipo.length === 0 || (delTipo.length === 1 && !!edicion.plantilla)}
        onGuardar={onGuardar}
        onEliminar={onEliminar}
        onCerrar={() => setEdicion(null)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {TIPOS_PLANTILLA.map((tipo) => {
        const delTipo = plantillas.filter((p) => p.tipo === tipo);
        return (
          <div key={tipo}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
                {ETIQUETA_TIPO[tipo]}
              </p>
              <button
                type="button"
                onClick={() => setEdicion({ tipo, cuerpoInicial: delTipo.length ? '' : sinPlantilla[tipo] })}
                className="text-xs font-semibold text-[var(--alma-action)] transition-opacity duration-micro ease-alma hover:opacity-80"
              >
                + Nueva
              </button>
            </div>
            {delTipo.length === 0 ? (
              <button
                type="button"
                onClick={() => setEdicion({ tipo, cuerpoInicial: sinPlantilla[tipo] })}
                className="w-full rounded-lg border border-dashed border-[var(--alma-border)] px-3.5 py-3 text-left transition-colors duration-micro ease-alma hover:border-[var(--alma-text-muted)]"
              >
                <p className="text-sm text-[var(--alma-text-muted)]">{sinPlantilla[tipo]}</p>
                <p className="mt-1 text-xs font-semibold text-[var(--alma-action)]">Personalizar</p>
              </button>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {delTipo.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start gap-3 rounded-lg border border-[var(--alma-border)] bg-[var(--alma-surface)] px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {p.nombre}
                        {p.predeterminada && delTipo.length > 1 && (
                          <span className="ml-2 text-xs font-normal text-[var(--alma-text-muted)]">
                            · Predeterminada
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--alma-text-muted)]">{p.cuerpo}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEdicion({ tipo, plantilla: p, cuerpoInicial: p.cuerpo })}
                      className="text-xs font-semibold text-[var(--alma-action)] transition-opacity duration-micro ease-alma hover:opacity-80"
                    >
                      Editar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PlantillaForm({
  edicion,
  esUnica,
  onGuardar,
  onEliminar,
  onCerrar,
}: {
  edicion: Edicion;
  esUnica: boolean;
  onGuardar: Accion;
  onEliminar: Accion;
  onCerrar: () => void;
}) {
  const { tipo, plantilla } = edicion;
  const [state, formAction, pending] = useActionState(async (prev: AjustesState, fd: FormData) => {
    const r = await onGuardar(prev, fd);
    if (!r.error) onCerrar();
    return r;
  }, {});
  const [stateBorrar, borrarAction, borrando] = useActionState(async (prev: AjustesState, fd: FormData) => {
    const r = await onEliminar(prev, fd);
    if (!r.error) onCerrar();
    return r;
  }, {});
  const [cuerpo, setCuerpo] = useState(edicion.cuerpoInicial);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Inserta la variable donde está el cursor.
  function insertar(variable: string) {
    const el = ref.current;
    const token = `{${variable}}`;
    if (!el) return setCuerpo((c) => c + token);
    const ini = el.selectionStart ?? cuerpo.length;
    const fin = el.selectionEnd ?? cuerpo.length;
    const nuevo = (cuerpo.slice(0, ini) + token + cuerpo.slice(fin)).slice(0, CUERPO_MAX);
    setCuerpo(nuevo);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(ini + token.length, ini + token.length);
    });
  }

  return (
    <div className="rounded-lg border border-[var(--alma-border)] bg-[var(--alma-surface)] p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[.08em] text-[var(--alma-text-muted)]">
        {ETIQUETA_TIPO[tipo]}
      </p>
      <form action={formAction} className="flex flex-col gap-4">
        {plantilla && <input type="hidden" name="id" value={plantilla.id} />}
        <input type="hidden" name="tipo" value={tipo} />

        <label className="block">
          <span className={labelCls}>Nombre</span>
          <input
            name="nombre"
            required
            maxLength={60}
            defaultValue={plantilla?.nombre ?? ETIQUETA_TIPO[tipo]}
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className={labelCls}>Mensaje</span>
          <textarea
            ref={ref}
            name="cuerpo"
            required
            rows={4}
            maxLength={CUERPO_MAX}
            value={cuerpo}
            onChange={(e) => setCuerpo(e.target.value)}
            className={inputCls}
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {VARIABLES_POR_TIPO[tipo].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => insertar(v)}
              className="rounded-full border border-[var(--alma-border)] px-2.5 py-0.5 text-xs font-medium text-[var(--alma-text-muted)] transition-colors duration-micro ease-alma hover:border-[var(--alma-text-muted)]"
            >
              {`{${v}}`}
            </button>
          ))}
        </div>

        <div>
          <span className={labelCls}>Así lo va a leer tu paciente</span>
          <p className="rounded-md bg-[var(--alma-bg)] px-3.5 py-3 text-sm">
            {renderPlantilla(cuerpo, DATOS_EJEMPLO) || '…'}
          </p>
        </div>

        {!esUnica && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="predeterminada" defaultChecked={plantilla?.predeterminada ?? false} />
            Usar esta por defecto
          </label>
        )}

        {(state.error || stateBorrar.error) && (
          <p role="alert" className="text-sm text-[var(--error-600)]">
            {state.error ?? stateBorrar.error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-[var(--alma-action)] px-4 py-3 font-semibold text-[var(--alma-on-action)] shadow-brand transition-opacity duration-micro ease-alma disabled:opacity-40"
          >
            {pending ? 'Un momento…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-md border border-[var(--alma-border)] px-4 py-3 font-semibold text-[var(--alma-text-muted)] transition-colors duration-micro ease-alma hover:text-[var(--alma-text)]"
          >
            Volver
          </button>
        </div>
      </form>

      {plantilla && (
        <form action={borrarAction} className="mt-3 border-t border-[var(--alma-border)] pt-3">
          <input type="hidden" name="id" value={plantilla.id} />
          <button
            type="submit"
            disabled={borrando}
            className="text-sm font-semibold text-[var(--error-600)] transition-opacity duration-micro ease-alma disabled:opacity-40"
          >
            {borrando ? 'Un momento…' : 'Borrar plantilla'}
          </button>
        </form>
      )}
    </div>
  );
}
