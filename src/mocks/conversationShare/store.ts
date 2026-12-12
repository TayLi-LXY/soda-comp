import type { CreateShareInput, ShareArtifact, ShareMessage, ShareSnapshot } from './types';

const STORAGE_KEY = 'conversationShare.mock.v1';

type Memory = {
  shares: ShareSnapshot[];
  seeded: boolean;
};

function emptyMemory(): Memory {
  return { shares: [], seeded: false };
}

function readMemory(): Memory {
  if (typeof window === 'undefined') {
    return emptyMemory();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return emptyMemory();
    }
    const parsed = JSON.parse(raw) as Memory;
    if (!parsed || !Array.isArray(parsed.shares)) {
      return emptyMemory();
    }
    return { shares: parsed.shares, seeded: Boolean(parsed.seeded) };
  } catch (error) {
    console.warn('[conversationShare.mock] 读取 localStorage 失败', error);
    return emptyMemory();
  }
}

function writeMemory(memory: Memory): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch (error) {
    console.warn('[conversationShare.mock] 写入 localStorage 失败', error);
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildSeedShares(): ShareSnapshot[] {
  const now = Date.now();
  return [
    {
      id: 'share-seed-chat-only',
      conversationId: 'session-demo-payroll',
      title: '三月算薪差异追问（仅对话）',
      visibility: 'org',
      ownerId: 'mock-owner',
      createdAt: now - 86400000 * 2,
      messages: [
        {
          id: 'm1',
          senderLabel: '我',
          content: '这个月实发和考勤对不上，差了多少？',
          createdAt: now - 86400000 * 2 - 60000,
        },
        {
          id: 'm2',
          senderLabel: 'SQL 专家',
          content: '按在职且出勤≥20天口径，差额合计 12,480 元，主要来自 3 个门店加班未计入。',
          createdAt: now - 86400000 * 2 - 30000,
        },
      ],
      artifacts: [],
    },
    {
      id: 'share-seed-with-files',
      conversationId: 'session-demo-store',
      title: '门店周报结论（对话+产出）',
      visibility: 'org',
      ownerId: 'mock-owner',
      createdAt: now - 86400000,
      messages: [
        {
          id: 'm3',
          senderLabel: '我',
          content: '帮我总结华东上周销售，并给出一份可转发的周报。',
          createdAt: now - 86400000 - 120000,
        },
        {
          id: 'm4',
          senderLabel: '洞察分析师',
          content: '华东周环比 +6.2%；拖累项是上海两店缺货。完整周报见附件。',
          createdAt: now - 86400000 - 60000,
        },
      ],
      artifacts: [
        { id: 'a1', name: '华东门店周报.md', kind: 'report' },
        { id: 'a2', name: '缺货SKU明细.xlsx', kind: 'table' },
      ],
    },
  ];
}

export function ensureShareStore(): Memory {
  const memory = readMemory();
  if (!memory.seeded || memory.shares.length === 0) {
    memory.shares = buildSeedShares();
    memory.seeded = true;
    writeMemory(memory);
  }
  return memory;
}

export function listSharesSnapshot(keyword = ''): ShareSnapshot[] {
  const { shares } = ensureShareStore();
  const q = keyword.trim().toLowerCase();
  const sorted = [...shares].sort((a, b) => b.createdAt - a.createdAt);
  if (!q) {
    return sorted;
  }
  return sorted.filter((item) => {
    const hay = [item.title, item.conversationId, ...item.messages.map((m) => m.content)]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

export function getShareById(shareId: string): ShareSnapshot | undefined {
  return ensureShareStore().shares.find((item) => item.id === shareId);
}

export function createShareSnapshot(input: CreateShareInput): ShareSnapshot {
  const memory = ensureShareStore();
  const share: ShareSnapshot = {
    id: uid('share'),
    conversationId: input.conversationId,
    title: input.title.trim() || '未命名分享',
    visibility: 'org',
    messages: input.messages.map((m) => ({ ...m })),
    artifacts: input.artifacts.map((a) => ({ ...a })),
    createdAt: Date.now(),
    ownerId: input.ownerId || 'mock-owner',
  };
  memory.shares = [share, ...memory.shares];
  writeMemory(memory);
  return share;
}

export function listSharesByConversation(conversationId: string): ShareSnapshot[] {
  return listSharesSnapshot().filter((item) => item.conversationId === conversationId);
}

/** 会话无群文件时，用演示产出补齐勾选区（不写回真实 dialogueFileList） */
export function getDemoArtifactsForConversation(conversationId?: string | null): ShareArtifact[] {
  const key = (conversationId || '').trim();
  if (!key) {
    return [
      { id: 'demo-art-1', name: '分析结论摘要.md', kind: 'report' },
      { id: 'demo-art-2', name: '核对明细.csv', kind: 'table' },
    ];
  }
  return [
    { id: `demo-${key}-report`, name: '会话分析报告.md', kind: 'report' },
    { id: `demo-${key}-chart`, name: '关键指标图.png', kind: 'image' },
  ];
}

export function resetConversationShareStore(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.removeItem(STORAGE_KEY);
}

/** 从对话 messageList / CHAT 原始项抽出可分享正文 */
export function normalizeMessagesForShare(raw: unknown): ShareMessage[] {
  const list = Array.isArray(raw) ? raw : [];
  const result: ShareMessage[] = [];

  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      return;
    }
    const row = item as Record<string, unknown>;
    const content = pickTextContent(row);
    if (!content) {
      return;
    }
    const id =
      String(row.id || row.messageId || row.msgId || `msg-${index}-${content.slice(0, 8)}`);
    const senderLabel = pickSenderLabel(row);
    const createdAt = Number(row.gmtCreate || row.gmtUpdate || row._sortTime || Date.now());
    result.push({
      id,
      senderLabel,
      content,
      createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    });
  });

  return result;
}

function pickTextContent(row: Record<string, unknown>): string {
  const candidates = [row.content, row.text, row.messageContent, row.body, row.msgContent];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (value && typeof value === 'object') {
      const nested = value as Record<string, unknown>;
      if (typeof nested.text === 'string' && nested.text.trim()) {
        return nested.text.trim();
      }
      if (typeof nested.content === 'string' && nested.content.trim()) {
        return nested.content.trim();
      }
    }
  }
  return '';
}

function pickSenderLabel(row: Record<string, unknown>): string {
  const name =
    row.senderName ||
    row.nickname ||
    row.fromName ||
    row.roleName ||
    row.senderId ||
    row.from;
  if (typeof name === 'string' && name.trim()) {
    return name.trim();
  }
  if (row.ifSelf === true || row.isSelf === true || row.mine === true) {
    return '我';
  }
  return '助手';
}
