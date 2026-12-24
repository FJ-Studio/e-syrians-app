import { browseLink, type Browse } from "./browse";

export type FilterValues = {
  assessment: string;
  deadline_state: string;
  subject_id: string;
  area_id: string;
  official_id: string;
  institution_id: string;
  from: string;
  to: string;
  sort: string;
};

export function filterValues(browse: Browse): FilterValues {
  return {
    assessment: browse.assessment ?? "",
    deadline_state: browse.deadlineState ?? "",
    ...browse.ids,
    from: browse.window?.from ?? "",
    to: browse.window?.to ?? "",
    sort: browse.sort,
  };
}

export function applyFilterHref(browse: Browse, values: FilterValues) {
  return browseLink(browse, {
    ...values,
    from: browse.view === "list" ? values.from || null : null,
    to: browse.view === "list" ? values.to || null : null,
    sort: browse.view === "list" && values.sort !== "deadline" ? values.sort : null,
    official_q: null,
    institution_q: null,
    directory: null,
    page: null,
  });
}
