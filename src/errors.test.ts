import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { ApiError, Kit, NotFoundError } from "./index";

describe("public API errors", () => {
  let kit: Kit;
  beforeEach(() => {
    fetchMock.resetMocks();
    kit = new Kit({ apiKey: "test-key", maxRetries: 0 });
  });

  async function getError(): Promise<ApiError> {
    try {
      await kit.accounts.getCurrentAccount();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      if (error instanceof ApiError) return error;
      throw error;
    }
    throw new Error("Expected an API failure");
  }

  it.each([
    { status: 400, prefix: "Unknown error", label: "Details: " },
    {
      status: 401,
      prefix:
        "Authentication failed (401). The credentials may be invalid or expired, or the account's plan may not include this feature",
      label: "",
    },
    { status: 403, prefix: "Unknown error", label: "Details: " },
    { status: 404, prefix: "Resource not found", label: "" },
    { status: 409, prefix: "Unknown error", label: "Details: " },
    { status: 422, prefix: "Bad data in request", label: "" },
    { status: 429, prefix: "Rate limit exceeded", label: "" },
    { status: 500, prefix: "Internal server error", label: "Details: " },
    { status: 503, prefix: "Unknown error", label: "Details: " },
  ])(
    "exposes status $status and JSON details while preserving the message",
    async ({ status, prefix, label }) => {
      const details = {
        errors: ["First error", "Second error"],
        extra: { code: "invalid" },
      };
      fetchMock.mockResponseOnce(JSON.stringify(details), { status });
      const error = await getError();
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe(status === 404 ? "NotFoundError" : "ApiError");
      expect(error instanceof NotFoundError).toBe(status === 404);
      expect(error.status).toBe(status);
      expect(error.details).toEqual(details);
      expectTypeOf(error.details).toEqualTypeOf<unknown>();
      const formatted =
        status < 500
          ? "Errors: First error, Second error"
          : JSON.stringify(details);
      expect(error.message).toBe(
        `${prefix}. Status: ${status} - ${label}${formatted}`
      );
      expect(fetchMock.requests()).toHaveLength(1);
    }
  );

  describe("webhook endpoint 401 plan hint", () => {
    const hint =
      "Webhook endpoints require a paid Kit plan; free plans receive 401 here, while the legacy kit.webhooks methods remain available. See https://developers.kit.com/webhooks/errors.";

    it.each([
      { name: "list", call: () => kit.webhookEndpoints.list() },
      { name: "get", call: () => kit.webhookEndpoints.get(2) },
      {
        name: "listDeliveries",
        call: () => kit.webhookEndpoints.listDeliveries(2),
      },
      {
        name: "getDelivery",
        call: () => kit.webhookEndpoints.getDelivery(2, 3),
      },
    ])(
      "appends the plan hint to $name 401s, keeping status and details",
      async ({ call }) => {
        const details = { errors: ["The access token is invalid"] };
        fetchMock.mockResponseOnce(JSON.stringify(details), { status: 401 });
        const error = await call().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ApiError);
        if (!(error instanceof ApiError)) return;
        expect(error.status).toBe(401);
        expect(error.details).toEqual(details);
        expect(error.message).toBe(
          `Authentication failed (401). The credentials may be invalid or expired, or the account's plan may not include this feature. ${hint} Status: 401 - Errors: The access token is invalid`
        );
        expect(fetchMock.requests()).toHaveLength(1);
      }
    );

    it("omits the hint for legacy webhooks and other resources", async () => {
      for (const call of [
        () => kit.webhooks.list(),
        () => kit.accounts.getCurrentAccount(),
      ]) {
        fetchMock.mockResponseOnce("", { status: 401 });
        const error = await call().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).message).not.toContain("paid Kit plan");
      }
    });

    it("omits the hint for other 4xx webhook endpoint failures", async () => {
      fetchMock.mockResponseOnce("", { status: 422 });
      const error = await kit.webhookEndpoints.list().catch((e: unknown) => e);
      expect((error as ApiError).message).not.toContain("paid Kit plan");
    });
  });

  it.each([null, false, 0, "error", ["error"]])(
    "preserves JSON details %j",
    async (details) => {
      fetchMock.mockResponseOnce(JSON.stringify(details), { status: 422 });
      const error = await getError();
      expect(error.details).toEqual(details);
      expect(error.message).toBe(
        `Bad data in request. Status: 422 - ${JSON.stringify(details)}`
      );
    }
  );

  it.each(["<html>Unavailable</html>", ""])(
    "preserves non-JSON details %j",
    async (details) => {
      fetchMock.mockResponseOnce(details, { status: 503 });
      const error = await getError();
      expect(error.status).toBe(503);
      expect(error.details).toBe(details);
      expect(error.message).toBe(
        `Unknown error. Status: 503 - Details: ${details}`
      );
    }
  );

  it.each([429, 503])(
    "exposes the final status %i response after retries",
    async (status) => {
      kit = new Kit({ apiKey: "test-key", maxRetries: 1, retryDelay: 0 });
      fetchMock
        .mockResponseOnce(JSON.stringify({ errors: ["First failure"] }), {
          status,
        })
        .mockResponseOnce(JSON.stringify({ errors: ["Final failure"] }), {
          status,
        });
      const error = await getError();
      expect(error.status).toBe(status);
      expect(error.details).toEqual({ errors: ["Final failure"] });
      expect(fetchMock.requests()).toHaveLength(2);
    }
  );

  it.each([
    { body: '{ "errors": ["Invalid"] }', details: { errors: ["Invalid"] } },
    { body: "<html>Invalid</html>", details: "<html>Invalid</html>" },
    { body: "", details: "" },
  ])(
    "reads error body $body once without cloning it",
    async ({ body, details }) => {
      const response = new Response(body, { status: 422 });
      const clone = vi.spyOn(response, "clone");
      const text = vi.spyOn(response, "text");
      fetchMock.mockResolvedValueOnce(response);

      const error = await getError();
      expect(error.details).toEqual(details);
      expect(error.message).toBe(
        `Bad data in request. Status: 422 - ${body.startsWith("{") ? "Errors: Invalid" : body}`
      );
      expect(clone).not.toHaveBeenCalled();
      expect(text).toHaveBeenCalledOnce();
      expect(response.bodyUsed).toBe(true);
    }
  );

  it("preserves error response stream failures without cloning or retrying", async () => {
    const failure = new TypeError("Error response stream failed");
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.error(failure);
        },
      }),
      { status: 422 }
    );
    const clone = vi.spyOn(response, "clone");
    const text = vi.spyOn(response, "text");
    fetchMock.mockResolvedValueOnce(response);
    kit = new Kit({ apiKey: "test-key", maxRetries: 2, retryDelay: 0 });

    await expect(kit.accounts.getCurrentAccount()).rejects.toBe(failure);
    expect(clone).not.toHaveBeenCalled();
    expect(text).toHaveBeenCalledOnce();
    expect(fetchMock.requests()).toHaveLength(1);
  });

  it("throws ApiError for 404 responses", async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ errors: ["Not found"] }), {
      status: 404,
    });
    await expect(kit.accounts.getCurrentAccount()).rejects.toMatchObject({
      name: "NotFoundError",
      status: 404,
    });
  });

  it("preserves network errors without wrapping them as ApiError", async () => {
    const error = new TypeError("Network failure");
    fetchMock.mockRejectOnce(error);
    await expect(kit.accounts.getCurrentAccount()).rejects.toBe(error);
  });

  it("preserves successful response parse errors", async () => {
    fetchMock.mockResponseOnce("invalid JSON");
    await expect(kit.accounts.getCurrentAccount()).rejects.toBeInstanceOf(
      SyntaxError
    );
    expect(fetchMock.requests()).toHaveLength(1);
  });
});
