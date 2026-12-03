import { randomUUID } from 'node:crypto';
import OpenAI, { AzureOpenAI } from 'openai';
import { getAzureOpenAIConfig, hasAzureOpenAI } from '../azure-config';

export interface LlmClient {
    client: OpenAI;
    model: string;
    label: string;
}

const OPENCODE_DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
const OPENCODE_DEFAULT_MODEL = 'deepseek-v4.1-flash';

/**
 * OpenCode Go spreekt de OpenAI Chat Completions API.
 * Go verwacht daarnaast een stabiele sessie-id per runtime.
 */
function openCodeClient(): LlmClient | null {
    const apiKey = process.env.OPENCODE_API_KEY?.trim();
    if (!apiKey) return null;

    const model = process.env.OPENCODE_MODEL?.trim() || OPENCODE_DEFAULT_MODEL;
    const baseURL = process.env.OPENCODE_BASE_URL?.trim() || OPENCODE_DEFAULT_BASE_URL;

    return {
        client: new OpenAI({
            baseURL,
            apiKey,
            defaultHeaders: {
                'User-Agent': 'agui-product-showcase/1.0',
                'x-opencode-session': `ses_${randomUUID().replaceAll('-', '')}`,
            },
        }),
        model,
        label: `OpenCode Go (${model})`,
    };
}

/**
 * Kiest de LLM-provider.
 * - LLM_PROVIDER=opencode: OpenCode Go (standaard DeepSeek V4.1 Flash).
 * - LLM_PROVIDER=ollama: lokale Ollama via de OpenAI-compatibele /v1 API.
 * - Anders: Azure OpenAI als die geconfigureerd is.
 * - Zonder LLM_PROVIDER maar met OPENCODE_API_KEY: OpenCode Go.
 * - Geen van beide: null (scripted fallback).
 */
export function getLlmClient(): LlmClient | null {
    const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();

    if (provider === 'none') return null;

    if (provider === 'opencode' || (!provider && process.env.OPENCODE_API_KEY?.trim())) {
        const client = openCodeClient();
        if (!client) {
            console.warn(
                'LLM_PROVIDER=opencode zonder OPENCODE_API_KEY; scripted fallback actief.'
            );
            return null;
        }
        return client;
    }

    if (provider === 'ollama') {
        const model = process.env.OLLAMA_MODEL?.trim();
        if (!model) {
            throw new Error('OLLAMA_MODEL is required when LLM_PROVIDER=ollama');
        }
        return {
            client: new OpenAI({
                baseURL: process.env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434/v1',
                apiKey: 'ollama', // verplicht veld in de SDK; Ollama negeert het
            }),
            model,
            label: `Ollama (${model})`,
        };
    }

    if (hasAzureOpenAI()) {
        const config = getAzureOpenAIConfig();
        return {
            client: new AzureOpenAI({
                endpoint: config.endpoint,
                apiKey: config.apiKey,
                apiVersion: config.apiVersion,
                deployment: config.model,
            }),
            model: config.model,
            label: `Azure OpenAI (${config.model})`,
        };
    }

    return null;
}
