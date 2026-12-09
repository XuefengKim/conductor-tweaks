/* Reversible UI actions only. Keep the native archive/close guards and APIs. */
let CxUndoState = { entries: [], busy: false, shown: false, message: "", error: null, revision: 0 };
let CxUndoSequence = 0;
const CxUndoListeners = new Set();
function CxUndoSet(patch) {
  CxUndoState = { ...CxUndoState, ...patch, revision: CxUndoState.revision + 1 };
  for (const listener of CxUndoListeners) listener();
}
function CxUndoSubscribe(listener) { CxUndoListeners.add(listener); return () => CxUndoListeners.delete(listener); }
function CxUndoSnapshot() { return CxUndoState; }
function CxUndoGroups(node) {
  if (!node) return [];
  return node.type === "group" ? [node] : [...CxUndoGroups(node.first), ...CxUndoGroups(node.second)];
}
function CxUndoCaptureChats(input) {
  try {
    const sessions = ns.store.getState().sessionsById;
    const chats = (input.sessionIds ?? [input.sessionId]).flatMap(id => {
      const session = sessions[id]?.data;
      if (!session || session.isHidden) return [];
      const layout = Zc.getCenterPanelLayout(session.workspaceId);
      const group = CxUndoGroups(layout?.root).find(g => g.tabs.some(t => t.type === "session" && t.sessionId === id));
      return [{ sessionId: id, workspaceId: session.workspaceId, title: session.title || "Untitled",
        groupId: group?.id, tabIndex: group?.tabs.findIndex(t => t.type === "session" && t.sessionId === id) }];
    });
    return chats.length ? { kind: "chats", chats, title: chats.length === 1 ? chats[0].title : `${chats.length} chats` } : null;
  } catch { return null; }
}
function CxUndoPush(entry) {
  if (!entry) return;
  try {
    const item = { ...entry, id: ++CxUndoSequence };
    CxUndoSet({ entries: [item, ...CxUndoState.entries].slice(0, 20), shown: true, message: "", error: null });
    return item;
  } catch { /* A cosmetic notification must never break the completed native action. */ }
}
const CxUndoArchiveMutations = new WeakMap();
function CxUndoArchiveTitle(workspaces) {
  return workspaces.length === 1 ? workspaces[0].title : `${workspaces.length} workspaces`;
}
function CxUndoObserveArchive(event) {
  try {
    const mutation = event.mutation;
    if (event.type !== "updated" || mutation?.options?.mutationKey?.[0] !== "archiveWorkspace") return;
    const action = event.action?.type;
    if (action === "pending" && !CxUndoArchiveMutations.has(mutation)) {
      const input = mutation.state.variables;
      const workspaces = (input.workspaceIds ?? [input.workspaceId]).flatMap(workspaceId => {
        const workspace = nn.store.getState().workspacesById.get(workspaceId)?.data;
        if (!workspace || workspace.state === "archived" || workspace.state === "deleted") return [];
        return [{ workspaceId, title: workspace.name ?? workspace.displayName ?? workspace.directoryName ?? "Workspace" }];
      });
      if (!workspaces.length) return;
      let finish;
      const completion = new Promise(resolve => { finish = resolve; });
      const entry = CxUndoPush({ kind: "workspace", workspaceId: workspaces[0].workspaceId,
        workspaces, title: CxUndoArchiveTitle(workspaces), pending: true, completion });
      if (entry) CxUndoArchiveMutations.set(mutation, { entry, finish });
      return;
    }
    const tracking = CxUndoArchiveMutations.get(mutation);
    if (!tracking || (action !== "success" && action !== "error")) return;
    CxUndoArchiveMutations.delete(mutation);
    const { entry, finish } = tracking;
    const outcomes = mutation.state.data?.outcomes;
    const restoredIds = action === "success" ? (Array.isArray(outcomes)
      ? new Set(outcomes.filter(item => item.ok).map(item => item.workspaceId)) : null) : new Set();
    const completed = restoredIds === null ? entry.workspaces : entry.workspaces.filter(item => restoredIds.has(item.workspaceId));
    finish(completed);
    const entries = CxUndoState.entries.flatMap(item => item.id !== entry.id ? [item] : completed.length
      ? [{ ...item, pending: false, workspaces: completed, title: CxUndoArchiveTitle(completed) }] : []);
    // Native guards retain their own confirmation/error dialogs. No undo for a failed archive.
    CxUndoSet({ entries, shown: entries.length > 0 || CxUndoState.busy, error: null });
  } catch { /* Observing a mutation must never change its native outcome. */ }
}
function CxUndoItemLabel(entry) {
  const count = entry.kind === "workspace" ? entry.workspaces?.length ?? 1 : entry.chats?.length ?? 1;
  return count > 1 ? entry.title : `“${entry.title}”`;
}
function CxUndoEditable(target) {
  return !!target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],.xterm,.monaco-editor,.cm-editor');
}
function CxUndoShouldHandle(event, activeElement) {
  if (event.defaultPrevented || event.repeat || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return false;
  return !CxUndoEditable(event.target) && !CxUndoEditable(activeElement) && !(event.composedPath?.() ?? []).some(CxUndoEditable);
}
async function CxUndoRestore(entry, navigate) {
  if (entry.kind === "workspace") {
    const completed = entry.completion ? await entry.completion : entry.workspaces ?? [{ workspaceId: entry.workspaceId }];
    if (CxUndoState.waitingForArchive) CxUndoSet({ waitingForArchive: false });
    if (!completed.length) {
      const error = new Error("Archiving did not complete. Nothing to undo."); error.cxUndoNoAction = true; throw error;
    }
    let workspace;
    for (const item of completed) {
      workspace = await nn.getWorkspace(item.workspaceId);
      if (workspace.state === "deleted") throw new Error("This workspace was deleted and cannot be restored.");
      if (workspace.state === "archived") {
        const result = await nn.unarchiveWorkspace({ workspaceId: item.workspaceId });
        if (result?.completed === false) throw new Error("A branch or folder conflict prevented restoration. Resolve it from the archived workspace list, then try again.");
        workspace = await nn.getWorkspace(item.workspaceId);
        if (workspace.state === "archived") throw new Error("The workspace has not been restored yet. Try again.");
      }
    }
    await navigate({ to: "/project/$projectId/workspace/$localWorkspaceId",
      params: { projectId: workspace.projectId, localWorkspaceId: workspace.id.localId } });
    return;
  }
  let last;
  for (const chat of entry.chats) {
    const workspace = await nn.getWorkspace(chat.workspaceId);
    if (workspace.state === "archived" || workspace.state === "deleted") throw new Error("Restore this chat's workspace first.");
    const session = await ns.getSession(chat.sessionId);
    if (session.isHidden) await RBt({ sessionId: chat.sessionId, workspaceId: chat.workspaceId });
    const layout = Zc.getCenterPanelLayout(chat.workspaceId);
    const groups = CxUndoGroups(layout?.root);
    const group = groups.find(g => g.id === chat.groupId) ?? groups.find(g => g.id === layout?.activeGroupId) ?? groups[0];
    Zc.placeCenterPanelTab({ workspaceId: chat.workspaceId, targetGroupId: group?.id ?? _B,
      targetIndex: chat.tabIndex, tab: { type: "session", sessionId: chat.sessionId } });
    last = { chat, workspace };
  }
  if (last) {
    const { chat, workspace } = last;
    await nn.setActiveSessionId({ workspaceId: chat.workspaceId, activeSessionId: chat.sessionId });
    await navigate({ to: "/project/$projectId/workspace/$localWorkspaceId",
      params: { projectId: workspace.projectId, localWorkspaceId: workspace.id.localId },
      search: { activeTabType: "session", sessionId: chat.sessionId } });
  }
}
async function CxUndoPerform(navigate) {
  const entry = CxUndoState.entries[0];
  if (!entry || CxUndoState.busy) return;
  CxUndoSet({ busy: true, shown: true, error: null, waitingForArchive: !!entry.pending });
  try {
    await CxUndoRestore(entry, navigate);
    CxUndoSet({ entries: CxUndoState.entries.filter(item => item.id !== entry.id), busy: false, waitingForArchive: false,
      shown: true, message: `Restored ${CxUndoItemLabel(entry)}`, error: null });
  } catch (error) {
    CxUndoSet({ busy: false, waitingForArchive: false, shown: true,
      ...(error?.cxUndoNoAction ? { message: error.message, error: null } : { error: error instanceof Error ? error.message : "Couldn't restore this item. Try again." }) });
  }
}
const CxUndoStyles = `
.cx-undo-toast{position:fixed;z-index:1000;bottom:max(64px,calc(env(safe-area-inset-bottom,0px) + 32px));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;min-height:44px;max-width:min(520px,calc(100vw - 40px));padding:8px 9px 8px 13px;border:1px solid color-mix(in srgb,var(--foreground,#292929) 10%,transparent);border-radius:12px;background:var(--background,#fff);color:var(--foreground,#292929);box-shadow:0 8px 28px #00000014,0 2px 6px #00000008;font-size:12px;line-height:20px;animation:cx-undo-appear .16s ease-out}
.cx-undo-status{display:flex;align-items:center;justify-content:center;flex:0 0 22px;width:22px;height:22px;border-radius:50%;background:color-mix(in srgb,var(--foreground,#292929) 5%,transparent);color:var(--muted-foreground,#777)}
.cx-undo-status svg{width:14px;height:14px}
.cx-undo-status[data-pending="true"] svg{animation:cx-undo-spin .8s linear infinite}
.cx-undo-message{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cx-undo-action,.cx-undo-dismiss{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font:inherit}
.cx-undo-action{gap:4px;padding:4px 9px;margin-left:3px;background:color-mix(in srgb,var(--sidebar-blue,#2463eb) 8%,transparent);color:var(--sidebar-blue,#2463eb);font-weight:500;white-space:nowrap}
.cx-undo-action:hover{background:color-mix(in srgb,var(--sidebar-blue,#2463eb) 14%,transparent)}
.cx-undo-action svg{width:13px;height:13px}
.cx-undo-action:disabled{opacity:.55;cursor:progress}
.cx-undo-dismiss{width:26px;height:26px;margin-left:1px;opacity:.45}
.cx-undo-dismiss:hover{opacity:.8;background:var(--sidebar-accent,#0001)}
.cx-undo-dismiss svg{width:13px;height:13px}
.cx-undo-action:focus-visible,.cx-undo-dismiss:focus-visible{outline:2px solid var(--sidebar-blue,#2463eb);outline-offset:1px}
@keyframes cx-undo-appear{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}
@keyframes cx-undo-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.cx-undo-toast,.cx-undo-status[data-pending="true"] svg{animation:none}}
`;
function CxUndoIcon({kind}) {
 const path=kind==="pending"?"M12 3a9 9 0 1 1-9 9":kind==="undo"?"M9 6 4 11l5 5M4 11h9a6 6 0 0 1 6 6":kind==="close"?"m6 6 12 12M18 6 6 18":kind==="archive"?"M4 8h16v12H4zM3 4h18v4H3zM9 12h6":kind==="chat"?"M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 3V6a2 2 0 0 1 2-2Z":"m5 12 4 4L19 6";
 return u.jsx("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,children:u.jsx("path",{d:path})});
}
function CxUndoHost() {
  const navigate = es();
  const queryClient = ki();
  const [paused, setPaused] = I.useState(false);
  I.useEffect(() => {
    const cache = queryClient.getMutationCache();
    const unsubscribe = cache.subscribe(CxUndoObserveArchive);
    // Route changes during archive can remount the sidebar. Reconcile any in-flight record.
    for (const mutation of cache.getAll()) {
      const status = mutation.state.status;
      if (status === "pending" || CxUndoArchiveMutations.has(mutation))
        CxUndoObserveArchive({ type: "updated", mutation, action: { type: status } });
    }
    return unsubscribe;
  }, [queryClient]);
  const state = I.useSyncExternalStore(CxUndoSubscribe, CxUndoSnapshot, CxUndoSnapshot);
  I.useEffect(() => {
    const handler = event => {
      if (!CxUndoState.entries.length || CxUndoState.busy || !CxUndoShouldHandle(event, document.activeElement)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      void CxUndoPerform(navigate);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [navigate]);
  I.useEffect(() => {
    if (!state.shown || state.busy || state.error || state.entries[0]?.pending || paused) return;
    const timer = window.setTimeout(() => CxUndoSet({ shown: false }), state.entries.length ? 12000 : 3000);
    return () => window.clearTimeout(timer);
  }, [state.revision, paused]);
  const entry = state.entries[0];
  if (!state.shown) return null;
  const pending = state.busy || !!entry?.pending;
  const message = state.busy ? (state.waitingForArchive ? "Waiting to restore after archiving…" : "Restoring…") : state.error ?? (entry
    ? `${entry.pending ? "Archiving" : entry.kind === "workspace" ? "Archived" : "Closed"} ${CxUndoItemLabel(entry)}${entry.pending ? "…" : ""}`
    : state.message);
  return u.jsxs(u.Fragment, { children: [u.jsx("style", { children: CxUndoStyles }),
    u.jsxs("div", { className: "cx-undo-toast", onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false),
      onFocusCapture: () => setPaused(true), onBlurCapture: event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }, children: [
      u.jsx("span", { className:"cx-undo-status", "data-pending":pending, children:u.jsx(CxUndoIcon,{kind:pending?"pending":entry?(entry.kind==="workspace"?"archive":"chat"):"success"}) }),
      u.jsx("span", { className: "cx-undo-message", role: "status", "aria-live": "polite", "aria-atomic": true, title: message, children: message }),
      entry && u.jsx("button", { type: "button", className: "cx-undo-action", disabled: state.busy,
        title: "Undo the last action (Ctrl+Z / ⌘Z). Text fields keep their normal Undo behavior.", onClick: () => CxUndoPerform(navigate), children: u.jsxs(u.Fragment,{children:[u.jsx(CxUndoIcon,{kind:"undo"}),u.jsx("span",{children:state.error?"Retry":"Undo"})]}) }),
      u.jsx("button", { type: "button", className: "cx-undo-dismiss", "aria-label": "Dismiss undo notification", disabled: state.busy,
        onClick: () => CxUndoSet({ shown: false }), children: u.jsx(CxUndoIcon,{kind:"close"}) }),
    ] }),
  ] });
}
