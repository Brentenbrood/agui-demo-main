/**
 * Azure OpenAI settings (zelfde env-vars als agentic-sales).
 * Wordt gelezen uit process.env; bij lokale dev laadt index.ts dotenv.
 */

export interface AzureOpenAIConfig {
    apiKey: string;
    endpoint: string;
    model: string;
    apiVersion: string;
    /** Resource-naam uit de hostname van AZURE_OPENAI_ENDPOINT. */
    resourceName: string;
}

function required(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`${name} is required`);
    }
    return value;
}

/** True als de minimale Azure OpenAI env-vars gezet zijn. */
export function hasAzureOpenAI(): boolean {
    return Boolean(
        process.env.AZURE_OPENAI_API_KEY?.trim() &&
            process.env.AZURE_OPENAI_ENDPOINT?.trim() &&
            process.env.AZURE_OPENAI_MODEL?.trim()
    );
}

/**
 * Leest en valideert Azure OpenAI config.
 * Gooit als key, endpoint of model ontbreekt, of endpoint geen hostname heeft.
 */
export function getAzureOpenAIConfig(): AzureOpenAIConfig {
    const apiKey = required('AZURE_OPENAI_API_KEY');
    const endpoint = required('AZURE_OPENAI_ENDPOINT');
    const model = required('AZURE_OPENAI_MODEL');
    const apiVersion = process.env.AZURE_OPENAI_MODEL_VERSION?.trim() || '2024-12-01-preview';

    let resourceName: string;
    try {
        [resourceName] = new URL(endpoint).hostname.split('.');
    } catch {
        throw new Error('AZURE_OPENAI_ENDPOINT must be a valid URL');
    }
    if (!resourceName) {
        throw new Error('AZURE_OPENAI_ENDPOINT must include a resource hostname');
    }

    return { apiKey, endpoint, model, apiVersion, resourceName };
}
