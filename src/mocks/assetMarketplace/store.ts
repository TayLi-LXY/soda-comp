import type {
  MarketplaceAsset,
  PublishableAssetType,
  SchemaCandidate,
  AssetVisibility,
  AssetPayload,
  AssetDependency,
} from './types';
import { categoryForType } from './types';

const STORAGE_KEY = 'assetMarketplace.mock.v1';

type Memory = {
  assets: MarketplaceAsset[];
  seeded: boolean;
};

function emptyMemory(): Memory {
  return { assets: [], seeded: false };
}

function readMemory(): Memory {
  if (typeof window === 'undefined') {
    return emptyMemory();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyMemory();
    const parsed = JSON.parse(raw) as Memory;
    if (!parsed || !Array.isArray(parsed.assets)) return emptyMemory();
    return { assets: parsed.assets, seeded: Boolean(parsed.seeded) };
  } catch (error) {
    console.warn('[assetMarketplace.mock] 读取失败', error);
    return emptyMemory();
  }
}

function writeMemory(memory: Memory): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch (error) {
    console.warn('[assetMarketplace.mock] 写入失败', error);
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildSeedAssets(): MarketplaceAsset[] {
  const now = Date.now();
  const conv: MarketplaceAsset = {
    id: 'asset-seed-conversation',
    category: 'conversations',
    assetType: 'conversation',
    morphology: 'content',
    title: '三月算薪差异追问（对话案例）',
    description: '组织内只读对话快照，不含推理过程。',
    conversationId: 'session-demo-payroll',
    visibility: 'org',
    latestVersion: '1.0.0',
    createdAt: now - 86400000 * 2,
    updatedAt: now - 86400000 * 2,
    ownerId: 'mock-owner',
    versions: [
      {
        id: 'ver-seed-conv',
        version: '1.0.0',
        createdAt: now - 86400000 * 2,
        changelog: '初始发布',
        dependencies: [{ kind: 'conversation', name: '源会话 session-demo-payroll', required: false }],
        payload: {
          kind: 'conversation',
          shareId: 'share-seed-chat-only',
          messageCount: 2,
          artifactCount: 0,
          previewText: '按在职且出勤≥20天口径，差额合计 12,480 元…',
        },
      },
    ],
  };

  const report: MarketplaceAsset = {
    id: 'asset-seed-report',
    category: 'reports',
    assetType: 'report',
    morphology: 'content',
    title: '华东门店周报产出包',
    description: '周报 Markdown + 缺货明细表（元数据，Mock 不含二进制）。',
    conversationId: 'session-demo-store',
    visibility: 'org',
    latestVersion: '1.0.0',
    createdAt: now - 86400000,
    updatedAt: now - 86400000,
    ownerId: 'mock-owner',
    versions: [
      {
        id: 'ver-seed-report',
        version: '1.0.0',
        createdAt: now - 86400000,
        changelog: '初始发布',
        dependencies: [],
        payload: {
          kind: 'report',
          items: [
            { id: 'a1', name: '华东门店周报.md', fileKind: 'report' },
            { id: 'a2', name: '缺货SKU明细.xlsx', fileKind: 'table' },
          ],
        },
      },
    ],
  };

  const schema: MarketplaceAsset = {
    id: 'asset-seed-schema',
    category: 'schemas',
    assetType: 'schema_snapshot',
    morphology: 'content',
    title: '门店日销 · 字段契约 v1.0',
    description: '表结构与字段字典快照；不含明细数据行。',
    conversationId: 'session-demo-store',
    visibility: 'org',
    latestVersion: '1.0.0',
    createdAt: now - 3600000 * 5,
    updatedAt: now - 3600000 * 5,
    ownerId: 'mock-owner',
    versions: [
      {
        id: 'ver-seed-schema',
        version: '1.0.0',
        createdAt: now - 3600000 * 5,
        changelog: '统一门店日销字段命名',
        dependencies: [{ kind: 'schema', name: '门店日销主题', required: true }],
        payload: {
          kind: 'schema_snapshot',
          versionLabel: '1.0',
          tableNames: ['store_daily_sales', 'store_profile'],
          tableCount: 2,
          fieldCount: 18,
          includesRowData: false,
        },
      },
    ],
  };

  return [conv, report, schema];
}

export function ensureAssetStore(): Memory {
  const memory = readMemory();
  if (!memory.seeded || memory.assets.length === 0) {
    memory.assets = buildSeedAssets();
    memory.seeded = true;
    writeMemory(memory);
  }
  return memory;
}

export function listAssetsSnapshot(category?: string, keyword = ''): MarketplaceAsset[] {
  const { assets } = ensureAssetStore();
  const q = keyword.trim().toLowerCase();
  let list = [...assets].sort((a, b) => b.updatedAt - a.updatedAt);
  if (category && category !== 'all') {
    list = list.filter((a) => a.category === category);
  }
  if (q) {
    list = list.filter((a) => {
      const hay = [a.title, a.description, a.assetType].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }
  return list;
}

export function getAssetById(assetId: string): MarketplaceAsset | undefined {
  return ensureAssetStore().assets.find((a) => a.id === assetId);
}

export function insertAsset(asset: MarketplaceAsset): MarketplaceAsset {
  const memory = ensureAssetStore();
  memory.assets = [asset, ...memory.assets.filter((a) => a.id !== asset.id)];
  writeMemory(memory);
  return asset;
}

export function createContentAsset(params: {
  assetType: PublishableAssetType;
  title: string;
  description: string;
  conversationId: string;
  visibility: AssetVisibility;
  ownerId: string;
  payload: AssetPayload;
  dependencies?: AssetDependency[];
  version?: string;
  changelog?: string;
}): MarketplaceAsset {
  const now = Date.now();
  const version = params.version || '1.0.0';
  const asset: MarketplaceAsset = {
    id: uid('asset'),
    category: categoryForType(params.assetType),
    assetType: params.assetType,
    morphology: 'content',
    title: params.title,
    description: params.description,
    conversationId: params.conversationId,
    visibility: params.visibility,
    latestVersion: version,
    createdAt: now,
    updatedAt: now,
    ownerId: params.ownerId,
    versions: [
      {
        id: uid('ver'),
        version,
        createdAt: now,
        changelog: params.changelog || '初始发布',
        payload: params.payload,
        dependencies: params.dependencies || [],
      },
    ],
  };
  return insertAsset(asset);
}

export function getDemoSchemaCandidates(conversationId?: string | null): SchemaCandidate[] {
  const key = (conversationId || 'demo').slice(-6);
  return [
    {
      id: `schema-demo-${key}`,
      versionLabel: 'demo-1.0',
      tableNames: ['fact_sales', 'dim_store'],
      tableCount: 2,
      fieldCount: 14,
      source: 'demo',
    },
  ];
}

export function resetAssetMarketplaceStore(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}
