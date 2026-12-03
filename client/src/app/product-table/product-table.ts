import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import type { Product } from '../product-card/product-card';

@Component({
    selector: 'app-product-table',
    imports: [CurrencyPipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './product-table.html',
    styleUrl: './product-table.scss',
})
export class ProductTableComponent {
    readonly products = input<Product[]>([]);
}
