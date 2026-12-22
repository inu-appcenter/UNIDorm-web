export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
  statusText: string;
}

export interface Pagination<T = unknown> {
  pages: number;
  total: number;
  contents: T;
}
