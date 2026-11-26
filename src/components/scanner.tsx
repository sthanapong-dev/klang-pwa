"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";

// BarcodeDetector: Chrome / Edge on Android (and desktop); not in iOS Safari or Firefox.
// Hardware scanners work everywhere: they type into the search box and press Enter.
type Detected = { rawValue: string };
type Detector = { detect: (source: CanvasImageSource) => Promise<Detected[]> };
type DetectorCtor = new (opts?: { formats?: string[] }) => Detector;

const ctor = () => (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
const supported = () => !!ctor() && !!navigator.mediaDevices?.getUserMedia;
const noop = () => () => {};

/** false on the server and in browsers without BarcodeDetector */
export const useCanScan = () => useSyncExternalStore(noop, supported, () => false);

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];

export function Scanner({ onResult, onClose }: { onResult: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const Ctor = ctor();
    if (!Ctor) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    const detector = new Ctor({ formats: FORMATS });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const code = (await detector.detect(video.current))[0]?.rawValue?.trim();
            if (code) {
              navigator.vibrate?.(60);
              onResult(code);
              return;
            }
          } catch {
            /* frame not ready */
          }
          timer = window.setTimeout(tick, 200);
        };
        void tick();
      } catch {
        setError("เปิดกล้องไม่ได้ กรุณาอนุญาตการใช้กล้อง");
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="safe-top flex items-center justify-between px-3 py-2 text-white">
        <span className="font-medium">สแกนบาร์โค้ด / QR</span>
        <button aria-label="ปิด" onClick={onClose} className="grid size-10 place-items-center rounded-md active:bg-white/15">
          <X className="size-6" />
        </button>
      </div>
      <div className="relative flex-1">
        <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
        <div className="pointer-events-none absolute inset-x-10 top-1/2 h-40 -translate-y-1/2 rounded-lg border-2 border-white/80" />
        {error && <p className="absolute inset-x-4 bottom-10 rounded-md bg-red-600 p-3 text-center text-white">{error}</p>}
      </div>
    </div>
  );
}
