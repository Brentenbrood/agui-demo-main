import { z } from 'zod';

/** Spiegel van server/src/shared/product-state.ts — AG-UI STATE_SNAPSHOT. */
export const productSchema = z.object({
    id: z.number(),
    name: z.string(),
    price: z.number(),
    currency: z.string(),
    description: z.string(),
    imageUrl: z.string(),
    inStock: z.boolean(),
});

export type Product = z.infer<typeof productSchema>;

export const viewModeSchema = z.enum(['auto', 'cards', 'table']);
export type ViewMode = z.infer<typeof viewModeSchema>;

export const showcaseStateSchema = z.object({
    products: z.array(productSchema).default([]),
    lastQuery: z.string().optional(),
    lastToolName: z.string().optional(),
    viewMode: viewModeSchema.default('auto'),
});

export type ShowcaseState = z.infer<typeof showcaseStateSchema>;

export function parseShowcaseState(raw: unknown): ShowcaseState {
    const parsed = showcaseStateSchema.safeParse(raw ?? {});
    if (parsed.success) return parsed.data;
    return showcaseStateSchema.parse({ products: [] });
}
