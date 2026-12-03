import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp';
import { z } from 'zod';
import { findProduct } from '../services/product-service';
import { withToolLogging } from '../tool-logger';

export function registerGetProduct(server: McpServer): void {
    server.registerTool(
        'get_product',
        {
            title: 'Get product',
            description: 'Eén product op id of naam.',
            inputSchema: {
                query: z.string().describe("Id of naam, bv. 'hoodie' of '1'"),
            },
        },
        withToolLogging('get_product', async ({ query }: { query: string }) => {
            const product = await findProduct(query);
            if (!product) {
                return {
                    isError: true,
                    content: [
                        {
                            type: 'text',
                            text: `Geen product gevonden voor "${query}"`,
                        },
                    ],
                };
            }
            // Ook out-of-stock teruggeven zodat de UI het product kan tonen.
            return {
                content: [{ type: 'text', text: JSON.stringify(product) }],
            };
        })
    );
}
