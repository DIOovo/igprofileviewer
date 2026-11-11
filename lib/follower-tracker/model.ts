export type ListKind = "followers" | "following";
export interface Member { id: string; username: string; name: string | null }
export interface Report {
  username: string; followers: number | null; following: number | null;
  postsCount: number | null; sampledPosts: number;
  engagementRate: number | null; postsPerWeek: number | null;
  windowDays: number | null; topPost: string | null;
  recentPosts: { url: string | null; likes: number | null; comments: number | null }[];
}
export interface SnapshotState {
  report: Report | null; members: Member[]; pages: number;
  total: number | null; cursor: string | null; cursors: string[];
  status: "running" | "complete" | "incomplete" | "failed";
  capturedAt: string | null; warnings: string[];
}
export const MAX_PAGES = 10;
export const FIRST_PAGE_CREDITS = 15;
export const NEXT_PAGE_CREDITS = 10;
export const emptyState = (): SnapshotState => ({
  report: null, members: [], pages: 0, total: null, cursor: null, cursors: [],
  status: "running", capturedAt: null, warnings: [],
});
export function compareSnapshots(previous: SnapshotState | null, current: SnapshotState) {
  if (!previous || previous.status !== "complete" || current.status !== "complete") return null;
  const before = new Set(previous.members.map(m => m.id));
  const after = new Set(current.members.map(m => m.id));
  return {
    added: current.members.filter(m => !before.has(m.id)),
    missing: previous.members.filter(m => !after.has(m.id)),
    firstObservedAt: current.capturedAt,
  };
}
export function appendPage(
  state: SnapshotState,
  page: { members: Member[]; total: number | null; cursor: string | null; warnings: string[] },
  kind: ListKind, now: string,
): SnapshotState {
  const members = [...new Map([...state.members, ...page.members].map(m => [m.id, m])).values()];
  const warnings = [...new Set([...state.warnings, ...page.warnings])];
  const expected = state.report?.[kind] ?? page.total;
  const total = page.total;
  if (state.pages > 0 && state.total !== total) warnings.push("count_changed");
  const pages = state.pages + 1;
  const repeated = Boolean(page.cursor && (page.cursor === state.cursor || state.cursors.includes(page.cursor)));
  const done = !page.cursor || repeated || pages >= MAX_PAGES;
  const complete = done && !page.cursor && warnings.length === 0
    && expected !== null && total !== null && expected === total && members.length === total;
  return {
    ...state, members, pages, total,
    cursors: state.cursor ? [...state.cursors, state.cursor] : state.cursors,
    cursor: done ? null : page.cursor,
    status: done ? complete ? "complete" : "incomplete" : "running",
    capturedAt: done ? now : null,
    warnings: [...new Set([...warnings, ...(repeated ? ["cursor_repeated"] : [])])],
  };
}
