import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp';
import { z } from 'zod';
import { searchProducts } from '../services/product-service';
import { withToolLogging } from '../tool-logger';

export function registerSearchProducts(server: McpServer): void {
    server.registerTool(
        'search_products',
        {
            title: 'Search products',
            description: 'Filter op zoekterm (naam/categorie). Niet voor “alles” → list_products.',
            inputSchema: {
                query: z.string().describe("Zoekterm, bv. 'rugzak' of 'hoodie'"),
            },
        },
        withToolLogging('search_products', async ({ query }: { query: string }) => ({
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(await searchProducts(query)),
                },
            ],
        }))
    );
}
