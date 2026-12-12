'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button, Spin, message } from 'antd';
import { getSharedSnapshot, type ShareSnapshot } from '@/mocks/conversationShare';
import styles from './index.module.css';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN');
  } catch {
    return '';
  }
}

const KIND_LABEL: Record<string, string> = {
  report: '报告',
  table: '表格',
  image: '图片',
  file: '文件',
};

/**
 * 分享只读页：消息时间线 + 产出列表
 */
const SharedDetailPage: React.FC = () => {
  const params = useParams();
  const shareId = typeof params?.shareId === 'string' ? params.shareId : '';
  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState<ShareSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!shareId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const result = await getSharedSnapshot(shareId);
        if (cancelled) {
          return;
        }
        if (!result.ok) {
          message.error(result.error.message);
          setShare(null);
          return;
        }
        setShare(result.data);
      } catch (error) {
        if (!cancelled) {
          message.error(error instanceof Error ? error.message : '加载失败');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{share?.title || '分享详情'}</h1>
          <p className={styles.subtitle}>
            {share
              ? `组织内只读快照 · ${formatTime(share.createdAt)}`
              : '加载中或分享不存在'}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/shared">
            <Button>返回已分享</Button>
          </Link>
          <Link href="/index/main">
            <Button>返回对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <Spin spinning={loading}>
          {!share && !loading ? (
            <div className={styles.empty}>分享不存在或已失效</div>
          ) : share ? (
            <>
              <p className={styles.notice}>
                本页为会话结果快照，不含 Agent 推理过程；也不包含可运行的 Agent 配置或技能包。
              </p>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>对话消息（{share.messages.length}）</h2>
                {share.messages.length === 0 ? (
                  <p className={styles.cardMeta}>未勾选消息</p>
                ) : (
                  <ul className={styles.messageList}>
                    {share.messages.map((msg) => (
                      <li key={msg.id} className={styles.messageItem}>
                        <p className={styles.messageSender}>{msg.senderLabel}</p>
                        <p className={styles.messageContent}>{msg.content}</p>
                        <p className={styles.messageTime}>{formatTime(msg.createdAt)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>产出文件（{share.artifacts.length}）</h2>
                {share.artifacts.length === 0 ? (
                  <p className={styles.cardMeta}>未勾选产出</p>
                ) : (
                  <ul className={styles.artifactList}>
                    {share.artifacts.map((file) => (
                      <li key={file.id} className={styles.artifactItem}>
                        <span>{file.name}</span>
                        <span className={styles.artifactKind}>
                          {KIND_LABEL[file.kind] || file.kind}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}
        </Spin>
      </main>
    </div>
  );
};

export default SharedDetailPage;
