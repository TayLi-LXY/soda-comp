import type { GroupMember } from '@/mocks/groupMembers';
import {
  adoptVersion,
  deriveStepsFromMembers,
  findPackageByConversation,
  getAdoptionByConversation,
  getLatestOrgStoreVersion,
  getLatestVersionForConversation,
  getPackageById,
  getPackageMeta,
  getVersionById,
  isVersionInOrgStore,
  listAdoptions,
  listPackagesForOrgStore,
  listVersionsByConversation,
  listVersionsByPackage,
  snapshotAgents,
  upsertPublish,
  versionExists,
} from './store';
import type {
  AdoptResult,
  AdoptedSession,
  MockApiResult,
  OrgStoreListing,
  PackageDetail,
  ProcessPackage,
  ProcessVersion,
  PublishChannel,
  PublishInput,
  PublishResult,
} from './types';

const DELAY_MS = 280;

function delay(ms = DELAY_MS): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/**
 * 预览将打包内容（不落库）。
 */
export async function previewPackage(members: GroupMember[]): Promise<
  MockApiResult<{
    agents: ReturnType<typeof snapshotAgents>;
    steps: ReturnType<typeof deriveStepsFromMembers>;
  }>
> {
  await delay(80);
  return {
    ok: true,
    data: {
      agents: snapshotAgents(members),
      steps: deriveStepsFromMembers(members),
    },
  };
}

/**
 * 发版：写入 Package + 不可变 Version + Distribution。
 */
export async function publishProcess(input: PublishInput): Promise<MockApiResult<PublishResult>> {
  await delay();

  const conversationId = (input.conversationId || '').trim();
  if (!conversationId) {
    return { ok: false, error: { code: 'INVALID_INPUT', message: '缺少会话 ID，无法发布' } };
  }

  const name = (input.name || '').trim();
  if (!name) {
    return { ok: false, error: { code: 'INVALID_INPUT', message: '请填写流程名称' } };
  }

  const version = (input.version || '').trim();
  if (!VERSION_PATTERN.test(version)) {
    return {
      ok: false,
      error: { code: 'INVALID_VERSION', message: '版本号格式应为 x.y.z，例如 1.0.0' },
    };
  }

  if (!input.channels || input.channels.length === 0) {
    return {
      ok: false,
      error: { code: 'NO_CHANNEL', message: '请至少选择一个分发去向' },
    };
  }

  if (input.members.length === 0) {
    return {
      ok: false,
      error: { code: 'EMPTY_AGENTS', message: '当前会话没有 Agent，无法打包发布' },
    };
  }

  if (versionExists(conversationId, version)) {
    return {
      ok: false,
      error: {
        code: 'VERSION_EXISTS',
        message: `版本 ${version} 已存在，请使用新版本号（旧版不可覆盖）`,
      },
    };
  }

  if (input.channels.includes('direct_share')) {
    const targets = (input.shareTargets || []).map((t) => t.trim()).filter(Boolean);
    if (targets.length === 0) {
      return {
        ok: false,
        error: { code: 'NO_SHARE_TARGET', message: '勾选「分享好友」时请至少填写一位好友' },
      };
    }
  }

  const result = upsertPublish({
    conversationId,
    name,
    description: (input.description || '').trim(),
    version,
    changelog: (input.changelog || '').trim(),
    channels: input.channels as PublishChannel[],
    shareTargets: (input.shareTargets || []).map((t) => t.trim()).filter(Boolean),
    agents: snapshotAgents(input.members),
    steps: deriveStepsFromMembers(input.members),
    ownerId: input.ownerId || 'mock-owner',
  });

  console.info('[processPublish.mock] publishProcess', conversationId, version, input.channels);
  return { ok: true, data: result };
}

export async function getPackageForConversation(
  conversationId?: string | null,
): Promise<MockApiResult<ProcessPackage | null>> {
  await delay(100);
  if (!conversationId) {
    return { ok: true, data: null };
  }
  return { ok: true, data: findPackageByConversation(conversationId) ?? null };
}

export async function listMyPublishedVersions(
  conversationId?: string | null,
): Promise<MockApiResult<ProcessVersion[]>> {
  await delay(120);
  if (!conversationId) {
    return { ok: true, data: [] };
  }
  return { ok: true, data: listVersionsByConversation(conversationId) };
}

export async function getLatestPublished(
  conversationId?: string | null,
): Promise<MockApiResult<ProcessVersion | null>> {
  await delay(100);
  if (!conversationId) {
    return { ok: true, data: null };
  }
  return { ok: true, data: getLatestVersionForConversation(conversationId) ?? null };
}

/** 组织流程库列表（商城雏形，供后续消费页使用） */
export async function listOrgStorePackages(): Promise<MockApiResult<ProcessPackage[]>> {
  await delay(150);
  return { ok: true, data: listPackagesForOrgStore() };
}

/** 组织流程库货架：包 + 最新入库版本 + 类目标签 */
export async function listOrgStoreListings(
  keyword = '',
): Promise<MockApiResult<OrgStoreListing[]>> {
  await delay(160);
  const q = keyword.trim().toLowerCase();
  const listings: OrgStoreListing[] = [];

  listPackagesForOrgStore().forEach((pkg) => {
    const latestVersion = getLatestOrgStoreVersion(pkg.id);
    if (!latestVersion) {
      return;
    }
    const meta = getPackageMeta(pkg.id);
    const haystack = [pkg.name, pkg.description, meta.category, ...meta.tags]
      .join(' ')
      .toLowerCase();
    if (q && !haystack.includes(q)) {
      return;
    }
    listings.push({
      package: pkg,
      latestVersion,
      category: meta.category,
      tags: meta.tags,
    });
  });

  return { ok: true, data: listings };
}

export async function getPackageDetail(
  packageId: string,
  versionCode?: string | null,
): Promise<MockApiResult<PackageDetail>> {
  await delay(140);
  const id = (packageId || '').trim();
  const pkg = getPackageById(id);
  if (!pkg) {
    return { ok: false, error: { code: 'NOT_FOUND', message: '流程包不存在' } };
  }

  const versions = listVersionsByPackage(id);
  if (versions.length === 0) {
    return { ok: false, error: { code: 'NO_VERSION', message: '该流程包尚无版本' } };
  }

  const selectedVersion =
    (versionCode
      ? versions.find((v) => v.version === versionCode.trim())
      : undefined) ||
    getLatestOrgStoreVersion(id) ||
    versions[0];

  const meta = getPackageMeta(id);
  return {
    ok: true,
    data: {
      package: pkg,
      versions,
      selectedVersion,
      inOrgStore: isVersionInOrgStore(selectedVersion.id),
      category: meta.category,
      tags: meta.tags,
    },
  };
}

/**
 * 领用某一版流程包：写入领用记录，并为新 conversationId 注入 Agent 成员快照。
 */
export async function adoptProcessPackage(input: {
  packageId: string;
  versionId?: string;
}): Promise<MockApiResult<AdoptResult>> {
  await delay(220);
  const result = adoptVersion({
    packageId: (input.packageId || '').trim(),
    versionId: input.versionId?.trim(),
  });
  if (!result.ok) {
    return { ok: false, error: { code: 'ADOPT_FAILED', message: result.message } };
  }

  const openPath = `/process-store/session/${result.session.conversationId}`;
  console.info('[processPublish.mock] adoptProcessPackage', result.session.conversationId);
  return {
    ok: true,
    data: {
      session: result.session,
      package: result.package,
      version: result.version,
      openPath,
    },
  };
}

export async function listMyAdoptedSessions(): Promise<MockApiResult<AdoptedSession[]>> {
  await delay(100);
  return { ok: true, data: listAdoptions() };
}

export async function getAdoptedSessionDetail(
  conversationId?: string | null,
): Promise<
  MockApiResult<{
    session: AdoptedSession;
    package: ProcessPackage;
    version: ProcessVersion;
  }>
> {
  await delay(120);
  const id = (conversationId || '').trim();
  if (!id) {
    return { ok: false, error: { code: 'INVALID_INPUT', message: '缺少会话 ID' } };
  }
  const session = getAdoptionByConversation(id);
  if (!session) {
    return { ok: false, error: { code: 'NOT_FOUND', message: '未找到领用会话' } };
  }
  const pkg = getPackageById(session.packageId);
  const version = getVersionById(session.versionId);
  if (!pkg || !version) {
    return { ok: false, error: { code: 'BROKEN_REF', message: '流程包或版本已失效' } };
  }
  return { ok: true, data: { session, package: pkg, version } };
}
