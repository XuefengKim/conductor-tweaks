/* Independent, cosmetic sidebar extension for Conductor 0.104.3.
 * Native bindings: React I, JSX u, sessions t0/ns, scoped workspaces no,
 * projects zpe, router es/xd, and the existing reopen/tab APIs RBt/nn/Zc.
 */
function CxRecentTime(session) {
  const value = session.lastUserMessageAt ?? session.createdAt;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function CxRecentRows(sessions, workspaces, projects) {
  const workspaceMap = new Map(workspaces.map(w => [w.id, w]));
  const projectMap = new Map(projects.map(p => [p.id, p.displayName]));
  return sessions.flatMap(session => {
    const workspace = workspaceMap.get(session.workspaceId);
    // Use no()'s account-scoped workspaces; do not expose other organizations.
    if (!workspace || workspace.state === "archived" || workspace.state === "deleted") return [];
    // Empty tabs are not useful history. Closing a chat deliberately does NOT exclude it.
    if (session.lastUserMessageAt == null && session.lastMessageAt == null) return [];
    return [{ session, workspace, projectName: projectMap.get(workspace.projectId) ?? "", time: CxRecentTime(session) }];
  }).sort((a, b) => b.time - a.time || a.session.id.localeCompare(b.session.id));
}

function CxRecentBucket(timestamp, now) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (timestamp >= today.getTime()) return "Today";
  if (timestamp >= yesterday.getTime()) return "Yesterday";
  return "Earlier";
}

function CxRecentAge(timestamp, now) {
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d`;
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function CxRecentStatus(session) {
  const status = session.status;
  if (["needs_user_input", "needs_plan_response", "needs_user_permission"].includes(status))
    return { text: "Needs attention", kind: "attention" };
  if (["working", "cancelling", "waiting"].includes(status))
    return { text: status === "waiting" ? "Waiting for background tasks" : "In progress", kind: "working" };
  if (status === "error") return { text: "Error", kind: "error" };
  if (session.unread) return { text: "Unread", kind: "unread" };
  return { text: "", kind: "idle" };
}

async function CxRecentOpen(row, navigate) {
  const { session, workspace } = row;
  // Reuse Conductor's own reopen operation, including its cloud synchronization.
  if (session.isHidden) await RBt({ sessionId: session.id, workspaceId: workspace.id });
  await nn.setActiveSessionId({ workspaceId: workspace.id, activeSessionId: session.id });
  const layout = Zc.getCenterPanelLayout(workspace.id);
  Zc.placeCenterPanelTab({
    workspaceId: workspace.id,
    targetGroupId: layout?.activeGroupId ?? _B,
    tab: { type: "session", sessionId: session.id },
  });
  await navigate({
    to: "/project/$projectId/workspace/$localWorkspaceId",
    params: { projectId: workspace.projectId, localWorkspaceId: workspace.id.localId },
    search: { activeTabType: "session", sessionId: session.id },
  });
}

const CxRecentStyles = `
.cx-recent-root{display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden}
.cx-recent-switch{display:flex;gap:3px;flex-shrink:0;padding:3px;margin:10px 12px 8px;border-radius:7px;background:color-mix(in srgb,currentColor 4%,transparent)}
.cx-recent-switch button{display:flex;align-items:center;justify-content:center;gap:6px;flex:1;min-width:0;height:29px;padding:0 8px;border:0;border-radius:5px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer;opacity:.62}
.cx-recent-switch button[aria-pressed="true"]{background:color-mix(in srgb,var(--background,white) 90%,transparent);box-shadow:0 1px 3px #0000000c;opacity:1}
.cx-recent-switch button:focus-visible,.cx-recent-row:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.cx-recent-body{display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden}
.cx-recent-list{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;padding:0 6px 12px}
.cx-recent-heading{padding:7px 11px 5px;font-size:11px;opacity:.55;font-weight:500}
.cx-recent-row{display:block;width:100%;text-align:left;border:0;border-radius:6px;color:inherit;background:transparent;padding:8px 9px;margin:1px 0;font:inherit;cursor:pointer}
.cx-recent-row:hover{background:color-mix(in srgb,currentColor 5%,transparent)}
.cx-recent-row[aria-current="page"]{background:color-mix(in srgb,currentColor 9%,transparent)}
.cx-recent-row:disabled{cursor:progress;opacity:.6}
.cx-recent-main{display:flex;align-items:center;gap:7px;min-width:0}
.cx-recent-dot{width:5px;height:5px;flex-shrink:0;border-radius:50%;background:currentColor;opacity:.2}
.cx-recent-dot[data-kind="unread"]{opacity:.8}
.cx-recent-dot[data-kind="working"]{background:#6d845d;opacity:1;box-shadow:0 0 0 2px #6d845d20}
.cx-recent-dot[data-kind="attention"]{background:#b98a38;opacity:1}
.cx-recent-dot[data-kind="error"]{background:#b96c5e;opacity:1}
.cx-recent-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:19px}
.cx-recent-row[data-unread="true"] .cx-recent-title{font-weight:600}
.cx-recent-age{flex-shrink:0;font-size:10px;opacity:.46;font-variant-numeric:tabular-nums}
.cx-recent-meta{display:flex;gap:5px;min-width:0;margin:2px 0 0 12px;font-size:10px;line-height:15px;opacity:.5}
.cx-recent-location{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cx-recent-state{flex-shrink:0;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cx-recent-note{padding:8px 16px;font-size:10px;opacity:.46;line-height:1.5;flex-shrink:0}
.cx-recent-empty{padding:24px 16px;text-align:center;font-size:12px;opacity:.6;line-height:1.7}
`;

function CxRecentActivity() {
  const sessionResult = t0();
  const workspaceResult = no();
  const { projects } = zpe();
  const navigate = es();
  const search = xd({ strict: false });
  const [now, setNow] = I.useState(Date.now);
  const [opening, setOpening] = I.useState(null);
  const [openError, setOpenError] = I.useState("");
  const inFlight = I.useRef(false);
  I.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const rows = CxRecentRows(sessionResult.data ?? [], workspaceResult.data ?? [], projects ?? []);
  const pending = sessionResult.data === undefined || workspaceResult.data === undefined;
  const failed = sessionResult.error || workspaceResult.error;
  const open = async row => {
    if (inFlight.current) return;
    inFlight.current = true;
    setOpening(row.session.id);
    setOpenError("");
    try { await CxRecentOpen(row, navigate); }
    catch (error) {
      setOpenError("Couldn't open this chat. Try again.");
      console.error("[recent-sidebar] Failed to reopen chat", error);
    } finally {
      inFlight.current = false;
      setOpening(null);
    }
  };
  let previousBucket = null;
  const items = [];
  for (const row of rows) {
    const bucket = CxRecentBucket(row.time, now);
    if (bucket !== previousBucket) {
      previousBucket = bucket;
      items.push(u.jsx("div", { className: "cx-recent-heading", children: bucket }, `group-${bucket}`));
    }
    const { session, workspace, projectName, time } = row;
    const status = CxRecentStatus(session);
    const workspaceName = workspace.name ?? workspace.workspaceName ?? workspace.directoryName ?? "Workspace";
    const location = [projectName, workspaceName].filter(Boolean).join(" / ");
    const title = session.title?.trim() || "Untitled chat";
    items.push(u.jsxs("button", {
      type: "button", className: "cx-recent-row",
      "data-session-id": session.id, "data-unread": String(!!session.unread),
      "aria-current": search.sessionId === session.id && search.activeTabType === "session" ? "page" : undefined,
      "aria-label": `${title}, ${location}${status.text ? `, ${status.text}` : ""}`,
      title: `${title}\n${location}\nLast turn started: ${new Date(time).toLocaleString("en-US")}${session.isHidden ? "\nClosed tab. Click to reopen." : ""}`,
      disabled: opening === session.id,
      onClick: () => open(row),
      children: [
        u.jsxs("span", { className: "cx-recent-main", children: [
          u.jsx("span", { className: "cx-recent-dot", "data-kind": status.kind, "aria-hidden": true }),
          u.jsx("span", { className: "cx-recent-title", children: title }),
          u.jsx("span", { className: "cx-recent-age", "aria-hidden": true, children: CxRecentAge(time, now) }),
        ] }),
        u.jsxs("span", { className: "cx-recent-meta", children: [
          u.jsx("span", { className: "cx-recent-location", children: location }),
          status.text ? u.jsx("span", { className: "cx-recent-state", children: `· ${status.text}` }) : null,
        ] }),
      ],
    }, session.id));
  }
  return u.jsxs("div", { className: "cx-recent-body", children: [
    u.jsx("div", { className: "cx-recent-note", title: "Sorted by the start of the latest turn. Assistant replies and reopening a chat do not change its position.", children: "Recent chats" }),
    u.jsx("div", { className: "cx-recent-list", "aria-label": "Recently active chats", children:
      items.length ? items : u.jsx("div", { className: "cx-recent-empty", children:
        failed ? "Couldn't load chats. Switch views and try again." : pending ? "Loading chats…" : "Chats will appear here after you send a message." }) }),
    openError ? u.jsx("div", { className: "cx-recent-note", role: "alert", children: openError }) : null,
  ] });
}

class CxRecentBoundary extends I.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("[recent-sidebar] View error", error); }
  render() {
    return this.state.failed ? u.jsxs(u.Fragment, { children: [
      u.jsx("div", { className: "cx-recent-note", role: "alert", children: "Activity is unavailable. Showing workspaces." }),
      u.jsx(F5o, {}),
    ] }) : this.props.children;
  }
}

function CxRecentSidebar() {
  const [mode, setMode] = I.useState(() => {
    try { return window.localStorage.getItem("cx-recent-sidebar-mode-v1") === "workspaces" ? "workspaces" : "activity"; }
    catch { return "activity"; }
  });
  const choose = next => {
    setMode(next);
    try { window.localStorage.setItem("cx-recent-sidebar-mode-v1", next); } catch {}
  };
  return u.jsxs("div", { className: "cx-recent-root", children: [
    u.jsx("style", { children: CxRecentStyles }),
    u.jsx(CxUndoHost, {}),
    u.jsxs("div", { className: "cx-recent-switch", role: "group", "aria-label": "Sidebar view", children: [
      u.jsx("button", { type: "button", "aria-pressed": mode === "workspaces", onClick: () => choose("workspaces"), children: "Workspaces" }),
      u.jsx("button", { type: "button", "aria-pressed": mode === "activity", onClick: () => choose("activity"), children: "Activity" }),
    ] }),
    mode === "workspaces" ? u.jsx(F5o, {}) : u.jsx(CxRecentBoundary, { children: u.jsx(CxRecentActivity, {}) }),
  ] });
}
