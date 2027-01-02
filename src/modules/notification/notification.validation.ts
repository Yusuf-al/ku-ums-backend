import { z } from "zod";
import { PUSH_KINDS, PUSH_TONES } from "./notification.push";

const tokenSchema = z
  .string("A push token is required")
  .regex(/^Expo(nent)?PushToken\[[^\]\s]{1,200}\]$/, "Invalid push token");

const toneSchema = z.enum(PUSH_TONES, "Unknown ringtone").nullable();

export const saveDeviceSchema = z.object({
  token: tokenSchema,
  messageTone: toneSchema,
  alertTone: toneSchema,
  vibrate: z.boolean(),
  mutedKinds: z
    .array(z.enum(PUSH_KINDS, "Unknown kind of alert"))
    .max(PUSH_KINDS.length)
    .default([]),
});

export const removeDeviceSchema = z.object({ token: tokenSchema });

export type ISaveDevice = z.infer<typeof saveDeviceSchema>;
