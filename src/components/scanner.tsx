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

export function Scanner({ onResult, onClose, onManualEntry }: {
  onResult: (code: string) => void;
  onClose: () => void;
  onManualEntry?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    (async () => {
      setError(null);
      setReady(false);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch (err) {
        if (stopped) return;
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError("ไม่ได้รับอนุญาตใช้กล้อง กรุณาเปิดสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์ หรือพิมพ์รหัสแทน");
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "NotReadableError") {
          setError("ไม่พบกล้องที่ใช้งานได้ กรุณาพิมพ์รหัสสินค้าหรือใช้เครื่องสแกนบาร์โค้ดแทน");
        } else {
          setError("เปิดกล้องไม่ได้ กรุณาลองใหม่หรือพิมพ์รหัสสินค้าแทน");
        }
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
        if (stopped) return;
        stream.getTracks().forEach((track) => track.stop());
        setError("โหลดตัวอ่านบาร์โค้ดไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
        return;
      }
      if (stopped) return;
      setReady(true);

      const tick = async () => {
        if (stopped || !video.current) return;
        try {
          const code = (await detector.detect(video.current))[0]?.rawValue?.trim();
          if (stopped) return;
          if (code) {
            navigator.vibrate?.(60);
            onResult(code);
            return;
          }
        } catch {
          /* frame not ready */
        }
        if (!stopped) timer = window.setTimeout(tick, 200);
      };
      void tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult, attempt]);

  return (
    <div role="dialog" aria-modal="true" aria-label="สแกนบาร์โค้ดหรือ QR" className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="safe-top flex items-center justify-between px-3 py-2 text-white">
        <span className="font-medium">สแกนบาร์โค้ด / QR</span>
        <button type="button" aria-label="ปิด" onClick={onClose} className="grid size-11 place-items-center rounded-md hover:bg-white/10 active:bg-white/15">
          <X className="size-6" />
        </button>
      </div>
      <div className="relative flex-1">
        <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" />
        <div className="pointer-events-none absolute inset-x-10 top-1/2 h-40 -translate-y-1/2 rounded-lg border-2 border-white/80" />
        {!ready && !error && <p className="absolute inset-x-4 bottom-10 text-center text-sm text-white/80">กำลังเปิดกล้อง…</p>}
        {error && (
          <div className="safe-bottom absolute inset-x-4 bottom-6 space-y-3 rounded-xl bg-background/95 p-4 text-foreground shadow-lg">
            <p role="alert" className="text-sm font-medium text-destructive">{error}</p>
            <div className="flex flex-col gap-2 min-[360px]:flex-row">
              <button
                type="button"
                onClick={() => setAttempt((a) => a + 1)}
                className="h-11 flex-1 rounded-(--control-radius) border border-border bg-card px-3 text-sm font-medium hover:bg-muted"
              >
                ลองเปิดกล้องอีกครั้ง
              </button>
              <button
                type="button"
                onClick={onManualEntry ?? onClose}
                className="brand-action h-11 flex-1 rounded-(--control-radius) px-3 text-sm font-medium"
              >
                พิมพ์รหัสแทน
              </button>
            </div>
          </div>
        )}
      </div>
      {!error && onManualEntry && (
        <div className="safe-bottom flex justify-center px-4 pt-3">
          <button
            type="button"
            onClick={onManualEntry}
            className="min-h-11 rounded-(--control-radius) bg-card px-4 text-sm font-medium text-foreground"
          >
            พิมพ์รหัสสินค้า
          </button>
        </div>
      )}
    </div>
  );
}
