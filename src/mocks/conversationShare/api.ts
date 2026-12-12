import {
  createShareSnapshot,
  getDemoArtifactsForConversation,
  getShareById,
  listSharesByConversation,
  listSharesSnapshot,
  normalizeMessagesForShare,
} from './store';
import type {
  CreateShareInput,
  MockApiResult,
  ShareArtifact,
  ShareMessage,
  ShareSnapshot,
} from './types';
import { buildSharePath } from './types';

const DELAY_MS = 220;

function delay(ms = DELAY_MS): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function listSharedSnapshots(
  keyword = '',
): Promise<MockApiResult<ShareSnapshot[]>> {
  await delay(keyword.trim() ? 120 : 200);
  return { ok: true, data: listSharesSnapshot(keyword) };
}

export async function getSharedSnapshot(
  shareId: string,
): Promise<MockApiResult<ShareSnapshot>> {
  await delay(120);
  const share = getShareById(shareId);
  if (!share) {
    return { ok: false, error: { code: 'NOT_FOUND', message: '分享不存在或已失效' } };
  }
  return { ok: true, data: share };
}

export async function listSharesForConversation(
  conversationId?: string | null,
): Promise<MockApiResult<ShareSnapshot[]>> {
  await delay(100);
  if (!conversationId) {
    return { ok: true, data: [] };
  }
  return { ok: true, data: listSharesByConversation(conversationId) };
}

export type SharePreviewData = {
  messages: ShareMessage[];
  artifacts: ShareArtifact[];
};

/**
 * 打开分享面板时的可勾选项：消息来自会话；无群文件时用演示产出补齐。
 */
export function buildSharePreview(
  rawMessages: unknown,
  fileArtifacts: ShareArtifact[],
  conversationId?: string | null,
): SharePreviewData {
  const messages = normalizeMessagesForShare(rawMessages);
  const artifacts =
    fileArtifacts.length > 0 ? fileArtifacts : getDemoArtifactsForConversation(conversationId);
  return { messages, artifacts };
}

export async function createConversationShare(
  input: CreateShareInput,
): Promise<MockApiResult<{ share: ShareSnapshot; path: string }>> {
  await delay();

  const conversationId = (input.conversationId || '').trim();
  if (!conversationId) {
    return { ok: false, error: { code: 'INVALID_INPUT', message: '缺少会话 ID，无法分享' } };
  }

  if ((!input.messages || input.messages.length === 0) && (!input.artifacts || input.artifacts.length === 0)) {
    return {
      ok: false,
      error: { code: 'EMPTY_SELECTION', message: '请至少勾选一条消息或一个产出文件' },
    };
  }

  const share = createShareSnapshot(input);
  console.info('[conversationShare.mock] createConversationShare', share.id);
  return { ok: true, data: { share, path: buildSharePath(share.id) } };
}
