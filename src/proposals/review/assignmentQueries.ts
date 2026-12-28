import { MY_TASKS_COUNT_QUERY_KEY } from './useMyTasksCount';

/**
 * What an answer to an assignment changes for the reviewer. Every batch, not
 * only the one answered in: a conflict reported blocks each assignment of the
 * proposal. An accepted one is a review, and an answered one no longer a task.
 */
export const ASSIGNMENT_ANSWERED_QUERIES = [
  { queryKey: ['myAssignmentBatchDetail'] },
  { queryKey: ['table', 'MyAssignmentBatchesTable'] },
  { queryKey: ['my-assignments-pending-count'] },
  { queryKey: ['reviews-count'] },
  { queryKey: ['reviews-in-progress-count'] },
  { queryKey: [MY_TASKS_COUNT_QUERY_KEY] },
];
