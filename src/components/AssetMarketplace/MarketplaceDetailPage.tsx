'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button, Spin, message } from 'antd';
import {
  getMarketplaceAsset,
  type MarketplaceAsset,
} from '@/mocks/assetMarketplace';
import styles from './index.module.css';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN');
  } catch {
    return '';
  }
}

/**
 * 内容型资产详情：预览 + 依赖占位 + 版本
 */
const MarketplaceDetailPage: React.FC = () => {
  const params = useParams();
  const assetId = typeof params?.assetId === 'string' ? params.assetId : '';
  const [loading, setLoading] = useState(true);
  const [asset, setAsset] = useState<MarketplaceAsset | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!assetId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const result = await getMarketplaceAsset(assetId);
        if (cancelled) return;
        if (!result.ok) {
          message.error(result.error.message);
          setAsset(null);
          return;
        }
        setAsset(result.data);
      } catch (error) {
        if (!cancelled) {
          message.error(error instanceof Error ? error.message : '加载失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assetId]);

  const latest = asset?.versions[0];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{asset?.title || '资产详情'}</h1>
          <p className={styles.subtitle}>
            {asset
              ? `${asset.category} · ${asset.morphology} · v${asset.latestVersion}`
              : '加载中或资产不存在'}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/marketplace">
            <Button>返回商城</Button>
          </Link>
          <Link href="/index/main">
            <Button>返回对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <Spin spinning={loading}>
          {!asset && !loading ? (
            <div className={styles.empty}>资产不存在或已下架</div>
          ) : asset && latest ? (
            <>
              <p className={styles.notice}>
                发布 ≠ 复制底层明细数据。本页为内容型预览；能力型安装 / 服务型调用将在有载荷后接入。
              </p>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>概要</h2>
                <p className={styles.kv}>{asset.description}</p>
                <p className={styles.kv}>
                  可见范围：{asset.visibility === 'org' ? '组织内' : '仅自己'}
                </p>
                <p className={styles.kv}>更新时间：{formatTime(asset.updatedAt)}</p>
                {asset.conversationId ? (
                  <p className={styles.kv}>来源会话：{asset.conversationId}</p>
                ) : null}
              </section>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>内容预览</h2>
                {latest.payload.kind === 'conversation' ? (
                  <>
                    <p className={styles.kv}>
                      {latest.payload.messageCount} 条消息 · {latest.payload.artifactCount}{' '}
                      个产出附件
                    </p>
                    <p className={styles.kv}>预览：{latest.payload.previewText || '—'}</p>
                    <Link href={`/shared/${latest.payload.shareId}`}>
                      <Button type="link" style={{ padding: 0 }}>
                        打开对话只读快照
                      </Button>
                    </Link>
                  </>
                ) : null}
                {latest.payload.kind === 'report' ? (
                  <ul className={styles.list}>
                    {latest.payload.items.map((item) => (
                      <li key={item.id}>
                        {item.name}（{item.fileKind}）
                      </li>
                    ))}
                  </ul>
                ) : null}
                {latest.payload.kind === 'schema_snapshot' ? (
                  <>
                    <p className={styles.kv}>
                      契约版本 {latest.payload.versionLabel} · {latest.payload.tableCount} 表 /{' '}
                      {latest.payload.fieldCount} 字段
                    </p>
                    <p className={styles.kv}>
                      含明细行：{latest.payload.includesRowData ? '是' : '否（默认）'}
                    </p>
                    <ul className={styles.list}>
                      {latest.payload.tableNames.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </section>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>依赖声明（占位）</h2>
                {latest.dependencies.length === 0 ? (
                  <p className={styles.kv}>无额外依赖</p>
                ) : (
                  <ul className={styles.list}>
                    {latest.dependencies.map((dep, index) => (
                      <li key={`${dep.kind}-${index}`}>
                        [{dep.kind}] {dep.name}
                        {dep.required ? ' · 必需' : ' · 可选'}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={styles.detailSection}>
                <h2 className={styles.sectionTitle}>版本记录</h2>
                <ul className={styles.list}>
                  {asset.versions.map((ver) => (
                    <li key={ver.id}>
                      v{ver.version} · {formatTime(ver.createdAt)}
                      {ver.changelog ? ` — ${ver.changelog}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : null}
        </Spin>
      </main>
    </div>
  );
};

export default MarketplaceDetailPage;
