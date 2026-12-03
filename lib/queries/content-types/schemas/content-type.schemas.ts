import { codenameOf, jsonValueSchema, kontentUuidSchema } from "@kontent-ai/core-sdk/schema";
import * as z from "@zod/mini";
import type { ContentTypeCodenameOf } from "../../../models/codename.models.js";
import type { DeliveryClientSchema } from "../../../models/core.models.js";
import { paginationSchema } from "../../../models/pagination.schemas.js";

const contentTypeElementOptionSchema = z.readonly(
	z.object({
		name: z.string(),
		codename: codenameOf(),
	}),
);

/**
 * A content type element of the given type. Properties not listed in `shape` are kept as JSON values.
 */
const typeElementSchema = <const TType extends string, const TShape extends z.core.$ZodLooseShape>(type: TType, shape: TShape) =>
	z.readonly(
		z.catchall(
			z.object({
				type: z.literal(type),
				name: z.string(),
				...shape,
			}),
			jsonValueSchema,
		),
	);

export const contentTypeAnyElementSchema = z.discriminatedUnion("type", [
	typeElementSchema("text", {}),
	typeElementSchema("number", {}),
	typeElementSchema("rich_text", {}),
	typeElementSchema("multiple_choice", { options: z.readonly(z.array(contentTypeElementOptionSchema)) }),
	typeElementSchema("date_time", {}),
	typeElementSchema("asset", {}),
	typeElementSchema("taxonomy", { taxonomy_group: z.string() }),
	typeElementSchema("url_slug", {}),
	typeElementSchema("modular_content", {}),
	typeElementSchema("custom", {}),
]);

export const contentTypeSchema = <
	TSchema extends DeliveryClientSchema,
	TCodename extends ContentTypeCodenameOf<TSchema> = ContentTypeCodenameOf<TSchema>,
>() =>
	z.readonly(
		z.object({
			system: z.readonly(
				z.object({
					id: kontentUuidSchema,
					name: z.string(),
					codename: codenameOf<TCodename>(),
					last_modified: z.iso.datetime(),
				}),
			),
			elements: z.readonly(z.record(z.string(), contentTypeAnyElementSchema)),
		}),
	);

export const listContentTypesSchema = <TSchema extends DeliveryClientSchema>() =>
	z.readonly(
		z.object({
			types: z.readonly(z.array(contentTypeSchema<TSchema>())),
			...paginationSchema.shape,
		}),
	);

export const contentTypeElementSchema = () =>
	z.readonly(
		z.intersection(
			contentTypeAnyElementSchema,
			z.readonly(
				z.object({
					// Required only for the endpoint `types/{type}/elements/{element}`
					codename: codenameOf(),
				}),
			),
		),
	);
