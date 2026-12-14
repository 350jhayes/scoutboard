import type { ApiErrorBody, ApiSuccessBody, ErrorCode } from "@/lib/api/errors";

/** Thrown by apiGet/apiSend when the server answers with the standard error shape. */
export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "NETWORK_ERROR",
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }

  /** Field errors from a VALIDATION_ERROR (z.flattenError shape), if any. */
  get fieldErrors(): Record<string, string[]> {
    const d = this.details as { fieldErrors?: Record<string, string[]> } | undefined;
    return d?.fieldErrors ?? {};
  }

  /** Form-level messages from a VALIDATION_ERROR, e.g. what's missing to submit. */
  get formErrors(): string[] {
    const d = this.details as { formErrors?: string[] } | undefined;
    return d?.formErrors ?? [];
  }
}

/** A user-facing message for any error thrown by apiGet/apiSend. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return [err.message, ...err.formErrors].join(" ");
  return "Something went wrong. Please try again.";
}

/** Typed GET for our own API: unwraps { data } or throws ApiClientError. */
export async function apiGet<T>(url: string, init?: RequestInit): Promise<T> {
  return request<T>(url, init);
}

/** Typed POST/PATCH/DELETE with a JSON body: unwraps { data } or throws ApiClientError. */
export async function apiSend<T>(
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  url: string,
  body?: unknown,
): Promise<T> {
  return request<T>(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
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
      error?.details,
    );
  }
  return body.data;
}
