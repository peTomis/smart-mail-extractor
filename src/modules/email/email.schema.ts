import { z } from "zod";

/**
 * An email as stored in the dataset (data/generated/incoming-email.json).
 *
 * The sender address is deliberately a plain string: invalid addresses exist in
 * the dataset on purpose (see data/generated/README.md) and must be accepted at
 * ingestion, then flagged by validation — not rejected here.
 */
export const EmailSchema = z.object({
  id: z.string().min(1),
  subject: z.string(),
  from_name: z.string(),
  from_email: z.string(),
  sent_at: z.iso.datetime({ offset: true }),
  format: z.enum(["text", "html"]),
  body: z.string(),
});

export type Email = z.infer<typeof EmailSchema>;

export const EmailListSchema = z.array(EmailSchema);
