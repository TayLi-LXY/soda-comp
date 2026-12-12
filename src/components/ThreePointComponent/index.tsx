import React from 'react';
import { Input, Checkbox, Button, Spin, Empty, Select } from 'antd';
import { DatabaseOutlined } from '@ant-design/icons';
import GroupChatSettingAvatarWrapper from '@/components/GroupChatSettingAvatar/wrapper';
import GroupFileWrapper from '@/components/GroupFile/wrapper';
import DataSchemaWrapper from '@/components/DataSchema/wrapper';
import Link from 'next/link';
import styles from './index.module.css';
import type { ThreePointComponentProps } from './types';

const ARTIFACT_KIND_LABEL: Record<string, string> = {
  report: '报告',
  table: '表格',
  image: '图片',
  file: '文件',
};

/**
 * 组件布局: 三点组件（群聊设置 — 会话 Agent 成员）
 * 添加成员 / 成员资料 / 移除确认：抽屉内覆盖视图（微信式），不另开 Modal。
 */
const AVATAR_COLORS = [
  '#3867d6',
  '#20bf6b',
  '#eb3b5a',
  '#fa8231',
  '#8854d0',
  '#0fb9b1',
  '#4b6584',
  '#2d98da',
];

function getAvatarInitial(name?: string): string {
  const text = Array.from((name || '').trim()).find((ch) => ch.trim());
  return text || '智';
}

function getAvatarColor(name?: string): string {
  const source = (name || '').trim() || '智';
  let hash = 0;
  Array.from(source).forEach((char) => {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  });
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

const ThreePointComponentComponent: React.FC<ThreePointComponentProps> = (props) => {
  const candidateEmptyDescription = props.candidatePoolExhausted
    ? '可添加的 Agent 已全部在当前会话中'
    : props.candidateQuery.trim()
      ? '无匹配的历史会话 Agent'
      : '暂无可添加的历史会话 Agent';

  const detail = props.memberDetail;
  const detailInitial = getAvatarInitial(detail?.name);
  const detailColor = getAvatarColor(detail?.name);

  return (
    <div className={styles.threeOclock}>
      <div className={styles.settingsBody}>
        <div className={styles.threeOclockDiv0}>
          <Input
            className={styles.threeOclockDiv0Input0}
            placeholder="搜索本会话 Agent（名称 / 角色 / 来源会话）"
            allowClear
            value={props.memberFilterQuery}
            onChange={(e) => props.onMemberFilterChange(e.target.value)}
          />
          <p className={styles.searchCount}>
            匹配 {props.memberMatched} / 共 {props.memberTotal}
          </p>
        </div>
        <div className={styles.threeOclockDiv1}>
          <div className={styles.memberSectionHeader}>
            <span className={styles.memberSectionTitle}>群成员（Agent）</span>
          </div>

          <Spin spinning={props.loading && !props.addPanelOpen && !detail}>
            <div className={styles.threeOclockDiv1Div0}>
              {props.displayedMembers.map((member) => (
                <GroupChatSettingAvatarWrapper
                  key={member.id}
                  member={member}
                  onOpenDetail={props.onOpenMemberDetail}
                />
              ))}

              <div
                className={styles.threeOclockDiv1Div0Div1}
                onClick={props.onOpenAddPanel}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    props.onOpenAddPanel();
                  }
                }}
              >
                <div className={styles.threeOclockDiv1Div0Div1Div0}>
                  <p className={styles.threeOclockDiv1Div0Div1Div0P0}>{`+`}</p>
                </div>
                <p className={styles.threeOclockDiv1Div0Div1P1}>{`添加`}</p>
              </div>
            </div>
          </Spin>

          <div className={styles.threeOclockDiv1Div1}>
            <GroupFileWrapper dialogueFileList={props.dialogueFileList} />
          </div>
          <div className={styles.threeOclockDiv1Div2}>
            <div className={styles.threeOclockDiv1Div2Div0}>
              <Button icon={<DatabaseOutlined />} onClick={props.onOpenSchemaEditor}>编排数据 Schema</Button>
              <DataSchemaWrapper
                {...props.actions.eventsDataSchemaList}
                dialogueDataSchemaList={props.dialogueDataSchemaList}
              />
            </div>
          </div>

          <div className={styles.publishSection}>
            <span className={styles.memberSectionTitle}>成果沉淀</span>
            <button
              type="button"
              className={styles.publishActionBar}
              onClick={props.onOpenSharePanel}
              disabled={props.loading}
            >
              拆解并发布成果
            </button>
            <button
              type="button"
              className={styles.publishActionBar}
              onClick={props.onOpenShareHistory}
              disabled={props.loading}
            >
              本会话已发布
              {props.publishedAssets.length > 0 ? `（${props.publishedAssets.length}）` : ''}
            </button>
            <Link href="/marketplace" className={styles.publishActionBar}>
              打开成果商城
            </Link>
          </div>
        </div>
      </div>

      {props.addPanelOpen && (
        <div className={styles.addPanel} role="dialog" aria-label="添加 Agent">
          <div className={styles.addPanelHeader}>
            <button
              type="button"
              className={styles.addPanelBack}
              onClick={props.onCloseAddPanel}
              aria-label="返回"
            >
              ‹
            </button>
            <span className={styles.addPanelTitle}>添加 Agent</span>
            <Button
              type="link"
              className={styles.addPanelConfirm}
              loading={props.loading}
              disabled={props.candidateSelectedIds.length === 0}
              onClick={props.onConfirmAdd}
            >
              完成
              {props.candidateSelectedIds.length > 0
                ? `(${props.candidateSelectedIds.length})`
                : ''}
            </Button>
          </div>

          <div className={styles.addPanelBody}>
            <Input
              className={styles.candidateSearch}
              placeholder="按名称 / 项目角色 / 来源会话检索"
              allowClear
              value={props.candidateQuery}
              onChange={(e) => props.onCandidateQueryChange(e.target.value)}
            />
            <p className={styles.searchCount}>
              匹配 {props.candidateMatched} / 共 {props.candidateTotal}（可添加池）
            </p>
            <Spin spinning={props.loading}>
              {props.candidates.length === 0 ? (
                <Empty description={candidateEmptyDescription} />
              ) : (
                <div className={styles.candidateList}>
                  {props.candidates.map((c) => {
                    const initial = getAvatarInitial(c.name);
                    return (
                      <label key={c.id} className={styles.candidateItem}>
                        <Checkbox
                          checked={props.candidateSelectedIds.includes(c.id)}
                          onChange={() => props.onToggleCandidateSelect(c.id)}
                        />
                        <span
                          className={styles.candidateAvatar}
                          style={{ backgroundColor: getAvatarColor(c.name) }}
                          aria-hidden
                        >
                          {initial}
                        </span>
                        <span className={styles.candidateName}>{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </Spin>
          </div>
        </div>
      )}

      {detail && (
        <div className={styles.memberDetailPanel} role="dialog" aria-label="Agent 资料">
          <div className={styles.addPanelHeader}>
            <button
              type="button"
              className={styles.addPanelBack}
              onClick={props.onCloseMemberDetail}
              aria-label="返回"
            >
              ‹
            </button>
            <span className={styles.addPanelTitle}>Agent 资料</span>
            <span className={styles.addPanelHeaderSpacer} />
          </div>

          <div className={styles.memberDetailBody}>
            <div className={styles.memberDetailHero}>
              <div
                className={styles.memberDetailAvatar}
                style={{ backgroundColor: detailColor }}
                aria-hidden
              >
                {detailInitial}
              </div>
              <div className={styles.memberDetailMeta}>
                <p className={styles.memberDetailName}>{detail.name}</p>
                <p className={styles.memberDetailLine}>角色：{detail.projectRole}</p>
                <p className={styles.memberDetailLine}>
                  来源会话：{detail.originSessionTitle || '未知会话'}
                </p>
                {detail.inUse && <p className={styles.memberDetailInUse}>使用中</p>}
              </div>
            </div>

            {!props.roleEditing ? (
              <button
                type="button"
                className={styles.memberDetailAction}
                onClick={props.onStartEditRole}
              >
                <span>修改角色</span>
                <span className={styles.memberDetailActionArrow}>›</span>
              </button>
            ) : (
              <div className={styles.memberDetailRoleEditor}>
                <p className={styles.memberDetailRoleHint}>选择项目角色（同会话内不可重复）</p>
                <div className={styles.memberDetailRoleRow}>
                  <Select
                    className={styles.roleSelect}
                    value={props.roleDraft}
                    options={props.projectRoleOptions}
                    onChange={(value) => props.onRoleDraftChange(value)}
                  />
                  <Button type="primary" size="small" loading={props.loading} onClick={props.onSaveRole}>
                    保存
                  </Button>
                </div>
              </div>
            )}

            {!props.removeConfirming ? (
              <button
                type="button"
                className={`${styles.memberDetailAction} ${styles.memberDetailDangerAction}`}
                onClick={props.onStartRemoveMember}
                disabled={props.loading}
              >
                <span>移除成员</span>
                <span className={styles.memberDetailActionArrow}>›</span>
              </button>
            ) : (
              <div className={styles.memberDetailRemoveConfirm}>
                <p className={styles.memberDetailRemoveTitle}>
                  {detail.inUse ? '确认移出正在使用的 Agent？' : '确认移除成员？'}
                </p>
                <p className={styles.memberDetailRemoveHint}>
                  {detail.inUse
                    ? `「${detail.name}」正在参与当前协作。移出后可能中断相关任务，是否继续？`
                    : `确定将「${detail.name}」移出当前会话吗？`}
                </p>
                <div className={styles.memberDetailRemoveActions}>
                  <Button size="small" onClick={props.onCancelRemoveMember} disabled={props.loading}>
                    取消
                  </Button>
                  <Button
                    type="primary"
                    danger
                    size="small"
                    loading={props.loading}
                    onClick={props.onConfirmRemoveMember}
                  >
                    确认移除
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {props.sharePanelOpen && (
        <div className={styles.addPanel} role="dialog" aria-label="成果拆解发布">
          <div className={styles.addPanelHeader}>
            <button
              type="button"
              className={styles.addPanelBack}
              onClick={props.onCloseSharePanel}
              aria-label="返回"
            >
              ‹
            </button>
            <span className={styles.addPanelTitle}>沉淀成果</span>
            {props.publishSuccessAssets.length === 0 ? (
              <Button
                type="link"
                className={styles.addPanelConfirm}
                loading={props.loading}
                onClick={props.onConfirmShare}
              >
                发布到商城
              </Button>
            ) : (
              <span className={styles.addPanelHeaderSpacer} />
            )}
          </div>

          <div className={styles.addPanelBody}>
            {props.publishSuccessAssets.length > 0 ? (
              <div className={styles.publishSuccessBox}>
                <p className={styles.publishSuccessTitle}>
                  已沉淀 {props.publishSuccessAssets.length} 项内容型资产
                </p>
                <ul className={styles.publishPreviewList}>
                  {props.publishSuccessAssets.map((asset) => (
                    <li key={asset.id}>
                      {asset.title}
                      <span className={styles.publishPreviewMeta}> · {asset.category}</span>
                    </li>
                  ))}
                </ul>
                {props.publishSuccessPath ? (
                  <p className={styles.publishShareUrl}>{props.publishSuccessPath}</p>
                ) : null}
                {props.publishSuccessPath ? (
                  <Link href={props.publishSuccessPath}>
                    <Button block style={{ marginBottom: 8 }}>
                      打开商品详情
                    </Button>
                  </Link>
                ) : null}
                <Link href="/marketplace">
                  <Button block style={{ marginBottom: 8 }}>
                    打开成果商城
                  </Button>
                </Link>
                <Button type="primary" block onClick={props.onCloseSharePanel}>
                  完成
                </Button>
              </div>
            ) : (
              <Spin spinning={props.loading}>
                <section className={styles.publishBlock}>
                  <p className={styles.publishBlockTitle}>发布信息</p>
                  <label className={styles.publishField}>
                    <span>标题前缀</span>
                    <Input
                      value={props.shareTitle}
                      onChange={(e) => props.onShareTitleChange(e.target.value)}
                      placeholder="例如：三月算薪差异"
                      maxLength={40}
                    />
                  </label>
                  <label className={styles.publishField}>
                    <span>可见范围</span>
                    <Select
                      value={props.shareVisibility}
                      onChange={props.onShareVisibilityChange}
                      options={[
                        { value: 'org', label: '组织内' },
                        { value: 'private', label: '仅自己' },
                      ]}
                    />
                  </label>
                  <p className={styles.publishHint}>
                    勾选可沉淀成果；不会自动全量上架。明细数据行默认不进包。
                  </p>
                </section>

                <section className={styles.publishBlock}>
                  <div className={styles.publishedVersionHead}>
                    <p className={styles.publishBlockTitle}>对话案例</p>
                    <Button type="link" size="small" onClick={props.onToggleShareAllMessages}>
                      {props.shareSelectedMessageIds.length ===
                      props.shareCandidateMessages.length
                        ? '取消全选'
                        : '全选'}
                    </Button>
                  </div>
                  {props.shareCandidateMessages.length === 0 ? (
                    <Empty description="暂无可沉淀消息" />
                  ) : (
                    <div className={styles.publishChannelList}>
                      {props.shareCandidateMessages.map((msg) => (
                        <label key={msg.id} className={styles.publishChannelItem}>
                          <Checkbox
                            checked={props.shareSelectedMessageIds.includes(msg.id)}
                            onChange={() => props.onToggleShareMessage(msg.id)}
                          />
                          <span>
                            <strong>{msg.senderLabel}</strong>
                            <span className={styles.publishPreviewMeta}>
                              {' '}
                              — {msg.content.slice(0, 80)}
                              {msg.content.length > 80 ? '…' : ''}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.publishBlock}>
                  <div className={styles.publishedVersionHead}>
                    <p className={styles.publishBlockTitle}>报告与产出</p>
                    <Button type="link" size="small" onClick={props.onToggleShareAllArtifacts}>
                      {props.shareSelectedArtifactIds.length ===
                      props.shareCandidateArtifacts.length
                        ? '取消全选'
                        : '全选'}
                    </Button>
                  </div>
                  {props.shareCandidateArtifacts.length === 0 ? (
                    <Empty description="暂无产出可勾选" />
                  ) : (
                    <div className={styles.publishChannelList}>
                      {props.shareCandidateArtifacts.map((file) => (
                        <label key={file.id} className={styles.publishChannelItem}>
                          <Checkbox
                            checked={props.shareSelectedArtifactIds.includes(file.id)}
                            onChange={() => props.onToggleShareArtifact(file.id)}
                          />
                          <span>
                            {file.name}
                            <span className={styles.publishPreviewMeta}>
                              {' '}
                              · {ARTIFACT_KIND_LABEL[file.kind] || file.kind}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.publishBlock}>
                  <div className={styles.publishedVersionHead}>
                    <p className={styles.publishBlockTitle}>数据契约（Schema）</p>
                    <Button type="link" size="small" onClick={props.onToggleShareAllSchemas}>
                      {props.shareSelectedSchemaIds.length ===
                      props.shareCandidateSchemas.length
                        ? '取消全选'
                        : '全选'}
                    </Button>
                  </div>
                  {props.shareCandidateSchemas.length === 0 ? (
                    <Empty description="暂无 Schema 候选" />
                  ) : (
                    <div className={styles.publishChannelList}>
                      {props.shareCandidateSchemas.map((schema) => (
                        <label key={schema.id} className={styles.publishChannelItem}>
                          <Checkbox
                            checked={props.shareSelectedSchemaIds.includes(schema.id)}
                            onChange={() => props.onToggleShareSchema(schema.id)}
                          />
                          <span>
                            {schema.versionLabel}
                            <span className={styles.publishPreviewMeta}>
                              {' '}
                              · {schema.tableCount} 表 / {schema.fieldCount} 字段
                              {schema.source === 'demo' ? ' · 演示' : ''}
                              （不含明细行）
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              </Spin>
            )}
          </div>
        </div>
      )}

      {props.shareHistoryOpen && (
        <div className={styles.addPanel} role="dialog" aria-label="本会话已发布">
          <div className={styles.addPanelHeader}>
            <button
              type="button"
              className={styles.addPanelBack}
              onClick={props.onCloseShareHistory}
              aria-label="返回"
            >
              ‹
            </button>
            <span className={styles.addPanelTitle}>本会话已发布</span>
            <span className={styles.addPanelHeaderSpacer} />
          </div>
          <div className={styles.addPanelBody}>
            <Spin spinning={props.loading}>
              {props.publishedAssets.length === 0 ? (
                <Empty description="本会话还没有沉淀到商城的资产" />
              ) : (
                <ul className={styles.publishedVersionList}>
                  {props.publishedAssets.map((item) => (
                    <li key={item.id} className={styles.publishedVersionItem}>
                      <div className={styles.publishedVersionHead}>
                        <span className={styles.publishedVersionTag}>{item.title}</span>
                        <span className={styles.publishedVersionTime}>
                          {new Date(item.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className={styles.publishHint}>
                        {item.category} · v{item.latestVersion} · {item.visibility}
                      </p>
                      <Link href={`/marketplace/${item.id}`}>
                        <Button type="link" size="small" style={{ padding: 0 }}>
                          打开
                        </Button>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Spin>
          </div>
        </div>
      )}
    </div>
  );
};

export default ThreePointComponentComponent;
