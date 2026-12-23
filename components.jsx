/* @jsxRuntime classic */
/* global React */
function SmallButton({
  children,
  onClick,
  active,
  title,
  className = '',
  disabled = false,
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`transition duration-150 rounded-lg px-3 py-2 text-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${active ? 'bg-[var(--brand)] text-[var(--bg)]' : 'text-[var(--muted)] hover:bg-white/5 hover:text-[var(--ink)]'} ${className}`}
    >
      {children}
    </button>
  );
}
function ExecutionFields({ record, label, onChange }) {
  return (
    <div className="space-y-2 mt-2">
      <select
        aria-label={`执行状态 ${label}`}
        value={record.status || '待开始'}
        onChange={(e) => onChange({ status: e.target.value })}
        className="bg-white/5 text-[var(--muted)] rounded px-2 py-1 text-[10px] outline-none"
      >
        {['待开始', '进行中', '已完成'].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <textarea
        aria-label={`解决方案 ${label}`}
        value={record.solution || ''}
        placeholder="解决方案"
        rows="2"
        onChange={(e) => onChange({ solution: e.target.value })}
        className="w-full bg-transparent border border-white/10 focus:border-[var(--brand)] rounded p-2 text-[11px] leading-6 outline-none resize-y"
      />
      {(record.tasks || []).map((t, i) => (
        <label
          key={t.id || `${label}-${i}`}
          className="flex gap-2 items-start text-[11px] leading-5"
        >
          <input
            type="checkbox"
            checked={Boolean(t.done)}
            aria-label={`步骤 ${label} ${i}`}
            className="mt-1 accent-[var(--brand)]"
            onChange={() =>
              onChange({
                tasks: record.tasks.map((task, j) =>
                  j === i ? { ...task, done: !task.done } : task,
                ),
              })
            }
          />
          <span className={t.done ? 'line-through opacity-50' : ''}>
            {t.text}
          </span>
        </label>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = e.target.elements.task.value.trim();
          if (text) {
            onChange({
              tasks: [
                ...(record.tasks || []),
                { id: Math.random().toString(36).slice(2), text, done: false },
              ],
            });
          }
          e.target.reset();
        }}
      >
        <input
          name="task"
          aria-label={`新增步骤 ${label}`}
          placeholder="＋ 加一个小步骤"
          className="min-w-0 w-full bg-transparent border-b border-white/10 outline-none py-1 text-[11px]"
        />
        <button
          aria-label={`添加步骤 ${label}`}
          className="text-[var(--brand)]"
        >
          ↵
        </button>
      </form>
    </div>
  );
}
function MaterialCard({
  node,
  selected,
  chosen,
  onClick,
  onDrag,
  onUpdate,
  onUpload,
  onAddPorts,
  onPortDrag,
  snapSide,
  compact = false,
}) {
  const imageCard = ['图片', '图片组'].includes(node.type);
  const grouped = node.type === '图片组';
  const [imageIndex, setImageIndex] = React.useState(0);
  const [dropActive, setDropActive] = React.useState(false);
  const images = node.images || [];
  const currentIndex = Math.min(imageIndex, Math.max(0, images.length - 1));
  const stop = (e) => e.stopPropagation();
  const update = (patch) => onUpdate?.(node.id, patch);
  const portClasses = {
    left: '-left-2 top-1/2 -translate-y-1/2',
    right: '-right-2 top-1/2 -translate-y-1/2',
    top: '-top-2 left-1/2 -translate-x-1/2',
    bottom: '-bottom-2 left-1/2 -translate-x-1/2',
  };
  const updateRecord = (key, i, patch) =>
    update({
      [key]: node[key].map((r, j) => (i === j ? { ...r, ...patch } : r)),
    });
  return (
    <article
      data-node={node.id}
      onClick={onClick}
      className={`relative rounded-xl border transition-shadow bg-[var(--surface)] border-white/10 text-[var(--ink)] ${selected || chosen || snapSide ? 'ring-2 ring-[var(--brand)] ring-offset-4 ring-offset-[var(--bg)]' : 'hover:border-[var(--brand)]'} ${compact ? 'w-full' : 'w-[258px]'}`}
    >
      <div
        data-drag-handle={node.id}
        onPointerDown={onDrag}
        className="flex justify-between items-center px-4 py-3 text-[11px] select-none cursor-grab active:cursor-grabbing text-[var(--muted)]"
      >
        <span>
          ▧{' '}
          <span className="ml-1.5">
            {node.legacyContainer ? '历史记录 · 已归入素材' : node.type}
          </span>
        </span>
        <span className="flex items-center gap-2">
          {chosen ? '已选 ✓' : ''}
          {selected && !compact && (
            <button
              type="button"
              aria-label={`添加关联点 ${node.id}`}
              onPointerDown={stop}
              onClick={(e) => {
                stop(e);
                onAddPorts?.(node.id);
              }}
              className="text-[10px] px-1.5 py-0.5 rounded hover:bg-white/10 text-[var(--brand)]"
            >
              ＋关联点
            </button>
          )}
          <span>⠿</span>
        </span>
      </div>
      {imageCard && (
        <section
          data-image-gallery={node.id}
          onPointerDown={stop}
          onClick={stop}
          onDragOver={(e) => {
            e.preventDefault();
            stop(e);
            e.dataTransfer.dropEffect = 'copy';
            setDropActive(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setDropActive(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            stop(e);
            setDropActive(false);
            onUpload?.(node.id, e.dataTransfer.files);
          }}
          className={`mx-3 rounded-lg border transition ${dropActive ? 'border-[var(--brand)] bg-[var(--brand)]/10 ring-2 ring-[var(--brand)]' : 'border-white/10'}`}
        >
          {grouped && images.length > 0 ? (
            <>
              <div className="relative h-[180px] rounded-t-lg overflow-hidden bg-black/20">
                <img
                  data-group-preview={node.id}
                  draggable="false"
                  className="w-full h-full object-contain"
                  src={images[currentIndex]}
                  alt={`${node.title || '图片组'} ${currentIndex + 1}`}
                />
              </div>
              <div className="flex items-center justify-between px-2 py-1 text-[10px] text-[var(--muted)]">
                <button
                  type="button"
                  aria-label={`上一张 ${node.id}`}
                  disabled={currentIndex === 0}
                  onClick={() => setImageIndex(currentIndex - 1)}
                  className="px-2 py-1 hover:text-[var(--brand)] disabled:opacity-25"
                >
                  ‹
                </button>
                <span>
                  {currentIndex + 1} / {images.length} 张
                </span>
                <button
                  type="button"
                  aria-label={`下一张 ${node.id}`}
                  disabled={currentIndex === images.length - 1}
                  onClick={() => setImageIndex(currentIndex + 1)}
                  className="px-2 py-1 hover:text-[var(--brand)] disabled:opacity-25"
                >
                  ›
                </button>
              </div>
              <div
                data-gallery-scroll="true"
                className="grid grid-cols-4 gap-1 px-2 pb-2 max-h-[122px] overflow-y-auto overscroll-contain"
              >
                {images.map((url, i) => (
                  <button
                    key={`${node.id}-image-${i}`}
                    type="button"
                    aria-label={`查看图片 ${node.id} ${i + 1}`}
                    aria-pressed={currentIndex === i}
                    onClick={() => setImageIndex(i)}
                    className={`relative h-[49px] rounded overflow-hidden border-2 transition active:scale-95 ${currentIndex === i ? 'border-[var(--brand)]' : 'border-transparent hover:border-white/40'}`}
                  >
                    <img
                      draggable="false"
                      className="w-full h-full object-cover"
                      src={url}
                      alt={`缩略图 ${i + 1}`}
                    />
                    <span className="absolute bottom-0 right-0 bg-black/60 px-1 text-[8px]">
                      {i + 1}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button
              type="button"
              aria-label={`上传图片到 ${node.id}`}
              onClick={() => onUpload?.(node.id)}
              className="w-full h-[157px] rounded-t-lg overflow-hidden hover:bg-white/5 transition"
            >
              {images.length > 0 ? (
                <img
                  draggable="false"
                  className="w-full h-full object-contain bg-black/20"
                  src={images[0]}
                  alt={node.title || '图片素材'}
                />
              ) : (
                <span className="flex h-full flex-col items-center justify-center gap-2 text-[var(--muted)]">
                  <span className="text-3xl font-light text-[var(--brand)]">
                    ＋
                  </span>
                  <span className="text-xs">
                    {grouped ? '多选图片加入此组' : '上传单张图片'}
                  </span>
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            aria-label={`${grouped ? '追加图片到' : '替换图片到'} ${node.id}`}
            onClick={() => onUpload?.(node.id)}
            className="w-full py-2 text-[10px] text-[var(--brand)] border-t border-white/10 rounded-b-lg hover:bg-[var(--brand)]/10 active:opacity-60 transition"
          >
            {dropActive
              ? grouped
                ? '松开追加到此组'
                : '松开替换单张图片'
              : grouped
                ? `＋ 追加图片 · ${images.length} 张`
                : images.length
                  ? '替换单张图片'
                  : '选择单张图片'}
          </button>
        </section>
      )}
      {node.type === '视频' && (
        <a
          href={/^https?:\/\//.test(node.url || '') ? node.url : undefined}
          target="_blank"
          rel="noreferrer"
          onPointerDown={stop}
          onClick={(e) => {
            stop(e);
            if (!/^https?:\/\//.test(node.url || '')) {
              e.preventDefault();
            }
          }}
          className="mx-3 h-[76px] rounded-lg bg-[var(--video)] flex items-center justify-center gap-3 hover:bg-white/10"
        >
          <span className="h-9 w-9 rounded-full border border-white/25 flex items-center justify-center">
            ▷
          </span>
          <span className="text-[10px] text-[var(--muted)]">
            {node.url ? '打开视频参考 ↗' : '在下方粘贴视频链接'}
          </span>
        </a>
      )}
      <div className="px-4 pt-3 pb-4" onPointerDown={stop} onClick={stop}>
        <input
          aria-label={`卡片名称 ${node.id}`}
          value={node.title || ''}
          placeholder="名称"
          onChange={(e) => update({ title: e.target.value })}
          className="block w-full bg-transparent outline-none rounded px-1 -ml-1 font-medium text-[14px] leading-6 focus:bg-white/5 placeholder:text-white/30"
        />
        <textarea
          aria-label={`卡片备注 ${node.id}`}
          value={node.note || ''}
          rows="2"
          placeholder="备注"
          onChange={(e) => update({ note: e.target.value })}
          className="block w-full mt-2 px-1 -ml-1 bg-transparent outline-none rounded resize-y text-[12px] leading-[1.8] text-[var(--muted)] focus:text-[var(--ink)] placeholder:text-white/25"
        />
        {['视频', '交互'].includes(node.type) && (
          <div className="flex gap-1 items-center mt-2">
            <input
              type="url"
              aria-label={`素材链接 ${node.id}`}
              value={node.url || ''}
              placeholder="粘贴 https:// 链接…"
              onChange={(e) => update({ url: e.target.value })}
              className="w-full min-w-0 bg-transparent border-b border-white/10 focus:border-[var(--brand)] text-[10px] outline-none py-1.5 text-[var(--muted)]"
            />
            {/^https?:\/\//.test(node.url || '') && (
              <a
                href={node.url}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--brand)] text-xs"
              >
                ↗
              </a>
            )}
          </div>
        )}
        <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
          <div className="flex justify-between text-[9px] text-[var(--muted)]">
            <span className="text-[var(--brand)]">
              想法 · {(node.ideas || []).length}
            </span>
          </div>
          {(node.ideas || []).map((r, i) => (
            <div
              data-idea-row={r.id}
              key={r.id || i}
              className="pl-2 border-l border-[var(--brand)]/40"
            >
              <div className="flex gap-2">
                <span className="text-[10px] text-[var(--brand)] pt-1">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  {r.title && (
                    <input
                      aria-label={`想法标题 ${node.id} ${i}`}
                      value={r.title}
                      onChange={(e) =>
                        updateRecord('ideas', i, { title: e.target.value })
                      }
                      className="bg-transparent w-full text-[11px] text-[var(--brand)] outline-none"
                    />
                  )}
                  <textarea
                    aria-label={`想法内容 ${node.id} ${i}`}
                    value={r.text || ''}
                    rows="2"
                    placeholder="记下这个想法…"
                    onChange={(e) =>
                      updateRecord('ideas', i, { text: e.target.value })
                    }
                    className="bg-transparent w-full text-[12px] leading-6 outline-none resize-y"
                  />
                  <details className="text-[10px] text-[var(--muted)]">
                    <summary className="cursor-pointer hover:text-[var(--brand)]">
                      方案与执行步骤
                    </summary>
                    <ExecutionFields
                      record={r}
                      label={`${node.id} 想法 ${i}`}
                      onChange={(patch) => updateRecord('ideas', i, patch)}
                    />
                  </details>
                </div>
              </div>
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const text = e.target.elements.idea.value.trim();
              if (text) {
                update({
                  ideas: [
                    ...(node.ideas || []),
                    {
                      id: Math.random().toString(36).slice(2),
                      text,
                      status: '待开始',
                      tasks: [],
                    },
                  ],
                });
              }
              e.target.reset();
            }}
            className="flex gap-2 items-center"
          >
            <input
              name="idea"
              aria-label={`新增想法 ${node.id}`}
              placeholder="＋ 添加想法"
              className="min-w-0 w-full bg-transparent text-[11px] outline-none py-2 placeholder:text-[var(--muted)] focus:placeholder:text-white/20"
            />
            <button
              aria-label={`添加想法 ${node.id}`}
              className="text-[var(--brand)]"
            >
              ↵
            </button>
          </form>
        </div>
        <details className="mt-2 text-[10px] text-[var(--muted)]">
          <summary className="cursor-pointer py-1 hover:text-[var(--brand)]">
            素材的方案与执行
            {node.tasks?.length
              ? ` · ${node.tasks.filter((t) => t.done).length}/${node.tasks.length}`
              : ''}
          </summary>
          <ExecutionFields record={node} label={node.id} onChange={update} />
          {(node.executions || []).map((r, i) => (
            <div
              key={r.id || i}
              data-execution-row={r.id}
              className="border-t border-white/10 pt-3 mt-3"
            >
              <input
                aria-label={`执行标题 ${node.id} ${i}`}
                value={r.title || ''}
                onChange={(e) =>
                  updateRecord('executions', i, { title: e.target.value })
                }
                className="w-full bg-transparent text-[var(--brand)] outline-none"
              />
              <textarea
                aria-label={`执行记录 ${node.id} ${i}`}
                value={r.text || ''}
                rows="2"
                onChange={(e) =>
                  updateRecord('executions', i, { text: e.target.value })
                }
                className="w-full bg-transparent leading-6 outline-none resize-y mt-2"
              />
              <ExecutionFields
                record={r}
                label={`${node.id} 执行 ${i}`}
                onChange={(patch) => updateRecord('executions', i, patch)}
              />
            </div>
          ))}
        </details>
        {node.embeddedRelations?.length > 0 && (
          <details className="mt-2 text-[9px] text-[var(--muted)]">
            <summary className="cursor-pointer">
              已归入此素材的历史关联 · {node.embeddedRelations.length}
            </summary>
            {node.embeddedRelations.map((e) => (
              <p key={e.id} className="mt-2 leading-5">
                {e.type} · {e.note || '无备注'}
              </p>
            ))}
          </details>
        )}
      </div>
      {!compact &&
        (node.ports || []).map((side) => (
          <button
            type="button"
            data-port={`${node.id}-${side}`}
            aria-label={`关联点 ${node.id} ${side}`}
            title="拖到另一张卡片附近吸附"
            key={side}
            onPointerDown={(e) => {
              stop(e);
              onPortDrag?.(e, node.id, side);
            }}
            onClick={stop}
            className={`absolute z-20 w-4 h-4 rounded-full border-2 border-[var(--brand)] bg-[var(--bg)] hover:bg-[var(--brand)] hover:scale-125 transition cursor-crosshair ${portClasses[side]}`}
          />
        ))}
      {!compact && snapSide && (
        <span
          data-snap={node.id}
          className={`absolute z-30 w-5 h-5 rounded-full border-2 border-[var(--brand)] bg-[var(--brand)] shadow-[0_0_20px_var(--brand)] pointer-events-none ${portClasses[snapSide]}`}
        />
      )}
    </article>
  );
}
Object.assign(window, { SmallButton, MaterialCard });
