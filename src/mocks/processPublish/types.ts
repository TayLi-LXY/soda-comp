import type { GroupMember } from '@/mocks/groupMembers';

/** 分发渠道：同一版本产物可挂多种去向 */
export type PublishChannel = 'org_store' | 'direct_share' | 'link';

export type ProcessAgentSnapshot = {
  id: string;
  name: string;
  projectRole: string;
};

export type ProcessStepSnapshot = {
  fromRole: string;
  toRole: string;
  label: string;
  desc: string;
};

/** 某一版不可变快照 */
export type ProcessVersion = {
  id: string;
  packageId: string;
  conversationId: string;
  version: string;
  changelog: string;
  agents: ProcessAgentSnapshot[];
  steps: ProcessStepSnapshot[];
  channels: PublishChannel[];
  /** 勾选 link 时生成的可转发地址 */
  shareUrl?: string;
  /** 勾选 direct_share 时的好友展示名（Mock） */
  shareTargets?: string[];
  createdAt: number;
};

/** 流程包身份；可多次发版 */
export type ProcessPackage = {
  id: string;
  conversationId: string;
  name: string;
  description: string;
  ownerId: string;
  latestVersion: string;
  updatedAt: number;
};

export type Distribution = {
  versionId: string;
  channel: PublishChannel;
  targets?: string[];
  shareUrl?: string;
};

export type PublishInput = {
  conversationId: string;
  name: string;
  description: string;
  version: string;
  changelog?: string;
  channels: PublishChannel[];
  /** 分享好友时的展示名列表（Mock，不接真通讯录） */
  shareTargets?: string[];
  members: GroupMember[];
  ownerId?: string;
};

export type PublishResult = {
  package: ProcessPackage;
  version: ProcessVersion;
};

/** 组织流程库列表项：包 + 当前对外可见的最新版本快照 */
export type OrgStoreListing = {
  package: ProcessPackage;
  latestVersion: ProcessVersion;
  category: string;
  tags: string[];
};

export type PackageDetail = {
  package: ProcessPackage;
  versions: ProcessVersion[];
  selectedVersion: ProcessVersion;
  inOrgStore: boolean;
  category: string;
  tags: string[];
};

/** 领用后生成的本地启用会话（Mock，不接 IM 后端） */
export type AdoptedSession = {
  id: string;
  conversationId: string;
  packageId: string;
  versionId: string;
  packageName: string;
  version: string;
  adoptedAt: number;
};

export type AdoptResult = {
  session: AdoptedSession;
  package: ProcessPackage;
  version: ProcessVersion;
  openPath: string;
};

export type MockApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export const CHANNEL_LABELS: Record<PublishChannel, string> = {
  org_store: '组织流程库',
  direct_share: '分享好友',
  link: '生成转发链接',
};

export function buildProcessSharePath(packageId: string, version: string): string {
  return `/process-store/${packageId}?v=${encodeURIComponent(version)}`;
}
