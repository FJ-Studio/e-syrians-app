import type { CardsPage, Deadline, PromiseCard } from "./api";
import type { Browse } from "./browse";
import { monthWindow } from "./browse";

export const BROWSE_PAGE_SIZE = 12;
export const SNAPSHOT_LIMIT = 100;

export const monthBrowse = (browse: Browse): Browse => ({
  ...browse,
  day: "",
  page: 1,
  window: monthWindow(browse.month),
});

export const isComplete = (page: CardsPage) => page.current_page === 1 && page.total === page.cards.length;

export function dueDay({ type, period }: Deadline): string | undefined {
  if (type === "exact") return period?.start_on;
  if (type === "relative") return period?.end_on;
}

export function overlapsDay({ period }: Deadline, day: string) {
  return Boolean(period && period.start_on <= day && day <= period.end_on);
}

export function deadlineGroup(deadline: Deadline, day: string) {
  if (dueDay(deadline) === day) return "dueOn";
  if (deadline.type === "month") return "monthPrecision";
  if (deadline.type === "year") return "yearPrecision";
  return "duringWindow";
}

export function sortByDeadline(items: PromiseCard[]) {
  const key = (item: PromiseCard) => dueDay(item.deadline) ?? item.deadline.period?.end_on ?? "9999-99-99";
  return [...items].sort((a, b) => key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
}

export function paginate(page: CardsPage, requested: number, order = page.cards): CardsPage {
  const last = Math.max(1, Math.ceil(page.total / BROWSE_PAGE_SIZE));
  const current = Math.min(last, requested);
  const start = (current - 1) * BROWSE_PAGE_SIZE;
  return {
    ...page,
    cards: order.slice(start, start + BROWSE_PAGE_SIZE),
    current_page: current,
    last_page: last,
    per_page: BROWSE_PAGE_SIZE,
  };
}

export function groupBy<T, K>(items: T[], key: (item: T) => K) {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

export const deadlineMonth = (item: PromiseCard) =>
  (dueDay(item.deadline) ?? item.deadline.period?.end_on)?.slice(0, 7) ?? "";

export function nextDueDay(items: PromiseCard[], after: string) {
  return items
    .map((item) => dueDay(item.deadline))
    .filter((day): day is string => Boolean(day && day > after))
    .sort()[0];
}
