// Shared, framework-free upload rules. Keep in sync with frontend/lib/chat.upload.ts.
export const MAX_CHAT_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

export type CloudinaryResourceType = "image" | "video" | "raw";

export interface ChatFileRule {
  resourceType: CloudinaryResourceType;
  mimes: string[];
  /** Magic-byte check on the first bytes of the file. */
  magic: (b: Buffer) => boolean;
}

const startsWith = (b: Buffer, sig: number[], at = 0) =>
  b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v);

const isOle = (b: Buffer) =>
  startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const isZip = (b: Buffer) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]);
const isFtyp = (b: Buffer) => startsWith(b, [0x66, 0x74, 0x79, 0x70], 4);

export const CHAT_FILE_RULES: Record<string, ChatFileRule> = {
  png: {
    resourceType: "image",
    mimes: ["image/png"],
    magic: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
  },
  jpg: {
    resourceType: "image",
    mimes: ["image/jpeg"],
    magic: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  },
  jpeg: {
    resourceType: "image",
    mimes: ["image/jpeg"],
    magic: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  },
  webp: {
    resourceType: "image",
    mimes: ["image/webp"],
    magic: (b) =>
      startsWith(b, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
  },
  mp4: { resourceType: "video", mimes: ["video/mp4"], magic: isFtyp },
  mov: { resourceType: "video", mimes: ["video/quicktime"], magic: isFtyp },
  webm: {
    resourceType: "video",
    mimes: ["video/webm"],
    magic: (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]),
  },
  pdf: {
    resourceType: "raw",
    mimes: ["application/pdf"],
    magic: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]),
  },
  doc: { resourceType: "raw", mimes: ["application/msword"], magic: isOle },
  xls: {
    resourceType: "raw",
    mimes: ["application/vnd.ms-excel"],
    magic: isOle,
  },
  docx: {
    resourceType: "raw",
    mimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    magic: isZip,
  },
  xlsx: {
    resourceType: "raw",
    mimes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    magic: isZip,
  },
  zip: {
    resourceType: "raw",
    mimes: [
      "application/zip",
      "application/x-zip-compressed",
      "multipart/x-zip",
    ],
    magic: isZip,
  },
};

export const getExtension = (fileName: string) => {
  const i = fileName.lastIndexOf(".");
  return i === -1 ? "" : fileName.slice(i + 1).toLowerCase();
};

/** Strip paths/control chars, keep unicode (Bangla etc.), cap length. */
export const sanitizeFileName = (name: string) => {
  const base = name.split(/[\\/]/).pop() ?? "file";
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").trim();
  const ext = getExtension(cleaned);
  const stem = ext ? cleaned.slice(0, -(ext.length + 1)) : cleaned;
  const safeStem = (stem || "file").slice(0, 120);
  return ext ? `${safeStem}.${ext}` : safeStem;
};
