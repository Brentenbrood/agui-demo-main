/** Tool-namen zoals de MCP server ze registreert (zie server/src/mcp-tools). */
export const TOOL_NAMES = ['list_products', 'search_products', 'get_product'] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

/** Namen van de Angular components die een tool-resultaat kunnen tonen. */
export enum ComponentName {
    ProductCard = 'app-product-card',
    ProductTable = 'app-product-table',
}
