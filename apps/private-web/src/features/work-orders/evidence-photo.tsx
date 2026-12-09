"use client";
import { LiveRegion } from "@ice24/ui";
import { useEffect, useRef, useState } from "react";
import type { ExecutionEvidence } from "@ice24/contracts";
import { FileUploader } from "../files/uploader";

import { PhotoCapture } from "@ice24/ui";
export function EvidencePhoto({
  code,
  label,
  machineId,
  contextId,
  csrfToken,
  onVerified,
  onPending,
}: {
  code: string;
  label: string;
  machineId: string;
  contextId: string;
  csrfToken: string;
  onVerified: (evidence: ExecutionEvidence) => void;
  onPending: (code: string, pending: boolean) => void;
}) {
  const [original, setOriginal] = useState<File | null>(null);
  const [prepared, setPrepared] = useState<File>();
  const [error, setError] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      onPending(code, false);
    };
  }, [code, onPending]);
  return (
    <section
      aria-label={label}
      onChangeCapture={(event) => {
        if (event.target instanceof HTMLInputElement && event.target.type === "file") {
          const source = event.target.files?.[0];
          if (source) {
            setOriginal(source);
            onPending(code, true);
          }
        }
      }}
    >
      <PhotoCapture
        label={label}
        file={prepared}
        disabled={!!original}
        onError={(message) => {
          if (!active.current) return;
          setError(message);
          if (!prepared) {
            setOriginal(null);
            onPending(code, false);
          }
        }}
        onPrepared={(source, derivative) => {
          if (!active.current) return;
          setOriginal(source);
          setPrepared(derivative);
          setError("");
          onPending(code, true);
        }}
      />{" "}
      <LiveRegion role="alert">{error}</LiveRegion>
      {prepared && original && (
        <FileUploader
          selectedFile={prepared}
          resources={[{ type: "machine", id: machineId, label: "Máquina de la orden" }]}
          fixedPurpose="equipment_evidence"
          contextId={contextId}
          csrfToken={csrfToken}
          onVerified={(file) => {
            if (!active.current) return;
            if (!file.currentVersionId) {
              setError("El archivo todavía no tiene una versión verificable.");
              return;
            }
            onVerified({
              type: "photo",
              requirementCode: code,
              fileId: file.id,
              fileVersionId: file.currentVersionId,
            });
            setOriginal(null);
            setPrepared(undefined);
            onPending(code, false);
          }}
        />
      )}
    </section>
  );
}
