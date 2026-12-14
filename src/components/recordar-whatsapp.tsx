'use client';

import { useActionState, useRef, useState } from 'react';
import { marcarRecordado } from '@/app/(app)/agenda/actions';
import { waLink } from '@/lib/whatsapp';

export type OpcionRecordatorio = { nombre: string; mensaje: string };

/**
 * Abre WhatsApp con el recordatorio ya escrito y, en el mismo toque, marca el
 * turno como recordado (mismo patrón que "Cancelar y avisar"). Si hay varias
 * plantillas, deja elegir cuál usar; la primera es la predeterminada.
 */
export function RecordarWhatsApp({
  id,
  telefono,
  opciones,
  recordado,
  compacto = false,
}: {
  id: string;
  telefono: string;
  opciones: OpcionRecordatorio[];
  recordado: boolean;
  compacto?: boolean;
}) {
  const [state, formAction, pending] = useActionState(marcarRecordado, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [elegida, setElegida] = useState(0);

  const href = waLink(telefono, opciones[elegida]?.mensaje ?? '');
  if (!href) return null;

  const texto = pending
    ? 'Un momento…'
    : recordado
      ? compacto
        ? 'Recordar otra vez'
        : 'Recordar otra vez por WhatsApp'
      : compacto
        ? 'Recordar'
        : 'Recordar por WhatsApp';

  const cls = compacto
    ? `min-h-[44px] rounded-md px-3.5 text-sm font-semibold transition-opacity duration-micro ease-alma inline-flex items-center ${
        recordado
          ? 'border border-[var(--alma-border)] text-[var(--alma-text-muted)] hover:text-[var(--alma-text)]'
          : 'bg-[var(--alma-action)] text-[var(--alma-on-action)] shadow-brand'
      }`
    : 'flex w-full items-center justify-center rounded-md border border-[var(--alma-border)] px-4 py-3 font-semibold text-[var(--alma-text-muted)] transition-colors duration-micro ease-alma hover:text-[var(--alma-text)]';

  return (
    <div className={compacto ? 'flex flex-col items-end gap-1' : 'flex flex-col gap-1.5'}>
      {opciones.length > 1 && (
        <select
          aria-label="Plantilla del recordatorio"
          value={elegida}
          onChange={(e) => setElegida(Number(e.target.value))}
          className="rounded-md border border-[var(--alma-border)] bg-[var(--alma-bg)] px-3 py-2 text-sm"
        >
          {opciones.map((o, i) => (
            <option key={i} value={i}>
              {o.nombre}
            </option>
          ))}
        </select>
      )}
      <form ref={formRef} action={formAction}>
        <input type="hidden" name="id" value={id} />
      </form>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={pending}
        onClick={() => formRef.current?.requestSubmit()}
        className={cls}
      >
        {texto}
      </a>
      {state.error && (
        <p role="alert" className="text-sm text-[var(--error-600)]">
          {state.error}
        </p>
      )}
    </div>
  );
}
