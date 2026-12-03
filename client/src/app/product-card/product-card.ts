import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import type { Product } from '../shared/models/product-state';

export type { Product };

@Component({
    selector: 'app-product-card',
    imports: [CurrencyPipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './product-card.html',
    styleUrl: './product-card.scss',
})
export class ProductCardComponent {
    readonly product = input<Product | null | undefined>(null);
}
