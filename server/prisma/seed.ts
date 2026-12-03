import { products } from '../src/data/products';
import { prisma } from '../src/db';

/**
 * Vult de products-tabel met de producten uit src/data/products.ts.
 * De ids komen uit het bestand (1, 2, 3, ...), dus de seed is veilig om meerdere keren te draaien.
 * Daarna zetten we de id-sequence op het hoogste id, zodat nieuwe producten niet botsen.
 */
async function main(): Promise<void> {
    await prisma.$transaction(
        products.map((product) =>
            prisma.product.upsert({
                where: { id: product.id },
                create: product,
                update: product,
            })
        )
    );
    await prisma.$queryRaw`SELECT setval(pg_get_serial_sequence('products', 'id'), (SELECT MAX(id) FROM products))`;
    console.log(`${products.length} producten geseeded`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
