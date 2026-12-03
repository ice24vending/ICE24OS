/**
 * B: the «Lista» view reflows to cards when its container is narrow (also at browser zoom). The
 * selector keeps saying «Lista», so the change of representation is stated in visible text.
 */
export function CompactListNote({ items }: { items: string }) {
  return (
    <p className="compact-list-note">
      Lista en formato compacto: con este ancho, {items} se muestran como tarjetas con los mismos
      datos, orden y enlaces.
    </p>
  );
}
