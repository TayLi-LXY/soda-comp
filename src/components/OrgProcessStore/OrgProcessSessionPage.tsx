'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Spin, message } from 'antd';
import { getMembersSnapshot } from '@/mocks/groupMembers';
import type { GroupMember } from '@/mocks/groupMembers';
import {
  getAdoptedSessionDetail,
  type AdoptedSession,
  type ProcessPackage,
  type ProcessVersion,
} from '@/mocks/processPublish';
import styles from './index.module.css';

type Props = {
  conversationId: string;
};

/**
 * 领用后的本地启用页：展示注入的 Agent 与协作步骤（Mock，不接 IM）
 */
const OrgProcessSessionPage: React.FC<Props> = ({ conversationId }) => {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AdoptedSession | null>(null);
  const [pkg, setPkg] = useState<ProcessPackage | null>(null);
  const [version, setVersion] = useState<ProcessVersion | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const result = await getAdoptedSessionDetail(conversationId);
        if (cancelled) {
          return;
        }
        if (!result.ok) {
          message.error(result.error.message);
          setSession(null);
          return;
        }
        setSession(result.data.session);
        setPkg(result.data.package);
        setVersion(result.data.version);
        setMembers(getMembersSnapshot(conversationId));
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
  }, [conversationId]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{pkg?.name || '启用会话'}</h1>
          <p className={styles.subtitle}>
            {session ? `已领用 v${session.version}` : '本地 Mock 启用会话'}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/process-store">
            <Button>返回流程库</Button>
          </Link>
          <Link href="/index/main">
            <Button type="primary">回到主站对话</Button>
          </Link>
        </div>
      </header>

      <main className={styles.body}>
        <Spin spinning={loading}>
          {!session || !version ? (
            <div className={styles.empty}>未找到该启用会话</div>
          ) : (
            <>
              <div className={styles.sessionBanner}>
                已按流程包注入 {members.length} 个 Agent 到本地会话{' '}
                <code>{conversationId}</code>。当前为组织内启用闭环的 Mock
                页；主站 IM 会话仍由原新建对话链路创建。
              </div>

              <section className={styles.block}>
                <h2 className={styles.blockTitle}>会话内 Agent</h2>
                {members.map((member) => (
                  <div key={member.id} className={styles.agentRow}>
                    <span className={styles.agentName}>{member.name}</span>
                    <span className={styles.agentRole}>
                      {member.projectRole} · 来自流程「{member.originSessionTitle}」
                    </span>
                  </div>
                ))}
              </section>

              <section className={styles.block}>
                <h2 className={styles.blockTitle}>协作步骤</h2>
                {version.steps.map((step, index) => (
                  <div key={`${step.label}-${index}`} className={styles.stepRow}>
                    <span className={styles.stepLabel}>
                      {index + 1}. {step.label}
                    </span>
                    <span className={styles.stepDesc}>{step.desc}</span>
                  </div>
                ))}
              </section>

              <p className={styles.hint}>
                下一步可在群设置继续「对外发布」迭代版本；或回到流程库领用其他版本对比 Agent
                组合。
              </p>
            </>
          )}
        </Spin>
      </main>
    </div>
  );
};

export default OrgProcessSessionPage;
