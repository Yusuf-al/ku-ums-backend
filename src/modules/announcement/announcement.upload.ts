import multer, { MulterError } from "multer";
import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import { AnnouncementAttachmentKind } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import {
  CHAT_FILE_RULES,
  ChatFileRule,
  getExtension,
  sanitizeFileName,
} from "../courseChat/chat.upload.rules";
import { uploadBuffer } from "../courseChat/courseChat.upload";

// Keep in sync with frontend/lib/announcement.upload.ts.
// Vercel refuses requests and responses above 4.5 MB, so this stays below it.
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const TOO_LARGE = "File is too large. Maximum size is 4 MB";

const { pdf, doc, docx, png, jpg, jpeg, webp } = CHAT_FILE_RULES as Record<
  string,
  ChatFileRule
>;

const FILE_RULES: Record<string, ChatFileRule | undefined> = {
  pdf,
  doc,
  // Every Office file is a zip; only a Word file has a "word" folder in it
  docx: docx && {
    ...docx,
    magic: (b) => docx.magic(b) && b.includes("word/"),
  },
  png,
  jpg,
  jpeg,
  webp,
};

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 2 },
  fileFilter: (_req, file, cb) => {
    // Busboy hands us latin1; restore UTF-8 names (e.g. Bangla).
    file.originalname = Buffer.from(file.originalname, "latin1").toString(
      "utf8",
    );
    const rule = FILE_RULES[getExtension(file.originalname)];
    if (!rule) {
      return cb(
        AppError.badRequest(
          "Only PDF, DOC, DOCX, PNG, JPG and WebP files are allowed",
        ),
      );
    }
    if (!rule.mimes.includes(file.mimetype.toLowerCase())) {
      return cb(
        AppError.badRequest("File content type does not match its extension"),
      );
    }
    cb(null, true);
  },
}).single("file");

/** Use it after auth() and the permission check */
export const parseAnnouncementFile = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  parser(req, res, (err: unknown) => {
    if (err instanceof MulterError && err.code === "LIMIT_FILE_SIZE") {
      return next(AppError.badRequest(TOO_LARGE));
    }
    next(err);
  });
};

/** Checks the content of the file, not only its name, and stores it */
export const storeAnnouncementFile = async (
  uploadedById: string,
  file?: Express.Multer.File,
) => {
  if (!file) throw AppError.badRequest("No file uploaded (field name: file)");

  const fileName = sanitizeFileName(file.originalname);
  const extension = getExtension(fileName);
  const rule = FILE_RULES[extension];
  if (!rule?.magic(file.buffer)) {
    throw AppError.badRequest("File content does not match its type");
  }

  const id = randomUUID();
  const stored = await uploadBuffer(file.buffer, {
    resource_type: rule.resourceType,
    folder: "university/announcements",
    // raw files keep their extension in the public_id
    public_id: rule.resourceType === "raw" ? `${id}.${extension}` : id,
    use_filename: false,
    overwrite: false,
  });

  return prisma.announcementAttachment.create({
    data: {
      uploadedById,
      kind:
        rule.resourceType === "image"
          ? AnnouncementAttachmentKind.IMAGE
          : AnnouncementAttachmentKind.DOCUMENT,
      fileUrl: stored.secure_url,
      filePublicId: stored.public_id,
      fileName,
      fileMimeType: rule.mimes[0] as string,
      fileSize: stored.bytes ?? file.size,
    },
  });
};

export const resourceTypeOf = (kind: AnnouncementAttachmentKind) =>
  kind === AnnouncementAttachmentKind.IMAGE ? "image" : "raw";

/** The announcement is already gone, so a failure here is only logged */
export const removeStoredFiles = async (
  files: { kind: AnnouncementAttachmentKind; filePublicId: string }[],
) => {
  const results = await Promise.allSettled(
    files.map(({ kind, filePublicId }) =>
      cloudinary.uploader.destroy(filePublicId, {
        resource_type: resourceTypeOf(kind),
      }),
    ),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Announcement file was not removed:", result.reason);
    }
  }
};

/**
 * Deletes what the user uploaded more than a day ago without saving it in an
 * announcement. Runs with their next upload; a failure must not stop that one.
 */
export const removeUnusedFiles = async (uploadedById: string) => {
  try {
    const unused = await prisma.announcementAttachment.findMany({
      where: {
        uploadedById,
        announcementId: null,
        createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      take: 10,
    });

    await Promise.all(
      unused.map(async ({ id, kind, filePublicId }) => {
        const { count } = await prisma.announcementAttachment.deleteMany({
          where: { id, announcementId: null },
        });
        if (!count) return; // saved in an announcement just now

        await cloudinary.uploader.destroy(filePublicId, {
          resource_type: resourceTypeOf(kind),
        });
      }),
    );
  } catch (error) {
    console.error("Unused announcement files were not removed:", error);
  }
};
