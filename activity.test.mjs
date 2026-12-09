import assert from 'node:assert/strict';
import fs from 'node:fs';
import React, { act, useSyncExternalStore } from 'react';
import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://conductor.test/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const now = Date.now();
const w1 = { id: { localId: 'workspace-a' }, projectId: 'project-a', name: 'Design', state: 'ready' };
const w2 = { id: { localId: 'workspace-b' }, projectId: 'project-b', name: 'Code', state: 'ready' };
const archived = { id: { localId: 'archived' }, projectId: 'project-a', name: 'Archived', state: 'archived' };
let snapshot = {
  sessions: [
    { id: 'closed', title: 'Closed chat', workspaceId: w1.id, lastUserMessageAt: now - 2000, createdAt: now - 100000, lastMessageAt: now - 1000, status: 'idle', isHidden: true },
    { id: 'running', title: 'Running chat', workspaceId: w2.id, lastUserMessageAt: now - 4000, createdAt: now - 200000, lastMessageAt: now, status: 'working', unread: true },
    { id: 'attention', title: 'Needs input', workspaceId: w1.id, lastUserMessageAt: now - 10000, createdAt: now - 200000, lastMessageAt: now, status: 'needs_user_input' },
    { id: 'empty', title: 'Untitled', workspaceId: w1.id, lastUserMessageAt: null, lastMessageAt: null, createdAt: now },
    { id: 'old-workspace', title: 'Archived workspace chat', workspaceId: archived.id, lastUserMessageAt: now, createdAt: now },
    { id: 'foreign', title: 'Other account chat', workspaceId: { localId: 'foreign' }, lastUserMessageAt: now, createdAt: now },
  ],
  workspaces: [w1, w2, archived],
  projects: [{ id: 'project-a', displayName: 'Product' }, { id: 'project-b', displayName: 'Engineering' }],
  search: {},
};
const listeners = new Set();
const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const getSnapshot = () => snapshot;
const useStateSnapshot = () => useSyncExternalStore(subscribe, getSnapshot);
const publish = patch => { snapshot = { ...snapshot, ...patch }; listeners.forEach(fn => fn()); };
const calls = [];
let failOpen = false;
const native = {
  t0: () => ({ data: useStateSnapshot().sessions }),
  no: () => ({ data: useStateSnapshot().workspaces }),
  zpe: () => ({ projects: useStateSnapshot().projects }),
  es: () => async route => { calls.push(['navigate', route]); publish({ search: route.search }); },
  xd: () => useStateSnapshot().search,
  RBt: async args => {
    calls.push(['reopen', args]);
    if (failOpen) throw new Error('test open failure');
    publish({ sessions: snapshot.sessions.map(s => s.id === args.sessionId ? { ...s, isHidden: false, updatedAt: Date.now() } : s) });
  },
  nn: { setActiveSessionId: async args => calls.push(['select', args]) },
  Zc: {
    getCenterPanelLayout: () => ({ activeGroupId: 'existing-group' }),
    placeCenterPanelTab: args => calls.push(['place', args]),
  },
  F5o: () => jsx('div', { 'data-testid': 'native-workspaces', children: 'Native workspace list' }),
};
const code = 'function CxUndoHost(){return null;}\n' + fs.readFileSync(new URL('./activity.js', import.meta.url), 'utf8');
const names = ['I', 'u', ...Object.keys(native), '_B'];
const exports = new Function(...names, code + ';return {CxRecentSidebar,CxRecentRows,CxRecentTime,CxRecentAge,CxRecentBucket};')(
  React, { jsx, jsxs, Fragment }, ...Object.values(native), 'default-group',
);
const root = createRoot(document.getElementById('root'));
await act(async () => { root.render(jsx(exports.CxRecentSidebar, {})); });
const ids = () => [...document.querySelectorAll('[data-session-id]')].map(el => el.dataset.sessionId);
assert.deepEqual(ids(), ['closed', 'running', 'attention'], 'Cross-workspace list includes closed chats and uses round-start ordering');
assert.match(document.body.textContent, /Product \/ Design/);
assert.match(document.body.textContent, /Engineering \/ Code/);
assert.match(document.body.textContent, /In progress/);
assert.match(document.body.textContent, /Needs attention/);
assert.ok(!document.body.textContent.includes('Other account chat'));

await act(async () => { document.querySelector('[data-session-id="closed"]').click(); });
assert.deepEqual(calls.map(c => c[0]), ['reopen', 'select', 'place', 'navigate']);
assert.equal(calls[3][1].params.projectId, 'project-a');
assert.equal(calls[3][1].params.localWorkspaceId, 'workspace-a');
assert.deepEqual(calls[3][1].search, { activeTabType: 'session', sessionId: 'closed' });
assert.equal(document.querySelector('[data-session-id="closed"]').getAttribute('aria-current'), 'page');
assert.deepEqual(ids(), ['closed', 'running', 'attention'], 'Reopening does not change recency');

calls.length = 0;
await act(async () => { document.querySelector('[data-session-id="running"]').click(); });
assert.deepEqual(calls.map(c => c[0]), ['select', 'place', 'navigate'], 'Already open chat is not unhidden again');

await act(async () => {
  publish({ sessions: snapshot.sessions.map(s => s.id === 'attention' ? { ...s, lastMessageAt: now + 1000, updatedAt: now + 2000 } : s) });
});
assert.deepEqual(ids(), ['closed', 'running', 'attention'], 'Assistant messages and metadata do not reorder');
await act(async () => {
  publish({ sessions: snapshot.sessions.map(s => s.id === 'attention' ? { ...s, lastUserMessageAt: now + 3000 } : s) });
});
assert.deepEqual(ids(), ['attention', 'closed', 'running'], 'A new user turn reorders live without toggling view');

await act(async () => {
  publish({ sessions: snapshot.sessions.map(s => s.id === 'attention' ? { ...s, isHidden: true } : s) });
});
assert.deepEqual(ids(), ['attention', 'closed', 'running'], 'Closing a tab keeps it in the activity list');
failOpen = true;
const oldError = console.error;
console.error = () => {};
await act(async () => { document.querySelector('[data-session-id="attention"]').click(); });
console.error = oldError;
assert.match(document.querySelector('[role="alert"]').textContent, /Couldn't open/);
assert.equal(document.querySelector('[data-session-id="attention"]').disabled, false);

const buttons = [...document.querySelectorAll('.cx-recent-switch button')];
await act(async () => { buttons.find(b => b.textContent === 'Workspaces').click(); });
assert.ok(document.querySelector('[data-testid="native-workspaces"]'));
assert.equal(window.localStorage.getItem('cx-recent-sidebar-mode-v1'), 'workspaces');
await act(async () => { buttons.find(b => b.textContent === 'Activity').click(); });
assert.equal(window.localStorage.getItem('cx-recent-sidebar-mode-v1'), 'activity');
assert.deepEqual(ids(), ['attention', 'closed', 'running']);
assert.equal(exports.CxRecentTime({ createdAt: 123, lastMessageAt: 999 }), 123);
assert.equal(exports.CxRecentBucket(now, now), 'Today');
assert.equal(exports.CxRecentAge(now, now), 'Just now');
await act(async () => { root.unmount(); });
console.log('PASS: round-start sorting, live reordering, closed-chat retention/reopen, routing/tab selection, account/workspace boundaries, statuses, error recovery, persistent view switch.');
