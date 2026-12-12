import { createConversationShare } from '@/mocks/conversationShare';
import {
  createContentAsset,
  getAssetById,
  getDemoSchemaCandidates,
  listAssetsSnapshot,
} from './store';
import type {
  MarketplaceAsset,
  MockApiResult,
  PublishAssetsInput,
  PublishAssetsResult,
  SchemaCandidate,
} from './types';
import { buildMarketplacePath } from './types';

const DELAY_MS = 220;

function delay(ms = DELAY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function listMarketplaceAssets(params?: {
  category?: string;
  keyword?: string;
}): Promise<MockApiResult<MarketplaceAsset[]>> {
  await delay(params?.keyword?.trim() ? 120 : 180);
  return {
    ok: true,
    data: listAssetsSnapshot(params?.category, params?.keyword || ''),
  };
}

export async function getMarketplaceAsset(
  assetId: string,
): Promise<MockApiResult<MarketplaceAsset>> {
  await delay(100);
  const asset = getAssetById(assetId);
  if (!asset) {
    return { ok: false, error: { code: 'NOT_FOUND', message: '资产不存在或已下架' } };
  }
  return { ok: true, data: asset };
}

/**
 * 成果拆解发布：按勾选分别写入内容型资产；对话类会同步生成 share 快照便于只读预览。
 */
export async function publishSessionAssets(
  input: PublishAssetsInput,
): Promise<MockApiResult<PublishAssetsResult>> {
  await delay();

  const conversationId = (input.conversationId || '').trim();
  if (!conversationId) {
    return { ok: false, error: { code: 'INVALID_INPUT', message: '缺少会话 ID' } };
  }

  const hasAny =
    (input.messages && input.messages.length > 0) ||
    (input.reports && input.reports.length > 0) ||
    (input.schemas && input.schemas.length > 0);

  if (!hasAny) {
    return {
      ok: false,
      error: { code: 'EMPTY_SELECTION', message: '请至少勾选一类成果：对话、报告或 Schema' },
    };
  }

  const ownerId = input.ownerId || 'mock-owner';
  const prefix = (input.titlePrefix || '').trim() || `会话成果 ${conversationId.slice(-6)}`;
  const created: MarketplaceAsset[] = [];
  let conversationSharePath: string | undefined;

  if (input.messages.length > 0) {
    const shareResult = await createConversationShare({
      conversationId,
      title: `${prefix} · 对话`,
      messages: input.messages,
      artifacts: [],
      ownerId,
    });
    if (!shareResult.ok) {
      return shareResult;
    }
    conversationSharePath = shareResult.data.path;
    const previewText = input.messages[0]?.content?.slice(0, 80) || '';
    created.push(
      createContentAsset({
        assetType: 'conversation',
        title: `${prefix} · 对话案例`,
        description: '组织内只读对话快照，不含推理过程。',
        conversationId,
        visibility: input.visibility,
        ownerId,
        payload: {
          kind: 'conversation',
          shareId: shareResult.data.share.id,
          messageCount: input.messages.length,
          artifactCount: 0,
          previewText,
        },
        dependencies: [
          { kind: 'conversation', name: `源会话 ${conversationId}`, required: false },
        ],
      }),
    );
  }

  if (input.reports.length > 0) {
    created.push(
      createContentAsset({
        assetType: 'report',
        title: `${prefix} · 报告与产出`,
        description: '报告/图表等产出元数据；Mock 不含文件二进制。',
        conversationId,
        visibility: input.visibility,
        ownerId,
        payload: {
          kind: 'report',
          items: input.reports.map((r) => ({
            id: r.id,
            name: r.name,
            fileKind: r.fileKind,
          })),
        },
      }),
    );
  }

  for (const schema of input.schemas) {
    created.push(
      createContentAsset({
        assetType: 'schema_snapshot',
        title: `${prefix} · 数据契约 ${schema.versionLabel}`,
        description: 'Schema / 字段字典快照；不含明细数据行。',
        conversationId,
        visibility: input.visibility,
        ownerId,
        payload: {
          kind: 'schema_snapshot',
          versionLabel: schema.versionLabel,
          tableNames: schema.tableNames,
          tableCount: schema.tableCount,
          fieldCount: schema.fieldCount,
          includesRowData: false,
        },
        dependencies: [
          { kind: 'schema', name: `契约 ${schema.versionLabel}`, required: true },
        ],
      }),
    );
  }

  console.info(
    '[assetMarketplace.mock] publishSessionAssets',
    created.map((a) => a.id),
  );

  return {
    ok: true,
    data: {
      assets: created,
      conversationSharePath,
    },
  };
}

export function resolveSchemaCandidates(
  live: SchemaCandidate[],
  conversationId?: string | null,
): SchemaCandidate[] {
  if (live.length > 0) {
    return live;
  }
  return getDemoSchemaCandidates(conversationId);
}

export { buildMarketplacePath, getDemoSchemaCandidates };
