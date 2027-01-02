import { createHash } from "crypto";

/**
 * Mixed order that is always the same for the same seed, e.g. a quiz attempt:
 * a student who reloads the page finds the questions where they were.
 */
export const shuffle = <T extends { id: string }>(items: T[], seed: string) => {
  const key = (id: string) =>
    createHash("sha256").update(`${seed}:${id}`).digest("hex");

  return items
    .map((item) => ({ item, key: key(item.id) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ item }) => item);
};
