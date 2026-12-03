import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    inject,
    OnDestroy,
} from '@angular/core';
import { CopilotChat, injectAgentStore } from '@copilotkit/angular';
import { ProductCardComponent } from './product-card/product-card';
import { ProductTableComponent } from './product-table/product-table';
import { getComponentForToolCall } from './shared/utils/toolcall-component-orchestrator';
import { ComponentName } from './shared/utils/toolcall-component-orchestrator.model';
import { connectShowcaseToCopilot } from './showcase/showcase-copilot';
import { ShowcaseStore } from './showcase/showcase.store';

@Component({
    selector: 'app-root',
    imports: [CopilotChat, ProductCardComponent, ProductTableComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App implements OnDestroy {
    protected readonly ComponentName = ComponentName;
    private readonly agentStore = injectAgentStore('default');
    protected readonly showcase = inject(ShowcaseStore);

    protected readonly busy = computed(() => this.agentStore().isRunning());
    protected readonly items = this.showcase.products;

    protected readonly component = computed(() =>
        getComponentForToolCall(
            this.showcase.lastToolName(),
            this.items().length,
            this.showcase.viewMode()
        )
    );

    private readonly toolCall$ = this.agentStore().agent.subscribe({
        onToolCallEndEvent: ({ toolCallName, toolCallArgs }) => {
            console.log(`[tool] ${toolCallName}`, toolCallArgs);
        },
    });

    constructor() {
        connectShowcaseToCopilot();

        // AG-UI STATE_SNAPSHOT → Zod store (+ localStorage persist via effect in store).
        effect(() => {
            const raw = this.agentStore().state();
            if (raw && typeof raw === 'object' && 'products' in (raw as object)) {
                this.showcase.applySnapshot(raw);
            }
        });
    }

    ngOnDestroy(): void {
        this.toolCall$.unsubscribe();
    }
}
