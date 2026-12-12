/** 组织内只读快照；链接只是投递方式 */

export type ShareVisibility = 'org';

export type ShareMessage = {
  id: string;
  /** 展示用发送方 */
  senderLabel: string;
  /** 纯文本正文（不含推理过程） */
  content: string;
  createdAt: number;
};

export type ShareArtifact = {
  id: string;
  name: string;
  /** 如 report / table / image / file */
  kind: string;
};

export type ShareSnapshot = {
  id: string;
  conversationId: string;
  title: string;
  visibility: ShareVisibility;
  messages: ShareMessage[];
  artifacts: ShareArtifact[];
  createdAt: number;
  ownerId: string;
};

export type CreateShareInput = {
  conversationId: string;
  title: string;
  messages: ShareMessage[];
  artifacts: ShareArtifact[];
  ownerId?: string;
};

export type MockApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export function buildSharePath(shareId: string): string {
  return `/shared/${shareId}`;
}
