/** 统一成果资产：内容型可发布；能力/服务型先占位分类 */

export type AssetMorphology = 'content' | 'capability' | 'service';

/** 商城货架分类（九类信息架构；仅部分 enabled） */
export type AssetCategory =
  | 'conversations'
  | 'reports'
  | 'schemas'
  | 'agents'
  | 'workflows'
  | 'knowledge'
  | 'models'
  | 'tools'
  | 'applications';

/** 本轮可真正写入载荷的资产类型 */
export type PublishableAssetType = 'conversation' | 'report' | 'schema_snapshot';

export type AssetVisibility = 'org' | 'private';

export type AssetDependency = {
  kind: string;
  name: string;
  required: boolean;
};

export type ConversationPayload = {
  kind: 'conversation';
  shareId: string;
  messageCount: number;
  artifactCount: number;
  previewText: string;
};

export type ReportPayload = {
  kind: 'report';
  items: { id: string; name: string; fileKind: string }[];
};

export type SchemaPayload = {
  kind: 'schema_snapshot';
  versionLabel: string;
  tableNames: string[];
  tableCount: number;
  fieldCount: number;
  /** 契约型：永不带明细行 */
  includesRowData: false;
};

export type AssetPayload = ConversationPayload | ReportPayload | SchemaPayload;

export type AssetVersion = {
  id: string;
  version: string;
  createdAt: number;
  changelog: string;
  payload: AssetPayload;
  dependencies: AssetDependency[];
};

export type MarketplaceAsset = {
  id: string;
  category: AssetCategory;
  assetType: PublishableAssetType;
  morphology: AssetMorphology;
  title: string;
  description: string;
  conversationId?: string;
  visibility: AssetVisibility;
  latestVersion: string;
  createdAt: number;
  updatedAt: number;
  ownerId: string;
  versions: AssetVersion[];
};

export type CategoryMeta = {
  id: AssetCategory;
  label: string;
  morphology: AssetMorphology;
  /** 货架是否可浏览真实商品 */
  shelfEnabled: boolean;
  hint: string;
};

export const CATEGORY_META: CategoryMeta[] = [
  {
    id: 'conversations',
    label: '对话案例',
    morphology: 'content',
    shelfEnabled: true,
    hint: '只读问答快照',
  },
  {
    id: 'reports',
    label: '报告与成果',
    morphology: 'content',
    shelfEnabled: true,
    hint: '报告 / 图表等产出',
  },
  {
    id: 'schemas',
    label: '数据契约',
    morphology: 'content',
    shelfEnabled: true,
    hint: 'Schema / 字段字典（不含明细行）',
  },
  {
    id: 'agents',
    label: '智能体',
    morphology: 'capability',
    shelfEnabled: false,
    hint: '待配置载荷后启用',
  },
  {
    id: 'workflows',
    label: '工作流',
    morphology: 'capability',
    shelfEnabled: false,
    hint: '可运行 Pipeline 待载荷',
  },
  {
    id: 'knowledge',
    label: '知识与技能',
    morphology: 'capability',
    shelfEnabled: false,
    hint: 'Skill / 知识包待载荷',
  },
  {
    id: 'models',
    label: '模型算法',
    morphology: 'capability',
    shelfEnabled: false,
    hint: '预留',
  },
  {
    id: 'tools',
    label: '工具与 API',
    morphology: 'service',
    shelfEnabled: false,
    hint: 'MCP / API 预留',
  },
  {
    id: 'applications',
    label: '数据应用',
    morphology: 'service',
    shelfEnabled: false,
    hint: '完整应用安装预留',
  },
];

export type SchemaCandidate = {
  id: string;
  versionLabel: string;
  tableNames: string[];
  tableCount: number;
  fieldCount: number;
  source: 'live' | 'demo';
};

export type PublishAssetsInput = {
  conversationId: string;
  titlePrefix: string;
  visibility: AssetVisibility;
  ownerId?: string;
  /** 选中的对话消息（可空） */
  messages: { id: string; senderLabel: string; content: string; createdAt: number }[];
  /** 选中的报告/产出 */
  reports: { id: string; name: string; fileKind: string }[];
  /** 选中的 Schema 契约快照 */
  schemas: SchemaCandidate[];
};

export type PublishAssetsResult = {
  assets: MarketplaceAsset[];
  conversationSharePath?: string;
};

export type MockApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export function buildMarketplacePath(assetId: string): string {
  return `/marketplace/${assetId}`;
}

export function categoryForType(type: PublishableAssetType): AssetCategory {
  if (type === 'conversation') return 'conversations';
  if (type === 'report') return 'reports';
  return 'schemas';
}
