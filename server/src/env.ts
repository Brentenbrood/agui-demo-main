import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Lokaal: laad root/.env of server/.env vóór de andere modules importeren.
// In Docker injecteert compose de vars.
const here = fileURLToPath(new URL('.', import.meta.url)); // .../src of .../dist
const serverRoot = resolve(here, '..');
const repoRoot = resolve(serverRoot, '..');
loadEnv({ path: resolve(repoRoot, '.env') });
loadEnv({ path: resolve(serverRoot, '.env') });
