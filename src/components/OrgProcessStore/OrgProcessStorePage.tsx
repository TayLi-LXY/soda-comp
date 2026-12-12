'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Input, Spin, message } from 'antd';
import {
  listMyAdoptedSessions,
  listOrgStoreListings,
  type AdoptedSession,
  type OrgStoreListing,
} from '@/mocks/processPublish';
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
 * 组织流程库（商城雏形）：发现 → 进入详情领用
 */
const OrgProcessStorePage: React.FC = () => {
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<OrgStoreListing[]>([]);
  const [adoptions, setAdoptions] = useState<AdoptedSession[]>([]);

  const reload = useCallback(async (q = keyword) => {
    setLoading(true);
    try {
      const [listResult, adoptResult] = await Promise.all([
        listOrgStoreListings(q),
        listMyAdoptedSessions(),
      ]);
      if (!listResult.ok) {
        message.error(listResult.error.message);
        return;
      }
      setListings(listResult.data);
      if (adoptResult.ok) {
        setAdoptions(adoptResult.data);
      }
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
          <h1 className={styles.title}>组织流程库</h1>
          <p className={styles.subtitle}>
            发现已发布的标准流程包，领用后按 Agent 组合与步骤开出本地启用会话
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/index/main">
            <Button>返回对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <div className={styles.toolbar}>
          <Input.Search
            className={styles.search}
            placeholder="搜索名称、类目、标签"
            allowClear
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onSearch={(value) => {
              void reload(value);
            }}
            enterButton="搜索"
          />
        </div>

        <Spin spinning={loading}>
          {listings.length === 0 ? (
            <div className={styles.empty}>
              暂无入库流程。可在会话群设置中勾选「组织流程库」发布，或刷新以加载演示种子包。
            </div>
          ) : (
            <div className={styles.grid}>
              {listings.map((item) => (
                <button
                  key={item.package.id}
                  type="button"
                  className={styles.card}
                  onClick={() => router.push(`/process-store/${item.package.id}`)}
                >
                  <p className={styles.cardTitle}>{item.package.name}</p>
                  <p className={styles.cardDesc}>{item.package.description || '暂无说明'}</p>
                  <div className={styles.metaRow}>
                    <span className={styles.pill}>{item.category}</span>
                    {item.tags.map((tag) => (
                      <span key={tag} className={`${styles.pill} ${styles.pillMuted}`}>
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className={styles.cardFoot}>
                    <span>v{item.latestVersion.version}</span>
                    <span>{item.latestVersion.agents.length} 个 Agent</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Spin>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>我领用的</h2>
          {adoptions.length === 0 ? (
            <div className={styles.empty}>领用后会在这里出现，可再次打开启用会话。</div>
          ) : (
            <div className={styles.adoptList}>
              {adoptions.map((item) => (
                <div key={item.id} className={styles.adoptItem}>
                  <div>
                    <p className={styles.adoptName}>{item.packageName}</p>
                    <p className={styles.adoptMeta}>
                      v{item.version} · {formatTime(item.adoptedAt)}
                    </p>
                  </div>
                  <Button
                    type="link"
                    onClick={() => router.push(`/process-store/session/${item.conversationId}`)}
                  >
                    打开
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default OrgProcessStorePage;
