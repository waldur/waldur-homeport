/** The paging state a table's footer renders from (1-based currentPage). */
export interface PaginationState {
  resultCount: number;
  /** resultCount is a cap, not the total: shown as "more than 10000". */
  resultCountCapped?: boolean;
  currentPage: number;
  pageSize: number;
}
