export const PAID_VIEWER_CREDIT_COST = {
  profile: 1,
  post: 1,
  story: 5,
  highlights: 1,
  comment: 5,
} as const;

export type PaidViewerTool = keyof typeof PAID_VIEWER_CREDIT_COST;
