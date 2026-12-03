export type McpToolName = 'list_products' | 'search_products' | 'get_product';

export interface ScriptedToolPick {
    tool: McpToolName;
    args: Record<string, unknown>;
}

/**
 * Fallback zonder Azure: kiest één MCP-tool via eenvoudige regels.
 * Zelfde gedrag als de oude regex-picker.
 */
export function pickToolForQuery(query: string): ScriptedToolPick {
    const q = query.toLowerCase().trim();

    const idMatch = q.match(/\b(?:product|id)\s*#?(\d+)\b/) ?? q.match(/^#?(\d+)$/);
    if (idMatch) {
        return { tool: 'get_product', args: { query: idMatch[1] } };
    }

    // Alleen list_products als er geen concrete zoekterm overblijft (“toon alle producten”).
    // “toon alle hoodies” → search_products.
    const filler = /^(all|alles|alle|list|show|toon|tonen|everything|collectie|producten|product|de|het|een|the)$/;
    const tokens = q.split(/\W+/).filter(Boolean);
    const meaningful = tokens.filter((t) => !filler.test(t));
    if (!q || meaningful.length === 0) {
        return { tool: 'list_products', args: {} };
    }

    return { tool: 'search_products', args: { query: meaningful.join(' ') } };
}
