// Maakt de Kibana data view, visualisaties en het dashboard voor de MCP tool calls aan.
// Idempotent: bestaande objecten worden overschreven (overwrite=true).
//
// Gebruik (na `docker compose up -d`):
//   node kibana/create-dashboard.mjs
// Optioneel: KIBANA_URL=http://127.0.0.1:5601

const KIBANA = process.env.KIBANA_URL ?? 'http://127.0.0.1:5601';
const DATA_VIEW_ID = 'mcp-tool-calls';
const headers = { 'kbn-xsrf': 'true', 'Content-Type': 'application/json' };

const refs = [{ name: 'kibanaSavedObjectMeta.searchSourceJSON.index', type: 'index-pattern', id: DATA_VIEW_ID }];

function searchSource(query = '') {
    return JSON.stringify({
        query: { query, language: 'kuery' },
        filter: [],
        indexRefName: 'kibanaSavedObjectMeta.searchSourceJSON.index',
    });
}

const agg = (id, type, schema, params = {}) => ({ id, enabled: true, type, schema, params });
const countAgg = agg('1', 'count', 'metric');
const toolTerms = (id, schema = 'bucket') =>
    agg(id, 'terms', schema, { field: 'tool.name.keyword', size: 10, order: 'desc', orderBy: '1' });
const tableParams = {
    perPage: 10,
    showPartialRows: false,
    showMetricsAtAllLevels: false,
    showTotal: false,
    totalFunc: 'sum',
    percentageCol: '',
};

function vis(id, title, visState, query = '') {
    return {
        id,
        body: {
            attributes: {
                title,
                visState: JSON.stringify({ title, ...visState }),
                uiStateJSON: '{}',
                description: '',
                kibanaSavedObjectMeta: { searchSourceJSON: searchSource(query) },
            },
            references: refs,
        },
    };
}

const visualizations = [
    vis(
        'mcp-vis-calls-over-time',
        'Calls per tool over time',
        {
            type: 'histogram',
            aggs: [
                countAgg,
                agg('2', 'date_histogram', 'segment', { field: '@timestamp', interval: 'auto', min_doc_count: 1 }),
                toolTerms('3', 'group'),
            ],
            params: {
                type: 'histogram',
                grid: { categoryLines: false },
                categoryAxes: [
                    { id: 'CategoryAxis-1', type: 'category', position: 'bottom', show: true, scale: { type: 'linear' }, labels: { show: true }, title: {} },
                ],
                valueAxes: [
                    { id: 'ValueAxis-1', name: 'LeftAxis-1', type: 'value', position: 'left', show: true, scale: { type: 'linear', mode: 'normal' }, labels: { show: true }, title: { text: 'Calls' } },
                ],
                seriesParams: [{ show: true, type: 'histogram', mode: 'stacked', data: { label: 'Count', id: '1' }, valueAxis: 'ValueAxis-1' }],
                addTooltip: true,
                addLegend: true,
                legendPosition: 'right',
                times: [],
                addTimeMarker: false,
                labels: { show: false },
            },
        }
    ),
    vis('mcp-vis-errors', 'Errors per tool', { type: 'table', aggs: [countAgg, toolTerms('2')], params: tableParams }, 'is_error:true'),
    vis(
        'mcp-vis-latency',
        'Latency per tool (ms)',
        {
            type: 'table',
            aggs: [
                countAgg,
                agg('2', 'avg', 'metric', { field: 'duration_ms' }),
                agg('3', 'percentiles', 'metric', { field: 'duration_ms', percents: [50, 95] }),
                toolTerms('4'),
            ],
            params: tableParams,
        }
    ),
    vis(
        'mcp-vis-search-terms',
        'Top search terms',
        {
            type: 'table',
            aggs: [countAgg, agg('2', 'terms', 'bucket', { field: 'tool.args.query.keyword', size: 10, order: 'desc', orderBy: '1' })],
            params: tableParams,
        }
    ),
    vis(
        'mcp-vis-total',
        'Total calls',
        {
            type: 'metric',
            aggs: [countAgg],
            params: {
                addTooltip: true,
                addLegend: false,
                type: 'metric',
                metric: {
                    percentageMode: false,
                    useRanges: false,
                    colorSchema: 'Green to Red',
                    metricColorMode: 'None',
                    colorsRange: [{ from: 0, to: 10000 }],
                    labels: { show: true },
                    invertColors: false,
                    style: { bgFill: '#000', bgColor: false, labelColor: false, subText: '', fontSize: 60 },
                },
            },
        }
    ),
];

const recentSearch = {
    id: 'mcp-search-recent',
    body: {
        attributes: {
            title: 'Recent tool calls',
            description: '',
            columns: ['tool.name', 'tool.args.query', 'event', 'duration_ms', 'is_error', 'result.count'],
            sort: [['@timestamp', 'desc']],
            kibanaSavedObjectMeta: { searchSourceJSON: searchSource('') },
        },
        references: refs,
    },
};

// Panelposities: [index, type, x, y, w, h, saved object id]
const layout = [
    [1, 'visualization', 0, 0, 16, 12, 'mcp-vis-total'],
    [2, 'visualization', 16, 0, 32, 12, 'mcp-vis-calls-over-time'],
    [3, 'visualization', 0, 12, 24, 14, 'mcp-vis-latency'],
    [4, 'visualization', 24, 12, 24, 14, 'mcp-vis-errors'],
    [5, 'visualization', 0, 26, 24, 14, 'mcp-vis-search-terms'],
    [6, 'search', 24, 26, 24, 14, 'mcp-search-recent'],
];

const dashboard = {
    id: 'mcp-tool-calls-dashboard',
    body: {
        attributes: {
            title: 'MCP tool calls',
            description: 'Overzicht van alle MCP tool calls (demo)',
            panelsJSON: JSON.stringify(
                layout.map(([i, type, x, y, w, h]) => ({
                    version: '9.5.1',
                    type,
                    gridData: { x, y, w, h, i: String(i) },
                    panelIndex: String(i),
                    embeddableConfig: {},
                    panelRefName: `panel_${i}`,
                }))
            ),
            optionsJSON: JSON.stringify({ useMargins: true, syncColors: false, syncCursor: true, syncTooltips: false, hidePanelTitles: false }),
            timeRestore: true,
            timeFrom: 'now-24h',
            timeTo: 'now',
            refreshInterval: { pause: true, value: 0 },
            kibanaSavedObjectMeta: { searchSourceJSON: JSON.stringify({ query: { query: '', language: 'kuery' }, filter: [] }) },
        },
        references: [
            ...layout.map(([i, type, , , , , id]) => ({ name: `panel_${i}`, type, id })),
            ...refs,
        ],
    },
};

async function createDataView() {
    const res = await fetch(`${KIBANA}/api/data_views/data_view`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            data_view: { id: DATA_VIEW_ID, title: 'mcp-tool-calls-*', name: 'MCP tool calls', timeFieldName: '@timestamp' },
            override: true,
        }),
    });
    console.log('data view', DATA_VIEW_ID, res.status, res.ok ? 'ok' : await res.text());
}

async function put(type, { id, body }) {
    const res = await fetch(`${KIBANA}/api/saved_objects/${type}/${id}?overwrite=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
    });
    console.log(type, id, res.status, res.ok ? 'ok' : await res.text());
}

await createDataView();
for (const v of visualizations) await put('visualization', v);
await put('search', recentSearch);
await put('dashboard', dashboard);
