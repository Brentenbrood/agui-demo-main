import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideCopilotChatLabels, provideCopilotKit } from '@copilotkit/angular';
import { HttpAgent } from '@ag-ui/client';

// AG-UI agent die via SSE praat met de Node server (die MCP + OpenCode/Azure gebruikt).
// Relatief aan de <base href>, zodat dezelfde build lokaal, in Docker en in een
// VibeCheck-preview onder /<session-id>/ werkt.
const productAgent = new HttpAgent({
    url: new URL('agui', document.baseURI).toString(),
});

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        provideCopilotKit({
            selfManagedAgents: {
                default: productAgent,
            },
        }),
        provideCopilotChatLabels({
            welcomeMessageText: 'Vraag om producten, bv. “toon alle hoodies” of “product 3”.',
            chatInputPlaceholder: 'Zoek producten of vraag om cards/tabel…',
        }),
    ],
};
