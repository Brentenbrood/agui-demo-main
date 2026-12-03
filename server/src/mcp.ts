import { McpServer } from '@modelcontextprotocol/sdk/server/mcp';
import { registerListProducts } from './mcp-tools/list-products';
import { registerSearchProducts } from './mcp-tools/search-products';
import { registerGetProduct } from './mcp-tools/get-product';

/**
 * Creates a fresh MCP server exposing the product tools.
 * Stateless: a new server is created per HTTP request (see index.ts).
 */
export function createMcpServer(): McpServer {
    const server = new McpServer({ name: 'product-server', version: '1.0.0' });
    registerListProducts(server);
    registerSearchProducts(server);
    registerGetProduct(server);
    return server;
}
