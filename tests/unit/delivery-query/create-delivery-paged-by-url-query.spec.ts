import { getDefaultHttpAdapter, getDefaultHttpService, type JsonValue } from "@kontent-ai/core-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeliveryClientConfig } from "../../../lib/models/core.models.js";
import type { Filter } from "../../../lib/models/filter.models.js";
import { paginationSchema } from "../../../lib/models/pagination.schemas.js";
import type { DeliveryRequest } from "../../../lib/models/request.models.js";
import { createDeliveryPagedByUrlQuery } from "../../../lib/queries/delivery-queries.js";
import { getDeliveryUrl } from "../../../lib/utils/url.utils.js";
import { isPagedFetchQueryWithExpectedFunctions, stubFetchWithJsonResponse, unitEnvironmentId } from "../../utils/test.utils.js";

const clientConfig: DeliveryClientConfig = {
	apiMode: "public",
	environmentId: unitEnvironmentId,
};

const paginationPayload = (nextPageUrl: string) => ({
	pagination: { skip: 0, limit: 10, count: 100, next_page: nextPageUrl },
});

describe("createDeliveryPagedByUrlQuery", () => {
	it("returns a query with PagedFetchQuery shape", () => {
		const query = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		});
		expect(isPagedFetchQueryWithExpectedFunctions(query)).toBeTruthy();
	});

	it("resolves to the delivery URL for the configured endpoint", () => {
		const endpoint = "items" as const;
		const { inspect } = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint,
		});
		expect(inspect().data?.url?.toString()).toEqual(new URL(getDeliveryUrl({ ...clientConfig, path: endpoint })).toString());
	});

	it("has no query string when request is undefined", () => {
		const { inspect } = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		});
		expect(inspect().data?.url?.toString()).not.toContain("?");
	});

	it("has no query string when request has neither query nor filters", () => {
		const request: DeliveryRequest<JsonValue, never, never> = {};
		const { inspect } = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request,
			schema: async () => paginationSchema,
			endpoint: "items",
		});
		expect(inspect().data?.url?.toString()).not.toContain("?");
	});

	it("includes query parameters when request.query is provided", () => {
		const request: DeliveryRequest<JsonValue, { readonly skip: number; readonly limit: number }, never> = {
			query: { skip: 10, limit: 5 },
		};
		const { inspect } = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request,
			schema: async () => paginationSchema,
			endpoint: "items",
		});

		const url = inspect().data?.url;
		expect(url?.searchParams.get("skip")).toBe("10");
		expect(url?.searchParams.get("limit")).toBe("5");
	});

	it("includes filters when request.filters is provided", () => {
		const request: DeliveryRequest<JsonValue, never, readonly Filter<string, string>[]> = {
			filters: [{ property: "system.type", operator: "eq", value: "movie" }],
		};
		const { inspect } = createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request,
			schema: async () => paginationSchema,
			endpoint: "items",
		});
		expect(inspect().data?.url?.toString()).toContain(new URLSearchParams("system.type[eq]=movie").toString());
	});
});

describe("createDeliveryPagedByUrlQuery — nextPageUrl in fetchAllPagesSafe result", () => {
	afterEach(() => {
		vi.resetAllMocks();
	});

	it("nextPageUrl equals the next_page value of the last fetched page", async () => {
		const expectedUrl = `https://deliver.kontent.ai/${unitEnvironmentId}/items?skip=10&limit=10`;
		stubFetchWithJsonResponse({ jsonResponse: paginationPayload(expectedUrl), statusCode: 200 });

		const { success, nextPageUrl } = await createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		}).fetchAllPagesSafe({ maxPagesCount: 1 });

		expect(success).toBeTruthy();
		expect(nextPageUrl).toBe(expectedUrl);
	});

	it("nextPageUrl is undefined when the last page has no next page", async () => {
		stubFetchWithJsonResponse({ jsonResponse: paginationPayload(""), statusCode: 200 });

		const { success, nextPageUrl } = await createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		}).fetchAllPagesSafe();

		expect(success).toBeTruthy();
		expect(nextPageUrl).toBeUndefined();
	});
});

describe("createDeliveryPagedByUrlQuery — nextPageUrl in fetchAllPages result", () => {
	afterEach(() => {
		vi.resetAllMocks();
	});

	it("nextPageUrl equals the next_page value of the last fetched page", async () => {
		const expectedUrl = `https://deliver.kontent.ai/${unitEnvironmentId}/items?skip=10&limit=10`;
		stubFetchWithJsonResponse({ jsonResponse: paginationPayload(expectedUrl), statusCode: 200 });

		const { nextPageUrl } = await createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		}).fetchAllPages({ maxPagesCount: 1 });

		expect(nextPageUrl).toBe(expectedUrl);
	});

	it("nextPageUrl is undefined when the last page has no next page", async () => {
		stubFetchWithJsonResponse({ jsonResponse: paginationPayload(""), statusCode: 200 });

		const { nextPageUrl } = await createDeliveryPagedByUrlQuery({
			config: clientConfig,
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		}).fetchAllPages();

		expect(nextPageUrl).toBeUndefined();
	});
});

describe("createDeliveryPagedByUrlQuery - custom host (proxy)", () => {
	afterEach(() => {
		vi.resetAllMocks();
	});

	it("fetches the next pages through the custom host instead of the host in next_page", async () => {
		stubFetchWithJsonResponse({
			jsonResponse: paginationPayload(`https://deliver.kontent.ai/${unitEnvironmentId}/items?skip=10&limit=10`),
			statusCode: 200,
		});

		const requestedUrls: string[] = [];
		const { success } = await createDeliveryPagedByUrlQuery({
			config: {
				environmentId: unitEnvironmentId,
				baseUrl: { protocol: "https", host: "proxy.example.com/api" },
				httpService: getDefaultHttpService({
					adapter: {
						executeRequest: async (options) => {
							requestedUrls.push(options.url.toString());
							return await getDefaultHttpAdapter().executeRequest(options);
						},
					},
				}),
			},
			request: undefined,
			schema: async () => paginationSchema,
			endpoint: "items",
		}).fetchAllPagesSafe({ maxPagesCount: 2 });

		expect(success).toBeTruthy();
		expect(requestedUrls).toEqual([
			`https://proxy.example.com/api/${unitEnvironmentId}/items`,
			`https://proxy.example.com/api/${unitEnvironmentId}/items?skip=10&limit=10`,
		]);
	});
});
