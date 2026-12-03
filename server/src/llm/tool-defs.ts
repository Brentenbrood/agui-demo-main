import type { ChatCompletionTool } from 'openai/resources/chat/completions';

type FnTool = Extract<ChatCompletionTool, { type: 'function' }>;

const emptyParams = { type: 'object', properties: {}, additionalProperties: false } as const;
const queryParams = {
    type: 'object',
    properties: { query: { type: 'string' } },
    required: ['query'],
    additionalProperties: false,
} as const;

function mcpTool(name: string, description: string, parameters: Record<string, unknown>): FnTool {
    return { type: 'function', function: { name, description, parameters } };
}

/** MCP product-tools in OpenAI function-calling formaat. */
export const MCP_CHAT_TOOLS: FnTool[] = [
    mcpTool('list_products', 'Alle producten. Gebruik bij “toon alles”.', emptyParams),
    mcpTool(
        'search_products',
        'Filter op zoekterm (naam/categorie). Niet voor “alles”.',
        queryParams
    ),
    mcpTool('get_product', 'Eén product op id of naam.', queryParams),
];

export const MCP_TOOL_NAMES = new Set(MCP_CHAT_TOOLS.map((t) => t.function.name));

/** AG-UI Tool → OpenAI ChatCompletionTool. */
export function aguiToolsToOpenAI(
    tools: Array<{ name: string; description?: string; parameters?: unknown }> | undefined
): ChatCompletionTool[] {
    if (!tools?.length) return [];
    return tools
        .filter((t) => t.name && !MCP_TOOL_NAMES.has(t.name))
        .map((t) => ({
            type: 'function' as const,
            function: {
                name: t.name,
                description: t.description ?? t.name,
                parameters:
                    t.parameters && typeof t.parameters === 'object'
                        ? (t.parameters as Record<string, unknown>)
                        : { type: 'object', properties: {} },
            },
        }));
}
