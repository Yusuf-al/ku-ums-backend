import { Prisma } from "../../../generated/prisma/client";
import { cloudinary } from "../../lib/cloudinary";

const BATCH_SIZE = 100; // Cloudinary's limit per request
const REQUEST_TIMEOUT = 10_000;

export interface IChatFile {
  publicId: string;
  resourceType: string;
}

/**
 * Chats to delete with a term: its own groups, and groups that lost their offered
 * course because their term was completed when chats were still archived.
 */
export const chatGroupsOfTerm = (
  termId: string,
): Prisma.ChatGroupWhereInput => ({
  OR: [{ offeredCourse: { termId } }, { offeredCourseId: null }],
});

/** Deletes the groups with everything in them and returns their uploaded files */
export const deleteChatGroups = async (
  tx: Prisma.TransactionClient,
  where: Prisma.ChatGroupWhereInput,
) => {
  const ofGroups = { chatGroup: where };

  const uploads = await tx.chatMessage.findMany({
    where: { ...ofGroups, filePublicId: { not: null } },
    select: { filePublicId: true, fileResourceType: true },
  });
  const files: IChatFile[] = uploads.map((message) => ({
    publicId: message.filePublicId as string,
    resourceType: message.fileResourceType ?? "raw",
  }));

  // Children first: replies and senders are RESTRICT
  await tx.messageReadReceipt.deleteMany({ where: { message: ofGroups } });
  await tx.chatMessage.updateMany({
    where: { ...ofGroups, replyToMessageId: { not: null } },
    data: { replyToMessageId: null },
  });
  const messages = await tx.chatMessage.deleteMany({ where: ofGroups });
  await tx.chatGroupMember.deleteMany({ where: ofGroups });
  await tx.chatGroupPolicy.deleteMany({ where: ofGroups });
  const groups = await tx.chatGroup.deleteMany({ where });

  return { groups: groups.count, messages: messages.count, files };
};

/**
 * Removes uploaded files from Cloudinary. Call it only after the database commit:
 * a rolled back transaction must still have its files. Never throws, because the
 * messages are already gone; files that could not be deleted are logged.
 */
export const deleteChatFiles = async (files: IChatFile[]) => {
  const requests: Promise<string[]>[] = [];

  for (const resourceType of new Set(files.map((f) => f.resourceType))) {
    const ids = files
      .filter((f) => f.resourceType === resourceType)
      .map((f) => f.publicId);

    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const batch = ids.slice(i, i + BATCH_SIZE);
      requests.push(
        cloudinary.api
          .delete_resources(batch, {
            resource_type: resourceType,
            type: "upload",
            timeout: REQUEST_TIMEOUT,
          })
          .then(({ deleted }: { deleted: Record<string, string> }) =>
            batch.filter(
              (id) => !["deleted", "not_found"].includes(deleted[id] ?? ""),
            ),
          )
          .catch((error) => {
            // The whole error can contain the API key and secret
            console.error(
              "Cloudinary:",
              error?.error?.message ?? error?.message ?? "request failed",
            );
            return batch;
          }),
      );
    }
  }

  const failed = (await Promise.all(requests)).flat();
  if (failed.length) {
    console.error("Chat files left on Cloudinary:", failed);
  }
  return { deleted: files.length - failed.length, failed: failed.length };
};
