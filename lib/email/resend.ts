import "server-only";

export function resendSender(from: string | undefined) {
  const emailFrom = from?.trim();
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return emailFrom && apiKey ? { emailFrom, apiKey } : null;
}

export async function sendResendEmail(
  sender: NonNullable<ReturnType<typeof resendSender>>,
  message: { to: string; subject: string; text: string; idempotencyKey?: string },
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sender.apiKey}`,
      "Content-Type": "application/json",
      ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: sender.emailFrom,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`RESEND_REJECTED_${response.status}`);
}
