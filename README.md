# agui-demo — Productshowcase met chat

Zoek producten via een chat. De assistent kiest een tool, haalt data uit een database, werkt het scherm bij (kaarten of tabel) en legt kort uit wat er gevonden is.

**Doel:** laten zien hoe chat, tools, gedeelde state en UI samenwerken via **AG-UI**, **MCP** en (optioneel) **OpenCode Go / DeepSeek Flash** of **Azure OpenAI**.

## Stack

| Onderdeel | Rol | URL |
|---|---|---|
| **Client** (Angular 22 + CopilotKit) | Chat en productweergave | http://localhost:4201 |
| **Server** (Node / Express) | AG-UI agent en MCP-endpoint | http://localhost:3001 |
| **Postgres** (Prisma) | Productdata (8 voorbeeldproducten) | `5432` |
| **Elasticsearch + Kibana** | Logging van MCP-calls (demo) | `9200` / `5601` |

## Hoe het werkt

**Chat → server → state terug → store → scherm.**

```mermaid
sequenceDiagram
    actor U as Gebruiker
    participant C as Client
    participant S as Server (/agui)
    participant M as MCP-tools (/mcp)
    participant DB as Postgres

    U->>C: “toon alle hoodies”
    C->>S: POST /agui (bericht + schermcontext + frontend tools)
    S->>S: LLM of vaste regels kiest een tool
    S->>M: search_products("hoodies")
    M->>DB: zoeken
    DB-->>S: producten
    S-->>C: STATE_SNAPSHOT (producten, viewMode, …)
    S-->>C: TEXT_MESSAGE_* (chatantwoord)
    C->>U: kaarten of tabel
```

De server streamt AG-UI events over SSE: `RUN_STARTED`, `TOOL_CALL_*`, `STATE_SNAPSHOT`, `TEXT_MESSAGE_*` en `RUN_FINISHED` (of `RUN_ERROR`).

## Client

| Onderdeel | Rol |
|---|---|
| `App` (`app.ts`) | De spil. Toont chat en weergave, leest `isRunning()` voor “Bezig…”, en geeft elke snapshot door aan de store. |
| `ShowcaseStore` | Eén signal met de state (producten, `viewMode`, `lastQuery`, `lastToolName`). Zod-gevalideerd en bewaard in `localStorage`, dus het resultaat overleeft een refresh. |
| `ProductCard` / `ProductTable` | Simpele presentatiecomponenten met alleen een `input()`. |
| `getComponentForToolCall` | Kiest cards of tabel: `viewMode` wint; bij `auto` geeft `get_product` een kaart en zoeken/lijst kaarten tot 6 resultaten, daarboven een tabel. |

**CopilotKit-onderdelen**

| Onderdeel | Wat het doet |
|---|---|
| `provideCopilotKit({ selfManagedAgents })` | Registreert de `HttpAgent` naar `/agui` (zelf beheerd, geen CopilotKit-cloud). |
| `<copilot-chat>` | De kant-en-klare chat-UI. |
| `injectAgentStore` | Geeft `isRunning()`, `state()` en event-subscriptions. |
| `connectAgentContext` | Stuurt mee wat er nu op het scherm staat, zodat het model weet wat de gebruiker ziet. |
| `registerFrontendTool('set_view_mode')` | Laat de assistent in de browser de weergave wisselen (“toon als tabel”). |

Context gaat van scherm naar agent, een frontend tool laat de agent het scherm aansturen, en de snapshot brengt het resultaat terug.

## Server

| Onderdeel | Rol |
|---|---|
| `index.ts` | Express: `POST /agui` (SSE), `/mcp` (stateless MCP) en `/health`. |
| `agent.ts` | Regisseur: kiest de route (LLM of regels), voert de tool uit, bouwt en valideert de state, stuurt snapshot en antwoord. |
| `mcp-tools/` | `list_products`, `search_products`, `get_product`. |
| `services/product-service.ts` | Zoeklogica en Prisma-queries. |
| `llm/` | LLM-client (OpenCode Go, Azure OpenAI of Ollama), tool-definities en de scripted fallback. |
| `tool-logger.ts` | Logt elke MCP-call (duur, aantal resultaten, fouten) naar stdout en Elasticsearch. |

Bij een LLM-keuze zijn er twee soorten tools: **MCP-tools** voert de server zelf uit, **frontend tools** (zoals `set_view_mode`) worden alleen als events doorgestuurd en door de browser uitgevoerd.

## Met of zonder LLM

| | Zonder LLM (scripted) | Met LLM (OpenCode Go, Azure OpenAI of Ollama) |
|---|---|---|
| Toolkeuze | Vaste regels (`product 3` → `get_product`, zoekterm → `search_products`) | Het model kiest tool en argumenten, met schermcontext |
| Antwoord | Templatezin | Korte Nederlandse samenvatting |
| Kosten | Geen | OpenCode Go/Azure: 1–2 calls per vraag · Ollama: gratis, lokaal |

Welke route actief is zie je in de serverlog: `LLM: OpenCode Go (…)`, `LLM: Azure OpenAI (…)`, `LLM: Ollama (…)` of `not configured`.

### OpenCode Go met DeepSeek V4.1 Flash

De server gebruikt de OpenAI-compatibele OpenCode Go-endpoint, net als de
CopilotKit-demo. Maak een key aan op <https://opencode.ai/console> en zet in `.env`:

```bash
OPENCODE_API_KEY=oc_sk_...
OPENCODE_MODEL=deepseek-v4.1-flash     # DeepSeek V4.1 Flash 1017
# OPENCODE_BASE_URL=https://opencode.ai/inference/go/openai/v1
```

`OPENCODE_MODEL` accepteert elk model-id van
`https://opencode.ai/inference/go/v1/models`. Zonder `LLM_PROVIDER` wint
OpenCode Go zodra `OPENCODE_API_KEY` gezet is; met `LLM_PROVIDER=opencode` is de
provider expliciet. De server stuurt een `x-opencode-session`-header mee, zoals
Go verwacht.

### Lokaal met Ollama (bijv. Qwen)

```bash
ollama pull qwen2.5:7b    # model met tool calling (ook: qwen3:8b)
ollama serve
```

Zet in `.env`: `LLM_PROVIDER=ollama` en `OLLAMA_MODEL` (verplicht, bv. `qwen3:4b`); optioneel `OLLAMA_BASE_URL`. In Docker bereikt de server Ollama via `host.docker.internal:11434`; lokaal via `localhost:11434`. Kleinere modellen kiezen minder betrouwbaar tools; zonder tool-call valt de agent terug op de scripted regels.

## Gedeelde state

Client en server delen één Zod-vorm, zodat UI en agent het eens zijn over wat er op het scherm staat:

`products` · `lastQuery` · `lastToolName` · `viewMode` (`auto` | `cards` | `table`)

> **Let op:** dit is geen A2UI; de UI-keuze (kaarten of tabel) ligt vast in de client en de server stuurt alleen data.

## Starten

```bash
cp .env.example .env     # kies LLM_PROVIDER en vul OpenCode-, Azure- of Ollama-variabelen in
docker compose up -d --build
```

Zonder LLM-gegevens werkt de app ook, met de scripted fallback. De server gebruikt
de producten uit Postgres; zonder `DATABASE_URL` (of als de database niet
bereikbaar is) valt hij terug op dezelfde producten in het geheugen, zodat een
stateless preview blijft werken. Na wijzigingen in `.env`: `docker compose up -d --force-recreate server`.

- App: http://localhost:4201
- Health: http://localhost:3001/health
- Kibana: http://localhost:5601 (dashboard aanmaken: `node kibana/create-dashboard.mjs`)

**Lokaal ontwikkelen:** `docker compose up -d postgres elasticsearch`, zet `DATABASE_URL=postgresql://app:app@localhost:5432/products` in `.env`, en draai daarna `npm run db:migrate && npm run db:seed && npm run dev` in `server/` en `npm start` in `client/`.

**Probeer:** “toon alle hoodies” · “product 3” · “toon als tabel” (tabel/cards-wissel werkt met een LLM)

## Aandachtspunten (het is een demo)

- De client praat via de relatieve `/agui`-URL met de server: lokaal proxyt de Angular dev-server, in Docker nginx en in een VibeCheck-preview de preview-proxy. CORS staat open (`*`) en er is geen authenticatie.
- Elasticsearch draait zonder security. Zet dit aan voordat je het elders draait.
- Het antwoord wordt in stukjes gestreamd door de server (gesimuleerd), niet token voor token door het model.
- Het model kiest één keer tools; er is geen vervolgronde.
- `viewMode` kan door zowel de frontend tool als de server-snapshot worden gezet.
- Producten zonder voorraad worden wél getoond, met de melding “Niet op voorraad”.
- Secrets horen in `.env` (staat in `.gitignore`); commit alleen `.env.example`.