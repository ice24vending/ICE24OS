import { useEffect, useRef, useState } from "react";
import { Button, LiveRegion, PhotoCapture } from "@ice24/ui";
import type { OfflineOrderPackage, ExecutionEvidence } from "@ice24/contracts";
import {
  readProtectedRecord,
  saveOfflineBundle,
  OfflineStorageError,
  type OfflineOwner,
} from "@ice24/offline";
import { offlineDb, localMetadata, jsonBlob } from "./local-orders";
export function LocalPhoto({
  packet,
  code,
  label,
  onVerified,
  onPending,
  evidence = [],
}: {
  evidence?: ExecutionEvidence[];
  packet: OfflineOrderPackage;
  code: string;
  label: string;
  onVerified: (e: ExecutionEvidence) => void;
  onPending: (pending: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [saveFailed, setSaveFailed] = useState(false);
  const unsavedPhoto = useRef<{ original: File; prepared: File } | null>(null);
  const photos = evidence.filter((e) => e.type === "photo" && e.requirementCode === code);
  const minimum =
    packet.order.definition.evidenceRules.requirements?.find((r) => r.code === code)?.minimum ??
    packet.order.definition.evidenceRules.minimumFiles;
  async function persist(original: File, prepared: File) {
    unsavedPhoto.current = { original, prepared };
    onPending(true);
    setBusy(true);
    setSaveFailed(false);
    setMessage("Guardando foto en este dispositivo…");
    try {
      const storage = await navigator.storage.estimate();
      // Reserve both the original and its compressed derivative; IndexedDB still enforces
      // the actual quota atomically if another tab consumes space after this estimate.
      if (
        storage.quota !== undefined &&
        storage.quota - (storage.usage ?? 0) < original.size + prepared.size + 4096
      )
        throw new OfflineStorageError("storage_full");
      const id = crypto.randomUUID();
      const sha256 = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", await prepared.arrayBuffer())),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("");
      await saveOfflineBundle(
        offlineDb,
        [
          { store: "evidence", input: localMetadata(packet, id), payload: prepared },
          { store: "evidence", input: localMetadata(packet, `${id}:original`), payload: original },
          {
            store: "operations",
            input: localMetadata(packet, id),
            payload: jsonBlob({
              localId: id,
              machineId: packet.order.machineId,
              fileName: prepared.name,
              mediaType: prepared.type,
              sha256,
            }),
          },
        ],
        {
          id,
          accountId: packet.accountId,
          userId: packet.userId,
          action: "work-order-photo",
          createdAt: new Date().toISOString(),
          state: "pending",
          href: `/offline-work.html?order=${packet.order.id}`,
        },
      );
      const evidence = {
        type: "photo" as const,
        requirementCode: code,
        fileId: id,
        fileVersionId: id,
      };
      onVerified(evidence);
      unsavedPhoto.current = null;
      setMessage("Foto y original guardados en este dispositivo. Pendiente de subir y verificar.");
    } catch {
      setSaveFailed(true);
      setMessage(
        "No fue posible guardar la foto. Comprueba el espacio disponible e inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
      onPending(!!unsavedPhoto.current);
    }
  }
  return (
    <section
      onChangeCapture={(event) => {
        if (
          event.target instanceof HTMLInputElement &&
          event.target.type === "file" &&
          event.target.files?.length
        )
          onPending(true);
      }}
    >
      <p aria-live="polite">
        {photos.length} de {minimum} fotos
      </p>
      <div className="offline-work__photos">
        {photos.map(
          (e) =>
            e.type === "photo" && (
              <LocalThumbnail key={e.fileId} owner={packet} id={e.fileId} label={label} />
            ),
        )}
      </div>
      <PhotoCapture
        key={photos.map((e) => (e.type === "photo" ? e.fileId : "")).join(":")}
        label={label}
        disabled={busy}
        onError={(error) => {
          setMessage(error);
          onPending(!!unsavedPhoto.current);
        }}
        onPrepared={(original, prepared) => void persist(original, prepared)}
      />
      {saveFailed && (
        <Button
          icon="refresh"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            const photo = unsavedPhoto.current;
            if (photo) void persist(photo.original, photo.prepared);
          }}
        >
          Reintentar guardar foto
        </Button>
      )}
      <LiveRegion>{message}</LiveRegion>
    </section>
  );
}
function LocalThumbnail({ owner, id, label }: { owner: OfflineOwner; id: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    void readProtectedRecord(
      offlineDb,
      "evidence",
      { accountId: owner.accountId, userId: owner.userId },
      id,
    )
      .then(async (blob) => {
        if (!blob || !active) return;
        const bitmap = await createImageBitmap(blob);
        if (active && canvas.current) {
          canvas.current.width = 120;
          canvas.current.height = Math.round((120 * bitmap.height) / bitmap.width);
          canvas.current
            .getContext("2d")
            ?.drawImage(bitmap, 0, 0, canvas.current.width, canvas.current.height);
        }
        bitmap.close();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [owner.accountId, owner.userId, id]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={`Foto guardada: ${label}`}
      style={{ maxWidth: "100%" }}
    />
  );
}
