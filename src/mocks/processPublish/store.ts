import type {
  AdoptedSession,
  Distribution,
  ProcessAgentSnapshot,
  ProcessPackage,
  ProcessStepSnapshot,
  ProcessVersion,
  PublishChannel,
} from './types';
import { buildProcessSharePath } from './types';
import type { GroupMember } from '@/mocks/groupMembers';
import { DEFAULT_AVATAR } from '@/mocks/groupMembers';
import { setMembersForConversation } from '@/mocks/groupMembers/store';

const STORAGE_KEY = 'processPublish.mock.v1';

type StoreShape = {
  packages: ProcessPackage[];
  versions: ProcessVersion[];
  distributions: Distribution[];
  adoptions: AdoptedSession[];
  /** packageId → 类目/标签（展示用，不进版本快照） */
  meta: Record<string, { category: string; tags: string[] }>;
};

const memory: StoreShape = {
  packages: [],
  versions: [],
  distributions: [],
  adoptions: [],
  meta: {},
};

function loadFromStorage(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as StoreShape;
    memory.packages = Array.isArray(parsed.packages) ? parsed.packages : [];
    memory.versions = Array.isArray(parsed.versions) ? parsed.versions : [];
    memory.distributions = Array.isArray(parsed.distributions) ? parsed.distributions : [];
    memory.adoptions = Array.isArray(parsed.adoptions) ? parsed.adoptions : [];
    memory.meta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
  } catch (error) {
    console.warn('[processPublish.mock] 读取 localStorage 失败', error);
  }
}

function persist(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        packages: memory.packages,
        versions: memory.versions,
        distributions: memory.distributions,
        adoptions: memory.adoptions,
        meta: memory.meta,
      }),
    );
  } catch (error) {
    console.warn('[processPublish.mock] 写入 localStorage 失败', error);
  }
}

let hydrated = false;

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function ensureDemoCatalog(): void {
  const now = Date.now();
  const demos: Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    tags: string[];
    agents: ProcessAgentSnapshot[];
    steps: ProcessStepSnapshot[];
  }> = [
    {
      id: 'pkg-demo-1',
      name: '月度算薪标准流程',
      description: '编排核对考勤与薪资口径，数据取数后由分析给出差异说明，适合每月发薪复用。',
      category: '财务人事',
      tags: ['算薪', '月度', '协作'],
      agents: [
        { id: 'agent-payroll-orchestrator', name: '算薪编排助手', projectRole: '编排' },
        { id: 'agent-payroll-sql', name: '薪资取数专员', projectRole: '数据' },
        { id: 'agent-payroll-insight', name: '差异分析师', projectRole: '分析' },
      ],
      steps: [
        {
          fromRole: '编排',
          toRole: '数据',
          label: '编排 → 数据',
          desc: '确认计薪周期与口径后发起取数',
        },
        {
          fromRole: '数据',
          toRole: '分析',
          label: '数据 → 分析',
          desc: '将明细交给分析核对异常与差异',
        },
      ],
    },
    {
      id: 'pkg-demo-2',
      name: '门店经营周报流程',
      description: '面向区总的周报：取数 → 归因 → 出图，可对照竞品试用样本中的门店日销数据验证。',
      category: '经营分析',
      tags: ['周报', '门店', '归因'],
      agents: [
        { id: 'agent-store-sql', name: '门店取数专员', projectRole: '数据' },
        { id: 'agent-store-insight', name: '经营洞察分析师', projectRole: '分析' },
        { id: 'agent-store-chart', name: '周报可视化专家', projectRole: '画图' },
      ],
      steps: [
        {
          fromRole: '数据',
          toRole: '分析',
          label: '数据 → 分析',
          desc: '汇总门店成交与退款后做归因',
        },
        {
          fromRole: '分析',
          toRole: '画图',
          label: '分析 → 画图',
          desc: '将结论编排进周报图表',
        },
      ],
    },
  ];

  let changed = false;
  demos.forEach((demo, index) => {
    if (memory.packages.some((p) => p.id === demo.id)) {
      return;
    }
    const verId = `ver-demo-${index + 1}`;
    const version = '1.0.0';
    const pkg: ProcessPackage = {
      id: demo.id,
      conversationId: `demo-conversation-${index + 1}`,
      name: demo.name,
      description: demo.description,
      ownerId: 'org-demo',
      latestVersion: version,
      updatedAt: now - index * 1000,
    };
    const versionRecord: ProcessVersion = {
      id: verId,
      packageId: demo.id,
      conversationId: pkg.conversationId,
      version,
      changelog: '组织演示种子包',
      agents: demo.agents,
      steps: demo.steps,
      channels: ['org_store', 'link'],
      shareUrl: buildProcessSharePath(demo.id, version),
      createdAt: now - index * 1000,
    };
    memory.packages.push(pkg);
    memory.versions.push(versionRecord);
    memory.distributions.push({ versionId: verId, channel: 'org_store' });
    memory.distributions.push({
      versionId: verId,
      channel: 'link',
      shareUrl: versionRecord.shareUrl,
    });
    memory.meta[demo.id] = { category: demo.category, tags: demo.tags };
    changed = true;
  });
  if (changed) {
    persist();
  }
}

function ensureHydrated(): void {
  if (hydrated) {
    return;
  }
  loadFromStorage();
  ensureDemoCatalog();
  hydrated = true;
}

export function snapshotAgents(members: GroupMember[]): ProcessAgentSnapshot[] {
  return members.map((m) => ({
    id: m.id,
    name: m.name,
    projectRole: m.projectRole,
  }));
}

/**
 * 由成员角色顺序推导协作步骤摘要（无真实流程图时的可展示默认）。
 */
export function deriveStepsFromMembers(members: GroupMember[]): ProcessStepSnapshot[] {
  if (members.length === 0) {
    return [];
  }
  if (members.length === 1) {
    return [
      {
        fromRole: members[0].projectRole,
        toRole: members[0].projectRole,
        label: '单 Agent 执行',
        desc: `由「${members[0].name}」独立完成任务`,
      },
    ];
  }

  const steps: ProcessStepSnapshot[] = [];
  for (let i = 0; i < members.length - 1; i += 1) {
    const from = members[i];
    const to = members[i + 1];
    steps.push({
      fromRole: from.projectRole,
      toRole: to.projectRole,
      label: `${from.projectRole} → ${to.projectRole}`,
      desc: `「${from.name}」将结果交给「${to.name}」继续处理`,
    });
  }
  return steps;
}

export function findPackageByConversation(conversationId: string): ProcessPackage | undefined {
  ensureHydrated();
  return memory.packages.find((p) => p.conversationId === conversationId);
}

export function listVersionsByConversation(conversationId: string): ProcessVersion[] {
  ensureHydrated();
  return memory.versions
    .filter((v) => v.conversationId === conversationId)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function listPackagesForOrgStore(): ProcessPackage[] {
  ensureHydrated();
  const versionIdsInOrg = new Set(
    memory.distributions.filter((d) => d.channel === 'org_store').map((d) => d.versionId),
  );
  const packageIds = new Set(
    memory.versions.filter((v) => versionIdsInOrg.has(v.id)).map((v) => v.packageId),
  );
  return memory.packages
    .filter((p) => packageIds.has(p.id))
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getLatestVersionForConversation(
  conversationId: string,
): ProcessVersion | undefined {
  const list = listVersionsByConversation(conversationId);
  return list[0];
}

export function getPackageById(packageId: string): ProcessPackage | undefined {
  ensureHydrated();
  return memory.packages.find((p) => p.id === packageId);
}

export function getVersionById(versionId: string): ProcessVersion | undefined {
  ensureHydrated();
  return memory.versions.find((v) => v.id === versionId);
}

export function listVersionsByPackage(packageId: string): ProcessVersion[] {
  ensureHydrated();
  return memory.versions
    .filter((v) => v.packageId === packageId)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function getLatestOrgStoreVersion(packageId: string): ProcessVersion | undefined {
  ensureHydrated();
  const orgVersionIds = new Set(
    memory.distributions.filter((d) => d.channel === 'org_store').map((d) => d.versionId),
  );
  return listVersionsByPackage(packageId).find((v) => orgVersionIds.has(v.id));
}

export function getPackageMeta(packageId: string): { category: string; tags: string[] } {
  ensureHydrated();
  return memory.meta[packageId] || { category: '未分类', tags: [] };
}

export function isVersionInOrgStore(versionId: string): boolean {
  ensureHydrated();
  return memory.distributions.some((d) => d.channel === 'org_store' && d.versionId === versionId);
}

export function listAdoptions(): AdoptedSession[] {
  ensureHydrated();
  return memory.adoptions.slice().sort((a, b) => b.adoptedAt - a.adoptedAt);
}

export function getAdoptionByConversation(
  conversationId: string,
): AdoptedSession | undefined {
  ensureHydrated();
  return memory.adoptions.find((a) => a.conversationId === conversationId);
}

export function agentsToGroupMembers(
  agents: ProcessAgentSnapshot[],
  packageName: string,
): GroupMember[] {
  return agents.map((agent, index) => ({
    id: agent.id,
    name: agent.name,
    projectRole: agent.projectRole,
    spaceRole: '执行智能体',
    originSessionId: 'from-process-package',
    originSessionTitle: packageName,
    inUse: index === 0,
    avatar: DEFAULT_AVATAR,
  }));
}

export function adoptVersion(params: {
  packageId: string;
  versionId?: string;
}):
  | { ok: true; session: AdoptedSession; package: ProcessPackage; version: ProcessVersion }
  | { ok: false; message: string } {
  ensureHydrated();
  const pkg = getPackageById(params.packageId);
  if (!pkg) {
    return { ok: false, message: '流程包不存在' };
  }

  const version = params.versionId
    ? getVersionById(params.versionId)
    : getLatestOrgStoreVersion(params.packageId) || listVersionsByPackage(params.packageId)[0];

  if (!version || version.packageId !== pkg.id) {
    return { ok: false, message: '版本不存在或不属于该流程包' };
  }

  const conversationId = createId('adopted');
  const session: AdoptedSession = {
    id: createId('adopt'),
    conversationId,
    packageId: pkg.id,
    versionId: version.id,
    packageName: pkg.name,
    version: version.version,
    adoptedAt: Date.now(),
  };

  setMembersForConversation(conversationId, agentsToGroupMembers(version.agents, pkg.name));
  memory.adoptions.unshift(session);
  persist();
  return { ok: true, session, package: pkg, version };
}

export function upsertPublish(params: {
  conversationId: string;
  name: string;
  description: string;
  version: string;
  changelog: string;
  channels: PublishChannel[];
  shareTargets: string[];
  agents: ProcessAgentSnapshot[];
  steps: ProcessStepSnapshot[];
  ownerId: string;
}): { package: ProcessPackage; version: ProcessVersion } {
  ensureHydrated();

  const now = Date.now();
  let pkg = findPackageByConversation(params.conversationId);
  if (!pkg) {
    pkg = {
      id: createId('pkg'),
      conversationId: params.conversationId,
      name: params.name.trim(),
      description: params.description.trim(),
      ownerId: params.ownerId,
      latestVersion: params.version.trim(),
      updatedAt: now,
    };
    memory.packages.push(pkg);
  } else {
    pkg = {
      ...pkg,
      name: params.name.trim(),
      description: params.description.trim(),
      latestVersion: params.version.trim(),
      updatedAt: now,
    };
    memory.packages = memory.packages.map((p) => (p.id === pkg!.id ? pkg! : p));
  }

  if (!memory.meta[pkg.id]) {
    memory.meta[pkg.id] = { category: '我发布的', tags: ['自定义'] };
  }

  const shareUrl = params.channels.includes('link')
    ? buildProcessSharePath(pkg.id, params.version.trim())
    : undefined;

  const versionRecord: ProcessVersion = {
    id: createId('ver'),
    packageId: pkg.id,
    conversationId: params.conversationId,
    version: params.version.trim(),
    changelog: params.changelog.trim(),
    agents: params.agents,
    steps: params.steps,
    channels: [...params.channels],
    shareUrl,
    shareTargets: params.channels.includes('direct_share')
      ? [...params.shareTargets]
      : undefined,
    createdAt: now,
  };
  memory.versions.push(versionRecord);

  params.channels.forEach((channel) => {
    const dist: Distribution = {
      versionId: versionRecord.id,
      channel,
      targets: channel === 'direct_share' ? [...params.shareTargets] : undefined,
      shareUrl: channel === 'link' ? shareUrl : undefined,
    };
    memory.distributions.push(dist);
  });

  persist();
  return { package: pkg, version: versionRecord };
}

export function versionExists(conversationId: string, version: string): boolean {
  ensureHydrated();
  return memory.versions.some(
    (v) => v.conversationId === conversationId && v.version === version.trim(),
  );
}

export function resetProcessPublishStore(): void {
  memory.packages = [];
  memory.versions = [];
  memory.distributions = [];
  memory.adoptions = [];
  memory.meta = {};
  hydrated = true;
  ensureDemoCatalog();
  persist();
}
