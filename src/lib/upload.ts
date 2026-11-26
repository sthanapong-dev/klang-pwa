import { Upload } from "tus-js-client";
import { refreshSession } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth";

// Files go through tus (/api/upload → backend → tus service), the same way as klang-client
// (src/lib/upload.ts there). The last response carries X-Asset-Id: the assets_temp row the save
// request names (e.g. stock movements: attachment_asset_ids, tus `module: documents`, 20 MB).

/** photos only here (the tus `documents` module also takes PDF / Office — klang-client) */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;

export async function uploadFile(file: File, opts: { module: "images" | "documents"; onProgress?: (percent: number) => void }): Promise<string> {
  let token = useAuthStore.getState().accessToken;
  if (!token) token = (await refreshSession())?.access_token ?? null;
  if (!token) throw new Error("ยังไม่ได้เข้าสู่ระบบ");
  const organizationRef = useAuthStore.getState().organization?.ref;

  return new Promise((resolve, reject) => {
    let assetId: string | null = null;
    const upload = new Upload(file, {
      // no trailing slash: Next.js answers "/api/upload/" with a 308 redirect
      endpoint: "/api/upload",
      chunkSize: 5 * 1024 * 1024,
      retryDelays: [0, 1000, 3000],
      headers: { Authorization: `Bearer ${token}`, ...(organizationRef && { "X-Organization-Id": organizationRef }) },
      metadata: { filename: file.name, name: file.name, filetype: file.type, module: opts.module },
      onProgress: (sent, total) => opts.onProgress?.(total ? Math.round((sent / total) * 100) : 0),
      onAfterResponse: (_req, res) => {
        const id = res.getHeader("X-Asset-Id");
        if (id) assetId = id;
      },
      onError: (err) => reject(err),
      onSuccess: () => (assetId ? resolve(assetId) : reject(new Error("อัปโหลดแล้วแต่ไม่ได้รหัสไฟล์"))),
    });
    upload.start();
  });
}
