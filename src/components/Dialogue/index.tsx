import React from 'react';
import DialogueModeSwitchingComponentWrapper from '@/components/DialogueModeSwitchingComponent/wrapper';
import { Tooltip, Drawer } from 'antd';
import { ArrowDownOutlined, BarChartOutlined, DatabaseOutlined, EllipsisOutlined, FileSearchOutlined, TableOutlined, ThunderboltOutlined } from '@ant-design/icons';
import BrandLogo from '@/components/BrandLogo';
import { requestOpenImportedTable, useTableSession } from '@/components/SchemaCanvas/tableSession';
import { closeFilePreview } from '@/components/Panel/filePreviewSession';
import QAComponentWrapper from '@/components/QAComponent/wrapper';
import DroppedUploadInputWrapper from '@/components/DroppedUploadInput/wrapper';
import ThreePointComponentWrapper from '@/components/ThreePointComponent/wrapper';
import styles from './index.module.css';
import type { DialogueProps } from './types';
import { useDispatch } from 'react-redux';
import { refreshPanelComponentActiveSubpanelState } from '@/models/Panel/action';

const STARTER_PROMPTS = [
  {
    icon: <DatabaseOutlined style={{ color: '#1677ff' }} />,
    title: '上传并探索数据表',
    desc: '拖入 CSV / Excel 文件，自动生成数据模型与字段摘要',
    prompt: '请帮我分析这份数据表的结构、核心指标分布和异常值，并给出建议的分析维度。',
  },
  {
    icon: <BarChartOutlined style={{ color: '#722ed1' }} />,
    title: '趋势与对比分析',
    desc: '按时间或业务分类聚合关键指标并生成洞察总结',
    prompt: '请按月统计关键业务指标的变化趋势，找出增长最快和下滑最明显的分类。',
  },
  {
    icon: <FileSearchOutlined style={{ color: '#13c2c2' }} />,
    title: '异常诊断与 Top 排行',
    desc: '快速定位头部贡献项、长尾分布与潜在风险项',
    prompt: '请帮我筛选出贡献排名前 10 的项目，并检查是否存在异常波动或缺失数据。',
  },
  {
    icon: <ThunderboltOutlined style={{ color: '#fa8c16' }} />,
    title: '自动生成业务简报',
    desc: '提炼核心结论、数据依据与可落地的优化建议',
    prompt: '请基于当前数据生成一份管理层可读的业务分析简报，包含核心结论与行动建议。',
  },
];

/**
 * 组件布局: 对话
 */
const DialogueComponent: React.FC<DialogueProps> = (props) => {
  const dispatch = useDispatch();
  const { messages: importedTables } = useTableSession(props.conversationId || 'new');
  const openImportedTable = (id: string) => {
    closeFilePreview(props.conversationId || 'new');
    dispatch(refreshPanelComponentActiveSubpanelState('data'));
    requestOpenImportedTable(props.conversationId || 'new', id);
  };

  if (!props.conversationId) {
    return (
      <div className={styles.dialogueContainerDiv0}>
        <div className={styles.emptyWelcome}>
          <div className={styles.emptyWelcomeBadge}><BrandLogo size={46} /></div>
          <h3 className={styles.emptyWelcomeTitle}>欢迎使用 DataAgent 智能数据分析</h3>
          <p className={styles.emptyWelcomeSubtitle}>上传 CSV / Excel 数据文件，或直接选择一个分析场景开始对话</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={styles.dialogueContainer}
      >
        <div
          className={styles.dialogueContainerDiv0}
        >
          <div
            className={styles.dialogueContainerDiv0Div0}
          >
            <div
              className={styles.dialogueContainerDiv0Div0Div0}
            >
              <BrandLogo size={22} />
              <p
                className={styles.dialogueContainerDiv0Div0Div0P1}
              >
                {props.chatTitleContent || 'DataAgent 工作对话'}
              </p>
            </div>
            <div
              className={styles.dialogueContainerDiv0Div0Div1}
            >
              { props.dialogueModeSwitchingVisibleControl && (<DialogueModeSwitchingComponentWrapper/>)}
              <div
                className={styles.groupChatSettingsButton}
                {...props.actions.eventsGroupChatSettingsButton}
              >
                <Tooltip
                  className={styles.groupChatSettingsButtonTooltip0}
                  title="聊天信息"
                >
                  <EllipsisOutlined
                    className={styles.groupChatSettingsButtonTooltip0EllipsisOutlined0}
                  />
                </Tooltip>
              </div>
            </div>
          </div>
          <div
            className={styles.dialogueContainerDiv0Div1}
            id="messageSending"
          >
            {props.chatRecordListControl.length > 0 ? (
              <>
                {props.chatRecordListControl.map((entity, index) => (
                  <QAComponentWrapper
                    key={String(entity?.id ?? entity?.messageId ?? `${entity?.conversationId ?? 'msg'}-${index}`)}
                    entity={entity}
                    index={index}
                  />
                ))}
                {props.processingVisibleControl && (
                  <div
                    style={{
                      padding: '8px 14px',
                      fontSize: 12,
                      color: '#71717a',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span>正在处理…</span>
                  </div>
                )}
              </>
            ) : (
              <div className={styles.emptyWelcome}>
                <div className={styles.emptyWelcomeBadge}>
                  <BrandLogo size={46} />
                </div>
                <h3 className={styles.emptyWelcomeTitle}>欢迎使用 DataAgent 智能数据分析</h3>
                <p className={styles.emptyWelcomeSubtitle}>
                  上传 CSV / Excel 数据文件，或直接选择一个分析场景开始对话
                </p>
                <div className={styles.starterGrid}>
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      className={styles.starterCard}
                      onClick={() => props.onSelectStarterPrompt?.(item.prompt)}
                    >
                      <div className={styles.starterCardHeader}>
                        {item.icon}
                        <span className={styles.starterCardTitle}>{item.title}</span>
                      </div>
                      <span className={styles.starterCardDesc}>{item.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {importedTables.map((table) => <button key={table.id} type="button" className={styles.importedTableMessage} onClick={() => openImportedTable(table.id)}>
              <TableOutlined aria-hidden="true" />
              <span className={styles.importedTableText}><strong>{table.name}</strong><small>{table.rows} 行 · {table.columns} 列 · 当前会话</small></span>
            </button>)}
          </div>
          {props.showScrollToBottom && (
            <button
              type="button"
              className={styles.scrollToBottomButton}
              onClick={props.onScrollToBottom}
              aria-label="滚动到最新消息"
            >
              <ArrowDownOutlined />
              <span>回到底部</span>
            </button>
          )}
          { props.leftSideDialogVisibleControl && (<div
            className={styles.dialogueContainerDiv0Div2}
          >
            <DroppedUploadInputWrapper
              {...props.actions.eventsDialogueContainerDiv0Div2Div0}
              value={props.inputBoxValue}
              placeholder={props.placeholder}
              disabled={props.disabled}
              readOnly={props.readOnly}
              loading={props.loading}
              autoSize={props.autoSize}
              maxCount={props.maxCount}
              maxSize={props.maxSize}
            />
          </div>)}
          <Drawer
            className={styles.groupChatSettingsDrawer}
            {...props.actions.eventsGroupChatSettingsDrawer}
            title="对话信息与文件"
            footer={false}
            closable
            open={props.groupChatSettingsDrawerVisible}
            getContainer={false}
            styles={{ body: { padding: 0 } }}
          >
            <ThreePointComponentWrapper
              loggedinUser={props.loggedinUser}
              conversationId={props.conversationId}
              dialogueDataSchemaList={props.dialogueDataSchemaList}
              previewUrlOfSelectedSchema={props.previewUrlOfSelectedSchema}
              dialogueFileList={props.dialogueFileList}
              messageList={props.messageList}
              onOpenSchemaEditor={() => {
                dispatch(refreshPanelComponentActiveSubpanelState('data'));
                props.setGroupChatSettingsDrawerVisible(false);
              }}
            />
          </Drawer>
        </div>
      </div>
    </>
  );
};

export default DialogueComponent;
