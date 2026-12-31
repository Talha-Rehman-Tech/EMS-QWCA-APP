import { prisma } from "@/lib/prisma";

export type EmailCategory =
  | "LEAVE_SUBMITTED"
  | "LEAVE_APPROVED"
  | "LEAVE_REJECTED"
  | "PAYROLL_FINALIZED"
  | "REVIEW_SHARED"
  | "GENERAL";

/**
 * Zero-cost simulated email notification.
 * Stores the message in the local `SimulatedEmail` SQLite table (previewable in
 * the Admin "Simulated Outbox" page) and prints it to the server console.
 */
export async function sendSimulatedEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  category?: EmailCategory;
  relatedEntityType?: string;
  relatedEntityId?: string;
}) {
  const email = await prisma.simulatedEmail.create({
    data: {
      toEmail: params.toEmail,
      toName: params.toName,
      subject: params.subject,
      body: params.body,
      category: params.category ?? "GENERAL",
      relatedEntityType: params.relatedEntityType ?? null,
      relatedEntityId: params.relatedEntityId ?? null,
    },
  });

  console.log(
    [
      "",
      "================ SIMULATED EMAIL OUTBOX ================",
      `To:       ${email.toName} <${email.toEmail}>`,
      `Category: ${email.category}`,
      `Subject:  ${email.subject}`,
      "--------------------------------------------------------",
      email.body,
      "========================================================",
      "",
    ].join("\n")
  );

  return email;
}
