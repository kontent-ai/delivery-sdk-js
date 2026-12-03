import type { QueryResponse } from "@kontent-ai/core-sdk";
import { describe, expect, it } from "vitest";
import type { PaginationPayload } from "../../../lib/models/pagination.models.js";
import { getNextPageByUrl, getNextPageUrl } from "../../../lib/utils/paging.utils.js";

function getResponse({
	requestUrl,
	nextPage,
}: {
	readonly requestUrl: string;
	readonly nextPage: string;
}): QueryResponse<PaginationPayload> {
	return {
		meta: {
			status: 200,
			responseHeaders: [],
			url: new URL(requestUrl),
		},
		payload: {
			pagination: {
				skip: 0,
				limit: 10,
				count: 10,
				next_page: nextPage,
			},
		},
	};
}

describe("Paging Utils", () => {
	it("returns the next page URL", () => {
		const response = getResponse({
			requestUrl: "https://deliver.kontent.ai/env/items?limit=10",
			nextPage: "https://deliver.kontent.ai/env/items?limit=10&skip=10",
		});

		expect(getNextPageByUrl<PaginationPayload, unknown>()(response)).toEqual({
			continuationToken: undefined,
			nextPageUrl: "https://deliver.kontent.ai/env/items?limit=10&skip=10",
		});
	});

	it("keeps the host and path of the request when a custom host (proxy) is used", () => {
		const response = getResponse({
			requestUrl: "https://proxy.example.com/api/env/items?limit=10&system.type%5Beq%5D=movie",
			nextPage: "https://deliver.kontent.ai/env/items?limit=10&system.type%5Beq%5D=movie&skip=10",
		});

		expect(getNextPageUrl(response)).toEqual("https://proxy.example.com/api/env/items?limit=10&system.type%5Beq%5D=movie&skip=10");
	});

	it("returns undefined on the last page", () => {
		expect(getNextPageUrl(getResponse({ requestUrl: "https://deliver.kontent.ai/env/items", nextPage: "" }))).toBeUndefined();
	});

	it("returns undefined when there is no response", () => {
		expect(getNextPageUrl(undefined)).toBeUndefined();
	});

	it("returns next_page as is when it is not a valid URL", () => {
		expect(getNextPageUrl(getResponse({ requestUrl: "https://deliver.kontent.ai/env/items", nextPage: "not a url" }))).toEqual(
			"not a url",
		);
	});
});
