// FileUploader also runs in the offline shell. Keep this DOM helper independent of next/link.
/** A side panel may temporarily replace a table with cards. Resolve the opener after layout. */
export function focusPanelRow(id: string, fallback: string) {
  (document.getElementById(id) ?? document.getElementById(fallback))?.focus();
}
