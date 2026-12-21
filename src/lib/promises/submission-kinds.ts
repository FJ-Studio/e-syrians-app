import { MY_PROMISE_SUBMISSIONS } from "./contributions";
import { directoryProposalKinds } from "./directory-contributions";

export const contributionKinds = ["promise", ...directoryProposalKinds, "timeline_update"] as const;
export type ContributionKind = (typeof contributionKinds)[number];

export function contributionListHref(kind: ContributionKind, page = 1) {
  const query = new URLSearchParams();
  if (kind !== "promise") query.set("kind", kind);
  if (page > 1) query.set("page", String(page));
  return `${MY_PROMISE_SUBMISSIONS}${query.size ? `?${query}` : ""}`;
}

export function parseContributionKind(value: unknown): ContributionKind {
  return contributionKinds.find((kind) => kind === value) ?? "promise";
}
