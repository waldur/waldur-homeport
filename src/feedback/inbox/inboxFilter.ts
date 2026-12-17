import { selectFeedbackReportsFilter } from '@/table/generated/FeedbackReportsFilter';

/**
 * The inbox's query from its filter values. A filter saved when Page was a
 * text field holds one route name, not a list of options.
 */
export const getInboxFilter = (values: Record<string, any>) =>
  selectFeedbackReportsFilter(
    typeof values.route_name === 'string'
      ? {
          ...values,
          route_name: [{ value: values.route_name, label: values.route_name }],
        }
      : values,
  );
