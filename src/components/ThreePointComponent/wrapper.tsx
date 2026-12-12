'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { message } from 'antd';
import type { ThreePointComponentWrapperProps } from './types';
import { eventsDataSchemaList } from './actions';
import ThreePointComponentComponent from './index';
import { useDispatch } from 'react-redux';
import {
  listMembers,
  searchCandidates,
  addMember,
  removeMember,
  updateMemberRole,
  PROJECT_ROLES,
  type GroupMember,
  type GroupMemberCandidate,
} from '@/mocks/groupMembers';
import {
  buildSharePreview,
  type ShareArtifact,
  type ShareMessage,
} from '@/mocks/conversationShare';
import {
  buildMarketplacePath,
  listMarketplaceAssets,
  publishSessionAssets,
  resolveSchemaCandidates,
  type AssetVisibility,
  type MarketplaceAsset,
  type SchemaCandidate,
} from '@/mocks/assetMarketplace';
import { listLiveSchemaCandidates } from '@/components/SchemaCanvas/schemaPublishBridge';
import type { DialogueFile } from '@/types/com.horsecoder.platform.mall.dialogue/sys/DialogueFile';

/**
 * 组件逻辑: 三点组件 — Agent 成员（双通道搜索计数 / 冲突 / 回读）
 */
const ThreePointComponentWrapper: React.FC<ThreePointComponentWrapperProps> = (props) => {
  const dispatch = useDispatch();
  const {
    loggedinUser,
    conversationId,
    dialogueFileList,
    messageList,
    dialogueDataSchemaList,
    previewUrlOfSelectedSchema,
  } = props;

  /** 本会话全量（快照 / 选中 / 改角色 / 移出） */
  const [members, setMembers] = useState<GroupMember[]>([]);
  /** 顶栏搜索后的展示列表（服务端过滤） */
  const [displayedMembers, setDisplayedMembers] = useState<GroupMember[]>([]);
  const [memberFilterQuery, setMemberFilterQuery] = useState('');
  const [memberMatched, setMemberMatched] = useState(0);
  const [memberTotal, setMemberTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [candidates, setCandidates] = useState<GroupMemberCandidate[]>([]);
  const [candidateQuery, setCandidateQuery] = useState('');
  const [candidateSelectedIds, setCandidateSelectedIds] = useState<string[]>([]);
  const [candidateMatched, setCandidateMatched] = useState(0);
  const [candidateTotal, setCandidateTotal] = useState(0);
  const [candidatePoolExhausted, setCandidatePoolExhausted] = useState(false);
  const [memberDetailId, setMemberDetailId] = useState<string | undefined>(undefined);
  const [roleEditing, setRoleEditing] = useState(false);
  const [roleDraft, setRoleDraft] = useState('');
  const [removeConfirming, setRemoveConfirming] = useState(false);
  const [sharePanelOpen, setSharePanelOpen] = useState(false);
  const [shareHistoryOpen, setShareHistoryOpen] = useState(false);
  const [shareTitle, setShareTitle] = useState('');
  const [shareVisibility, setShareVisibility] = useState<AssetVisibility>('org');
  const [shareCandidateMessages, setShareCandidateMessages] = useState<ShareMessage[]>([]);
  const [shareCandidateArtifacts, setShareCandidateArtifacts] = useState<ShareArtifact[]>([]);
  const [shareCandidateSchemas, setShareCandidateSchemas] = useState<SchemaCandidate[]>([]);
  const [shareSelectedMessageIds, setShareSelectedMessageIds] = useState<string[]>([]);
  const [shareSelectedArtifactIds, setShareSelectedArtifactIds] = useState<string[]>([]);
  const [shareSelectedSchemaIds, setShareSelectedSchemaIds] = useState<string[]>([]);
  const [publishSuccessAssets, setPublishSuccessAssets] = useState<MarketplaceAsset[]>([]);
  const [publishSuccessPath, setPublishSuccessPath] = useState<string | undefined>(undefined);
  const [publishedAssets, setPublishedAssets] = useState<MarketplaceAsset[]>([]);
  const memberSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const candidateSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const memberFilterQueryRef = useRef(memberFilterQuery);
  useEffect(() => {
    memberFilterQueryRef.current = memberFilterQuery;
  }, [memberFilterQuery]);

  const actions = {
    eventsDataSchemaList: useMemo(() => eventsDataSchemaList(dispatch), [dispatch]),
  };

  const projectRoleOptions = useMemo(
    () => PROJECT_ROLES.map((role) => ({ label: role, value: role })),
    [],
  );

  const memberDetail = useMemo(
    () => (memberDetailId ? members.find((m) => m.id === memberDetailId) : undefined),
    [memberDetailId, members],
  );

  useEffect(() => {
    if (!memberDetailId) {
      return;
    }
    if (!members.some((m) => m.id === memberDetailId)) {
      let cancelled = false;
      queueMicrotask(() => {
        if (cancelled) return;
        setMemberDetailId(undefined);
        setRoleEditing(false);
        setRoleDraft('');
        setRemoveConfirming(false);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [memberDetailId, members]);

  const applyMemberListResult = useCallback(
    (items: GroupMember[], total: number, matched: number, asFullList: boolean) => {
      if (asFullList) {
        setMembers(items);
      }
      setDisplayedMembers(items);
      setMemberTotal(total);
      setMemberMatched(matched);
    },
    [],
  );

  const reloadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const full = await listMembers(conversationId, '');
      if (!full.ok) {
        message.error(full.error.message);
        return;
      }
      setMembers(full.data.items);
      setMemberTotal(full.data.total);

      const q = memberFilterQueryRef.current;
      if (q.trim()) {
        const filtered = await listMembers(conversationId, q);
        if (filtered.ok) {
          setDisplayedMembers(filtered.data.items);
          setMemberMatched(filtered.data.matched);
          setMemberTotal(filtered.data.total);
        } else {
          message.error(filtered.error.message);
          applyMemberListResult(full.data.items, full.data.total, full.data.matched, false);
        }
      } else {
        setDisplayedMembers(full.data.items);
        setMemberMatched(full.data.matched);
      }
    } finally {
      setLoading(false);
    }
  }, [applyMemberListResult, conversationId]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void reloadMembers();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reloadMembers]);

  useEffect(() => {
    return () => {
      if (memberSearchTimerRef.current) {
        clearTimeout(memberSearchTimerRef.current);
      }
      if (candidateSearchTimerRef.current) {
        clearTimeout(candidateSearchTimerRef.current);
      }
    };
  }, []);

  const runMemberSearch = useCallback(
    async (query: string) => {
      setLoading(true);
      try {
        const result = await listMembers(conversationId, query);
        if (result.ok) {
          setDisplayedMembers(result.data.items);
          setMemberMatched(result.data.matched);
          setMemberTotal(result.data.total);
        } else {
          message.error(result.error.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [conversationId],
  );

  const onMemberFilterChange = useCallback(
    (query: string) => {
      setMemberFilterQuery(query);
      if (memberSearchTimerRef.current) {
        clearTimeout(memberSearchTimerRef.current);
      }
      memberSearchTimerRef.current = setTimeout(() => {
        void runMemberSearch(query);
      }, 200);
    },
    [runMemberSearch],
  );

  const onOpenMemberDetail = useCallback((memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    setAddPanelOpen(false);
    setSharePanelOpen(false);
    setShareHistoryOpen(false);
    setMemberDetailId(memberId);
    setRoleEditing(false);
    setRoleDraft(target?.projectRole ?? '');
    setRemoveConfirming(false);
  }, [members]);

  const onCloseMemberDetail = useCallback(() => {
    setMemberDetailId(undefined);
    setRoleEditing(false);
    setRoleDraft('');
    setRemoveConfirming(false);
  }, []);

  const onStartEditRole = useCallback(() => {
    if (!memberDetail) {
      return;
    }
    setRemoveConfirming(false);
    setRoleDraft(memberDetail.projectRole);
    setRoleEditing(true);
  }, [memberDetail]);

  const runCandidateSearch = useCallback(
    async (query: string) => {
      setLoading(true);
      try {
        const result = await searchCandidates(conversationId, query);
        if (result.ok) {
          setCandidates(result.data.items);
          setCandidateMatched(result.data.matched);
          setCandidateTotal(result.data.total);
          if (!query.trim()) {
            setCandidatePoolExhausted(result.data.total === 0);
          }
        } else {
          message.error(result.error.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [conversationId],
  );

  const onOpenAddPanel = useCallback(async () => {
    setMemberDetailId(undefined);
    setRoleEditing(false);
    setRemoveConfirming(false);
    setSharePanelOpen(false);
    setShareHistoryOpen(false);
    setAddPanelOpen(true);
    setCandidateSelectedIds([]);
    setCandidateQuery('');
    await runCandidateSearch('');
  }, [runCandidateSearch]);

  const onCloseAddPanel = useCallback(() => {
    setAddPanelOpen(false);
    setCandidateSelectedIds([]);
    setCandidateQuery('');
    if (candidateSearchTimerRef.current) {
      clearTimeout(candidateSearchTimerRef.current);
    }
  }, []);

  const onCandidateQueryChange = useCallback(
    (query: string) => {
      setCandidateQuery(query);
      if (candidateSearchTimerRef.current) {
        clearTimeout(candidateSearchTimerRef.current);
      }
      candidateSearchTimerRef.current = setTimeout(() => {
        void runCandidateSearch(query);
      }, 200);
    },
    [runCandidateSearch],
  );

  const onToggleCandidateSelect = useCallback((candidateId: string) => {
    setCandidateSelectedIds((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : [...prev, candidateId],
    );
  }, []);

  const syncFromServerOrRollback = useCallback(
    async (snapshot: GroupMember[]) => {
      const reload = await listMembers(conversationId, '');
      if (reload.ok) {
        setMembers(reload.data.items);
        const q = memberFilterQueryRef.current;
        if (q.trim()) {
          const filtered = await listMembers(conversationId, q);
          if (filtered.ok) {
            setDisplayedMembers(filtered.data.items);
            setMemberMatched(filtered.data.matched);
            setMemberTotal(filtered.data.total);
          } else {
            setDisplayedMembers(reload.data.items);
            setMemberMatched(reload.data.matched);
            setMemberTotal(reload.data.total);
          }
        } else {
          setDisplayedMembers(reload.data.items);
          setMemberMatched(reload.data.matched);
          setMemberTotal(reload.data.total);
        }
      } else {
        setMembers(snapshot);
        setDisplayedMembers(snapshot);
        setMemberTotal(snapshot.length);
        setMemberMatched(snapshot.length);
      }
    },
    [conversationId],
  );

  const onConfirmAdd = useCallback(async () => {
    if (candidateSelectedIds.length === 0) {
      message.warning('请先选择要添加的 Agent');
      return;
    }

    const snapshot = members;
    const toAdd = candidates.filter((c) => candidateSelectedIds.includes(c.id));
    setLoading(true);

    try {
      for (const candidate of toAdd) {
        const result = await addMember(conversationId, candidate);
        if (!result.ok) {
          await syncFromServerOrRollback(snapshot);
          message.error(result.error.message);
          return;
        }
      }

      await reloadMembers();
      message.success(`已添加 ${toAdd.length} 个 Agent`);
      setAddPanelOpen(false);
      setCandidateSelectedIds([]);
      setCandidateQuery('');
    } catch (e) {
      await syncFromServerOrRollback(snapshot);
      message.error(e instanceof Error ? e.message : '添加失败，界面已与服务端对齐');
    } finally {
      setLoading(false);
    }
  }, [candidateSelectedIds, candidates, conversationId, members, reloadMembers, syncFromServerOrRollback]);

  const executeRemoveMember = useCallback(
    async (memberId: string, confirmed: boolean) => {
      const snapshot = members;
      setLoading(true);
      try {
        const result = await removeMember(conversationId, memberId, { confirmed });
        if (!result.ok) {
          await syncFromServerOrRollback(snapshot);
          message.error(result.error.message);
          return;
        }

        await reloadMembers();
        setMemberDetailId(undefined);
        setRoleEditing(false);
        setRoleDraft('');
        setRemoveConfirming(false);
        message.success('已移除成员');
      } catch (e) {
        await syncFromServerOrRollback(snapshot);
        message.error(e instanceof Error ? e.message : '移出失败，界面已与服务端对齐');
      } finally {
        setLoading(false);
      }
    },
    [conversationId, members, reloadMembers, syncFromServerOrRollback],
  );

  const onStartRemoveMember = useCallback(() => {
    if (!memberDetail) {
      message.warning('请先打开 Agent 资料');
      return;
    }
    setRoleEditing(false);
    setRemoveConfirming(true);
  }, [memberDetail]);

  const onCancelRemoveMember = useCallback(() => {
    setRemoveConfirming(false);
  }, []);

  const onConfirmRemoveMember = useCallback(() => {
    if (!memberDetail) {
      message.warning('请先打开 Agent 资料');
      return;
    }
    void executeRemoveMember(memberDetail.id, true);
  }, [executeRemoveMember, memberDetail]);

  const onSaveRole = useCallback(async () => {
    if (!memberDetail) {
      message.warning('请先打开 Agent 资料再修改角色');
      return;
    }
    if (!roleDraft) {
      message.warning('请选择项目角色');
      return;
    }

    const snapshot = members;
    setLoading(true);
    try {
      const result = await updateMemberRole(conversationId, memberDetail.id, roleDraft);
      if (!result.ok) {
        await syncFromServerOrRollback(snapshot);
        message.error(result.error.message);
        setRoleDraft(memberDetail.projectRole);
        return;
      }

      await reloadMembers();
      setRoleEditing(false);
      message.success('项目角色已更新');
    } catch (e) {
      await syncFromServerOrRollback(snapshot);
      message.error(e instanceof Error ? e.message : '修改角色失败，界面已与服务端对齐');
    } finally {
      setLoading(false);
    }
  }, [conversationId, memberDetail, members, reloadMembers, roleDraft, syncFromServerOrRollback]);

  const filesToArtifacts = useCallback((files: DialogueFile[]): ShareArtifact[] => {
    return files.map((file) => ({
      id: file.id,
      name: file.fileName || '未命名文件',
      kind: guessArtifactKind(file.fileType || file.fileName || ''),
    }));
  }, []);

  const reloadPublishedAssets = useCallback(async () => {
    const result = await listMarketplaceAssets({ keyword: '' });
    if (!result.ok) {
      message.error(result.error.message);
      return;
    }
    const mine = conversationId
      ? result.data.filter((item) => item.conversationId === conversationId)
      : result.data;
    setPublishedAssets(mine);
  }, [conversationId]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void reloadPublishedAssets();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reloadPublishedAssets]);

  const onOpenSharePanel = useCallback(() => {
    setAddPanelOpen(false);
    setMemberDetailId(undefined);
    setShareHistoryOpen(false);
    setPublishSuccessAssets([]);
    setPublishSuccessPath(undefined);

    const liveMessages =
      messageList ??
      (typeof window !== 'undefined'
        ? (window as Window & { CHAT?: { messageList?: unknown } }).CHAT?.messageList
        : undefined);
    const preview = buildSharePreview(
      liveMessages,
      filesToArtifacts(dialogueFileList || []),
      conversationId,
    );
    const schemas = resolveSchemaCandidates(
      listLiveSchemaCandidates(conversationId),
      conversationId,
    );
    setShareCandidateMessages(preview.messages);
    setShareCandidateArtifacts(preview.artifacts);
    setShareCandidateSchemas(schemas);
    setShareSelectedMessageIds(preview.messages.map((m) => m.id));
    setShareSelectedArtifactIds(preview.artifacts.map((a) => a.id));
    setShareSelectedSchemaIds(schemas.map((s) => s.id));
    setShareVisibility('org');
    setShareTitle((prev) => prev || `会话成果 ${conversationId?.slice(-6) || ''}`.trim());
    setSharePanelOpen(true);
  }, [conversationId, dialogueFileList, filesToArtifacts, messageList]);

  const onCloseSharePanel = useCallback(() => {
    setSharePanelOpen(false);
    setPublishSuccessAssets([]);
    setPublishSuccessPath(undefined);
  }, []);

  const onOpenShareHistory = useCallback(async () => {
    setAddPanelOpen(false);
    setMemberDetailId(undefined);
    setSharePanelOpen(false);
    setShareHistoryOpen(true);
    setLoading(true);
    try {
      await reloadPublishedAssets();
    } finally {
      setLoading(false);
    }
  }, [reloadPublishedAssets]);

  const onCloseShareHistory = useCallback(() => {
    setShareHistoryOpen(false);
  }, []);

  const onToggleShareMessage = useCallback((messageId: string) => {
    setShareSelectedMessageIds((prev) =>
      prev.includes(messageId) ? prev.filter((id) => id !== messageId) : [...prev, messageId],
    );
  }, []);

  const onToggleShareArtifact = useCallback((artifactId: string) => {
    setShareSelectedArtifactIds((prev) =>
      prev.includes(artifactId) ? prev.filter((id) => id !== artifactId) : [...prev, artifactId],
    );
  }, []);

  const onToggleShareSchema = useCallback((schemaId: string) => {
    setShareSelectedSchemaIds((prev) =>
      prev.includes(schemaId) ? prev.filter((id) => id !== schemaId) : [...prev, schemaId],
    );
  }, []);

  const onToggleShareAllMessages = useCallback(() => {
    setShareSelectedMessageIds((prev) =>
      prev.length === shareCandidateMessages.length
        ? []
        : shareCandidateMessages.map((m) => m.id),
    );
  }, [shareCandidateMessages]);

  const onToggleShareAllArtifacts = useCallback(() => {
    setShareSelectedArtifactIds((prev) =>
      prev.length === shareCandidateArtifacts.length
        ? []
        : shareCandidateArtifacts.map((a) => a.id),
    );
  }, [shareCandidateArtifacts]);

  const onToggleShareAllSchemas = useCallback(() => {
    setShareSelectedSchemaIds((prev) =>
      prev.length === shareCandidateSchemas.length
        ? []
        : shareCandidateSchemas.map((s) => s.id),
    );
  }, [shareCandidateSchemas]);

  const onConfirmShare = useCallback(async () => {
    if (!conversationId) {
      message.error('缺少会话 ID，无法沉淀成果');
      return;
    }

    const selectedMessages = shareCandidateMessages.filter((m) =>
      shareSelectedMessageIds.includes(m.id),
    );
    const selectedArtifacts = shareCandidateArtifacts.filter((a) =>
      shareSelectedArtifactIds.includes(a.id),
    );
    const selectedSchemas = shareCandidateSchemas.filter((s) =>
      shareSelectedSchemaIds.includes(s.id),
    );

    setLoading(true);
    try {
      const result = await publishSessionAssets({
        conversationId,
        titlePrefix: shareTitle,
        visibility: shareVisibility,
        ownerId: loggedinUser?.id,
        messages: selectedMessages,
        reports: selectedArtifacts.map((a) => ({
          id: a.id,
          name: a.name,
          fileKind: a.kind,
        })),
        schemas: selectedSchemas,
      });

      if (!result.ok) {
        message.error(result.error.message);
        return;
      }

      setPublishSuccessAssets(result.data.assets);
      const first = result.data.assets[0];
      setPublishSuccessPath(
        first ? buildMarketplacePath(first.id) : result.data.conversationSharePath,
      );
      await reloadPublishedAssets();
      message.success(`已沉淀 ${result.data.assets.length} 项成果到商城`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : '沉淀失败');
    } finally {
      setLoading(false);
    }
  }, [
    conversationId,
    loggedinUser,
    reloadPublishedAssets,
    shareCandidateArtifacts,
    shareCandidateMessages,
    shareCandidateSchemas,
    shareSelectedArtifactIds,
    shareSelectedMessageIds,
    shareSelectedSchemaIds,
    shareTitle,
    shareVisibility,
  ]);

  return (
    <ThreePointComponentComponent
      loggedinUser={loggedinUser}
      conversationId={conversationId}
      dialogueFileList={dialogueFileList}
      dialogueDataSchemaList={dialogueDataSchemaList}
      previewUrlOfSelectedSchema={previewUrlOfSelectedSchema}
      onOpenSchemaEditor={props.onOpenSchemaEditor}
      actions={actions}
      displayedMembers={displayedMembers}
      memberFilterQuery={memberFilterQuery}
      memberMatched={memberMatched}
      memberTotal={memberTotal}
      loading={loading}
      addPanelOpen={addPanelOpen}
      candidates={candidates}
      candidateQuery={candidateQuery}
      candidateSelectedIds={candidateSelectedIds}
      candidateMatched={candidateMatched}
      candidateTotal={candidateTotal}
      candidatePoolExhausted={candidatePoolExhausted}
      memberDetail={memberDetail}
      roleEditing={roleEditing}
      roleDraft={roleDraft}
      removeConfirming={removeConfirming}
      projectRoleOptions={projectRoleOptions}
      sharePanelOpen={sharePanelOpen}
      shareHistoryOpen={shareHistoryOpen}
      shareTitle={shareTitle}
      shareVisibility={shareVisibility}
      shareCandidateMessages={shareCandidateMessages}
      shareCandidateArtifacts={shareCandidateArtifacts}
      shareCandidateSchemas={shareCandidateSchemas}
      shareSelectedMessageIds={shareSelectedMessageIds}
      shareSelectedArtifactIds={shareSelectedArtifactIds}
      shareSelectedSchemaIds={shareSelectedSchemaIds}
      publishSuccessAssets={publishSuccessAssets}
      publishSuccessPath={publishSuccessPath}
      publishedAssets={publishedAssets}
      onMemberFilterChange={onMemberFilterChange}
      onOpenMemberDetail={onOpenMemberDetail}
      onCloseMemberDetail={onCloseMemberDetail}
      onOpenAddPanel={onOpenAddPanel}
      onCloseAddPanel={onCloseAddPanel}
      onCandidateQueryChange={onCandidateQueryChange}
      onToggleCandidateSelect={onToggleCandidateSelect}
      onConfirmAdd={onConfirmAdd}
      onStartRemoveMember={onStartRemoveMember}
      onCancelRemoveMember={onCancelRemoveMember}
      onConfirmRemoveMember={onConfirmRemoveMember}
      onStartEditRole={onStartEditRole}
      onRoleDraftChange={setRoleDraft}
      onSaveRole={onSaveRole}
      onOpenSharePanel={onOpenSharePanel}
      onCloseSharePanel={onCloseSharePanel}
      onOpenShareHistory={onOpenShareHistory}
      onCloseShareHistory={onCloseShareHistory}
      onShareTitleChange={setShareTitle}
      onShareVisibilityChange={setShareVisibility}
      onToggleShareMessage={onToggleShareMessage}
      onToggleShareArtifact={onToggleShareArtifact}
      onToggleShareSchema={onToggleShareSchema}
      onToggleShareAllMessages={onToggleShareAllMessages}
      onToggleShareAllArtifacts={onToggleShareAllArtifacts}
      onToggleShareAllSchemas={onToggleShareAllSchemas}
      onConfirmShare={onConfirmShare}
    />
  );
};

function guessArtifactKind(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('png') || lower.includes('jpg') || lower.includes('image')) {
    return 'image';
  }
  if (
    lower.includes('csv') ||
    lower.includes('xlsx') ||
    lower.includes('xls') ||
    lower.includes('table')
  ) {
    return 'table';
  }
  if (
    lower.includes('md') ||
    lower.includes('pdf') ||
    lower.includes('doc') ||
    lower.includes('report')
  ) {
    return 'report';
  }
  return 'file';
}

export default ThreePointComponentWrapper;
