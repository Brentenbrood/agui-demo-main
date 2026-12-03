import { randomUUID } from 'node:crypto';
import type { RunAgentInput } from '@ag-ui/core';
import { Client } from '@modelcontextprotocol/sdk/client/index';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { getLlmClient, type LlmClient } from './llm/llm-client';
import { pickToolForQuery } from './llm/scripted-picker';
import { aguiToolsToOpenAI, MCP_CHAT_TOOLS, MCP_TOOL_NAMES } from './llm/tool-defs';
import {
    parseProducts,
    parseShowcaseState,
    showcaseStateSchema,
    type ShowcaseState,
    type ViewMode,
} from './shared/product-state';

/** Een AG-UI event zoals we het naar de client sturen. */
export type AguiEvent = { type: string } & Record<string, unknown>;

export interface AgentRunOptions {
    input: Partial<RunAgentInput> & {
        messages?: Array<{ id?: string; role: string; content?: unknown }>;
        tools?: Array<{ name: string; description?: string; parameters?: unknown }>;
        context?: Array<{ description: string; value: string }>;
        state?: unknown;
    };
    send: (event: AguiEvent) => void;
    mcpUrl: string;
}

const SYSTEM_PROMPT = `Je bent een productassistent voor een webshop-showcase.
Gebruik MCP-tools om producten op te zoeken. Antwoord kort in het Nederlands.
Als de gebruiker cards/tabel/weergave vraagt, gebruik set_view_mode.
Houd rekening met de ambient context (huidige showcase-state) als die er is.`;

interface ExecutedTool {
    name: string;
    args: Record<string, unknown>;
    resultText: string;
    products?: ReturnType<typeof parseProducts>;
    viewMode?: ViewMode;
}

/**
 * AG-UI product-agent.
 * - Met LLM (Azure OpenAI of Ollama): LLM kiest tools (MCP + client frontend tools).
 * - Zonder LLM: scripted regex-picker (zelfde gedrag als voorheen).
 */
export async function runProductAgent({ input, send, mcpUrl }: AgentRunOptions): Promise<void> {
    const threadId = input.threadId ?? randomUUID();
    const runId = input.runId ?? randomUUID();

    const lastUser = [...(input.messages ?? [])].reverse().find((m) => m.role === 'user');
    const query = typeof lastUser?.content === 'string' ? lastUser.content : '';

    const prev = parseShowcaseState(input.state);
    let state: ShowcaseState = { ...prev };

    send({ type: 'RUN_STARTED', threadId, runId });

    const mcp = new Client({ name: 'agui-agent', version: '1.0.0' });
    try {
        await mcp.connect(new StreamableHTTPClientTransport(new URL(mcpUrl)));

        const llm = getLlmClient();
        const executed = llm
            ? await runWithLlm({ llm, input, query, send, mcp })
            : await runScripted({ query, send, mcp });

        for (const step of executed) {
            if (step.products) {
                state = {
                    ...state,
                    products: step.products,
                    lastQuery: query,
                    lastToolName: step.name,
                };
            }
            if (step.viewMode) {
                state = { ...state, viewMode: step.viewMode, lastToolName: step.name };
            }
        }

        state = showcaseStateSchema.parse(state);
        send({ type: 'STATE_SNAPSHOT', snapshot: state });
        emitText(send, scriptedReply(query, state.products));
        send({ type: 'RUN_FINISHED', threadId, runId });
    } catch (err) {
        send({
            type: 'RUN_ERROR',
            message: err instanceof Error ? err.message : String(err),
        });
    } finally {
        await mcp.close().catch(() => {});
    }
}

async function runScripted({
    query,
    send,
    mcp,
}: {
    query: string;
    send: (e: AguiEvent) => void;
    mcp: Client;
}): Promise<ExecutedTool[]> {
    const { tool: toolName, args } = pickToolForQuery(query || 'all');
    return [await executeMcpTool({ toolName, args, send, mcp })];
}

async function runWithLlm({
    llm,
    input,
    query,
    send,
    mcp,
}: {
    llm: LlmClient;
    input: AgentRunOptions['input'];
    query: string;
    send: (e: AguiEvent) => void;
    mcp: Client;
}): Promise<ExecutedTool[]> {
    const { client, model } = llm;
    const tools = [...MCP_CHAT_TOOLS, ...aguiToolsToOpenAI(input.tools)];

    const messages: ChatCompletionMessageParam[] = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...contextToMessages(input.context),
        { role: 'user', content: query || 'Toon alle producten' },
    ];

    const completion = await client.chat.completions.create({
        model,
        messages,
        tools,
        tool_choice: 'auto',
    });

    const msg = completion.choices[0]?.message;
    const toolCalls = msg?.tool_calls ?? [];
    if (toolCalls.length === 0) {
        // Geen tool: fallback search/list via scripted
        return runScripted({ query, send, mcp });
    }

    const executed: ExecutedTool[] = [];
    for (const call of toolCalls) {
        if (call.type !== 'function') continue;
        const name = call.function.name;
        const args = safeParseArgs(call.function.arguments);

        if (MCP_TOOL_NAMES.has(name)) {
            executed.push(await executeMcpTool({ toolName: name, args, send, mcp, toolCallId: call.id }));
            continue;
        }

        // Frontend / client tool (bv. set_view_mode): emit events; client handler past UI aan.
        const toolCallId = call.id ?? randomUUID();
        emitToolCall(send, toolCallId, name, args);
        const viewMode =
            name === 'set_view_mode' && typeof args['mode'] === 'string'
                ? (args['mode'] as ViewMode)
                : undefined;
        const resultText = JSON.stringify({ ok: true, ...(viewMode ? { mode: viewMode } : args) });
        send({
            type: 'TOOL_CALL_RESULT',
            messageId: randomUUID(),
            toolCallId,
            content: resultText,
            role: 'tool',
        });
        executed.push({ name, args, resultText, viewMode });
    }

    return executed;
}

async function executeMcpTool({
    toolName,
    args,
    send,
    mcp,
    toolCallId = randomUUID(),
}: {
    toolName: string;
    args: Record<string, unknown>;
    send: (e: AguiEvent) => void;
    mcp: Client;
    toolCallId?: string;
}): Promise<ExecutedTool> {
    emitToolCall(send, toolCallId, toolName, args);

    const result = await mcp.callTool({ name: toolName, arguments: args });
    const first = result.content as Array<{ type: string; text?: string }> | undefined;
    const text = first?.[0]?.text ?? '[]';

    send({
        type: 'TOOL_CALL_RESULT',
        messageId: randomUUID(),
        toolCallId,
        content: text,
        role: 'tool',
    });

    return {
        name: toolName,
        args,
        resultText: text,
        products: parseProducts(text),
    };
}

function emitToolCall(
    send: (e: AguiEvent) => void,
    toolCallId: string,
    toolCallName: string,
    args: Record<string, unknown>
): void {
    send({ type: 'TOOL_CALL_START', toolCallId, toolCallName });
    send({ type: 'TOOL_CALL_ARGS', toolCallId, delta: JSON.stringify(args) });
    send({ type: 'TOOL_CALL_END', toolCallId });
}

function contextToMessages(
    context: Array<{ description: string; value: string }> | undefined
): ChatCompletionMessageParam[] {
    if (!context?.length) return [];
    const body = context.map((c) => `${c.description}: ${c.value}`).join('\n');
    return [{ role: 'system', content: `Ambient context:\n${body}` }];
}

function scriptedReply(query: string, products: ShowcaseState['products']): string {
    if (products.length === 0) {
        return `Ik heb helaas geen producten gevonden voor "${query}".`;
    }
    return `Ik heb ${products.length} product${products.length === 1 ? '' : 'en'} gevonden: ${products
        .map((p) => `${p.name} (€${p.price.toFixed(2)}${p.inStock ? '' : ', niet op voorraad'})`)
        .join(', ')}.`;
}

function emitText(send: (e: AguiEvent) => void, reply: string): void {
    const messageId = randomUUID();
    send({ type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' });
    send({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta: reply });
    send({ type: 'TEXT_MESSAGE_END', messageId });
}

function safeParseArgs(raw: string | undefined): Record<string, unknown> {
    if (!raw) return {};
    try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {};
    } catch {
        return {};
    }
}
