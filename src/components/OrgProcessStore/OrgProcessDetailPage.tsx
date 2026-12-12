'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Select, Spin, message } from 'antd';
import {
  adoptProcessPackage,
  getPackageDetail,
  type PackageDetail,
} from '@/mocks/processPublish';
import styles from './index.module.css';

type Props = {
  packageId: string;
  initialVersion?: string;
};

/**
 * 流程包详情：预览 Agent/步骤，选择版本后领用启用
 */
const OrgProcessDetailPage: React.FC<Props> = ({ packageId, initialVersion }) => {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [adopting, setAdopting] = useState(false);
  const [detail, setDetail] = useState<PackageDetail | null>(null);
  const [versionCode, setVersionCode] = useState(initialVersion || '');

  const reload = useCallback(
    async (version?: string) => {
      setLoading(true);
      try {
        const result = await getPackageDetail(packageId, version || initialVersion);
        if (!result.ok) {
          message.error(result.error.message);
          setDetail(null);
          return;
        }
        setDetail(result.data);
        setVersionCode(result.data.selectedVersion.version);
      } catch (error) {
        message.error(error instanceof Error ? error.message : '加载失败');
      } finally {
        setLoading(false);
      }
    },
    [initialVersion, packageId],
  );

  useEffect(() => {
    void reload(initialVersion);
  }, [initialVersion, reload]);

  const onAdopt = useCallback(async () => {
    if (!detail) {
      return;
    }
    setAdopting(true);
    try {
      const selected =
        detail.versions.find((v) => v.version === versionCode) || detail.selectedVersion;
      const result = await adoptProcessPackage({
        packageId: detail.package.id,
        versionId: selected.id,
      });
      if (!result.ok) {
        message.error(result.error.message);
        return;
      }
      message.success(`已领用 v${result.data.version.version}`);
      router.push(result.data.openPath);
    } catch (error) {
      message.error(error instanceof Error ? error.message : '领用失败');
    } finally {
      setAdopting(false);
    }
  }, [detail, router, versionCode]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{detail?.package.name || '流程详情'}</h1>
          <p className={styles.subtitle}>预览打包内容后领用；不会带入聊天原文或群文件数据</p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/process-store">
            <Button>返回流程库</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <Spin spinning={loading}>
          {!detail ? (
            <div className={styles.empty}>未找到该流程包</div>
          ) : (
            <>
              <section className={styles.detailHero}>
                <p className={styles.hint}>{detail.package.description || '暂无说明'}</p>
                <div className={styles.metaRow}>
                  <span className={styles.pill}>{detail.category}</span>
                  {detail.tags.map((tag) => (
                    <span key={tag} className={`${styles.pill} ${styles.pillMuted}`}>
                      {tag}
                    </span>
                  ))}
                  {detail.inOrgStore ? (
                    <span className={styles.pill}>已入库</span>
                  ) : (
                    <span className={`${styles.pill} ${styles.pillMuted}`}>当前版未入库</span>
                  )}
                </div>
                <div className={styles.detailActions}>
                  <Select
                    className={styles.versionSelect}
                    value={versionCode}
                    options={detail.versions.map((v) => ({
                      label: `v${v.version}`,
                      value: v.version,
                    }))}
                    onChange={(value) => {
                      setVersionCode(value);
                      void reload(value);
                    }}
                  />
                  <Button type="primary" loading={adopting} onClick={() => void onAdopt()}>
                    领用并启用
                  </Button>
                </div>
              </section>

              <section className={styles.block}>
                <h2 className={styles.blockTitle}>
                  Agent 组合（{detail.selectedVersion.agents.length}）
                </h2>
                {detail.selectedVersion.agents.map((agent) => (
                  <div key={agent.id} className={styles.agentRow}>
                    <span className={styles.agentName}>{agent.name}</span>
                    <span className={styles.agentRole}>项目角色：{agent.projectRole}</span>
                  </div>
                ))}
              </section>

              <section className={styles.block}>
                <h2 className={styles.blockTitle}>
                  协作步骤（{detail.selectedVersion.steps.length}）
                </h2>
                {detail.selectedVersion.steps.length === 0 ? (
                  <p className={styles.hint}>暂无步骤摘要</p>
                ) : (
                  detail.selectedVersion.steps.map((step, index) => (
                    <div key={`${step.label}-${index}`} className={styles.stepRow}>
                      <span className={styles.stepLabel}>
                        {index + 1}. {step.label}
                      </span>
                      <span className={styles.stepDesc}>{step.desc}</span>
                    </div>
                  ))
                )}
              </section>

              {detail.selectedVersion.changelog ? (
                <section className={styles.block}>
                  <h2 className={styles.blockTitle}>版本说明</h2>
                  <p className={styles.hint}>{detail.selectedVersion.changelog}</p>
                </section>
              ) : null}
            </>
          )}
        </Spin>
      </main>
    </div>
  );
};

export default OrgProcessDetailPage;
