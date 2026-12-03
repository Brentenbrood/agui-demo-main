import { computed, effect, Injectable, signal } from '@angular/core';
import {
    parseShowcaseState,
    type Product,
    type ShowcaseState,
    type ViewMode,
} from '../shared/models/product-state';

const STORAGE_KEY = 'showcase.active';

const EMPTY: ShowcaseState = {
    products: [],
    viewMode: 'auto',
};

function load(): ShowcaseState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? parseShowcaseState(JSON.parse(raw)) : EMPTY;
    } catch {
        return EMPTY;
    }
}

@Injectable({ providedIn: 'root' })
export class ShowcaseStore {
    readonly active = signal<ShowcaseState>(load());
    readonly products = computed(() => this.active().products);
    readonly viewMode = computed(() => this.active().viewMode);
    readonly lastToolName = computed(() => this.active().lastToolName ?? '');
    readonly lastQuery = computed(() => this.active().lastQuery ?? '');

    constructor() {
        effect(() => {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.active()));
        });
    }

    /** Merge/replace vanuit AG-UI STATE_SNAPSHOT (Zod-validated). */
    applySnapshot(raw: unknown): void {
        this.active.set(parseShowcaseState(raw));
    }

    setViewMode(mode: ViewMode): void {
        this.active.update((s) => ({ ...s, viewMode: mode }));
    }

    setProducts(products: Product[], meta?: Partial<ShowcaseState>): void {
        this.active.update((s) => ({
            ...s,
            products,
            ...meta,
        }));
    }
}
