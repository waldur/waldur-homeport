export type LikertScaleLength = 3 | 5 | 7;

/** A Likert question's scale, as the question stores it. */
export interface LikertConfig {
  likert_scale_length?: LikertScaleLength;
  likert_low_label?: string;
  likert_high_label?: string;
  likert_allow_na?: boolean;
}
