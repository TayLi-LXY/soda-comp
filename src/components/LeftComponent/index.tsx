import React, { useState } from 'react';
import Link from 'next/link';
import { Tooltip, Input, Popover, Popconfirm, Dropdown, message } from 'antd';
import { DownOutlined, UnorderedListOutlined, UpOutlined, DoubleLeftOutlined, DoubleRightOutlined, PlusOutlined, PlusCircleOutlined, UserOutlined, SettingOutlined, GiftTwoTone, AppstoreOutlined } from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import BrandLogo from '@/components/BrandLogo';
import DialogueCardSingleItemWrapper from '@/components/DialogueCardSingleItem/wrapper';
import { flowDeleteConversationFacade } from '@/flows/com.horsecoder.im/DeleteConversation';
import { forwardIndexMain } from '@/logic/forwards';
import type { ComponentState } from '@/models/connect';
import { refreshLeftComponentComponentDialogueListRefreshSignalState } from '@/models/LeftComponent/action';
import { conversationActivityKey, compareConversations } from '@/models/LeftComponent/conversationActivity';
import { setPinnedConversations, usePinnedConversations } from './pinnedConversations';
import styles from './index.module.css';
import type { LeftComponentProps } from './types';

/**
 * 组件布局: 左侧组件
 */
const LeftComponentComponent: React.FC<LeftComponentProps> = (props) => {
  const dispatch = useDispatch();
  const [menuConversationId, setMenuConversationId] = useState<string>();
  const [deleteConversationId, setDeleteConversationId] = useState<string>();
  const [unpinnedCollapsed, setUnpinnedCollapsed] = useState(false);
  const userId = props.loggedinUser?.id;
  const pinned = usePinnedConversations(userId);
  const activity = useSelector((state: ComponentState) => state.LeftComponent.conversationActivity);
  const liveTimestamp = (conversationId: string) =>
    userId ? activity[conversationActivityKey(userId, conversationId)] ?? 0 : 0;
  const normalizedKeyword = (props.searchKeyword || '').trim().toLowerCase();

  async function deleteConversation(conversationId: string) {
    try {
      await flowDeleteConversationFacade({ sessionId: conversationId });
      message.success('对话已删除');
      if (new URLSearchParams(window.location.search).get('id') === conversationId) {
        forwardIndexMain();
      }
      dispatch(refreshLeftComponentComponentDialogueListRefreshSignalState(`${Date.now()}`));
    } catch (error) {
      console.warn('删除对话失败:', error);
      message.error('删除失败，请稍后重试');
    }
  }

  const filteredCards = props.dialogueCardList
    .map((entity, originalIndex) => ({ entity, originalIndex }))
    .filter(({ entity }) => {
      if (!normalizedKeyword) return true;
      const name = String(entity?.name ?? '').toLowerCase();
      const latest = String(entity?.recentMessageContent ?? '').toLowerCase();
      return name.includes(normalizedKeyword) || latest.includes(normalizedKeyword);
    })
    .sort((left, right) => compareConversations(left.entity, right.entity, pinned, liveTimestamp));

  const unpinnedCount = filteredCards.filter(({ entity }) => !pinned.has(entity.imConversationId)).length;
  const showFoldRow = !normalizedKeyword && unpinnedCount > 0;
  const pinnedCount = filteredCards.length - unpinnedCount;
  const visibleCards = showFoldRow && unpinnedCollapsed ? filteredCards.slice(0, pinnedCount) : filteredCards;
  const conversationRows = visibleCards.map<React.ReactNode>(({ entity, originalIndex }) => {
    const conversationId = entity.imConversationId;
    const key = conversationId || entity.userConversationId || entity.id || originalIndex;
    const isPinned = pinned.has(conversationId);
    const card = (
      <DialogueCardSingleItemWrapper
        key={key}
        {...props.actions.eventsLeftComponentDiv1Div1Div1Div1Div0}
        entity={entity}
        index={originalIndex}
      />
    );

    if (entity.type !== '群聊' || !userId || !conversationId) return card;

    return (
      <Dropdown
        key={key}
        trigger={['contextMenu']}
        open={menuConversationId === conversationId}
        onOpenChange={(open) => {
          if (open) setDeleteConversationId(undefined);
          setMenuConversationId((current) => open ? conversationId : current === conversationId ? undefined : current);
        }}
        menu={{
          style: { minWidth: 'calc(14em + 24px)' },
          items: [
            { key: 'toggle-pin', label: isPinned ? '取消置顶' : '置顶', style: { paddingInline: 8 } },
            { key: 'delete', label: '删除群聊', danger: true, style: { paddingInline: 8 } },
          ],
          onClick: ({ key, domEvent }) => {
            domEvent.stopPropagation();
            setMenuConversationId(undefined);
            if (key === 'delete') {
              setDeleteConversationId(conversationId);
              return;
            }
            try {
              setPinnedConversations(userId, [conversationId], !isPinned);
            } catch {
              message.error('无法保存置顶设置，请检查浏览器存储权限');
            }
          },
        }}
      >
        <div
          data-conversation-pinned={isPinned}
          data-conversation-menu-open={menuConversationId === conversationId}
        >
          <Popconfirm
            trigger={[]}
            open={deleteConversationId === conversationId}
            onOpenChange={(open) => {
              if (!open) setDeleteConversationId((current) => current === conversationId ? undefined : current);
            }}
            title="删除该对话？"
            description="删除后聊天记录将无法恢复"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => deleteConversation(conversationId)}
          >
            <div>{card}</div>
          </Popconfirm>
        </div>
      </Dropdown>
    );
  });
  if (showFoldRow) {
    conversationRows.splice(pinnedCount, 0, (
      <button
        key="fold-unpinned-conversations"
        type="button"
        className={styles.foldConversations}
        aria-expanded={!unpinnedCollapsed}
        aria-label={unpinnedCollapsed ? `展开 ${unpinnedCount} 个非置顶聊天` : '折叠非置顶聊天'}
        onClick={() => {
          setMenuConversationId(undefined);
          setDeleteConversationId(undefined);
          setUnpinnedCollapsed((collapsed) => !collapsed);
        }}
      >
        <UnorderedListOutlined aria-hidden />
        <span>{unpinnedCollapsed ? `${unpinnedCount} 个非置顶聊天` : '折叠非置顶聊天'}</span>
        {unpinnedCollapsed ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
      </button>
    ));
  }

  return (
    <>
      <div
        className={styles.leftComponent}
      >
        { props.foldingUpVisibleControlsOnLeftSidebar && (<div
          className={styles.leftComponentDiv0}
        >
          <div
            className={styles.leftComponentDiv0Div0}
          >
            <div
              className={styles.leftComponentDiv0Div0Div0}
            >
              <BrandLogo size={30} />
            </div>
            <div
              className={styles.leftComponentDiv0Div0Div1}
              {...props.actions.eventsLeftComponentDiv0Div0Div1}
            >
              <Tooltip
                className={styles.leftComponentDiv0Div0Div1Tooltip0}
                title="展开侧边栏"
              >
                <DoubleRightOutlined
                  className={styles.leftComponentDiv0Div0Div1Tooltip0DoubleLeftOutlined0}
                />
              </Tooltip>
            </div>
            <div
              className={styles.leftComponentDiv0Div0Div2}
              {...props.actions.eventsAddNewConversation}
            >
              <Tooltip
                className={styles.leftComponentDiv0Div0Div2Tooltip0}
                title="新建AI对话"
              >
                <PlusOutlined
                  className={styles.leftComponentDiv0Div0Div2Tooltip0PlusOutlined0}
                />
              </Tooltip>
            </div>
            <Link
              href="/marketplace"
              className={styles.leftComponentDiv0Div0Div2}
              title="成果商城"
            >
              <Tooltip title="成果商城">
                <AppstoreOutlined
                  className={styles.leftComponentDiv0Div0Div2Tooltip0PlusOutlined0}
                />
              </Tooltip>
            </Link>
            { props.createGroupChatWithVisibleControlsOnSide && (<div
              className={styles.leftComponentDiv0Div0Div3}
            >
              <Tooltip
                className={styles.leftComponentDiv0Div0Div3Tooltip0}
                title="创建群聊"
              >
                <PlusCircleOutlined
                  className={styles.leftComponentDiv0Div0Div3Tooltip0PlusCircleOutlined0}
                />
              </Tooltip>
            </div>)}
            { props.inviteMembersWithVisibleControlsOnSide && (<div
              className={styles.leftComponentDiv0Div0Div4}
            >
              <Tooltip
                className={styles.leftComponentDiv0Div0Div4Tooltip0}
                title="邀请成员"
              >
                <UserOutlined
                  className={styles.leftComponentDiv0Div0Div4Tooltip0UserOutlined0}
                />
              </Tooltip>
            </div>)}
          </div>
          <div
            className={styles.leftComponentDiv0Div1}
          >
            { props.collapseSettingsVisible && (<div
              className={styles.leftComponentDiv0Div1Div0}
            >
              <Tooltip
                className={styles.leftComponentDiv0Div1Div0Tooltip0}
                title="设置"
              >
                <SettingOutlined
                  className={styles.leftComponentDiv0Div1Div0Tooltip0SettingOutlined0}
                />
              </Tooltip>
            </div>)}
            <div
              className={styles.leftComponentDiv0Div1Div1}
            >
              <p
                className={styles.leftComponentDiv0Div1Div1P0}
              >
                {`我`}
              </p>
            </div>
          </div>
        </div>)}
        { props.expandVisibleControlsOnLeftSidebar && (<div
          className={styles.leftComponentDiv1}
        >
          <div
            className={styles.leftComponentDiv1Div0}
          >
            <div
              className={styles.leftComponentDiv1Div0Div0}
            >
              <BrandLogo size={26} showWordmark wordmark="DataAgent" badge="AI" />
            </div>
            <div
              className={styles.leftComponentDiv1Div0Div1}
            >
              <div
                className={styles.addNewConversation}
                {...props.actions.eventsAddNewConversation}
              >
                <Tooltip
                  className={styles.addNewConversationTooltip0}
                  title="新建AI对话"
                >
                  <PlusOutlined
                    className={styles.addNewConversationTooltip0PlusOutlined0}
                  />
                </Tooltip>
              </div>
              <Link
                href="/marketplace"
                className={styles.addNewConversation}
                title="成果商城"
              >
                <Tooltip title="成果商城">
                  <AppstoreOutlined
                    className={styles.addNewConversationTooltip0PlusOutlined0}
                  />
                </Tooltip>
              </Link>
              { props.inviteMembersVisibleControl && (<div
                className={styles.leftComponentDiv1Div0Div1Div1}
              >
                <Tooltip
                  className={styles.leftComponentDiv1Div0Div1Div1Tooltip0}
                  title="邀请成员"
                >
                  <UserOutlined
                    className={styles.leftComponentDiv1Div0Div1Div1Tooltip0UserOutlined0}
                  />
                </Tooltip>
              </div>)}
              <div
                className={styles.collapseSidebarButton}
                {...props.actions.eventsCollapseSidebarButton}
              >
                <Tooltip
                  className={styles.collapseSidebarButtonTooltip0}
                  title="收起侧边栏"
                >
                  <DoubleLeftOutlined
                    className={styles.collapseSidebarButtonTooltip0DoubleLeftOutlined0}
                  />
                </Tooltip>
              </div>
            </div>
          </div>
          <div
            className={styles.leftComponentDiv1Div1}
          >
            <div
              className={styles.leftComponentDiv1Div1Div0}
            />
            <div
              className={styles.leftComponentDiv1Div1Div1}
            >
              <div
                className={styles.leftComponentDiv1Div1Div1Div0}
              >
                <div
                  className={styles.leftComponentDiv1Div1Div1Div0Div0}
                >
                  <Input
                    className={styles.leftComponentDiv1Div1Div1Div0Div0Input0}
                    placeholder="搜索对话"
                    allowClear
                    value={props.searchKeyword ?? ''}
                    onChange={(e) => props.setSearchKeyword?.(e.target.value)}
                  />
                </div>
              </div>
              <div
                className={styles.leftComponentDiv1Div1Div1Div1}
              >
                {filteredCards.length > 0 ? (
                  conversationRows
                ) : (
                  normalizedKeyword && (
                    <div style={{ padding: '20px 12px', textAlign: 'center', color: '#8c96a6', fontSize: 12 }}>
                      未找到匹配“{props.searchKeyword}”的对话
                    </div>
                  )
                )}
              </div>
            </div>
            <div
              className={styles.leftComponentDiv1Div1Div2}
            >
              <Popover
                className={styles.setPanelBubbleCard}
                placement="topLeft"
                content={ props.popoverContent }
                trigger="click"
                arrow={false}
                open={props.setPanelVisibleControls}
                styles={{ container: { paddingBottom: '0px' } }}
              />
            </div>
            <div
              className={styles.leftComponentDiv1Div1Div3}
            >
              <div
                className={styles.userInformationContainer}
                data-settings-trigger="true"
                {...props.actions.eventsUserInformationContainer}
              >
                <div
                  className={styles.userInformationContainerDiv0}
                >
                  <p
                    className={styles.userInformationContainerDiv0P0}
                  >
                    {`我`}
                  </p>
                </div>
                <p
                  className={styles.userInformationContainerP1}
                >
                  {props.loggedinUser?.name || ''}
                </p>
                <p
                  className={styles.userInformationContainerP2}
                >
                  {`·`}
                </p>
                <p
                  className={styles.userInformationContainerP3}
                >
                  {props.memberType}
                </p>
              </div>
              <div
                className={styles.discountActivityButton}
                {...props.actions.eventsDiscountActivityButton}
              >
                <Tooltip
                  className={styles.discountActivityButtonTooltip0}
                  title="领取优惠"
                >
                  <GiftTwoTone
                    className={styles.discountActivityButtonTooltip0GiftTwoTone0}
                    twoToneColor="#faad14"
                  />
                </Tooltip>
                <p
                  className={styles.discountActivityButtonP1}
                >
                  {`领取优惠`}
                </p>
              </div>
            </div>
          </div>
        </div>)}
      </div>
    </>
  );
};

export default LeftComponentComponent;
