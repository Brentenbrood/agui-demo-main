import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp';
import { listProducts } from '../services/product-service';
import { withToolLogging } from '../tool-logger';

export function registerListProducts(server: McpServer): void {
    server.registerTool(
        'list_products',
        {
            title: 'List products',
            description: 'Alle producten. Gebruik bij “toon alles”.',
            inputSchema: {},
        },
        withToolLogging('list_products', async () => ({
            content: [{ type: 'text', text: JSON.stringify(await listProducts()) }],
        }))
    );
}
