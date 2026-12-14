/**
 * B: the «Tabla» view reflows to cards when its container is narrow (also at browser zoom). The
 * selector keeps saying «Tabla», so the change of representation is stated in visible text.
 */
export function CompactListNote() {
  return <p className="compact-list-note">Por el ancho, se muestran como tarjetas.</p>;
}
