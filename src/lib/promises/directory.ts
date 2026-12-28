import { pageNumber, searchText, type SearchParams } from "./browse";

export const DIRECTORY_PATH = "/promises/directory";
export const directoryKinds = ["officials", "institutions"] as const;
export type DirectoryKind = (typeof directoryKinds)[number];
export type DirectorySearch = { kind: DirectoryKind; q: string; page: number };

export function isDirectoryKind(value: string): value is DirectoryKind {
  return directoryKinds.some((kind) => kind === value);
}

export function parseDirectorySearch(params: SearchParams): DirectorySearch {
  return {
    kind: params.kind === "institutions" ? "institutions" : "officials",
    q: searchText(params.q),
    page: pageNumber(params.page),
  };
}

export function directoryHref({ kind, q, page }: DirectorySearch) {
  const params = new URLSearchParams();
  if (kind !== "officials") params.set("kind", kind);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return `${DIRECTORY_PATH}${params.size ? `?${params}` : ""}`;
}

export function directoryProfileHref(kind: DirectoryKind, id: string, list?: DirectorySearch, page = 1) {
  const params = new URLSearchParams();
  if (list?.q) params.set("q", list.q);
  if (list && list.page > 1) params.set("directoryPage", String(list.page));
  if (page > 1) params.set("page", String(page));
  return `${DIRECTORY_PATH}/${kind}/${id}${params.size ? `?${params}` : ""}`;
}
