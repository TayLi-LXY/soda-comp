'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Input, Spin, message } from 'antd';
import { listSharedSnapshots, type ShareSnapshot } from '@/mocks/conversationShare';
import styles from './index.module.css';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * 已分享列表：组织内对话/产出快照（链接只是投递方式）
 */
const SharedListPage: React.FC = () => {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ShareSnapshot[]>([]);

  const reload = useCallback(async (q = keyword) => {
    setLoading(true);
    try {
      const result = await listSharedSnapshots(q);
      if (!result.ok) {
        message.error(result.error.message);
        return;
      }
      setItems(result.data);
    } catch (error) {
      message.error(error instanceof Error ? error.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [keyword]);

  useEffect(() => {
    void reload('');
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>对话快照</h1>
          <p className={styles.subtitle}>
            对话只读快照列表（兼容旧链接）。完整成果请前往成果商城。
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/marketplace">
            <Button type="primary">成果商城</Button>
          </Link>
          <Link href="/index/main">
            <Button>返回对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <div className={styles.toolbar}>
          <Input.Search
            className={styles.search}
            placeholder="搜索标题或消息内容"
            allowClear
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onSearch={(value) => void reload(value)}
          />
          <Button onClick={() => void reload(keyword)} loading={loading}>
            刷新
          </Button>
        </div>

        <Spin spinning={loading}>
          {items.length === 0 ? (
            <div className={styles.empty}>
              暂无分享。可在会话「群设置 → 分享本会话」勾选消息或产出后生成组织内链接。
            </div>
          ) : (
            <div className={styles.list}>
              {items.map((item) => {
                const preview = item.messages[0]?.content || item.artifacts[0]?.name || '（无预览）';
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.card}
                    onClick={() => router.push(`/shared/${item.id}`)}
                  >
                    <p className={styles.cardTitle}>{item.title}</p>
                    <p className={styles.cardMeta}>
                      <span className={styles.badge}>组织内</span>
                      {' · '}
                      {item.messages.length} 条消息
                      {' · '}
                      {item.artifacts.length} 个产出
                      {' · '}
                      {formatTime(item.createdAt)}
                    </p>
                    <p className={styles.cardPreview}>{preview}</p>
                  </button>
                );
              })}
            </div>
          )}
        </Spin>
      </main>
    </div>
  );
};

export default SharedListPage;
