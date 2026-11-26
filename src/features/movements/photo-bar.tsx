"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, RotateCw, X } from "lucide-react";
import { uuid } from "@/lib/id";
import { PHOTO_MAX_BYTES, PHOTO_TYPES, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";

// Photos attached to a stock document (delivery note, goods, signed slip …): one "แนบเอกสาร"
// button — the phone's own picker offers both the camera and the gallery. Each photo is
// uploaded through tus as soon as it is chosen; the form sends the asset ids when it is saved.

export const MAX_PHOTOS = 10; // the backend takes at most 10 attachments per document

type Photo = { key: string; url: string; progress: number; assetId: string | null; failed: boolean; file: File };

/** `onChange`: a photo was added or removed (the form starts a new request after a failed one) */
export function usePhotos(onChange?: () => void) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const urls = useRef(new Set<string>());

  // free the previews when the form goes away
  useEffect(() => {
    const live = urls.current;
    return () => live.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const patch = (key: string, p: Partial<Photo>) => setPhotos((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const send = (key: string, file: File) =>
    uploadFile(file, { module: "documents", onProgress: (progress) => patch(key, { progress }) })
      .then((assetId) => patch(key, { assetId, progress: 100 }))
      .catch(() => patch(key, { failed: true }));

  function add(files: File[]) {
    setProblem(null);
    if (files.length) onChange?.();
    let room = MAX_PHOTOS - photos.length;
    for (const file of files) {
      if (room <= 0) return setProblem(`แนบรูปได้ไม่เกิน ${MAX_PHOTOS} รูป`);
      if (!PHOTO_TYPES.includes(file.type)) {
        setProblem("รองรับเฉพาะรูป JPG, PNG หรือ WebP");
        continue;
      }
      if (file.size > PHOTO_MAX_BYTES) {
        setProblem("รูปใหญ่เกิน 20 MB");
        continue;
      }
      room--;
      const key = uuid();
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      setPhotos((list) => [...list, { key, url, progress: 0, assetId: null, failed: false, file }]);
      void send(key, file);
    }
  }

  return {
    photos,
    problem,
    add,
    retry: (key: string) => {
      const p = photos.find((x) => x.key === key);
      if (!p) return;
      patch(key, { failed: false, progress: 0 });
      void send(key, p.file);
    },
    remove: (key: string) => {
      onChange?.();
      setPhotos((list) => {
        const gone = list.find((x) => x.key === key);
        if (gone) {
          URL.revokeObjectURL(gone.url);
          urls.current.delete(gone.url);
        }
        return list.filter((x) => x.key !== key);
      });
    },
    clear: () => {
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      urls.current.clear();
      setPhotos([]);
      setProblem(null);
    },
    uploading: photos.some((p) => !p.assetId && !p.failed),
    failed: photos.some((p) => p.failed),
    assetIds: photos.flatMap((p) => (p.assetId ? [p.assetId] : [])),
  };
}
export type Photos = ReturnType<typeof usePhotos>;

function BarButton({ icon: Icon, label, onClick, disabled }: { icon: typeof ImagePlus; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-1 flex-col items-center gap-1 rounded-md py-2 text-xs text-muted-foreground active:bg-muted disabled:opacity-40"
    >
      <Icon className="size-6 text-foreground" />
      {label}
    </button>
  );
}

export function PhotoBar({ photos }: { photos: Photos }) {
  const gallery = useRef<HTMLInputElement>(null);
  const full = photos.photos.length >= MAX_PHOTOS;

  const onFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    photos.add(Array.from(e.target.files ?? []));
    e.target.value = ""; // the same photo can be chosen again
  };

  return (
    <div className="space-y-2 rounded-(--panel-radius) bg-card p-2 ring-1 ring-foreground/10">
      {photos.photos.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {photos.photos.map((p) => (
            <li key={p.key} className="relative size-20 shrink-0 overflow-hidden rounded-md bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className={cn("size-full object-cover", !p.assetId && "opacity-60")} />
              {!p.assetId && !p.failed && (
                <span className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
                  <span className="block h-full bg-primary transition-[width]" style={{ width: `${p.progress}%` }} />
                </span>
              )}
              {p.failed && (
                <button
                  type="button"
                  aria-label="ส่งรูปนี้ใหม่"
                  onClick={() => photos.retry(p.key)}
                  className="absolute inset-0 grid place-items-center bg-red-600/60 text-white"
                >
                  <RotateCw className="size-6" />
                </button>
              )}
              <button
                type="button"
                aria-label="ลบรูป"
                onClick={() => photos.remove(p.key)}
                className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {photos.problem && <p className="px-1 text-xs text-destructive">{photos.problem}</p>}
      {photos.failed && <p className="px-1 text-xs text-destructive">ส่งรูปไม่สำเร็จ แตะที่รูปเพื่อลองใหม่ หรือลบออก</p>}

      <div className="flex items-center border-t pt-1">
        <BarButton icon={ImagePlus} label="แนบเอกสาร" onClick={() => gallery.current?.click()} disabled={full} />
        <span className="flex-1 text-center text-xs text-muted-foreground">
          แนบรูป {photos.photos.length}/{MAX_PHOTOS}
        </span>
      </div>

      {/* no `capture`: the system picker offers "take photo" and the gallery; accept lists JPEG so iOS converts HEIC */}
      <input ref={gallery} type="file" accept={PHOTO_TYPES.join(",")} multiple hidden onChange={onFiles} />
    </div>
  );
}
