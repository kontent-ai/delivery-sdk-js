import { extractContinuationToken, type GetNextPageData, type JsonValue, type QueryResponse } from "@kontent-ai/core-sdk";
import type { PaginationPayload } from "../models/pagination.models.js";

export function getNextPageByUrl<TPayload extends PaginationPayload, TMeta>(): GetNextPageData<TPayload, TMeta> {
	return (response) => ({
		continuationToken: undefined,
		nextPageUrl: getNextPageUrl(response),
	});
}

/**
 * Returns the URL of the next page, or `undefined` on the last page (the API returns an empty string as `next_page`).
 *
 * The API builds `next_page` with its own host, which would bypass a custom host (proxy). The next page URL therefore
 * keeps the origin and path of the request that was just made and only takes the query string from `next_page`.
 */
export function getNextPageUrl<TMeta>(response: QueryResponse<PaginationPayload, TMeta> | undefined): string | undefined {
	const nextPageUrl = response?.payload.pagination.next_page;
	if (!response || !nextPageUrl?.length) {
		return undefined;
	}

	const parsedNextPageUrl = URL.parse(nextPageUrl);
	if (!parsedNextPageUrl) {
		return nextPageUrl;
	}

	const url = new URL(response.meta.url);
	url.search = parsedNextPageUrl.search;
	return url.toString();
}

export function getNextPageByContinuationToken<TPayload extends JsonValue, TMeta>(): GetNextPageData<TPayload, TMeta> {
	return (response) => {
		return {
			continuationToken: extractContinuationToken(response.meta.responseHeaders),
			nextPageUrl: undefined,
		};
	};
}
