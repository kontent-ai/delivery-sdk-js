import { isDefined, type JsonValue, type QueryResponse, type SchemaInput } from "@kontent-ai/core-sdk";
import type { DeliveryClientSchema } from "../models/core.models.js";
import type { Filter } from "../models/filter.models.js";
import type { ContentItemPayload, ContentItemPayloadExtended } from "../queries/content-items/models/content-item.models.js";
import type { ContentItemElementPayload, ContentItemElementPayloadExtended } from "../queries/content-items/models/element.models.js";

/**
 * Extends the item in place by replacing each of its elements with the extended version.
 *
 * Linked items are referenced rather than copied, so they are fully extended only once
 * every item in `allItems` has been extended as well.
 */
export function extendItemInPlace<TSchema extends DeliveryClientSchema>(
	item: ContentItemPayload<TSchema>,
	allItems: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
): asserts item is ContentItemPayloadExtended<TSchema> {
	for (const [key, element] of Object.entries(item.elements)) {
		// the item.elements is readonly, but we do want to mutate it here rather then creating new object
		(item.elements as Record<string, ContentItemElementPayloadExtended>)[key] = resolveExtendedElement(element, allItems);
	}
}

function extendItemsInPlace<TSchema extends DeliveryClientSchema>(
	items: readonly ContentItemPayload<TSchema>[],
	allItems: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
): asserts items is readonly ContentItemPayloadExtended<TSchema>[] {
	for (const item of items) {
		extendItemInPlace(item, allItems);
	}
}

export function extendModularContentInPlace<TSchema extends DeliveryClientSchema>(
	modularContents: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
	allItems: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
): asserts modularContents is Readonly<Record<string, ContentItemPayloadExtended<TSchema> | undefined>> {
	for (const modularContent of Object.values(modularContents).filter(isDefined)) {
		extendItemInPlace(modularContent, allItems);
	}
}

export function joinItems<TSchema extends DeliveryClientSchema>({
	items,
	modularContent,
}: {
	readonly items: readonly ContentItemPayload<TSchema>[];
	readonly modularContent: readonly Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>[];
}): Readonly<Record<string, ContentItemPayload<TSchema>>> {
	const joinedItems: Record<string, ContentItemPayload<TSchema>> = {};
	for (const content of modularContent) {
		for (const [codename, item] of Object.entries(content)) {
			// skip undefined entries so they neither appear in the result nor override an item from another page
			if (item) {
				joinedItems[codename] = item;
			}
		}
	}

	for (const item of items) {
		joinedItems[item.system.codename] = item;
	}

	return joinedItems;
}

/**
 * Resolves linked items across all pages of an item listing (items + modular content) in place.
 *
 * The returned responses are the same objects, typed with the item models supplied by the consumer. Like `asTypedItem`,
 * this is a type-level assertion only.
 */
export function extendItemListResponsesInPlace<
	TSchema extends DeliveryClientSchema,
	TExtendedPayload extends ItemListPayloadExtended<TSchema>,
	TMeta,
>(responses: readonly QueryResponse<ItemListPayload<TSchema>, TMeta>[]): readonly QueryResponse<TExtendedPayload, TMeta>[] {
	const allItems = joinItems({
		items: responses.flatMap((m) => m.payload.items),
		modularContent: responses.map((m) => m.payload.modular_content),
	});

	for (const { payload } of responses) {
		extendItemsInPlace(payload.items, allItems);
		extendModularContentInPlace(payload.modular_content, allItems);
	}

	return responses as readonly QueryResponse<TExtendedPayload, TMeta>[];
}

type ItemListPayload<TSchema extends DeliveryClientSchema> = JsonValue & {
	readonly items: readonly ContentItemPayload<TSchema>[];
	readonly modular_content: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>;
};

type ItemListPayloadExtended<TSchema extends DeliveryClientSchema> = JsonValue & {
	readonly items: readonly ContentItemPayloadExtended<TSchema>[];
	readonly modular_content: Readonly<Record<string, ContentItemPayloadExtended<TSchema> | undefined>>;
};

function resolveCodenamesToItems<TSchema extends DeliveryClientSchema>(
	codenames: readonly string[],
	allItems: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
): readonly ContentItemPayload<TSchema>[] {
	return codenames.map((codename) => allItems[codename]).filter(isDefined);
}

/**
 * We add the extra properties to the element where required (e.g. the "items" in RTE or Linked items elements)
 */
function resolveExtendedElement<TSchema extends DeliveryClientSchema>(
	element: ContentItemElementPayload,
	allItems: Readonly<Record<string, ContentItemPayload<TSchema> | undefined>>,
): ContentItemElementPayloadExtended {
	// Note - intentionally not using ts-pattern here for perf. reasons
	// also intentionally not using switch because biome cant infer the source types correctly here and reports false positives
	if (element.type === "modular_content") {
		return {
			...element,
			items: resolveCodenamesToItems(element.value, allItems),
		};
	}
	if (element.type === "rich_text") {
		return {
			...element,
			items: resolveCodenamesToItems(element.modular_content, allItems),
		};
	}
	return element;
}

/**
 * Types extended items as the item models supplied by the consumer (e.g. generated by `@kontent-ai/model-generator`).
 *
 * This is a type-level assertion only. The Delivery API response is the source of truth and items are typed
 * by trusting that the item models match the schema of the environment.
 */
export function asTypedItem<TSchema extends DeliveryClientSchema, TItem extends ContentItemPayloadExtended<TSchema>>(
	item: ContentItemPayloadExtended<TSchema>,
): TItem {
	return item as TItem;
}

export function asTypedModularContent<TSchema extends DeliveryClientSchema, TItem extends ContentItemPayloadExtended<TSchema>>(
	modularContent: Readonly<Record<string, ContentItemPayloadExtended<TSchema> | undefined>>,
): Readonly<Record<string, TItem | undefined>> {
	return modularContent as Readonly<Record<string, TItem | undefined>>;
}

/**
 * Converts the `ofContentTypes` request parameter into a `system.type[in]` filter.
 */
export function withContentTypesFilter<
	TRequest extends { readonly ofContentTypes?: readonly string[]; readonly filters?: readonly Filter<string, string>[] },
>(request: TRequest | undefined): TRequest | undefined {
	if (!request?.ofContentTypes?.length) {
		return request;
	}

	return {
		...request,
		filters: [...(request.filters ?? []), { property: "system.type", operator: "in", value: request.ofContentTypes }],
	};
}

/**
 * Types a validation schema of the generic extended payload as a schema of the payload typed with the consumer's item models.
 *
 * The exported schemas (e.g. `listContentItemsSchemaExtended`) describe items generically, so they cannot produce the item
 * models supplied by the consumer. This is a type-level assertion only and is safe because `transformSchema` only validates
 * the transformed payload: the validated output never replaces it, so the response keeps its item model types.
 */
export function asTypedPayloadSchema<TTypedPayload extends JsonValue>(schema: SchemaInput<JsonValue>): SchemaInput<TTypedPayload> {
	return schema as SchemaInput<TTypedPayload>;
}
