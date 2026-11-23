export const SURVEY_RATINGS = [1, 2, 3, 4, 5] as const;
export type SurveyRating = (typeof SURVEY_RATINGS)[number];

export const FEATURE_REWARD_DAYS = 7;
export const FEATURE_PROPOSAL_FIELDS = { min: 5, goal: 300, blocker: 500 } as const;

export function proposalFieldHasDetail(value: string) {
  return Array.from(value.trim()).length >= FEATURE_PROPOSAL_FIELDS.min;
}

export type PrivateLookupFeedback = {
  rating: SurveyRating;
  comment: string;
  operation: string;
  outcome: string;
  submittedAt: string;
};
