import { useLayoutEffect, useRef, useState } from "react";
import { Button, LiveRegion } from "@ice24/ui";

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (event: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function DictationNotice() {
  return (
    <p id="dictation-notice" className="execution-help">
      Al dictar, el navegador puede enviar tu voz a su proveedor para convertirla en texto. ICE24
      sólo guarda el texto.
    </p>
  );
}

const offline = "Sin conexión para dictar. Puedes escribir normalmente.";
const failure =
  "No se pudo dictar. Revisa el permiso del micrófono y la conexión o escribe el texto.";

export function DictationButton({
  label,
  value,
  onChange,
  limit = 8000,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  limit?: number;
}) {
  const active = useRef<Recognition | null>(null);
  const latest = useRef({ value, onChange });
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  useLayoutEffect(() => {
    latest.current = { value, onChange };
  }, [value, onChange]);
  useLayoutEffect(() => {
    function cancel() {
      const session = active.current;
      active.current = null;
      session?.abort();
    }
    function disconnect() {
      if (!active.current) return;
      cancel();
      setListening(false);
      setMessage(offline);
    }
    window.addEventListener("offline", disconnect);
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);

  function toggle() {
    const browser = window as SpeechWindow;
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    try {
      if (active.current) {
        active.current.stop();
        return;
      }
      if (!navigator.onLine) return setMessage(offline);
      if (!Speech)
        return setMessage("Este navegador no admite dictado. Puedes escribir normalmente.");
      const session = new Speech();
      active.current = session;
      session.lang = "es-MX";
      session.interimResults = false;
      session.onresult = (event) => {
        if (active.current !== session) return;
        const words = Array.from(event.results)
          .slice(event.resultIndex)
          .map((item) => item[0]?.transcript.trim())
          .filter(Boolean)
          .join(" ");
        if (!words) return;
        const current = latest.current;
        const combined =
          current.value + (current.value && !/\s$/u.test(current.value) ? " " : "") + words;
        if (current.value.length < limit) {
          current.value = combined.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "");
          current.onChange(current.value);
        }
        setMessage(
          combined.length > limit
            ? "Límite de caracteres alcanzado. Revisa el texto."
            : "Dictado añadido. Revisa el texto.",
        );
      };
      session.onerror = (event) => {
        if (active.current !== session) return;
        active.current = null;
        setListening(false);
        setMessage(
          event.error === "not-allowed" || event.error === "service-not-allowed"
            ? "Sin permiso para usar el micrófono. Puedes escribir normalmente."
            : event.error === "network"
              ? offline
              : failure,
        );
      };
      session.onend = () => {
        if (active.current !== session) return;
        active.current = null;
        setListening(false);
        setMessage((previous) =>
          previous === "Escuchando…" ? "Dictado finalizado. Puedes seguir escribiendo." : previous,
        );
      };
      setListening(true);
      setMessage("Escuchando…");
      session.start();
    } catch {
      const session = active.current;
      active.current = null;
      setListening(false);
      setMessage(failure);
      session?.abort();
    }
  }

  return (
    <div className="execution-dictation">
      <Button
        variant="secondary"
        icon="microphone"
        aria-describedby="dictation-notice"
        onClick={toggle}
      >
        {listening ? "Detener dictado" : `Dictar ${label.toLowerCase()}`}
      </Button>
      <LiveRegion>{message}</LiveRegion>
    </div>
  );
}
