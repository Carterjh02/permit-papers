/** Shared approval policy for the master UI and the authoritative request API. */
export function documentApprovalBlockers(request: {
  status: string;
  paymentStatus: string;
  tested: boolean;
}): string[] {
  const blockers: string[] = [];
  if (!["SUBMITTED", "UNDER_REVIEW", "MAPPING", "READY_FOR_TESTING"].includes(request.status)) {
    blockers.push(request.status === "AWAITING_INFORMATION"
      ? "Resolve the outstanding information request and save the review first."
      : "This request is not open for approval.");
  }
  if (!request.tested) blockers.push("Generate a successful test for the current saved mappings and inspect its output.");
  if (!["PAID", "WAIVED"].includes(request.paymentStatus)) blockers.push("Mark payment paid or waived and save the review.");
  return blockers;
}
