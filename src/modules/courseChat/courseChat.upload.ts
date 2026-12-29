import multer, { MulterError } from "multer";
import { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { prisma } from "../../lib/prisma";
import AppError from "../../errors/AppError";

import { chatServices } from "./courseChat.service";
import {
  CHAT_FILE_RULES,
  MAX_CHAT_FILE_SIZE,
  getExtension,
  sanitizeFileName,
} from "./chat.upload.rules";
import { cloudinary } from "../../lib/cloudinary";

/** Chat-only multer instance (the shared `upload` in multer.ts has no limits). */
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHAT_FILE_SIZE, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    // Busboy hands us latin1; restore UTF-8 names (e.g. Bangla).
    file.originalname = Buffer.from(file.originalname, "latin1").toString(
      "utf8",
    );
    const rule = CHAT_FILE_RULES[getExtension(file.originalname)];
    if (!rule) return cb(AppError.badRequest("This file type is not allowed"));
    if (!rule.mimes.includes(file.mimetype.toLowerCase())) {
      return cb(
        AppError.badRequest("File content type does not match its extension"),
      );
    }
    cb(null, true);
  },
}).single("file");

/** Must run AFTER auth: only group members who may send can upload. */
export const assertCanUpload = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    await chatServices.verifySendPermission(
      req.params.groupId as string,
      req.user.id,
    );
    next();
  } catch (error) {
    next(error);
  }
};

export const parseChatFile = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  parser(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof MulterError) {
      return next(
        err.code === "LIMIT_FILE_SIZE"
          ? AppError.badRequest("File is too large. Maximum size is 15 MB")
          : AppError.badRequest(err.message),
      );
    }
    next(err);
  });
};

export const uploadBuffer = (
  buffer: Buffer,
  options: Record<string, unknown>,
): Promise<{ secure_url: string; public_id: string; bytes: number }> =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (error, result) => {
        if (error || !result)
          return reject(error ?? new Error("Upload failed"));
        resolve(result as never);
      })
      .end(buffer);
  });

/** Validates the buffered file and pushes it to Cloudinary. Returns attachment metadata. */
export const uploadChatFile = async (
  groupId: string,
  file?: Express.Multer.File,
) => {
  if (!file) throw AppError.badRequest("No file uploaded (field name: file)");

  const fileName = sanitizeFileName(file.originalname);
  const ext = getExtension(fileName);
  const rule = CHAT_FILE_RULES[ext];

  if (!rule || !rule.magic(file.buffer)) {
    throw AppError.badRequest("File content does not match its type");
  }
  if (file.size > MAX_CHAT_FILE_SIZE) {
    throw AppError.badRequest("File is too large. Maximum size is 15 MB");
  }

  const id = randomUUID();
  const result = await uploadBuffer(file.buffer, {
    resource_type: rule.resourceType,
    folder: `university/chat/${groupId}`,
    // raw assets keep their extension in the public_id so downloads get a proper name
    public_id: rule.resourceType === "raw" ? `${id}.${ext}` : id,
    use_filename: false,
    overwrite: false,
  });

  return {
    fileUrl: result.secure_url,
    filePublicId: result.public_id,
    fileName,
    fileMimeType: rule.mimes[0],
    fileSize: result.bytes ?? file.size,
    fileResourceType: rule.resourceType,
  };
};

/**
 * Streams a stored file through the backend using signed Cloudinary API access.
 * Needed because Cloudinary blocks PUBLIC delivery of PDF/ZIP/Office files on untrusted accounts.
 * Check BEFORE calling it that the requester may have the file.
 */
export const sendStoredFile = async (
  res: Response,
  next: NextFunction,
  file: {
    publicId: string;
    resourceType: string;
    name: string;
    mimeType: string;
  },
) => {
  const signedUrl = cloudinary.utils.private_download_url(file.publicId, "", {
    resource_type: file.resourceType,
    type: "upload",
    attachment: true,
    expires_at: Math.floor(Date.now() / 1000) + 300,
  });

  const upstream = await fetch(signedUrl);
  if (!upstream.ok || !upstream.body) {
    throw AppError.badRequest(
      `Storage refused the download (${upstream.status})`,
    );
  }

  res.setHeader("Content-Type", file.mimeType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${file.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  const length = upstream.headers.get("content-length");
  if (length) res.setHeader("Content-Length", length);

  Readable.fromWeb(upstream.body as never)
    .on("error", next)
    .pipe(res);
};

/**
 * Group membership is checked first, so only members of the chat can download.
 */
export const downloadChatFile = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const message = await prisma.chatMessage.findFirst({
      where: {
        id: req.params.messageId as string,
        deletedAt: null,
        fileUrl: { not: null },
      },
      select: {
        chatGroupId: true,
        filePublicId: true,
        fileName: true,
        fileMimeType: true,
        fileResourceType: true,
      },
    });
    if (!message || !message.filePublicId)
      throw AppError.notFound("File not found");

    // Throws if the requester is not an active member of the group.
    await chatServices.getMembership(message.chatGroupId, req.user.id);

    await sendStoredFile(res, next, {
      publicId: message.filePublicId,
      resourceType: message.fileResourceType ?? "raw",
      name: message.fileName ?? "file",
      mimeType: message.fileMimeType ?? "application/octet-stream",
    });
  } catch (error) {
    next(error);
  }
};
