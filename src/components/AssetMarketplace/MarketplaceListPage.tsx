'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Input, Spin, message } from 'antd';
import {
  CATEGORY_META,
  listMarketplaceAssets,
  type AssetCategory,
  type MarketplaceAsset,
} from '@/mocks/assetMarketplace';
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

const MORPH_LABEL = {
  content: '内容型',
  capability: '能力型',
  service: '服务型',
} as const;

/**
 * 成果与能力商城：仅启用有载荷的分类，其余灰显预留
 */
const MarketplaceListPage: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categoryParam = (searchParams.get('category') || 'conversations') as AssetCategory | 'all';

  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<MarketplaceAsset[]>([]);

  const activeMeta = useMemo(
    () => CATEGORY_META.find((c) => c.id === categoryParam),
    [categoryParam],
  );

  const reload = useCallback(
    async (cat = categoryParam, q = keyword) => {
      const meta = CATEGORY_META.find((c) => c.id === cat);
      if (meta && !meta.shelfEnabled) {
        setItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const result = await listMarketplaceAssets({
          category: cat === 'all' ? undefined : cat,
          keyword: q,
        });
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
    },
    [categoryParam, keyword],
  );

  useEffect(() => {
    void reload(categoryParam, '');
  }, [categoryParam]);

  const selectCategory = (id: AssetCategory) => {
    router.replace(`/marketplace?category=${id}`);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>成果商城</h1>
          <p className={styles.subtitle}>
            数据智能成果与能力市场 · 内容型资产可浏览；能力/服务型分类预留
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/index/main">
            <Button>返回对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <div className={styles.layout}>
          <nav className={styles.categoryNav} aria-label="资产分类">
            {CATEGORY_META.map((cat) => {
              const active = cat.id === categoryParam;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`${styles.categoryBtn} ${active ? styles.categoryBtnActive : ''} ${
                    !cat.shelfEnabled ? styles.categoryBtnDisabled : ''
                  }`}
                  title={!cat.shelfEnabled ? cat.hint : undefined}
                  onClick={() => selectCategory(cat.id)}
                >
                  <span className={styles.categoryLabel}>
                    {cat.label}
                    {!cat.shelfEnabled ? ' · 预留' : ''}
                  </span>
                  <span className={styles.categoryHint}>
                    {MORPH_LABEL[cat.morphology]} · {cat.hint}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className={styles.mainCol}>
            {activeMeta && !activeMeta.shelfEnabled ? (
              <div className={styles.reservedBox}>
                「{activeMeta.label}」分类已在信息架构中预留，待真实配置/服务载荷接入后再上架。
                当前请浏览：对话案例、报告与成果、数据契约。
              </div>
            ) : (
              <>
                <div className={styles.toolbar}>
                  <Input.Search
                    className={styles.search}
                    placeholder="搜索标题或描述"
                    allowClear
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onSearch={(value) => void reload(categoryParam, value)}
                  />
                  <Button onClick={() => void reload(categoryParam, keyword)} loading={loading}>
                    刷新
                  </Button>
                </div>

                <Spin spinning={loading}>
                  {items.length === 0 ? (
                    <div className={styles.empty}>
                      该分类暂无资产。可在会话群设置中「拆解并发布成果」。
                    </div>
                  ) : (
                    <div className={styles.grid}>
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={styles.card}
                          onClick={() => router.push(`/marketplace/${item.id}`)}
                        >
                          <p className={styles.cardTitle}>{item.title}</p>
                          <p className={styles.cardMeta}>
                            <span className={styles.badge}>{MORPH_LABEL[item.morphology]}</span>
                            <span className={`${styles.badge} ${styles.badgeMuted}`}>
                              {item.visibility === 'org' ? '组织内' : '私有'}
                            </span>
                            v{item.latestVersion} · {formatTime(item.updatedAt)}
                          </p>
                          <p className={styles.cardDesc}>{item.description}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </Spin>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default MarketplaceListPage;
