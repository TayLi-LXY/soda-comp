import type { SchemaCandidate } from '@/mocks/assetMarketplace';

type SchemaLike = {
  tables?: { name?: string; fields?: unknown[] }[];
};

type VersionLike = { version: string; schema: SchemaLike };

const sessionSchemas = new Map<string, SchemaLike>();
const sessionVersions = new Map<string, VersionLike[]>();

function summarize(schema: SchemaLike | undefined, versionLabel: string, id: string): SchemaCandidate | null {
  const tables = schema?.tables ?? [];
  if (tables.length === 0) {
    return null;
  }
  const tableNames = tables.map((t, i) => t.name || `table_${i + 1}`);
  const fieldCount = tables.reduce((sum, t) => sum + (t.fields?.length ?? 0), 0);
  return {
    id,
    versionLabel,
    tableNames,
    tableCount: tables.length,
    fieldCount,
    source: 'live',
  };
}

/** SchemaCanvas 写入当前会话 schema，供成果拆解读取（不含明细行） */
export function syncSchemaForPublish(conversationId: string, schema: SchemaLike): void {
  if (!conversationId) return;
  sessionSchemas.set(conversationId, schema);
}

/** SchemaCanvas 保存本地版本时同步 */
export function syncSchemaVersionsForPublish(
  conversationId: string,
  versions: VersionLike[],
): void {
  if (!conversationId) return;
  sessionVersions.set(conversationId, versions);
}

/** 列出可发布的 Schema 契约候选：优先已保存版本，否则当前画布 */
export function listLiveSchemaCandidates(conversationId?: string | null): SchemaCandidate[] {
  const id = (conversationId || '').trim();
  if (!id) return [];

  const versions = sessionVersions.get(id) ?? [];
  const fromVersions = versions
    .map((item, index) =>
      summarize(item.schema, item.version, `schema-live-${id}-${item.version}-${index}`),
    )
    .filter((item): item is SchemaCandidate => Boolean(item));

  if (fromVersions.length > 0) {
    return fromVersions;
  }

  const current = summarize(sessionSchemas.get(id), 'current', `schema-live-${id}-current`);
  return current ? [current] : [];
}
