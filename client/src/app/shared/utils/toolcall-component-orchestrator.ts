import { ComponentName, TOOL_NAMES, ToolName } from './toolcall-component-orchestrator.model';
import type { ViewMode } from '../models/product-state';

export function isToolName(value: string): value is ToolName {
    return (TOOL_NAMES as readonly string[]).includes(value);
}

export function getComponentForToolCall(
    toolCalled: string,
    resultCount: number,
    viewMode: ViewMode = 'auto'
): ComponentName | undefined {
    if (viewMode === 'cards') return ComponentName.ProductCard;
    if (viewMode === 'table') return ComponentName.ProductTable;

    if (!isToolName(toolCalled)) {
        // Geen tool bekend: cards bij weinig items, anders tabel
        if (resultCount <= 0) return undefined;
        return resultCount <= 6 ? ComponentName.ProductCard : ComponentName.ProductTable;
    }

    switch (toolCalled) {
        case 'get_product': {
            return ComponentName.ProductCard;
        }
        case 'list_products':
        case 'search_products': {
            return resultCount <= 6 ? ComponentName.ProductCard : ComponentName.ProductTable;
        }
        default: {
            return undefined;
        }
    }
}
