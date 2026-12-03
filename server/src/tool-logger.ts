import { randomUUID } from 'node:crypto';
import { Client } from '@elastic/elasticsearch';

/**
 * Logging van MCP tool calls.
 * - Elke call wordt als JSON naar stdout geschreven (altijd).
 * - Als ELASTICSEARCH_URL gezet is, worden de events gebufferd en via _bulk naar Elasticsearch gestuurd.
 * - Logging mag een tool call nooit blokkeren of laten falen: fouten worden alleen gelogd.
 */

const ES_URL = process.env.ELASTICSEARCH_URL;
const INDEX_PREFIX = process.env.TOOL_LOG_INDEX ?? 'mcp-tool-calls';
const FLUSH_INTERVAL_MS = 2000;
const MAX_BUFFER = 1000;
const MAX_BATCH = 100;

const es = ES_URL
    ? new Client({
          node: ES_URL,
          auth:
              process.env.ELASTICSEARCH_USERNAME && process.env.ELASTICSEARCH_PASSWORD
                  ? {
                        username: process.env.ELASTICSEARCH_USERNAME,
                        password: process.env.ELASTICSEARCH_PASSWORD,
                    }
                  : undefined,
      })
    : null;

const buffer: Array<Record<string, unknown>> = [];
let flushing = false;

async function flush(): Promise<void> {
    if (!es || flushing || buffer.length === 0) return;
    flushing = true;
    const batch = buffer.splice(0, MAX_BATCH);
    try {
        const operations = batch.flatMap((doc) => {
            const day = String(doc['@timestamp']).slice(0, 10).replaceAll('-', '.');
            return [{ index: { _index: `${INDEX_PREFIX}-${day}` } }, doc];
        });
        const res = await es.bulk({ operations });
        if (res.errors) console.error('[tool-logger] Elasticsearch weigerde sommige events');
    } catch (err) {
        console.error('[tool-logger] Verzenden naar Elasticsearch mislukt:', (err as Error).message);
    } finally {
        flushing = false;
    }
}

if (es) {
    setInterval(() => void flush(), FLUSH_INTERVAL_MS).unref();
}

function enqueue(doc: Record<string, unknown>): void {
    if (!es) return;
    if (buffer.length >= MAX_BUFFER) {
        // Liever events weggooien dan geheugen laten groeien als ES onbereikbaar is.
        buffer.shift();
    }
    buffer.push(doc);
    if (buffer.length >= MAX_BATCH) void flush();
}

function emit(doc: Record<string, unknown>): void {
    console.log(JSON.stringify(doc));
    enqueue(doc);
}

type ToolResultLike = { isError?: boolean; content?: Array<{ type: string; text?: string }> };

/** Telt het aantal resultaten als de tekst JSON is (array = aantal items, object = 1). */
function resultCount(result: ToolResultLike): number | undefined {
    const text = result.content?.[0]?.text;
    if (!text) return undefined;
    try {
        const parsed = JSON.parse(text);
        return Array.isArray(parsed) ? parsed.length : 1;
    } catch {
        return undefined;
    }
}

/**
 * Wikkelt een tool handler zodat elke call gelogd wordt.
 * De handler blijft ongewijzigd; fouten worden gelogd en opnieuw gegooid.
 */
export function withToolLogging<A, R extends ToolResultLike>(
    toolName: string,
    handler: (args: A, extra: unknown) => Promise<R>
): (args: A, extra: unknown) => Promise<R> {
    return async (args, extra) => {
        const callId = randomUUID();
        const started = performance.now();
        const base = {
            '@timestamp': new Date().toISOString(),
            service: 'product-mcp',
            call_id: callId,
            tool: { name: toolName, args },
        };
        try {
            const result = await handler(args, extra);
            emit({
                ...base,
                event: 'tool.call',
                duration_ms: Math.round(performance.now() - started),
                is_error: result.isError === true,
                result: { count: resultCount(result) },
            });
            return result;
        } catch (err) {
            emit({
                ...base,
                event: 'tool.error',
                duration_ms: Math.round(performance.now() - started),
                is_error: true,
                error: { message: (err as Error).message },
            });
            throw err;
        }
    };
}
