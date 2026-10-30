export const REQUEST_TIMEOUT_MS = 10_000;

export interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

export async function readError(response: FetchResponse): Promise<string> {
  const body = await response.text().catch(() => "");
  return `HTTP ${response.status}: ${body.slice(0, 300)}`;
}
