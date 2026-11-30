const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type FetchApiOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  token?: string | null;
};

export async function fetchApi<T>(path: string, options: FetchApiOptions = {}): Promise<T> {
  const { body, headers: requestHeaders, token, ...requestOptions } = options;
  const headers = new Headers(requestHeaders);
  const hasBody = body !== undefined && body !== null;

  if (hasBody && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestOptions,
    headers,
    ...(hasBody
      ? { body: body instanceof FormData || typeof body === "string" ? body : JSON.stringify(body) }
      : {}),
  });

  const responseText = await response.text();
  let responseBody: unknown;
  if (responseText) {
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = responseText;
    }
  }

  if (!response.ok) {
    const errorBody =
      typeof responseBody === "object" && responseBody !== null
        ? (responseBody as { message?: unknown; code?: unknown })
        : undefined;
    const message =
      typeof errorBody?.message === "string"
        ? errorBody.message
        : typeof responseBody === "string" && responseBody
          ? responseBody
          : `Request failed with status ${response.status}`;
    const code = typeof errorBody?.code === "string" ? errorBody.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return responseBody as T;
}
