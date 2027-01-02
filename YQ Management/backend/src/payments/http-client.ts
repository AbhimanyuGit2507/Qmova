/**
 * Minimal injectable HTTP client for payment-provider REST calls, so unit
 * tests can supply a fake instead of touching the network.
 */
export interface HttpRequest {
  method: 'GET' | 'POST' | 'PATCH';
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface HttpResponse {
  status: number;
  json: any;
}

export interface HttpClient {
  request(req: HttpRequest): Promise<HttpResponse>;
}

export const PAYMENTS_HTTP_CLIENT = 'PAYMENTS_HTTP_CLIENT';

export class FetchHttpClient implements HttpClient {
  async request(req: HttpRequest): Promise<HttpResponse> {
    const res = await fetch(req.url, {
      signal: AbortSignal.timeout(20_000),
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(req.headers ?? {}),
      },
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
    });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  }
}
