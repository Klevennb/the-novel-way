import { z } from "zod";
import {
  admissionSchema,
  READER_NAME_MAX_LENGTH,
  secretSchema,
} from "./sharing-contract";

/** Keep a short introduction within the ordinary 4 KiB request budget. */
export const INTRODUCTION_MAX_LENGTH = 500;
export const applicantSchema = z.strictObject({
  name: z.string().trim().min(1).max(READER_NAME_MAX_LENGTH),
  introduction: z.string().trim().max(INTRODUCTION_MAX_LENGTH).default(""),
});
export const applicationSchema = applicantSchema.extend({
  credential: secretSchema,
});
export const requestStatusSchema = admissionSchema.extend({
  status: z.enum(["pending", "approved", "declined"]),
});
export const pendingRequestsSchema = z.array(
  applicantSchema.extend({
    requestId: z.uuid(),
    requestedAt: z.iso.datetime(),
  }),
);
export const decisionSchema = z.strictObject({
  requestId: z.uuid(),
  decision: z.enum(["approved", "declined"]),
});
export type Applicant = z.infer<typeof applicantSchema>;
export type RequestStatus = z.infer<typeof requestStatusSchema>;
export type PendingRequest = z.infer<typeof pendingRequestsSchema>[number];
export type Decision = z.infer<typeof decisionSchema>;
