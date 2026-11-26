"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import type { BarcodeFormat } from "barcode-detector/ponyfill";

// Camera barcode / QR scanning on every phone:
//  - the browser's own BarcodeDetector where there is one (Chrome / Edge on Android)
//  - else the `barcode-detector` ponyfill (ZXing-C++ in WebAssembly): iOS Safari, Firefox …
//    loaded only when the camera opens; its .wasm is served from /zxing_reader.wasm (copied from
//    node_modules by the predev / prebuild scripts) — no CDN
// The camera needs a secure context (https or localhost). Hardware scanners work everywhere:
// they type into the search box and press Enter.
type Detected = { rawValue: string };
type Detector = { detect: (source: CanvasImageSource) => Promise<Detected[]> };
type DetectorCtor = {
  new (opts?: { formats?: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

const FORMATS: BarcodeFormat[] = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];

const supported = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
const noop = () => () => {};

/** false on the server and where the camera cannot be used (no https, no camera API) */
export const useCanScan = () => useSyncExternalStore(noop, supported, () => false);

async function createDetector(): Promise<Detector> {
  const native = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (native) {
    const formats = (await native.getSupportedFormats?.().catch(() => [])) ?? [];
    const usable = FORMATS.filter((f) => formats.includes(f));
    if (usable.length) return new native({ formats: usable });
  }
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/${path}` : prefix + path) },
  });
  return new BarcodeDetector({ formats: FORMATS });
}

let detectorPromise: Promise<Detector> | null = null;

/** one detector per page load (the WebAssembly module is loaded once) */
function getDetector(): Promise<Detector> {
  detectorPromise ??= createDetector().catch((err) => {
    detectorPromise = null; // try again next time (e.g. offline the first time)
    throw err;
  });
  return detectorPromise;
}

export function Scanner({ onResult, onClose }: { onResult: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch {
        setError("เปิดกล้องไม่ได้ กรุณาอนุญาตการใช้กล้อง");
        return;
      }
      if (stopped || !video.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);

      let detector: Detector;
      try {
        detector = await getDetector();
      } catch {
        setError("โหลดตัวอ่านบาร์โค้ดไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
        return;
      }
      if (stopped) return;
      setReady(true);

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
        {!ready && !error && <p className="absolute inset-x-4 bottom-10 text-center text-sm text-white/80">กำลังเปิดกล้อง…</p>}
        {error && <p className="absolute inset-x-4 bottom-10 rounded-md bg-red-600 p-3 text-center text-white">{error}</p>}
      </div>
    </div>
  );
}
