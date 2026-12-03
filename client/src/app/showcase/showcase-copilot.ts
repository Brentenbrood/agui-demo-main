import { computed, inject } from '@angular/core';
import { connectAgentContext, registerFrontendTool } from '@copilotkit/angular';
import { z } from 'zod';
import { viewModeSchema } from '../shared/models/product-state';
import { ShowcaseStore } from './showcase.store';

/** Context + frontend tools voor de product-showcase (zoals dashboard-copilot in de andere demo). */
export function connectShowcaseToCopilot(): void {
    const store = inject(ShowcaseStore);

    connectAgentContext(
        computed(() => ({
            description: 'Huidige product-showcase state (laatste zoekresultaat en weergave)',
            value: JSON.stringify({
                productCount: store.products().length,
                productNames: store.products().slice(0, 12).map((p) => p.name),
                lastQuery: store.lastQuery(),
                lastToolName: store.lastToolName(),
                viewMode: store.viewMode(),
            }),
        })),
    );

    registerFrontendTool({
        name: 'set_view_mode',
        description:
            'Zet de productweergave: auto (kies op aantal), cards (kaarten), of table (tabel).',
        parameters: z.object({
            mode: viewModeSchema.describe('auto | cards | table'),
        }),
        handler: async ({ mode }) => {
            store.setViewMode(mode);
            return { ok: true, mode, productCount: store.products().length };
        },
    });
}
