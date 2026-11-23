"use server";

import { notFound, redirect } from "next/navigation";
import { createDatabaseFromEnv } from "@/lib/db";
import { requireLookupFeedbackAdmin } from "@/lib/feedback/admin";
import { acceptFeatureProposal, featureProposalsEnabled } from "@/lib/feedback/proposals";

const inbox = "/internal/lookup-feedback";

export async function acceptProposal(formData: FormData) {
  const email = await requireLookupFeedbackAdmin();
  if (!featureProposalsEnabled()) notFound();
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();

  let status = "error";
  try {
    const db = createDatabaseFromEnv();
    if (db) status = await acceptFeatureProposal(db, id, email) ? "accepted" : "unavailable";
  } catch {
    status = "error";
  }
  redirect(`${inbox}?proposalReview=${status}#feature-proposals`);
}
