export const SURVEY_RATINGS = [1, 2, 3, 4, 5] as const;
export type SurveyRating = (typeof SURVEY_RATINGS)[number];

export type PrivateLookupFeedback = {
  rating: SurveyRating;
  comment: string;
  operation: string;
  outcome: string;
  submittedAt: string;
};
