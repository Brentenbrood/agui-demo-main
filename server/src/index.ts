import './env';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import { EventEncoder } from '@ag-ui/encoder';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp';
import { getLlmClient } from './llm/llm-client';
import { createMcpServer } from './mcp';
import { runProductAgent, type AguiEvent } from './agent';

const PORT = Number(process.env.PORT ?? 3001);
const MCP_URL = `http://localhost:${PORT}/mcp`;

const app = express();

app.use(
    cors({
        origin: '*',
        allowedHeaders: ['Content-Type', 'Accept', 'mcp-session-id', 'mcp-protocol-version'],
        exposedHeaders: ['mcp-session-id'],
    })
);
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
    res.json({ ok: true });
});

/**
 * MCP endpoint (Streamable HTTP, stateless).
 * Een nieuwe MCP server + transport per request.
 */
app.all('/mcp', async (req: Request, res: Response) => {
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
    });

    res.on('close', () => {
        transport.close();
        server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
});

/**
 * AG-UI endpoint: POST een RunAgentInput, ontvang een SSE stream van AG-UI events.
 */
app.post('/agui', async (req: Request, res: Response) => {
    const encoder = new EventEncoder({ accept: 'text/event-stream' });

    res.writeHead(200, {
        'Content-Type': encoder.getContentType(),
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
    });

    const send = (event: AguiEvent) => {
        res.write(encoder.encodeSSE(event as Parameters<EventEncoder['encodeSSE']>[0]));
    };

    try {
        await runProductAgent({ input: req.body, send, mcpUrl: MCP_URL });
    } catch (err) {
        send({ type: 'RUN_ERROR', message: String(err) });
    } finally {
        res.end();
    }
});

app.use((_req, res) => {
    res.status(404).send('Not found');
});

app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    console.error(err);
    if (!res.headersSent) res.status(500).send('Internal error');
});

app.listen(PORT, () => {
    console.log(`Server draait op http://localhost:${PORT}`);
    console.log(`  MCP:    ${MCP_URL}`);
    console.log(`  AG-UI:  http://localhost:${PORT}/agui (SSE)`);
    const llm = getLlmClient();
    console.log(
        llm
            ? `  LLM:    ${llm.label}`
            : '  LLM:    not configured, scripted fallback (copy .env.example → .env)'
    );
});
