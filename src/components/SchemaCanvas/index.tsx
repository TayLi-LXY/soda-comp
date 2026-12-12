'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Input, Popconfirm, Popover, Segmented, Select, Tooltip, message } from 'antd';
import { ArrowUpOutlined, ArrowDownOutlined, ExpandOutlined, CompressOutlined, AimOutlined, BulbOutlined, DeleteOutlined, DownOutlined, EyeInvisibleOutlined, EyeOutlined, FileTextOutlined, HolderOutlined, LeftOutlined, LockOutlined, PlusOutlined, RedoOutlined, RightOutlined, SafetyCertificateOutlined, SearchOutlined, SaveOutlined, UndoOutlined, UnlockOutlined, UploadOutlined, WarningOutlined, ZoomInOutlined, ZoomOutOutlined } from '@ant-design/icons';
import { parseDataTableFile, type ImportedDataTable } from './parseDataTable';
import { announceImportedTable, useTableSession } from './tableSession';
import { compareTables, useAdjustmentHistory, useTableAdjustment } from './tableAdjustments';
import EvolutionPreview from './EvolutionPreview';
import { organizeAgents, userQuestion, type OrganizedAgent } from './dataManager';
import { convertDialogueSchemasToCanvasTables } from './backendSchemaAdapter';
import { syncSchemaForPublish, syncSchemaVersionsForPublish } from './schemaPublishBridge';
import { useSelector } from 'react-redux';
import type { ComponentState, LayoutState } from '@/models/connect';
import VisualDiagram, { type ViewState, type VisualCanvasConfig, type VisualDiagramHandle, type VisualElementProps, type VisualLinkProps } from '@horsecoder/visual-core';
import styles from './index.module.css';
import { useSearchParams } from 'next/navigation';

type Field = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  indexed?: boolean;
  hidden?: boolean;
  autoIncrement: boolean;
  defaultValue: string;
  comment: string;
  referenceTableId?: string;
  referenceFieldId?: string;
};
type Table = { id: string; name: string; fields: Field[]; x: number; y: number; color?: string; comment?: string; width?: number; height?: number; hidden?: boolean; locked?: boolean };
type Area = { id: string; name: string; color: string; tableIds: string[]; hidden?: boolean; locked?: boolean; collapsed?: boolean };
type Note = { id: string; title: string; content: string; color: string; x: number; y: number; width?: number; height?: number; hidden?: boolean; locked?: boolean };
type Cardinality = '1:N' | 'N:1';
type Relation = { id: string; sourceTableId: string; sourceFieldId: string; targetTableId: string; targetFieldId?: string; cardinality: Cardinality; color?: string; hidden?: boolean; locked?: boolean };
type Schema = { tables: Table[]; areas?: Area[]; notes?: Note[]; relations?: Relation[] };
type Selection = { tableId: string; fieldId?: string } | null;
type EditorContext = { schema: Schema; select: (selection: Selection, openDetails?: boolean) => void; selectNote: (id: string, openDetails?: boolean) => void; selectedNoteId: string | null; openRelation: (tableId: string, fieldId: string) => void; selection: Selection; resizeTable: (id: string, width: number, height: number) => void; resizeNote: (id: string, width: number, height: number) => void; moveTables: (event: React.PointerEvent<HTMLElement>, ids: string[]) => void; search: string; issues: Map<string, string[]> };

const Context = createContext<EditorContext | null>(null);
const sessionSchemas = new Map<string, Schema>();
const userEditedSessions = new Set<string>();
const sessionVersions = new Map<string, { version: string; schema: Schema }[]>();
const sessionSelections = new Map<string, Selection>();
const sessionTableData = new Map<string, Map<string, ImportedDataTable>>();
const createId = () => crypto.randomUUID();
const newField = (): Field => ({
  id: createId(), name: 'new_column', type: 'VARCHAR(255)', nullable: true,
  primaryKey: false, unique: false, autoIncrement: false, defaultValue: '', comment: '',
});
const fieldTypes = ['VARCHAR(255)', 'TEXT', 'INT', 'BIGINT', 'DECIMAL(10,2)', 'BOOLEAN', 'DATE', 'DATETIME'];
const checkTable = (table: Table): string[] => {
  const issues: string[] = [];
  if (!table.fields.some((field) => field.primaryKey)) issues.push('缺少主键');
  for (const field of table.fields) {
    if (!field.type?.trim()) issues.push(`字段「${field.name || '未命名字段'}」未填写类型`);
  }
  return issues;
};
const HealthBulb = ({ name, issues, className }: { name: string; issues: string[]; className?: string }) => (
  <Popover trigger="click" title={`${name || '未命名表'} · 健康检查`} content={issues.length
    ? <ul className={styles.issueList}>{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
    : '暂无问题'}>
    <button type="button" className={`${styles.healthBulb} ${issues.length ? styles.hasIssues : ''} ${className ?? ''}`}
      aria-label={`查看${name || '未命名表'}的健康问题${issues.length ? `，${issues.length} 项` : ''}`}
      onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}><BulbOutlined /></button>
  </Popover>
);
const parseRgb = (value: string) => {
  const match = value.match(/^rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)$/i);
  if (!match) return null;
  const values = match.slice(1).map(Number);
  return values.every((item) => item >= 0 && item <= 255) ? values as [number, number, number] : null;
};
const normalizeColor = (value: string) => {
  const raw = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  const rgb = parseRgb(raw);
  return rgb ? `#${rgb.map((item) => item.toString(16).padStart(2, '0')).join('')}` : null;
};
const ColorPicker = ({ value, onChange, label }: { value: string; onChange: (color: string) => void; label: string }) => {
  const rgb = /^#([0-9a-f]{6})$/i.test(value) ? value.match(/[0-9a-f]{2}/g)!.map((item) => parseInt(item, 16)) as [number, number, number] : [54, 139, 120] as [number, number, number];
  const [text, setText] = useState(`rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`);
  useEffect(() => {
    const next = /^#([0-9a-f]{6})$/i.test(value) ? value.match(/[0-9a-f]{2}/g)!.map((item) => parseInt(item, 16)) : [54, 139, 120];
    // Synchronize the editable RGB field when a preset or native picker changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(`rgb(${next[0]}, ${next[1]}, ${next[2]})`);
  }, [value]);
  const commitText = (next: string) => { setText(next); const color = normalizeColor(next); if (color) onChange(color); };
  return <div className={styles.colorPicker}>
    <div className={styles.colorOptions}>{colorPresets.map((color) => <Tooltip title={color.name} key={color.value}><button type="button" className={`${styles.colorOption} ${value === color.value ? styles.colorSelected : ''}`} aria-label={color.name} aria-pressed={value === color.value} style={{ backgroundColor: color.value }} onClick={() => onChange(color.value)} /></Tooltip>)}</div>
    <div className={styles.colorCustomRow}><input aria-label={`${label}取色器`} className={styles.colorInput} type="color" value={value} onChange={(event) => onChange(event.target.value)} /><Input aria-label={`${label} RGB值`} value={text} placeholder="rgb(54, 139, 120)" onChange={(event) => commitText(event.target.value)} /><span className={styles.colorPreview} style={{ backgroundColor: value }} /></div>
  </div>;
};
const DataManager = ({ question, agents, history }: { question: string; agents: OrganizedAgent[]; history: ReturnType<typeof useAdjustmentHistory> }) => {
  const [selectedId, setSelectedId] = useState('manager');
  const selected = agents.find((agent) => agent.id === selectedId) ?? agents[0];
  return <div className={styles.dataManager}>
    {selected ? <>
      <p className={styles.managerQuestion} title={question}>当前问题：{question}</p>
      <div className={styles.managerColumns}>
        <nav aria-label="建议 Agent 列表" className={styles.managerList}>{agents.map((agent) =>
          <button type="button" key={agent.id} className={selected.id === agent.id ? styles.managerActive : ''}
            aria-current={selected.id === agent.id ? 'true' : undefined} onClick={() => setSelectedId(agent.id)}>{agent.name}</button>
        )}</nav>
        <div className={styles.managerDetail}><strong>{selected.name}</strong><p>{selected.function}</p></div>
      </div>
      <p className={styles.managerDisclaimer}>依据问题生成的建议编排，尚未启动 Agent。</p>
      <div className={styles.managerHistory}><strong>本地调整记录</strong>
        {history.length ? [...history].reverse().map(({ tableId, adjustment }) => <div key={`${tableId}-${adjustment.revision}`} className={styles.managerHistoryItem}>
          <span>{adjustment.tableName} · v{adjustment.revision} · {adjustment.status === 'pending' ? '待确认' : adjustment.status === 'accepted' ? '已接受' : '已拒绝'}</span>
          <small>{adjustment.source === 'local-rule' ? '本地规则' : '外部提议'} · {adjustment.question || '无关联问题'}</small>
        </div>) : <p className={styles.managerEmpty}>暂无调整记录</p>}
      </div>
    </> : <p className={styles.managerEmpty}>当前会话还没有用户问题。</p>}
  </div>;
};
const ObjectActions = ({ name, hidden, locked, toggleHidden, toggleLocked, focus }: { name: string; hidden?: boolean; locked?: boolean; toggleHidden: () => void; toggleLocked: () => void; focus: () => void }) => <span className={styles.objectActions}>
  <Tooltip title={`定位${name}`}><Button type="text" size="small" aria-label={`定位${name}`} icon={<AimOutlined />} onClick={focus} /></Tooltip>
  <Tooltip title={`${locked ? '解锁' : '锁定'}${name}`}><Button type="text" size="small" aria-label={`${locked ? '解锁' : '锁定'}${name}`} icon={locked ? <LockOutlined /> : <UnlockOutlined />} onClick={toggleLocked} /></Tooltip>
  <Tooltip title={`${hidden ? '显示' : '隐藏'}${name}`}><Button type="text" size="small" aria-label={`${hidden ? '显示' : '隐藏'}${name}`} icon={hidden ? <EyeInvisibleOutlined /> : <EyeOutlined />} onClick={toggleHidden} /></Tooltip>
</span>;
const colorPresets = [
  { name: '青绿', value: '#dcece7' }, { name: '浅蓝', value: '#dfeaf5' },
  { name: '淡黄', value: '#f5edce' }, { name: '浅粉', value: '#f3dfe6' },
  { name: '浅灰', value: '#e6eaed' }, { name: '珊瑚', value: '#f4c7b8' },
  { name: '薰衣草', value: '#ddd2f2' }, { name: '薄荷', value: '#c9ead8' },
  { name: '白色', value: '#f9f8f2' }, { name: '深青', value: '#368b78' },
];
const tableColors = colorPresets;

const SchemaForeignKey: React.FC<VisualLinkProps> = ({ link }) => {
  const editor = useContext(Context);
  const [points, setPoints] = useState<{ x: number; y: number }[]>(link.state.points);
  const fromTableId = link.state.fromElementId;
  const toTableId = link.state.toElementId;
  const linkId = link.id;
  const relationColor = editor?.schema.relations?.find((relation) => relation.sourceFieldId === linkId)?.color ?? '#368b78';
  const referenceFieldId = editor?.schema.tables.find((table) => table.id === fromTableId)
    ?.fields.find((field) => field.id === linkId)?.referenceFieldId;
  useEffect(() => {
    const root = document.querySelector('.schema-canvas-root');
    if (!root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const sourceTable = root.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(fromTableId)}"]`);
      const targetTable = root.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(toTableId)}"]`);
      const fromField = sourceTable?.querySelector<HTMLElement>(`[data-field-id="${CSS.escape(linkId)}"]`)
        ?? (sourceTable?.dataset.fieldsCollapsed === 'true' ? sourceTable.querySelector<HTMLElement>('.schema-table-header') : null);
      const toField = referenceFieldId && (targetTable?.querySelector<HTMLElement>(`[data-field-id="${CSS.escape(referenceFieldId)}"]`)
        ?? (targetTable?.dataset.fieldsCollapsed === 'true' ? targetTable.querySelector<HTMLElement>('.schema-table-header') : null));
      // Field rows can mount after their link; never substitute a header for an explicit field.
      if (!fromField || (referenceFieldId && !toField)) {
        setPoints((previous) => previous.length ? [] : previous);
        return;
      }
      const sourceEl = fromField;
      const targetEl = toField ?? targetTable?.querySelector<HTMLElement>('.schema-table-header');
      if (!sourceEl || !targetEl) return;
      const svg = root.querySelector('svg');
      const artboard = sourceEl.closest('[style*="scale("]') as HTMLElement | null;
      if (!svg || !artboard) return;
      const sourceRect = sourceEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const innerScale = new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1;
      const outer = sourceEl.closest('.schema-pan-layer');
      const outerScale = outer ? new DOMMatrixReadOnly(getComputedStyle(outer).transform).a || 1 : 1;
      const scale = innerScale * outerScale;
      const svgRect = svg.getBoundingClientRect();
      const rightToLeft = sourceRect.left <= targetRect.left;
      const start = { x: ((rightToLeft ? sourceRect.right : sourceRect.left) - svgRect.left) / scale, y: (sourceRect.top + sourceRect.height / 2 - svgRect.top) / scale };
      const end = { x: ((rightToLeft ? targetRect.left : targetRect.right) - svgRect.left) / scale, y: (targetRect.top + targetRect.height / 2 - svgRect.top) / scale };
      const next = [start, { x: (start.x + end.x) / 2, y: start.y }, { x: (start.x + end.x) / 2, y: end.y }, end];
      setPoints((previous) => previous.length === next.length && previous.every((point, index) => point.x === next[index].x && point.y === next[index].y) ? previous : next);
    };
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scheduleUpdate();
    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(root);
    const mutationObserver = new MutationObserver(scheduleUpdate);
    mutationObserver.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [fromTableId, toTableId, linkId, referenceFieldId]);
  const start = points[0];
  const end = points[points.length - 1];
  const routeX = start && end ? (start.x + end.x) / 2 : 0;
  if (!start || !end) return null;
  const path = `M ${start.x} ${start.y} L ${routeX} ${start.y} L ${routeX} ${end.y} L ${end.x} ${end.y}`;
  const openRelation = (event: React.MouseEvent) => {
    event.stopPropagation();
    editor?.openRelation(fromTableId, linkId);
  };
  return <g>
    <defs><marker id={`schema-fk-arrow-${link.id}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill={relationColor} /></marker></defs>
    <path d={path} fill="none" stroke="transparent" strokeWidth="14" data-relation-id={linkId} pointerEvents="stroke" onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} onDoubleClick={openRelation} style={{ cursor: 'pointer' }} />
    <path d={path} data-relation-visual-id={linkId} fill="none" stroke={relationColor} strokeWidth="3" markerEnd={`url(#schema-fk-arrow-${link.id})`} pointerEvents="none" />
    <circle cx={start.x} cy={start.y} r="4" fill={relationColor} pointerEvents="none" />
  </g>;
};
const isInteger = (type: string) => type === 'INT' || type === 'BIGINT';
const tableLocked = (schema: Schema, id: string) => Boolean(schema.tables.find((table) => table.id === id)?.locked || schema.areas?.some((area) => area.locked && area.tableIds.includes(id)));
const tableVisible = (schema: Schema, id: string) => !schema.tables.find((table) => table.id === id)?.hidden && !schema.areas?.some((area) => (area.hidden || area.collapsed) && area.tableIds.includes(id));
const toView = (schema: Schema): ViewState => {
  const visibleTables = schema.tables.filter((table) => tableVisible(schema, table.id));
  return {
    id: 'schema-editor',
    elements: [...visibleTables.map((table) => ({
      id: table.id, name: table.name, type: 'schemaTable', color: '#f5faf8',
      x: table.x, y: table.y, select: false, locked: tableLocked(schema, table.id),
    })), ...(schema.notes ?? []).filter((note) => !note.hidden).map((note) => ({
      id: note.id, name: note.title, type: 'schemaNote', color: note.color,
      x: note.x, y: note.y, select: false, locked: Boolean(note.locked),
    }))],
    links: visibleTables.flatMap((table) => table.fields.filter((field) => !field.hidden && !schema.relations?.some((relation) => relation.sourceFieldId === field.id && relation.hidden)).flatMap((field) => {
      const target = visibleTables.find((item) => item.id === field.referenceTableId);
      if (!target || (field.referenceFieldId && !target.fields.some((candidate) => candidate.id === field.referenceFieldId && !candidate.hidden))) return [];
      return [{ id: field.id, name: field.name, type: 'foreignKey', points: [],
        fromElementId: table.id, toElementId: target.id }];
    })),
  };
};

const TableNode: React.FC<VisualElementProps> = ({ element, onElementChange }) => {
  const editor = useContext(Context);
  const table = editor?.schema.tables.find((item) => item.id === element.id);
  const [fieldsCollapsed, setFieldsCollapsed] = useState(false);
  const visibleFields = table?.fields.filter((field) => !field.hidden) ?? [];
  const fieldCount = fieldsCollapsed ? Math.min(3, visibleFields.length) : visibleFields.length;
  const tableWidth = table?.width;
  const tableHeight = table?.height;
  const query = editor?.search.trim().toLocaleLowerCase() ?? '';
  const tableMatch = Boolean(query && table?.name.toLocaleLowerCase().includes(query));
  const fieldMatches = Boolean(query && table?.fields.some((field) => field.name.toLocaleLowerCase().includes(query)));
  const issues = editor?.issues.get(element.id) ?? [];
  const contentRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef(onElementChange);
  useEffect(() => { measureRef.current = onElementChange; }, [onElementChange]);
  useEffect(() => { measureRef.current(element); }, [fieldCount, tableWidth, tableHeight, element.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!editor || !table) return null;
  const locked = tableLocked(editor.schema, table.id);
  const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    const node = contentRef.current;
    if (!node) return;
    const artboard = node.closest('[style*="scale("]') as HTMLElement | null;
    const innerScale = artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1;
    const outer = node.closest('.schema-pan-layer');
    const outerScale = outer ? new DOMMatrixReadOnly(getComputedStyle(outer).transform).a || 1 : 1;
    const scale = innerScale * outerScale;
    const originX = event.clientX;
    const originY = event.clientY;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    const onMove = (move: PointerEvent) => {
      node.style.width = `${Math.max(240, Math.round(width + (move.clientX - originX) / scale))}px`;
      node.style.height = `${Math.max(72, Math.round(height + (move.clientY - originY) / scale))}px`;
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      editor.resizeTable(table.id, node.offsetWidth, node.offsetHeight);
      measureRef.current(element);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd, { once: true });
    window.addEventListener('pointercancel', onEnd, { once: true });
  };
  return (
    <div ref={contentRef} className={`${styles.node} ${locked ? styles.lockedNode : ''} ${tableMatch || fieldMatches ? styles.searchMatch : ''}`} style={{ width: table.width ?? 240, height: fieldsCollapsed ? undefined : table.height, minHeight: 72 }} data-table-id={table.id} data-fields-collapsed={fieldsCollapsed && visibleFields.length > 3 ? 'true' : undefined} onClick={(event) => { if (event.detail !== 2) editor.select({ tableId: table.id }, false); }}
      onDoubleClick={(event) => { if (!(event.target as Element).closest('button')) editor.select({ tableId: table.id }); }}
      onMouseDownCapture={(event) => event.stopPropagation()}>
      <div className={`${styles.nodeTitle} schema-table-header`} style={{ backgroundColor: table.color ?? tableColors[0].value }}
        onPointerDown={(event) => { if (event.detail === 2) { editor.select({ tableId: table.id }); return; } editor.select({ tableId: table.id }, false); if (!locked) editor.moveTables(event, [table.id]); }}
        onMouseDown={(event) => event.stopPropagation()}><span>{table.name}</span><span className={styles.nodeTitleActions}>{locked && <LockOutlined aria-label="已锁定" />}<HealthBulb name={table.name} issues={issues} /></span></div>
      <div className={styles.nodeFields}>
        {visibleFields.slice(0, fieldsCollapsed ? 3 : undefined).map((field) => (
          <button key={field.id} type="button" className={`${styles.nodeField} ${query && field.name.toLocaleLowerCase().includes(query) ? styles.searchFieldMatch : ''}`}
            data-field-id={field.id}
            onClick={(event) => { event.stopPropagation(); editor.select({ tableId: table.id, fieldId: field.id }, false); }}
            onDoubleClick={(event) => { event.stopPropagation(); editor.select({ tableId: table.id, fieldId: field.id }); }}>
            <span>{field.primaryKey ? 'PK' : field.referenceTableId ? 'FK' : '·'}</span>
            <span className={styles.fieldName}>{field.name}</span>
            <span className={styles.fieldType}>{field.type}</span>
          </button>
        ))}
      </div>
      {visibleFields.length > 3 && <Button type="text" size="small" block
        aria-expanded={!fieldsCollapsed} icon={fieldsCollapsed ? <DownOutlined /> : <ArrowUpOutlined />}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); setFieldsCollapsed((collapsed) => !collapsed); }}>
        {fieldsCollapsed ? `展开全部 ${visibleFields.length} 个字段` : '收缩字段'}
      </Button>}
      <span className={styles.measure} />
      {editor.selection?.tableId === table.id && !locked && <button type="button" className={styles.resizeHandle} aria-label="调整表大小" onPointerDown={startResize} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} />}
    </div>
  );
};

const NoteNode: React.FC<VisualElementProps> = ({ element, onElementChange }) => {
  const editor = useContext(Context);
  const note = editor?.schema.notes?.find((item) => item.id === element.id);
  const contentRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef(onElementChange);
  useEffect(() => { measureRef.current = onElementChange; }, [onElementChange]);
  useEffect(() => { measureRef.current(element); }, [element.id, note?.title, note?.content, note?.width, note?.height]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!editor || !note) return null;
  const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    const node = contentRef.current;
    if (!node) return;
    const artboard = node.closest('[style*="scale("]') as HTMLElement | null;
    const innerScale = artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1;
    const outer = node.closest('.schema-pan-layer');
    const outerScale = outer ? new DOMMatrixReadOnly(getComputedStyle(outer).transform).a || 1 : 1;
    const scale = innerScale * outerScale;
    const originX = event.clientX;
    const originY = event.clientY;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    const onMove = (move: PointerEvent) => {
      node.style.width = `${Math.max(160, Math.round(width + (move.clientX - originX) / scale))}px`;
      node.style.height = `${Math.max(100, Math.round(height + (move.clientY - originY) / scale))}px`;
      measureRef.current(element);
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      editor.resizeNote(note.id, node.offsetWidth, node.offsetHeight);
      measureRef.current(element);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd, { once: true });
    window.addEventListener('pointercancel', onEnd, { once: true });
  };
  return <div ref={contentRef} className={`${styles.note} ${editor.selectedNoteId === note.id ? styles.selectedNote : ''}`} data-note-id={note.id}
    style={{ backgroundColor: note.color, width: note.width ?? 240, height: note.height ?? 140 }} onMouseDownCapture={(event) => event.stopPropagation()}
    onClick={(event) => { if (event.detail !== 2) editor.selectNote(note.id, false); }}
    onDoubleClick={() => editor.selectNote(note.id)}>
    <div className={styles.noteTitle} onPointerDown={(event) => {
      if (event.detail === 2) { editor.selectNote(note.id); return; }
      editor.selectNote(note.id, false);
      if (!note.locked) editor.moveTables(event, [note.id]);
    }} onMouseDown={(event) => event.stopPropagation()}>{note.title || '未命名注释'}</div>
    <div className={styles.noteContent}>{note.content || ' '}</div>
    {editor.selectedNoteId === note.id && !note.locked && <button type="button" className={styles.resizeHandle} aria-label="调整注释大小" onPointerDown={startResize} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} />}
  </div>;
};

const canvasConfig: VisualCanvasConfig = {
  toolbarConfig: [],
  elementConfig: { components: { schemaTable: { component: TableNode, minSize: { width: 240, height: 72 } }, schemaNote: { component: NoteNode, minSize: { width: 160, height: 100 } } } },
  linkConfig: { components: { foreignKey: { component: SchemaForeignKey, hasArrow: true, showName: true } } },
  globalConfig: { gridSize: 20 },
};

function SchemaCanvasSession({ conversationId }: { conversationId: string }) {
  const diagramRef = useRef<VisualDiagramHandle>(null);
  const chatRecords = useSelector((state: ComponentState) => state.Dialogue.component.latestNewsRecordEntity);
  const dialogueDataSchemaList = useSelector((state: ComponentState) => state.Dialogue.component.dialogueDataSchemaList);
  const loggedinUser = useSelector((state: LayoutState) => state.EmptyLayout.layout.loggedinUser);
  const userCloneId = useSelector((state: LayoutState) => state.EmptyLayout.layout.userCloneId);
  const records = Array.isArray(chatRecords) ? chatRecords : [];
  const latestQuestion = [...records].reverse().find((record) => record && typeof record === 'object' &&
    (record.senderId === loggedinUser?.id || record.senderId === userCloneId) &&
    (!record.sessionDetailsId || record.sessionDetailsId === conversationId) && userQuestion(record).trim());
  const question = latestQuestion ? userQuestion(latestQuestion) : '';
  const agents = organizeAgents(question);
  const adjustmentHistory = useAdjustmentHistory(conversationId);
  const [schema, setSchema] = useState<Schema>(() => sessionSchemas.get(conversationId) ?? { tables: [] });
  const schemaRef = useRef(schema);
  const [selection, setSelection] = useState<Selection>(() => sessionSelections.get(conversationId) ?? null);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(true);
  const [directoryView, setDirectoryView] = useState<'tables' | 'relations' | 'areas' | 'notes'>('tables');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [relationEditing, setRelationEditing] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const panLayerRef = useRef<HTMLDivElement>(null);
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(100);
  const [zoom, setZoom] = useState(100);
  const [historyState, setHistoryState] = useState({ undo: 0, redo: 0 });
  const [versions, setVersions] = useState<{ version: string; schema: Schema }[]>(() => sessionVersions.get(conversationId) ?? []);
  const undoStack = useRef<Schema[]>([]);
  const redoStack = useRef<Schema[]>([]);
  const panFrameRef = useRef(0);
  const focusHighlightRef = useRef<{ element: Element; timer: number } | null>(null);
  useEffect(() => () => {
    if (focusHighlightRef.current) {
      window.clearTimeout(focusHighlightRef.current.timer);
      focusHighlightRef.current.element.classList.remove(styles.focusTarget, styles.focusLine);
    }
  }, []);
  const panningRef = useRef(false);
  const movingTablesRef = useRef(false);
  const [areaMode, setAreaMode] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'area' | null>(null);
  const [search, setSearch] = useState('');
  const [fieldSearch, setFieldSearch] = useState('');
  const [expandedTableId, setExpandedTableId] = useState<string | null>(null);
  const [expandedSearch, setExpandedSearch] = useState('');
  const [expandedMode, setExpandedMode] = useState<'data' | 'fields' | 'comparison' | 'plan' | 'evolution'>('fields');
  const [importing, setImporting] = useState(false);
  const [importedData, setImportedData] = useState(() => sessionTableData.get(conversationId) ?? new Map<string, ImportedDataTable>());
  const { openTableId, openRevision } = useTableSession(conversationId);
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [areaBounds, setAreaBounds] = useState<Record<string, { x: number; y: number; width: number; height: number }>>({});
  const collapsedOffsets = useRef(new Map<string, { x: number; y: number }>());
  useEffect(() => {
    syncSchemaForPublish(conversationId, schema);
  }, [conversationId, schema]);

  useEffect(() => {
    syncSchemaVersionsForPublish(conversationId, versions);
  }, [conversationId, versions]);

  const commitSchema = useCallback((next: Schema, syncView = false, previous = schemaRef.current) => {
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    undoStack.current.push(previous);
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    schemaRef.current = next;
    userEditedSessions.add(conversationId);
    sessionSchemas.set(conversationId, next);
    setSchema(next);
    setHistoryState({ undo: undoStack.current.length, redo: redoStack.current.length });
    if (syncView) diagramRef.current?.setView(toView(next));
  }, [conversationId]);
  const restoreSchema = useCallback((direction: 'undo' | 'redo') => {
    const source = direction === 'undo' ? undoStack.current : redoStack.current;
    const target = direction === 'undo' ? redoStack.current : undoStack.current;
    const previous = source.pop();
    if (!previous) return;
    target.push(schemaRef.current);
    schemaRef.current = previous;
    sessionSchemas.set(conversationId, previous);
    setSchema(previous);
    diagramRef.current?.setView(toView(previous));
    setSelection((current) => current && previous.tables.some((table) => table.id === current.tableId && (!current.fieldId || table.fields.some((field) => field.id === current.fieldId))) ? current : null);
    setSelectedAreaId((current) => current && previous.areas?.some((area) => area.id === current) ? current : null);
    setSelectedNoteId((current) => current && previous.notes?.some((note) => note.id === current) ? current : null);
    setHistoryState({ undo: undoStack.current.length, redo: redoStack.current.length });
  }, [conversationId]);
  const select = useCallback((next: Selection, openDetails = true) => {
    setRelationEditing(false);
    setSelectedAreaId(null);
    setSelectedNoteId(null);
    sessionSelections.set(conversationId, next);
    setSelection(next);
    setFieldSearch('');
    if (!next) setDetailsOpen(false);
    else if (openDetails) setDetailsOpen(true);
  }, [conversationId]);
  useEffect(() => {
    if (userEditedSessions.has(conversationId)) return;
    if (schemaRef.current.tables.length > 0) return;
    const backendTables = convertDialogueSchemasToCanvasTables(dialogueDataSchemaList);
    if (backendTables.length === 0) return;
    const hydrated: Schema = { tables: backendTables };
    schemaRef.current = hydrated;
    sessionSchemas.set(conversationId, hydrated);
    queueMicrotask(() => {
      setSchema(hydrated);
      diagramRef.current?.setView(toView(hydrated));
    });
  }, [conversationId, dialogueDataSchemaList]);

  useEffect(() => {
    if (!openTableId || !sessionTableData.get(conversationId)?.has(openTableId)) return;
    if (!schemaRef.current.tables.some((table) => table.id === openTableId)) return;
    queueMicrotask(() => {
      select({ tableId: openTableId }, false);
      setDetailsOpen(false);
      setExpandedSearch('');
      setExpandedMode('data');
      setExpandedTableId(openTableId);
    });
  }, [conversationId, openTableId, openRevision, select]);
  const setPan = (x: number, y: number) => {
    panRef.current = { x, y };
    if (panLayerRef.current) panLayerRef.current.style.transform = `translate(${x}px, ${y}px) scale(${zoomRef.current / 100})`;
    if (!panFrameRef.current) panFrameRef.current = requestAnimationFrame(() => {
      panFrameRef.current = 0;
      measureAreas();
    });
  };
  const importDataTable = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importing) return;
    setImporting(true);
    try {
      const data = await parseDataTableFile(file);
      const current = schemaRef.current;
      const id = createId();
      const existingNames = new Set(current.tables.map((table) => table.name));
      let name = data.name;
      let suffix = 2;
      while (existingNames.has(name)) name = `${data.name}_${suffix++}`;
      const table: Table = { id, name, x: 100 + current.tables.length * 30, y: 100 + current.tables.length * 30,
        fields: data.columns.map((column) => ({ ...newField(), name: column })) };
      commitSchema({ ...current, tables: [...current.tables, table] }, true);
      const nextData = new Map(sessionTableData.get(conversationId) ?? []);
      nextData.set(id, data);
      sessionTableData.set(conversationId, nextData);
      setImportedData(nextData);
      announceImportedTable(conversationId, { id, name, rows: data.rows.length, columns: data.columns.length });
      select({ tableId: id }, false);
      setDetailsOpen(false);
      setExpandedSearch('');
      setExpandedMode('data');
      setExpandedTableId(id);
      message.success(`已导入 ${data.rows.length} 行数据（仅当前页面会话）`);
    } catch (error) {
      message.error(error instanceof Error ? error.message : '数据表导入失败');
    } finally {
      setImporting(false);
    }
  };
  const saveVersion = () => {
    const nextNumber = versions.length ? Number(versions[versions.length - 1].version.split('.')[1]) + 1 : 0;
    const version = `1.${nextNumber}`;
    const next = [...versions, { version, schema: JSON.parse(JSON.stringify(schemaRef.current)) as Schema }];
    sessionVersions.set(conversationId, next);
    setVersions(next);
  };
  const restoreVersion = (version: string) => {
    const snapshot = versions.find((item) => item.version === version);
    if (!snapshot) return;
    commitSchema(JSON.parse(JSON.stringify(snapshot.schema)) as Schema, true);
    setSelection(null); setSelectedAreaId(null); setSelectedNoteId(null); setDetailsOpen(false);
  };
  const changeZoom = (direction: 'in' | 'out') => {
    const next = Math.max(20, Math.min(200, zoomRef.current + (direction === 'in' ? 10 : -10)));
    if (next === zoomRef.current) return;
    const viewport = viewportRef.current;
    const rect = viewport?.getBoundingClientRect();
    const factor = next / zoomRef.current;
    const x = rect ? rect.width / 2 - (rect.width / 2 - panRef.current.x) * factor : panRef.current.x;
    const y = rect ? rect.height / 2 - (rect.height / 2 - panRef.current.y) * factor : panRef.current.y;
    zoomRef.current = next;
    setZoom(next);
    setPan(x, y);
  };

  const expandedTable = schema.tables.find((item) => item.id === expandedTableId);
  const expandedData = expandedTable ? importedData.get(expandedTable.id) : undefined;
  const adjustment = useTableAdjustment(conversationId, expandedTableId);
  const changes = adjustment ? compareTables(adjustment.original, adjustment.adjusted) : [];
  const selectedTable = schema.tables.find((item) => item.id === selection?.tableId);
  const selectedField = selectedTable?.fields.find((item) => item.id === selection?.fieldId);
  const selectedArea = schema.areas?.find((area) => area.id === selectedAreaId);
  const selectedNote = schema.notes?.find((note) => note.id === selectedNoteId);
  const relationItems = schema.tables.flatMap((table) => table.fields.flatMap((field) => {
    const target = schema.tables.find((item) => item.id === field.referenceTableId);
    if (!target) return [];
    const targetField = target.fields.find((item) => item.id === field.referenceFieldId);
    const stored = schema.relations?.find((relation) => relation.sourceTableId === table.id && relation.sourceFieldId === field.id);
    return [{ relation: { id: stored?.id ?? `legacy:${field.id}`, sourceTableId: table.id, sourceFieldId: field.id, targetTableId: target.id, targetFieldId: targetField?.id, hidden: stored?.hidden, locked: stored?.locked, color: stored?.color, cardinality: stored?.cardinality === '1:N' ? '1:N' as const : 'N:1' as const }, table, field, target, targetField }];
  }));
  const selectedRelationItem = relationEditing && selection?.fieldId ? relationItems.find((item) => item.field.id === selection.fieldId) : undefined;
  const selectedRelation = selectedRelationItem?.relation;
  const openRelation = (tableId: string, fieldId: string) => {
    select({ tableId, fieldId });
    setRelationEditing(true);
  };
  const selectArea = (id: string, openDetails = true) => {
    setRelationEditing(false);
    sessionSelections.set(conversationId, null);
    setSelection(null);
    setSelectedNoteId(null);
    setSelectedAreaId(id);
    if (openDetails) setDetailsOpen(true);
  };
  const selectNote = (id: string, openDetails = true) => {
    setRelationEditing(false);
    sessionSelections.set(conversationId, null);
    setSelection(null);
    setSelectedAreaId(null);
    setSelectedNoteId(id);
    if (openDetails) setDetailsOpen(true);
  };
  const changeNote = (id: string, patch: Partial<Note>) => {
    commitSchema({ ...schemaRef.current, notes: (schemaRef.current.notes ?? []).map((note) => note.id === id ? { ...note, ...patch } : note) }, true);
  };
  const changeArea = (id: string, patch: Partial<Area>) => {
    if (patch.collapsed === true) {
      const area = schemaRef.current.areas?.find((item) => item.id === id);
      const bounds = areaBounds[id];
      const viewport = viewportRef.current;
      const artboard = panLayerRef.current?.querySelector<HTMLElement>('[style*="scale("]');
      if (area && bounds && viewport && artboard) {
        const members = schemaRef.current.tables.filter((table) => area.tableIds.includes(table.id));
        const origin = viewport.getBoundingClientRect();
        const artboardRect = artboard.getBoundingClientRect();
        const innerScale = new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1;
        const scale = innerScale * zoomRef.current / 100;
        const offset = diagramRef.current?.getOffset() ?? { x: 0, y: 0 };
        if (members.length && scale) collapsedOffsets.current.set(id, {
          x: (bounds.x - (artboardRect.left - origin.left + (Math.min(...members.map((table) => table.x)) - offset.x) * scale - 24)) / scale,
          y: (bounds.y - (artboardRect.top - origin.top + (Math.min(...members.map((table) => table.y)) - offset.y) * scale - 44)) / scale,
        });
      }
    } else if (patch.collapsed === false) collapsedOffsets.current.delete(id);
    commitSchema({ ...schemaRef.current, areas: (schemaRef.current.areas ?? []).map((area) => area.id === id ? { ...area, ...patch } : area) }, true);
  };
  const removeArea = (id: string) => {
    commitSchema({ ...schemaRef.current, areas: (schemaRef.current.areas ?? []).filter((area) => area.id !== id) });
    setSelectedAreaId(null);
  };

  const apply = useCallback((next: Schema) => {
    const current = diagramRef.current?.getView();
    const positions = new Map<string, { x: number; y: number }>((current?.elements ?? []).map((element: { id: string; x: number; y: number }) => [element.id, { x: element.x, y: element.y }]));
    const updated: Schema = { ...schemaRef.current, ...next, tables: next.tables.map((table) => {
      const position = positions.get(table.id);
      return position && !tableLocked(schemaRef.current, table.id) ? { ...table, x: position.x, y: position.y } : table;
    }), notes: (next.notes ?? schemaRef.current.notes)?.map((note) => {
      const position = positions.get(note.id);
      return position && !note.locked ? { ...note, x: position.x, y: position.y } : note;
    }) };
    commitSchema(updated, true);
  }, [commitSchema]);

  useEffect(() => {
    diagramRef.current?.setView(toView(schemaRef.current));
  }, [conversationId]);

  const onCanvasChange = useCallback((view: ViewState) => {
    if (movingTablesRef.current) return;
    const positions = new Map<string, { x: number; y: number }>(view.elements.map((element: { id: string; x: number; y: number }) => [element.id, { x: element.x, y: element.y }]));
    const current = schemaRef.current;
    const tableMoved = current.tables.some((table) => {
      const position = positions.get(table.id);
      return !tableLocked(current, table.id) && position && (position.x !== table.x || position.y !== table.y);
    });
    const noteMoved = current.notes?.some((note) => {
      const position = positions.get(note.id);
      return !note.locked && position && (position.x !== note.x || position.y !== note.y);
    });
    if (!tableMoved && !noteMoved) return;
    const updated = { ...current, tables: current.tables.map((table) => {
      const position = positions.get(table.id);
      return position && !tableLocked(current, table.id) ? { ...table, x: position.x, y: position.y } : table;
    }), notes: current.notes?.map((note) => {
      const position = positions.get(note.id);
      return position ? { ...note, x: position.x, y: position.y } : note;
    }) };
    schemaRef.current = updated;
    sessionSchemas.set(conversationId, updated);
  }, [conversationId]);

  const addTable = () => {
    const viewport = viewportRef.current;
    const artboard = panLayerRef.current?.querySelector<HTMLElement>('[style*="scale("]');
    const scale = (artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1) * zoomRef.current / 100;
    const offset = diagramRef.current?.getOffset() ?? { x: 0, y: 0 };
    const table: Table = { id: createId(), name: `table_${schema.tables.length + 1}`, fields: [newField()],
      x: viewport ? (viewport.clientWidth / 2 - panRef.current.x) / scale + offset.x - 120 : 100,
      y: viewport ? (viewport.clientHeight / 2 - panRef.current.y) / scale + offset.y - 55 : 100 };
    apply({ tables: [...schema.tables, table] });
    select({ tableId: table.id });
  };
  const addNote = () => {
    const viewport = viewportRef.current;
    const artboard = panLayerRef.current?.querySelector<HTMLElement>('[style*="scale("]');
    const scale = (artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1) * zoomRef.current / 100;
    const offset = diagramRef.current?.getOffset() ?? { x: 0, y: 0 };
    const note: Note = { id: createId(), title: '新注释', content: '', color: '#fff1c9',
      x: viewport ? (viewport.clientWidth / 2 - panRef.current.x) / scale + offset.x - 120 : 100,
      y: viewport ? (viewport.clientHeight / 2 - panRef.current.y) / scale + offset.y - 70 : 100 };
    apply({ ...schema, notes: [...(schema.notes ?? []), note] });
    selectNote(note.id);
  };
  const reorderTable = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const tables = [...schema.tables];
    const from = tables.findIndex((table) => table.id === sourceId);
    const to = tables.findIndex((table) => table.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = tables.splice(from, 1);
    tables.splice(to, 0, moved);
    apply({ tables });
  };
  const reorderField = (tableId: string, sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const table = schema.tables.find((item) => item.id === tableId);
    if (!table) return;
    const fields = [...table.fields];
    const from = fields.findIndex((field) => field.id === sourceId);
    const to = fields.findIndex((field) => field.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = fields.splice(from, 1);
    fields.splice(to, 0, moved);
    apply({ tables: schema.tables.map((item) => item.id === tableId ? { ...item, fields } : item) });
  };
  const startSort = (event: React.PointerEvent<HTMLButtonElement>, kind: 'table' | 'field', sourceId: string, tableId?: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    let targetId: string | null = null;
    const onMove = (move: PointerEvent) => {
      const row = document.elementFromPoint(move.clientX, move.clientY)?.closest<HTMLElement>('[data-sort-kind]');
      targetId = row?.dataset.sortKind === kind ? row.dataset.sortId ?? null : null;
      setDropTarget(targetId ? `${kind}:${targetId}` : null);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', cleanup);
      setDropTarget(null);
    };
    const onUp = (up: PointerEvent) => {
      onMove(up);
      cleanup();
      if (!targetId) return;
      if (kind === 'table') reorderTable(sourceId, targetId);
      else if (tableId) reorderField(tableId, sourceId, targetId);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', cleanup);
  };
  const changeTable = (tableId: string, patch: Partial<Table>) => {
    apply({ tables: schema.tables.map((table) => table.id === tableId ? { ...table, ...patch } : table) });
  };
  const removeTable = (tableId: string) => {
    apply({ ...schema, tables: schema.tables.filter((table) => table.id !== tableId).map((table) => ({ ...table,
      fields: table.fields.map((field) => field.referenceTableId === tableId
        ? { ...field, referenceTableId: undefined, referenceFieldId: undefined } : field) })),
      areas: (schema.areas ?? []).map((area) => ({ ...area, tableIds: area.tableIds.filter((id) => id !== tableId) })).filter((area) => area.tableIds.length) });
    select(null);
  };
  const removeObjects = (tableIds: string[], noteIds: string[] = [], areaIds: string[] = []) => {
    if (!tableIds.length && !noteIds.length && !areaIds.length) return;
    const tableSet = new Set(tableIds);
    const nextTables = schemaRef.current.tables.filter((table) => !tableSet.has(table.id));
    const next = {
      ...schemaRef.current,
      tables: nextTables.map((table) => ({ ...table, fields: table.fields.map((field) => tableSet.has(field.referenceTableId ?? '') ? { ...field, referenceTableId: undefined, referenceFieldId: undefined } : field) })),
      notes: (schemaRef.current.notes ?? []).filter((note) => !noteIds.includes(note.id)),
      areas: (schemaRef.current.areas ?? []).filter((area) => !areaIds.includes(area.id)).map((area) => ({ ...area, tableIds: area.tableIds.filter((id) => !tableSet.has(id)) })).filter((area) => area.tableIds.length),
      relations: (schemaRef.current.relations ?? []).filter((relation) => !tableSet.has(relation.sourceTableId) && !tableSet.has(relation.targetTableId)),
    };
    commitSchema(next, true);
    setSelection(null);
    setSelectedAreaId(null);
    setSelectedNoteId(null);
    setDetailsOpen(false);
  };
  const changeRelation = (relation: Relation, patch: Partial<Relation>) => {
    const existing = schemaRef.current.relations ?? [];
    if (relation.locked && Object.keys(patch).some((key) => key !== 'locked' && key !== 'hidden')) return;
    const nextRelation = { ...relation, ...patch };
    commitSchema({ ...schemaRef.current, relations: [...existing.filter((item) => item.id !== relation.id), nextRelation] }, true);
  };
  const changeField = (tableId: string, fieldId: string, patch: Partial<Field>) => {
    const table = schema.tables.find((item) => item.id === tableId);
    const previous = table?.fields.find((item) => item.id === fieldId);
    if (!previous) return;
    if ('type' in patch && patch.type !== previous.type && previous.defaultValue.trim()) {
      window.alert(`字段“${previous.name || '未命名字段'}”存在默认值，已拒绝切换类型，以免默认值与新类型不兼容。默认值不代表服务端已填记录；此操作不执行数据迁移。`);
      return;
    }
    if (schema.relations?.some((relation) => relation.sourceFieldId === fieldId && relation.locked) && ('referenceTableId' in patch || 'referenceFieldId' in patch)) return;
    const updated = { ...previous, ...patch };
    if (updated.primaryKey) updated.nullable = false;
    if (updated.autoIncrement) { updated.nullable = false; updated.unique = true; }
    if (!isInteger(updated.type)) updated.autoIncrement = false;
    if (!updated.referenceTableId) updated.referenceFieldId = undefined;
    if (updated.referenceTableId && !schema.tables.some((item) => item.id === updated.referenceTableId && item.fields.some((field) => field.id === updated.referenceFieldId))) updated.referenceFieldId = undefined;
    const next = schema.tables.map((item) => ({ ...item,
      fields: item.fields.map((field) => item.id === tableId && field.id === fieldId ? updated : field),
    }));
    const relations = schema.relations?.filter((relation) => relation.sourceFieldId !== fieldId || Boolean(updated.referenceTableId));
    apply({ tables: next, relations });
  };
  const removeField = (tableId: string, fieldId: string) => {
    if (schema.relations?.some((relation) => relation.sourceFieldId === fieldId && relation.locked)) return;
    apply({ tables: schema.tables.map((table) => ({ ...table,
      fields: table.id === tableId ? table.fields.filter((field) => field.id !== fieldId)
        : table.fields.map((field) => field.referenceTableId === tableId && field.referenceFieldId === fieldId
          ? { ...field, referenceTableId: undefined, referenceFieldId: undefined } : field),
    })), relations: schema.relations?.filter((relation) => relation.sourceFieldId !== fieldId && relation.targetFieldId !== fieldId) });
    select({ tableId });
  };
  const targetTable = schema.tables.find((item) => item.id === selectedField?.referenceTableId);
  const resizeTable = useCallback((id: string, width: number, height: number) => {
    if (tableLocked(schemaRef.current, id)) return;
    commitSchema({ ...schemaRef.current, tables: schemaRef.current.tables.map((table) => table.id === id ? { ...table, width, height } : table) });
  }, [commitSchema]);
  const resizeNote = useCallback((id: string, width: number, height: number) => {
    if (schemaRef.current.notes?.find((note) => note.id === id)?.locked) return;
    commitSchema({ ...schemaRef.current, notes: (schemaRef.current.notes ?? []).map((note) => note.id === id ? { ...note, width, height } : note) });
  }, [commitSchema]);
  const measureAreas = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const origin = viewport.getBoundingClientRect();
    const bounds: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const area of schemaRef.current.areas ?? []) {
      if (area.hidden) continue;
      if (area.collapsed) {
        const members = schemaRef.current.tables.filter((table) => area.tableIds.includes(table.id));
        const artboard = panLayerRef.current?.querySelector<HTMLElement>('[style*="scale("]');
        const innerScale = artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1;
        const scale = innerScale * zoomRef.current / 100;
        const offset = diagramRef.current?.getOffset() ?? { x: 0, y: 0 };
        const artboardRect = artboard?.getBoundingClientRect();
        const correction = collapsedOffsets.current.get(area.id);
        if (members.length && artboardRect) bounds[area.id] = {
          x: artboardRect.left - origin.left + (Math.min(...members.map((table) => table.x)) - offset.x + (correction?.x ?? 0)) * scale - 24,
          y: artboardRect.top - origin.top + (Math.min(...members.map((table) => table.y)) - offset.y + (correction?.y ?? 0)) * scale - 44,
          width: Math.max(120, Math.min(280, area.name.length * 14 + 24)), height: 38,
        };
        continue;
      }
      const rects = area.tableIds.flatMap((id) => {
        const element = viewport.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(id)}"]`);
        return element ? [element.getBoundingClientRect()] : [];
      });
      if (!rects.length) continue;
      const left = Math.min(...rects.map((rect) => rect.left)) - origin.left - 24;
      const top = Math.min(...rects.map((rect) => rect.top)) - origin.top - 44;
      const right = Math.max(...rects.map((rect) => rect.right)) - origin.left + 24;
      const bottom = Math.max(...rects.map((rect) => rect.bottom)) - origin.top + 24;
      bounds[area.id] = { x: left, y: top, width: right - left, height: bottom - top };
    }
    setAreaBounds((previous) => {
      const ids = Object.keys(bounds);
      return ids.length === Object.keys(previous).length && ids.every((id) => {
        const a = previous[id];
        const b = bounds[id];
        return a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
      }) ? previous : bounds;
    });
  }, []);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let frame = 0;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; measureAreas(); }); };
    schedule();
    const mutations = new MutationObserver(schedule);
    mutations.observe(viewport, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    const resize = new ResizeObserver(schedule);
    resize.observe(viewport);
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); mutations.disconnect(); resize.disconnect(); window.removeEventListener('resize', schedule); };
  }, [measureAreas]);
  useEffect(() => { measureAreas(); }, [schema, measureAreas]);
  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || areaMode || deleteMode || event.shiftKey ||
      (event.target as Element).closest('[data-table-id], [data-area-id], [data-note-id], [data-relation-id]')) return;
    event.preventDefault();
    event.stopPropagation();
    panningRef.current = true;
    const startX = event.clientX;
    const startY = event.clientY;
    const initial = { ...panRef.current };
    const update = (move: PointerEvent) => setPan(initial.x + move.clientX - startX, initial.y + move.clientY - startY);
    const cleanup = () => {
      window.removeEventListener('pointermove', update);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cleanup);
      requestAnimationFrame(() => { panningRef.current = false; });
    };
    const finish = (up: PointerEvent) => { update(up); cleanup(); };
    window.addEventListener('pointermove', update);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cleanup);
  };
  const startMarquee = (event: React.PointerEvent<HTMLDivElement>) => {
    if (deleteMode !== 'area' && ((!areaMode && !event.shiftKey) || event.button !== 0)) return;
    if (event.button !== 0) return;
    if ((event.target as Element).closest('[data-relation-id]')) return;
    if ((event.target as Element).closest('[data-table-id], [data-area-id], [data-note-id]')) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    event.preventDefault();
    event.stopPropagation();
    const origin = viewport.getBoundingClientRect();
    const startX = event.clientX - origin.left;
    const startY = event.clientY - origin.top;
    const update = (move: PointerEvent) => {
      const x = move.clientX - origin.left;
      const y = move.clientY - origin.top;
      setMarquee({ x: Math.min(startX, x), y: Math.min(startY, y), width: Math.abs(x - startX), height: Math.abs(y - startY) });
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', update);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cleanup);
      setMarquee(null);
    };
    const finish = (up: PointerEvent) => {
      const x = up.clientX - origin.left;
      const y = up.clientY - origin.top;
      const left = Math.min(startX, x);
      const top = Math.min(startY, y);
      const right = Math.max(startX, x);
      const bottom = Math.max(startY, y);
      cleanup();
      if (right - left < 12 || bottom - top < 12) return;
      if (deleteMode === 'area') {
        const tableIds = schemaRef.current.tables.filter((table) => {
          const node = viewport.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(table.id)}"]`);
          if (!node) return false;
          const rect = node.getBoundingClientRect();
          return rect.left - origin.left < right && rect.right - origin.left > left && rect.top - origin.top < bottom && rect.bottom - origin.top > top;
        }).map((table) => table.id);
        const noteIds = (schemaRef.current.notes ?? []).filter((note) => {
          const node = viewport.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(note.id)}"]`);
          if (!node) return false;
          const rect = node.getBoundingClientRect();
          return rect.left - origin.left < right && rect.right - origin.left > left && rect.top - origin.top < bottom && rect.bottom - origin.top > top;
        }).map((note) => note.id);
        removeObjects(tableIds, noteIds);
        setDeleteMode(null);
        return;
      }
      const tableIds = schemaRef.current.tables.filter((table) => !table.hidden && (() => {
        const node = viewport.querySelector<HTMLElement>(`[data-table-id="${CSS.escape(table.id)}"]`);
        if (!node) return false;
        const rect = node.getBoundingClientRect();
        return rect.left - origin.left < right && rect.right - origin.left > left && rect.top - origin.top < bottom && rect.bottom - origin.top > top;
      })()).map((table) => table.id);
      if (tableIds.length < 2) return;
      const areas = schemaRef.current.areas ?? [];
      const id = createId();
      const next: Schema = { ...schemaRef.current, areas: [...areas, { id, name: `区域 ${areas.length + 1}`, color: tableColors[areas.length % tableColors.length].value, tableIds }] };
      commitSchema(next);
      selectArea(id);
      setAreaMode(false);
    };
    window.addEventListener('pointermove', update);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cleanup);
  };
  const moveTables = (event: React.PointerEvent<HTMLElement>, ids: string[], collapsedAreaId?: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const members = new Set(ids.filter((id) => !tableLocked(schemaRef.current, id) && !schemaRef.current.notes?.find((note) => note.id === id)?.locked));
    if (!members.size) return;
    movingTablesRef.current = true;
    const artboard = panLayerRef.current?.querySelector<HTMLElement>('[style*="scale("]');
    const scale = (artboard ? new DOMMatrixReadOnly(getComputedStyle(artboard).transform).a || 1 : 1) * zoomRef.current / 100;
    const startX = event.clientX;
    const startY = event.clientY;
    const collapsedElement = collapsedAreaId ? event.currentTarget.closest<HTMLElement>('[data-area-id]') : null;
    const original = new Map(schemaRef.current.tables.map((table) => [table.id, { x: table.x, y: table.y }]));
    for (const item of diagramRef.current?.getView().elements ?? []) original.set(item.id, { x: item.x, y: item.y });
    let frame = 0;
    let lastX = startX;
    let lastY = startY;
    const flush = () => {
      frame = 0;
      if (lastX === startX && lastY === startY) return;
      if (collapsedElement) collapsedElement.style.transform = `translate(${lastX - startX}px, ${lastY - startY}px)`;
      const current = diagramRef.current?.getView();
      if (!current) return;
      const dx = (lastX - startX) / scale;
      const dy = (lastY - startY) / scale;
      diagramRef.current?.setView({ ...current, elements: current.elements.map((item: { id: string; x: number; y: number }) => {
        const initial = original.get(item.id);
        return initial && members.has(item.id) ? { ...item, x: initial.x + dx, y: initial.y + dy } : item;
      }) });
    };
    const update = (move: PointerEvent) => {
      lastX = move.clientX;
      lastY = move.clientY;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const detach = () => {
      window.removeEventListener('pointermove', update);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
      requestAnimationFrame(() => { movingTablesRef.current = false; });
    };
    const finish = (up: PointerEvent) => {
      detach();
      lastX = up.clientX;
      lastY = up.clientY;
      if (frame) cancelAnimationFrame(frame);
      flush();
      if (lastX === startX && lastY === startY) return;
      if (collapsedElement) {
        collapsedElement.style.left = `${collapsedElement.offsetLeft + lastX - startX}px`;
        collapsedElement.style.top = `${collapsedElement.offsetTop + lastY - startY}px`;
        collapsedElement.style.transform = '';
      }
      const dx = (lastX - startX) / scale;
      const dy = (lastY - startY) / scale;
      const current = schemaRef.current;
      const next = { ...current, tables: current.tables.map((table) => {
        const initial = original.get(table.id);
        return initial && members.has(table.id) ? { ...table, x: initial.x + dx, y: initial.y + dy } : table;
      }), notes: current.notes?.map((note) => {
        const initial = original.get(note.id);
        return initial && members.has(note.id) ? { ...note, x: initial.x + dx, y: initial.y + dy } : note;
      }) };
      commitSchema(next);
    };
    const cancel = () => {
      detach();
      if (frame) cancelAnimationFrame(frame);
      if (collapsedElement) collapsedElement.style.transform = '';
      const current = diagramRef.current?.getView();
      if (current) diagramRef.current?.setView({ ...current, elements: current.elements.map((item: { id: string; x: number; y: number }) => {
        const initial = original.get(item.id);
        return initial && members.has(item.id) ? { ...item, ...initial } : item;
      }) });
    };
    window.addEventListener('pointermove', update);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
  };
  const focusObject = (kind: 'table' | 'note' | 'area' | 'relation', id: string) => {
    const current = schemaRef.current;
    const relation = relationItems.find((item) => item.field.id === id);
    const area = current.areas?.find((item) => item.id === id);
    const ids = kind === 'area' ? area?.tableIds ?? [] : kind === 'relation' && relation ? [relation.table.id, relation.target.id] : [id];
    const next: Schema = { ...current,
      tables: current.tables.map((table) => ids.includes(table.id) ? { ...table, hidden: false, fields: kind === 'relation' ? table.fields.map((field) => field.id === id || field.id === relation?.targetField?.id ? { ...field, hidden: false } : field) : table.fields } : table),
      notes: current.notes?.map((note) => note.id === id && kind === 'note' ? { ...note, hidden: false } : note),
      areas: current.areas?.map((item) => item.id === id || item.tableIds.some((tableId) => ids.includes(tableId)) ? { ...item, hidden: false, collapsed: false } : item),
      relations: current.relations?.map((item) => kind === 'relation' && item.sourceFieldId === id ? { ...item, hidden: false } : item),
    };
    commitSchema(next, true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const nodes = ids.flatMap((nodeId) => {
        const node = viewport.querySelector<HTMLElement>(`[data-${kind === 'note' ? 'note' : 'table'}-id="${CSS.escape(nodeId)}"]`);
        return node ? [node.getBoundingClientRect()] : [];
      });
      if (!nodes.length) return;
      const origin = viewport.getBoundingClientRect();
      const centerX = (Math.min(...nodes.map((rect) => rect.left)) + Math.max(...nodes.map((rect) => rect.right))) / 2;
      const centerY = (Math.min(...nodes.map((rect) => rect.top)) + Math.max(...nodes.map((rect) => rect.bottom))) / 2;
      setPan(panRef.current.x + origin.left + origin.width / 2 - centerX, panRef.current.y + origin.top + origin.height / 2 - centerY);
      if (focusHighlightRef.current) {
        window.clearTimeout(focusHighlightRef.current.timer);
        focusHighlightRef.current.element.classList.remove(styles.focusTarget, styles.focusLine);
        focusHighlightRef.current = null;
      }
      requestAnimationFrame(() => {
        const selector = kind === 'relation' ? `[data-relation-visual-id="${CSS.escape(id)}"]`
          : kind === 'area' ? `[data-area-id="${CSS.escape(id)}"]`
            : `[data-${kind === 'note' ? 'note' : 'table'}-id="${CSS.escape(id)}"]`;
        const target = viewport.querySelector(selector);
        if (!target) return;
        const className = kind === 'relation' ? styles.focusLine : styles.focusTarget;
        target.classList.remove(className);
        void target.getBoundingClientRect();
        target.classList.add(className);
        const timer = window.setTimeout(() => {
          target.classList.remove(className);
          if (focusHighlightRef.current?.element === target) focusHighlightRef.current = null;
        }, 2000);
        focusHighlightRef.current = { element: target, timer };
      });
    }));
  };
  const query = search.trim().toLocaleLowerCase();
  const searchRank = (table: Table) => {
    if (!query) return 0;
    if (table.name.toLocaleLowerCase().includes(query)) return 0;
    if (table.fields.some((field) => field.name.toLocaleLowerCase().includes(query))) return 1;
    return 2;
  };
  const directoryTables = query ? [...schema.tables].sort((a, b) => searchRank(a) - searchRank(b)) : schema.tables;
  const relations = relationItems;
  const directoryViews = [
    { id: 'tables', label: '表列表', count: schema.tables.length },
    { id: 'relations', label: '关系列表', count: relations.length },
    { id: 'areas', label: '区域列表', count: schema.areas?.length ?? 0 },
    { id: 'notes', label: '注释列表', count: schema.notes?.length ?? 0 },
  ] as const;
  const issues = new Map(schema.tables.map((table) => [table.id, checkTable(table)]));
  const affectedTables = [...issues.values()].filter((items) => items.length).length;
  const issueCount = [...issues.values()].reduce((count, items) => count + items.length, 0);
  const context = { schema, select, selectNote, selectedNoteId, openRelation, selection, resizeTable, resizeNote, moveTables, search, issues };

  return (
    <Context.Provider value={context}>
      <section className={styles.editor}>
        {issueCount > 0 && <div className={styles.healthBanner} role="status">
          <WarningOutlined /> {affectedTables} 张表有 {issueCount} 项健康问题，请点击表旁灯泡查看
        </div>}
        <div className={styles.topToolbar}>
          <label className={styles.toolbarButton} aria-disabled={importing}><UploadOutlined /> {importing ? '导入中…' : '导入数据表'}<input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={importing} onChange={importDataTable} /></label>
          <Tooltip title="仅保存当前页面会话内的 Schema 快照；数据行不会保存到版本或服务端"><Button icon={<SaveOutlined />} onClick={saveVersion}>保存本地版本</Button></Tooltip>
          <Popover trigger="click" title="版本列表" content={<div className={styles.versionMenu}>{versions.length ? versions.map((item) => <Button key={item.version} type="text" onClick={() => restoreVersion(item.version)}>版本 {item.version}</Button>) : <span className={styles.empty}>暂无保存版本</span>}</div>}>
            <Button icon={<DownOutlined />}>切换版本</Button>
          </Popover>
          <Popover trigger="click" title="数据经理" content={<DataManager question={question} agents={agents} history={adjustmentHistory} />}>
            <Button icon={<SafetyCertificateOutlined />}>数据经理</Button>
          </Popover>
        </div>
        <div className={styles.body}>
          <aside className={`${styles.directory} ${directoryOpen ? '' : styles.directoryClosed}`}>
            <div className={styles.directoryHeader}>
              {directoryOpen && <strong>数据 Schema</strong>}
              <Tooltip title={directoryOpen ? '收起目录' : '展开目录'}><Button aria-label={directoryOpen ? '收起目录' : '展开目录'} size="small" icon={directoryOpen ? <LeftOutlined /> : <RightOutlined />} onClick={() => setDirectoryOpen((open) => !open)} /></Tooltip>
            </div>
            {directoryOpen && <>
              <div className={styles.directoryTabs} role="tablist" aria-label="目录类型">{directoryViews.map((view) =>
                <button key={view.id} type="button" role="tab" aria-selected={directoryView === view.id}
                  aria-label={`${view.label}，${view.count} 项`} className={`${styles.directoryTab} ${directoryView === view.id ? styles.directoryTabActive : ''}`}
                  onClick={() => setDirectoryView(view.id)}><span>{view.label}</span><span className={styles.tabCount}>{view.count}</span></button>
              )}</div>
              {directoryView === 'tables' && <>
              <Button type="primary" icon={<PlusOutlined />} onClick={addTable}>添加表</Button>
              <Input aria-label="搜索表名或字段名" placeholder="搜索表名或字段名" prefix={<SearchOutlined />}
                allowClear value={search} onChange={(event) => setSearch(event.target.value)} />
              <span className={styles.counter}>{schema.tables.length} 张表</span>
              <nav aria-label="数据表" className={styles.tableList}>{directoryTables.map((table) => <div key={table.id}
                data-sort-kind="table" data-sort-id={table.id}
                className={`${styles.tableRow} ${selection?.tableId === table.id ? styles.activeTable : ''} ${dropTarget === `table:${table.id}` ? styles.dropTarget : ''} ${table.hidden ? styles.hiddenItem : ''} ${query && (table.name.toLocaleLowerCase().includes(query) || table.fields.some((field) => field.name.toLocaleLowerCase().includes(query))) ? styles.searchDirectoryMatch : ''}`}>
                <Tooltip title={query ? '清空搜索后可调整顺序' : '拖动调整顺序'}><button type="button" className={styles.dragHandle} aria-label={`拖动排序 ${table.name}`}
                  disabled={Boolean(query)} onPointerDown={(event) => startSort(event, 'table', table.id)}><HolderOutlined /></button></Tooltip>
                <button type="button" className={styles.tableEntry} onClick={() => select({ tableId: table.id })}>
                  <span className={styles.tableSwatch} style={{ backgroundColor: table.color ?? tableColors[0].value }} />
                  <span className={styles.tableName}>{table.name || '未命名表'}</span>
                </button>
                <Tooltip title={`定位表 ${table.name}`}><Button type="text" size="small" aria-label={`定位表 ${table.name}`} icon={<AimOutlined />} onClick={() => focusObject('table', table.id)} /></Tooltip>
                <HealthBulb name={table.name} issues={issues.get(table.id) ?? []} />
                <Tooltip title={table.locked ? '解锁表' : '锁定表'}><Button type="text" size="small" aria-label={`${table.locked ? '解锁' : '锁定'}表 ${table.name}`}
                  icon={table.locked ? <LockOutlined /> : <UnlockOutlined />}
                  onClick={() => changeTable(table.id, { locked: !table.locked })} /></Tooltip>
                <Tooltip title={table.hidden ? '显示表' : '隐藏表'}><Button type="text" size="small" aria-label={`${table.hidden ? '显示' : '隐藏'}表 ${table.name}`}
                  icon={table.hidden ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                  onClick={() => changeTable(table.id, { hidden: !table.hidden })} /></Tooltip>
              </div>)}</nav>
              </>}
              {directoryView === 'relations' && <nav aria-label="关系列表" className={styles.tableList}>
                {relations.length ? relations.map(({ relation, table, field, target, targetField }) =>
                  <div key={field.id} className={`${styles.objectRow} ${relation.hidden ? styles.hiddenItem : ''}`}>
                  <button type="button" className={`${styles.directoryItem} ${selection?.fieldId === field.id ? styles.activeTable : ''}`}
                    onClick={() => openRelation(table.id, field.id)}>
                    <span className={styles.directoryItemTitle}>{table.name || '未命名实体'} <span className={styles.relationCardinality}>{relation.cardinality}</span> {target.name || '未命名实体'}</span>
                    <span className={styles.directoryItemMeta}>FK {field.name || '未命名字段'} → PK {targetField?.name || '未指定'}</span>
                  </button>
                  <ObjectActions name={`关系 ${table.name} → ${target.name}`} hidden={relation.hidden} locked={relation.locked}
                    toggleHidden={() => changeRelation(relation, { hidden: !relation.hidden })} toggleLocked={() => changeRelation(relation, { locked: !relation.locked })}
                    focus={() => focusObject('relation', field.id)} />
                  </div>) : <span className={styles.empty}>暂无关系</span>}
              </nav>}
              {directoryView === 'areas' && <nav aria-label="区域列表" className={styles.tableList}>
                {(schema.areas ?? []).length ? schema.areas!.map((area) =>
                  <div key={area.id} className={`${styles.objectRow} ${area.hidden ? styles.hiddenItem : ''}`}>
                  <button type="button" className={`${styles.directoryItem} ${selectedAreaId === area.id ? styles.activeTable : ''}`}
                    onClick={() => selectArea(area.id)}>
                    <span className={styles.directoryItemTitle}><span className={styles.tableSwatch} style={{ backgroundColor: area.color }} />{area.name || '未命名区域'}</span>
                    <span className={styles.directoryItemMeta}>{area.tableIds.length} 张表</span>
                  </button>
                  <Tooltip title={area.collapsed ? '展开区域' : '收起区域'}><Button type="text" size="small" aria-label={`${area.collapsed ? '展开' : '收起'}区域 ${area.name}`} icon={area.collapsed ? <RightOutlined /> : <DownOutlined />} onClick={() => changeArea(area.id, { collapsed: !area.collapsed })} /></Tooltip>
                  <ObjectActions name={`区域 ${area.name}`} hidden={area.hidden} locked={area.locked}
                    toggleHidden={() => changeArea(area.id, { hidden: !area.hidden })} toggleLocked={() => changeArea(area.id, { locked: !area.locked })}
                    focus={() => focusObject('area', area.id)} />
                  </div>) : <span className={styles.empty}>暂无区域</span>}
              </nav>}
              {directoryView === 'notes' && <nav aria-label="注释列表" className={styles.tableList}>
                {(schema.notes ?? []).length ? schema.notes!.map((note) =>
                  <div key={note.id} className={`${styles.objectRow} ${note.hidden ? styles.hiddenItem : ''}`}>
                  <button type="button" className={`${styles.directoryItem} ${selectedNoteId === note.id ? styles.activeTable : ''}`}
                    onClick={() => selectNote(note.id)}>
                    <span className={styles.directoryItemTitle}><span className={styles.tableSwatch} style={{ backgroundColor: note.color }} />{note.title || '未命名注释'}</span>
                    {note.content && <span className={styles.directoryItemMeta}>{note.content}</span>}
                  </button>
                  <ObjectActions name={`注释 ${note.title}`} hidden={note.hidden} locked={note.locked}
                    toggleHidden={() => changeNote(note.id, { hidden: !note.hidden })} toggleLocked={() => changeNote(note.id, { locked: !note.locked })}
                    focus={() => focusObject('note', note.id)} />
                  </div>) : <span className={styles.empty}>暂无注释</span>}
              </nav>}
            </>}
          </aside>
          <aside className={`${styles.sidebar} ${detailsOpen && (selectedTable || selectedArea || selectedNote || selectedRelation) ? styles.detailsOpen : styles.detailsClosed}`} aria-label="属性面板" aria-hidden={!detailsOpen || (!selectedTable && !selectedArea && !selectedNote && !selectedRelation)}>
            {detailsOpen && selectedNote && <>
              <div className={styles.detailsHeader}><strong>注释属性</strong>
                <Tooltip title="收起属性面板"><Button aria-label="收起属性面板" icon={<LeftOutlined />} size="small" onClick={() => setDetailsOpen(false)} /></Tooltip>
              </div>
              <div className={styles.heading}><span />
                <Tooltip title="删除注释"><Button aria-label="删除注释" icon={<DeleteOutlined />} danger onClick={() => {
                  commitSchema({ ...schemaRef.current, notes: (schemaRef.current.notes ?? []).filter((note) => note.id !== selectedNote.id) }, true);
                  setSelectedNoteId(null);
                  setDetailsOpen(false);
                }} /></Tooltip>
              </div>
              <label className={styles.control}>标题<Input value={selectedNote.title} onChange={(event) => changeNote(selectedNote.id, { title: event.target.value })} /></label>
              <label className={styles.control}>主要内容<Input.TextArea value={selectedNote.content} rows={8} onChange={(event) => changeNote(selectedNote.id, { content: event.target.value })} /></label>
              <div className={styles.control}>颜色<ColorPicker label="注释颜色" value={selectedNote.color} onChange={(color) => changeNote(selectedNote.id, { color })} /></div>
                {/* legacy preset control removed */}{/*
                  aria-label="旧颜色控件" aria-pressed={false} style={{ display: 'none', backgroundColor: color.value }}
                  onClick={() => changeNote(selectedNote.id, { color: color.value })} />
              */}
            </>}
            {detailsOpen && selectedArea && <>
              <div className={styles.detailsHeader}><strong>区域属性</strong>
                <Tooltip title="收起属性面板"><Button aria-label="收起属性面板" icon={<LeftOutlined />} size="small" onClick={() => setDetailsOpen(false)} /></Tooltip>
              </div>
              <div className={styles.heading}><span />
                <Tooltip title="删除区域"><Button aria-label="删除区域" icon={<DeleteOutlined />} danger onClick={() => removeArea(selectedArea.id)} /></Tooltip>
              </div>
              <label className={styles.control}>区域名称<Input value={selectedArea.name} onChange={(event) => changeArea(selectedArea.id, { name: event.target.value })} /></label>
              <div className={styles.control}>区域颜色<ColorPicker label="区域颜色" value={selectedArea.color} onChange={(color) => changeArea(selectedArea.id, { color })} /></div>{/*
                <button type="button" className={`${styles.colorOption} ${selectedArea.color === color.value ? styles.colorSelected : ''}`}
                  aria-label={color.name} aria-pressed={selectedArea.color === color.value} style={{ backgroundColor: color.value }}
                  onClick={() => changeArea(selectedArea.id, { color: color.value })} />
              */}
            </>}
            {detailsOpen && selectedRelation && selectedRelationItem && <>
              <div className={styles.detailsHeader}><strong>关系属性</strong>
                <Tooltip title="收起属性面板"><Button aria-label="收起属性面板" icon={<LeftOutlined />} size="small" onClick={() => setDetailsOpen(false)} /></Tooltip>
              </div>
              <div className={styles.heading}><span />
                <Tooltip title="删除关系"><Button aria-label="删除关系" icon={<DeleteOutlined />} danger onClick={() => {
                  changeField(selectedRelationItem.table.id, selectedRelationItem.field.id, { referenceTableId: undefined, referenceFieldId: undefined });
                  setRelationEditing(false);
                  setDetailsOpen(false);
                }} /></Tooltip>
              </div>
              <div className={styles.relationSummary}>
                <strong>{selectedRelationItem.table.name || '未命名实体'} → {selectedRelationItem.target.name || '未命名实体'}</strong>
                <span>外键：{selectedRelationItem.table.name}.{selectedRelationItem.field.name}</span>
                <span>主键：{selectedRelationItem.target.name}.{selectedRelationItem.targetField?.primaryKey ? selectedRelationItem.targetField.name : '未指定主键'}</span>
              </div>
              <div className={styles.control}>关系颜色<ColorPicker label="关系颜色" value={selectedRelation.color ?? '#368b78'} onChange={(color) => changeRelation(selectedRelation, { color })} /></div>
              <label className={styles.control}>关系类型（基数）<Select disabled={selectedRelation.locked} value={selectedRelation.cardinality}
                options={[{ value: '1:N', label: '一对多（1:N）' }, { value: 'N:1', label: '多对一（N:1）' }]}
                onChange={(cardinality: Cardinality) => changeRelation(selectedRelation, { cardinality })} /></label>
              <label className={styles.control}>外键（FK）<Input readOnly value={`${selectedRelationItem.table.name}.${selectedRelationItem.field.name}`} /></label>
              <label className={styles.control}>被引用表<Select disabled={selectedRelation.locked} value={selectedRelationItem.target.id}
                options={schema.tables.map((table) => ({ value: table.id, label: table.name || '未命名表' }))}
                onChange={(referenceTableId) => changeField(selectedRelationItem.table.id, selectedRelationItem.field.id, { referenceTableId, referenceFieldId: undefined })} /></label>
              <label className={styles.control}>主键（PK）<Select disabled={selectedRelation.locked} placeholder="选择主键" value={selectedRelationItem.targetField?.id}
                options={selectedRelationItem.target.fields.filter((field) => field.primaryKey).map((field) => ({ value: field.id, label: field.name || '未命名字段' }))}
                onChange={(referenceFieldId) => changeField(selectedRelationItem.table.id, selectedRelationItem.field.id, { referenceFieldId })} /></label>
            </>}
            {detailsOpen && selectedTable && !selectedRelation && <>
              <div className={styles.detailsHeader}><strong>{selectedField ? '字段属性' : '表属性'}</strong>
                <Tooltip title="收起属性面板"><Button aria-label="收起属性面板" icon={<LeftOutlined />} size="small" onClick={() => setDetailsOpen(false)} /></Tooltip>
              </div>
              <div className={styles.heading}>
                <Button icon={<ExpandOutlined />} onClick={() => { setExpandedTableId(selectedTable.id); setExpandedMode(importedData.has(selectedTable.id) ? 'data' : 'fields'); setExpandedSearch(''); }}>展开表格</Button>
                <Popconfirm title={selectedField ? `删除字段「${selectedField.name || '未命名字段'}」？` : `删除表「${selectedTable.name || '未命名表'}」？`}
                  description="删除当前画布中的定义及相关引用，不删除服务端已填数据。本地修改可撤销。"
                  okText="确认删除" cancelText="取消" okButtonProps={{ danger: true }}
                  onConfirm={() => selectedField ? removeField(selectedTable.id, selectedField.id) : removeTable(selectedTable.id)}>
                  <Button aria-label={selectedField ? '删除字段' : '删除表'} icon={<DeleteOutlined />} danger />
                </Popconfirm>
              </div>
              {!selectedField ? <>
                <Checkbox checked={Boolean(selectedTable.locked)} onChange={(event) => changeTable(selectedTable.id, { locked: event.target.checked })}>锁定位置</Checkbox>
                <label className={styles.control}>表名<Input value={selectedTable.name} onChange={(event) => changeTable(selectedTable.id, { name: event.target.value })} /></label>
                <label className={styles.control}>表注释<Input.TextArea value={selectedTable.comment ?? ''} rows={2} onChange={(event) => changeTable(selectedTable.id, { comment: event.target.value })} /></label>
                <div className={styles.control}>表颜色<ColorPicker label="表颜色" value={selectedTable.color ?? tableColors[0].value} onChange={(color) => changeTable(selectedTable.id, { color })} />{/*
                  <button type="button" className={`${styles.colorOption} ${(selectedTable.color ?? tableColors[0].value) === color.value ? styles.colorSelected : ''}`}
                    aria-label={color.name} aria-pressed={(selectedTable.color ?? tableColors[0].value) === color.value}
                    style={{ backgroundColor: color.value }} onClick={() => changeTable(selectedTable.id, { color: color.value })} />
 */}</div>
                <div className={styles.heading}><strong>字段</strong><Button icon={<PlusOutlined />} onClick={() => {
                  const field = newField(); changeTable(selectedTable.id, { fields: [...selectedTable.fields, field] });
                  select({ tableId: selectedTable.id, fieldId: field.id });
                }}>添加字段</Button></div>
                <Input aria-label="搜索当前表字段" placeholder="搜索字段名或类型" prefix={<SearchOutlined />} allowClear value={fieldSearch} onChange={(event) => setFieldSearch(event.target.value)} />
                <div className={styles.fieldList}>{selectedTable.fields.filter((field) => !fieldSearch.trim() || `${field.name} ${field.type}`.toLocaleLowerCase().includes(fieldSearch.trim().toLocaleLowerCase())).map((field) => <div className={`${styles.fieldRow} ${dropTarget === `field:${field.id}` ? styles.dropTarget : ''} ${field.hidden ? styles.hiddenItem : ''} ${query && field.name.toLocaleLowerCase().includes(query) ? styles.searchFieldMatch : ''}`} key={field.id}
                  data-sort-kind="field" data-sort-id={field.id}>
                  <Tooltip title={fieldSearch.trim() ? '清空字段搜索后可排序' : '拖动调整字段顺序'}><button type="button" disabled={Boolean(fieldSearch.trim())} className={styles.dragHandle} aria-label={`拖动排序字段 ${field.name}`}
                    onPointerDown={(event) => startSort(event, 'field', field.id, selectedTable.id)}><HolderOutlined /></button></Tooltip>
                  <button type="button" className={styles.fieldEntry} onClick={() => select({ tableId: selectedTable.id, fieldId: field.id })}>
                    <span>{field.name || '未命名字段'}</span><span>{field.type}</span>
                  </button>
                  <Tooltip title={field.hidden ? '显示字段' : '隐藏字段'}><Button type="text" size="small"
                    aria-label={`${field.hidden ? '显示' : '隐藏'}字段 ${field.name}`} icon={field.hidden ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                    onClick={() => changeField(selectedTable.id, field.id, { hidden: !field.hidden })} /></Tooltip>
                </div>)}
                {!selectedTable.fields.some((field) => !fieldSearch.trim() || `${field.name} ${field.type}`.toLocaleLowerCase().includes(fieldSearch.trim().toLocaleLowerCase())) && <span className={styles.empty} role="status">{selectedTable.fields.length ? '没有匹配的字段' : '暂无字段'}</span>}
                </div>
              </> : <>
                <Button type="link" className={styles.back} onClick={() => select({ tableId: selectedTable.id })}>返回表属性</Button>
                <label className={styles.control}>字段名<Input value={selectedField.name} onChange={(event) => changeField(selectedTable.id, selectedField.id, { name: event.target.value })} /></label>
                <label className={styles.control}>数据类型<Select value={selectedField.type} options={fieldTypes.map((type) => ({ label: type, value: type }))}
                  onChange={(type) => {
                    if (type === selectedField.type) return;
                    if (selectedField.defaultValue.trim() || window.confirm('仅修改本地字段类型定义，不清空或转换服务端已填数据。当前无法核验已有记录，因此拒绝执行数据迁移。是否继续修改本地定义？')) {
                      changeField(selectedTable.id, selectedField.id, { type });
                    }
                  }} /></label>
                <div className={styles.checks}>
                  <Checkbox checked={selectedField.nullable} disabled={selectedField.primaryKey || selectedField.autoIncrement}
                    onChange={(event) => changeField(selectedTable.id, selectedField.id, { nullable: event.target.checked })}>允许为空</Checkbox>
                  <Checkbox checked={selectedField.primaryKey} onChange={(event) => changeField(selectedTable.id, selectedField.id, { primaryKey: event.target.checked })}>主键</Checkbox>
                  <Checkbox checked={selectedField.unique} disabled={selectedField.autoIncrement}
                    onChange={(event) => changeField(selectedTable.id, selectedField.id, { unique: event.target.checked })}>唯一</Checkbox>
                  <Checkbox checked={Boolean(selectedField.indexed)}
                    onChange={(event) => changeField(selectedTable.id, selectedField.id, { indexed: event.target.checked })}>索引</Checkbox>
                  <Checkbox checked={selectedField.autoIncrement} disabled={!isInteger(selectedField.type)}
                    onChange={(event) => changeField(selectedTable.id, selectedField.id, { autoIncrement: event.target.checked })}>自增</Checkbox>
                </div>
                <label className={styles.control}>默认值<Input value={selectedField.defaultValue} onChange={(event) => changeField(selectedTable.id, selectedField.id, { defaultValue: event.target.value })} /></label>
                <label className={styles.control}>注释<Input.TextArea value={selectedField.comment} rows={3} onChange={(event) => changeField(selectedTable.id, selectedField.id, { comment: event.target.value })} /></label>
                <label className={styles.control}>外键关联表<Select allowClear placeholder="不关联" value={selectedField.referenceTableId}
                  options={schema.tables.filter((table) => table.id !== selectedTable.id).map((table) => ({ value: table.id, label: table.name }))}
                  onChange={(referenceTableId) => changeField(selectedTable.id, selectedField.id, { referenceTableId, referenceFieldId: undefined })} /></label>
                <label className={styles.control}>外键关联字段<Select allowClear placeholder="选择字段" disabled={!targetTable}
                  value={selectedField.referenceFieldId} options={targetTable?.fields.map((field) => ({ value: field.id, label: field.name })) ?? []}
                  onChange={(referenceFieldId) => changeField(selectedTable.id, selectedField.id, { referenceFieldId })} /></label>
              </>}
            </>}
          </aside>
          <div className={`${styles.canvas} schema-canvas-root`}>
            {expandedTable && <section className={styles.expandedTable} aria-label={`${expandedTable.name} 字段编辑表格`}>
              <div className={styles.expandedToolbar}>
                <strong>{expandedTable.name || '未命名表'}</strong>
                <span>{expandedTable.fields.length} 个字段{expandedData ? ` · ${expandedData.rows.length} 行数据` : ''}</span>
                <Segmented options={[...(expandedData ? [{ label: '数据预览', value: 'data' }] : []), { label: '字段编辑', value: 'fields' }, { label: '调整对照', value: 'comparison' }, { label: '计划说明', value: 'plan' }, { label: '进化轨迹', value: 'evolution' }]} value={expandedMode} onChange={(value) => setExpandedMode(value as 'data' | 'fields' | 'comparison' | 'plan' | 'evolution')} />
                {(!expandedData || expandedMode === 'fields') && <>
                  <Input aria-label="搜索展开表格字段" placeholder="搜索字段名或类型" prefix={<SearchOutlined />} allowClear value={expandedSearch} onChange={(event) => setExpandedSearch(event.target.value)} />
                  <Button icon={<PlusOutlined />} onClick={() => { changeTable(expandedTable.id, { fields: [...expandedTable.fields, newField()] }); setExpandedSearch(''); }}>新增字段</Button>
                </>}
                <Button icon={<CompressOutlined />} onClick={() => setExpandedTableId(null)}>缩小表格</Button>
              </div>
              <div className={styles.expandedScroll}>
                {expandedData && expandedMode === 'data' ? <table className={styles.dataGrid}>
                  <thead><tr><th scope="col">#</th>{expandedData.columns.map((column, index) => <th scope="col" key={index}>{column}</th>)}</tr></thead>
                  <tbody>{expandedData.rows.map((row, rowIndex) => <tr key={rowIndex}><th scope="row">{rowIndex + 1}</th>{expandedData.columns.map((_, columnIndex) => <td key={columnIndex}>{row[columnIndex]}</td>)}</tr>)}</tbody>
                </table> : expandedMode === 'comparison' ? <div className={styles.adjustmentView}>
                  {adjustment ? <>
                    <div className={styles.adjustmentSummary}><span>原表：{adjustment.original.rows.length} 行 · {adjustment.original.columns.length} 列</span><span>调整后：{adjustment.adjusted.rows.length} 行 · {adjustment.adjusted.columns.length} 列</span><span>v{adjustment.revision} · {adjustment.status === 'pending' ? '待确认' : adjustment.status === 'accepted' ? '已接受' : '已拒绝'}</span></div>
                    {adjustment.status === 'pending' && <p className={styles.gridEmpty}>待确认的外部调整提议；当前页面不自动修改数据。</p>}
                    {changes.length ? <table className={styles.comparisonGrid}>
                      <thead><tr><th scope="col">位置</th><th scope="col">原始内容</th><th scope="col">调整后</th></tr></thead>
                      <tbody>{changes.map((change, index) => <tr key={`${change.column}-${index}`}><th scope="row">{change.column}</th><td>{change.before || '—'}</td><td>{change.after || '—'}</td></tr>)}</tbody>
                    </table> : <p className={styles.gridEmpty}>调整前后没有内容差异。</p>}
                  </> : <p className={styles.gridEmpty} role="status">尚无针对这张表的 Agent 调整结果。</p>}
                </div> : expandedMode === 'evolution' ? <EvolutionPreview question={question} /> : expandedMode === 'plan' ? <div className={styles.adjustmentView}>
                  {adjustment ? <><h3>调整计划与原因</h3><p className={styles.planText}>{adjustment.plan}</p></> : <p className={styles.gridEmpty} role="status">尚无针对这张表的 Agent 调整计划。</p>}
                </div> : <>
                <table className={styles.fieldGrid}>
                  <thead><tr><th scope="col">顺序</th><th scope="col">字段名</th><th scope="col">类型</th><th scope="col">必填</th><th scope="col">默认值</th><th scope="col">注释</th><th scope="col">操作</th></tr></thead>
                  <tbody>{expandedTable.fields.map((field, index) => {
                    if (expandedSearch.trim() && !`${field.name} ${field.type}`.toLocaleLowerCase().includes(expandedSearch.trim().toLocaleLowerCase())) return null;
                    return <tr key={field.id}>
                      <td><div className={styles.fieldOrder}><span>{index + 1}</span>
                        <Tooltip title="上移字段"><Button size="small" aria-label={`上移字段 ${field.name}`} icon={<ArrowUpOutlined />} disabled={index === 0 || Boolean(expandedSearch.trim())} onClick={() => reorderField(expandedTable.id, field.id, expandedTable.fields[index - 1].id)} /></Tooltip>
                        <Tooltip title="下移字段"><Button size="small" aria-label={`下移字段 ${field.name}`} icon={<ArrowDownOutlined />} disabled={index === expandedTable.fields.length - 1 || Boolean(expandedSearch.trim())} onClick={() => reorderField(expandedTable.id, field.id, expandedTable.fields[index + 1].id)} /></Tooltip>
                      </div></td>
                      <td><Input aria-label={`字段名 ${index + 1}`} value={field.name} onChange={(event) => changeField(expandedTable.id, field.id, { name: event.target.value })} /></td>
                      <td><Select aria-label={`字段类型 ${field.name}`} value={field.type} options={fieldTypes.map((type) => ({ label: type, value: type }))} onChange={(type) => {
                        if (type === field.type) return;
                        if (field.defaultValue.trim() || window.confirm('仅修改本地字段类型定义，不清空或转换服务端已填数据。当前无法核验已有记录，因此拒绝执行数据迁移。是否继续修改本地定义？')) changeField(expandedTable.id, field.id, { type });
                      }} /></td>
                      <td><Checkbox aria-label={`必填 ${field.name}`} checked={!field.nullable} disabled={field.primaryKey || field.autoIncrement} onChange={(event) => changeField(expandedTable.id, field.id, { nullable: !event.target.checked })} /></td>
                      <td><Input aria-label={`默认值 ${field.name}`} value={field.defaultValue} onChange={(event) => changeField(expandedTable.id, field.id, { defaultValue: event.target.value })} /></td>
                      <td><Input aria-label={`注释 ${field.name}`} value={field.comment} onChange={(event) => changeField(expandedTable.id, field.id, { comment: event.target.value })} /></td>
                      <td><Popconfirm title={`删除字段「${field.name || '未命名字段'}」？`} description="删除本地字段定义及相关引用，不删除服务端已填数据。可撤销恢复。" okText="确认删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => removeField(expandedTable.id, field.id)}>
                        <Button danger aria-label={`删除字段 ${field.name}`} icon={<DeleteOutlined />} />
                      </Popconfirm></td>
                    </tr>;
                  })}</tbody>
                </table>
                {!expandedTable.fields.some((field) => !expandedSearch.trim() || `${field.name} ${field.type}`.toLocaleLowerCase().includes(expandedSearch.trim().toLocaleLowerCase())) && <p className={styles.gridEmpty} role="status">{expandedTable.fields.length ? '没有匹配的字段' : '暂无字段'}</p>}
                </>}
              </div>
            </section>}
            <div ref={viewportRef} className={styles.diagramViewport} onPointerDownCapture={(event) => { startMarquee(event); startPan(event); }}
              onMouseDownCapture={(event) => {
                if (movingTablesRef.current || panningRef.current || ((areaMode || event.shiftKey) && !(event.target as Element).closest('[data-table-id], [data-area-id], [data-note-id], [data-relation-id]'))) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
              onMouseMoveCapture={(event) => { if (movingTablesRef.current || panningRef.current) event.stopPropagation(); }}
              onMouseUpCapture={(event) => { if (movingTablesRef.current || panningRef.current) event.stopPropagation(); }}>
              <div ref={panLayerRef} className={`${styles.panLayer} schema-pan-layer`}>
                <VisualDiagram ref={diagramRef} canvasConfig={canvasConfig} onChange={onCanvasChange} />
              </div>
              <div className={styles.areaLayer}>
                {(schema.areas ?? []).map((area) => {
                  if (area.hidden) return null;
                  const bounds = areaBounds[area.id];
                  return bounds && <div key={area.id} data-area-id={area.id} className={styles.area} style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height, backgroundColor: `${area.color}55` }}>
                    <button type="button" className={styles.areaTitle} onPointerDown={(event) => { if (event.detail === 2) return; selectArea(area.id, false); if (!area.locked) moveTables(event, area.tableIds, area.collapsed ? area.id : undefined); }}
                      onClick={(event) => { if (event.detail !== 2) selectArea(area.id, false); }} onDoubleClick={() => selectArea(area.id)}>{area.name}</button>
                    {!area.collapsed && <div className={styles.areaActions}>
                      <Tooltip title="删除区域"><Button size="small" type="text" danger aria-label={`删除${area.name}`} icon={<DeleteOutlined />}
                        onClick={() => {
                          const next = { ...schema, areas: (schema.areas ?? []).filter((item) => item.id !== area.id) };
                          commitSchema(next);
                        }} /></Tooltip>
                    </div>}
                  </div>;
                })}
                {marquee && <div className={styles.marquee} style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
              </div>
            </div>
            <div className={styles.zoomBar}>
              <Tooltip title="添加注释"><Button aria-label="添加注释" icon={<FileTextOutlined />} onClick={addNote} /></Tooltip>
              <Button className={styles.areaModeButton} size="small" type={areaMode ? 'primary' : 'default'} aria-pressed={areaMode} onClick={() => setAreaMode((active) => !active)}>框选区域</Button>
              <Tooltip title="缩小 10%"><Button aria-label="缩小画布 10%" disabled={zoom <= 20} icon={<ZoomOutOutlined />} onClick={() => changeZoom('out')} /></Tooltip>
              <output className={styles.zoomValue} aria-label="当前缩放比例">{zoom}%</output>
              <Tooltip title="放大 10%"><Button aria-label="放大画布 10%" disabled={zoom >= 200} icon={<ZoomInOutlined />} onClick={() => changeZoom('in')} /></Tooltip>
              <span className={styles.toolbarDivider} />
              <Tooltip title="撤销"><Button aria-label="撤销" disabled={!historyState.undo} icon={<UndoOutlined />} onClick={() => restoreSchema('undo')} /></Tooltip>
              <Tooltip title="重做"><Button aria-label="重做" disabled={!historyState.redo} icon={<RedoOutlined />} onClick={() => restoreSchema('redo')} /></Tooltip>
              <Popover trigger="click" content={<div className={styles.deleteMenu}>
                <Button type={deleteMode === 'area' ? 'primary' : 'default'} onClick={() => { setDeleteMode('area'); setAreaMode(false); }}>区域删除</Button>
              </div>}><Tooltip title="删除"><Button aria-label="删除" danger type={deleteMode ? 'primary' : 'default'} icon={<DeleteOutlined />} /></Tooltip></Popover>
            </div>
          </div>
        </div>
      </section>
    </Context.Provider>
  );
}

export default function SchemaCanvas() {
  const conversationId = useSearchParams().get('id') ?? 'new';
  return <SchemaCanvasSession key={conversationId} conversationId={conversationId} />;
}
