import type { ApiErrorBody, ApiSuccessBody, ErrorCode } from "@/lib/api/errors";

/** Thrown by apiGet when the server answers with the standard error shape. */
export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "NETWORK_ERROR",
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** Typed GET for our own API: unwraps { data } or throws ApiClientError. */
export async function apiGet<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { accept: "application/json", ...init?.headers } });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", "Couldn't reach the server");
  }
  const body = (await res.json().catch(() => null)) as ApiSuccessBody<T> | ApiErrorBody | null;
  if (!res.ok || !body || "error" in body) {
    const error = body && "error" in body ? body.error : null;
    throw new ApiClientError(
      res.status,
      error?.code ?? "INTERNAL_ERROR",
      error?.message ?? "Request failed",
    );
  }
  return body.data;
}
