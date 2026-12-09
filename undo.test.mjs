import assert from 'node:assert/strict';
import fs from 'node:fs';
import React, { act } from 'react';
import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<div id="root"></div>', { url: 'https://conductor.test/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const workspaceId = { localId: 'workspace-a' };
let workspace = { id: workspaceId, projectId: 'project-a', name: 'Design', state: 'ready' };
const sessions = Object.fromEntries(['one', 'two', 'three'].map(id => [id, { data: { id, title: id, workspaceId, isHidden: false } }]));
let layout = { activeGroupId: 'original', root: { type: 'group', id: 'original', tabs: ['one', 'two', 'three'].map(sessionId => ({ type: 'session', sessionId })) } };
let failRestore = false;
let conflict = false;
const calls = [];
const navigate = async args => calls.push(['navigate', args]);
const nn = {
  store: { getState: () => ({ workspacesById: new Map([[workspaceId, { data: workspace }]]) }) },
  getWorkspace: async () => workspace,
  unarchiveWorkspace: async args => {
    calls.push(['unarchive', args]);
    if (conflict) return { completed: false };
    workspace = { ...workspace, state: 'ready' };
    return { completed: true };
  },
  setActiveSessionId: async args => calls.push(['select', args]),
};
const ns = { store: { getState: () => ({ sessionsById: sessions }) }, getSession: async id => sessions[id].data };
const Zc = { getCenterPanelLayout: () => layout, placeCenterPanelTab: args => calls.push(['place', args]) };
const RBt = async args => {
  calls.push(['reopen', args]);
  if (failRestore) throw new Error('network unavailable');
  sessions[args.sessionId].data.isHidden = false;
};
let mutationListener;
const cachedMutations=[];
const queryClient = {getMutationCache:()=>({getAll:()=>cachedMutations,subscribe: fn=>{mutationListener=fn;return ()=>{mutationListener=null;};}})};
const mutation = () => {const m={options:{mutationKey:['archiveWorkspace']},state:{variables:{workspaceId}}};cachedMutations.push(m);return m;};
const emit = (m,type,data) => {m.state.data=data;m.state.status=type;mutationListener({type:'updated',action:{type},mutation:m});};
const source = fs.readFileSync(new URL('./undo.js', import.meta.url), 'utf8');
const api = new Function('I', 'u', 'es', 'nn', 'ns', 'Zc', 'RBt', '_B', 'ki', source + ';return {CxUndoHost,CxUndoSnapshot,CxUndoPush,CxUndoCaptureChats,CxUndoObserveArchive,CxUndoPerform,CxUndoShouldHandle};')(
  React, { jsx, jsxs, Fragment }, () => navigate, nn, ns, Zc, RBt, 'default', () => queryClient,
);
const root = createRoot(document.getElementById('root'));
await act(async () => root.render(jsx(api.CxUndoHost, {})));
assert.equal(document.querySelector('.cx-undo-toast'), null);
const capture = id => api.CxUndoCaptureChats({ sessionId: id, workspaceId });
const closed = capture('two');
assert.equal(closed.chats[0].tabIndex, 1);
sessions.two.data.isHidden = true;
await act(async () => api.CxUndoPush(closed));
assert.match(document.querySelector('[role=status]').textContent, /Closed “two”/);
await act(async () => document.querySelector('.cx-undo-action').click());
assert.equal(sessions.two.data.isHidden, false);
assert.equal(api.CxUndoSnapshot().entries.length, 0);
assert.equal(calls.find(c => c[0] === 'place')[1].targetIndex, 1);
assert.equal(calls.find(c => c[0] === 'place')[1].targetGroupId, 'original');
assert.equal(calls.at(-1)[1].search.sessionId, 'two');
assert.equal(capture('missing'), null);

// Failed restoration keeps its undo entry and supports retry.
const failed = capture('one');
sessions.one.data.isHidden = true;
failRestore = true;
await act(async () => api.CxUndoPush(failed));
await act(async () => api.CxUndoPerform(navigate));
assert.equal(api.CxUndoSnapshot().entries.length, 1);
assert.match(document.querySelector('[role=status]').textContent, /network unavailable/);
assert.equal(document.querySelector('.cx-undo-action').textContent, 'Retry');
failRestore = false;
await act(async () => api.CxUndoPerform(navigate));
assert.equal(api.CxUndoSnapshot().entries.length, 0);

// Pending feedback is synchronous, and undo waits for success before unarchiving.
const pending = mutation();
await act(async () => emit(pending,'pending'));
assert.match(document.querySelector('[role=status]').textContent,/Archiving/);
assert.equal(document.querySelector('.cx-undo-action').disabled,false);
let queued;
await act(async () => {queued=api.CxUndoPerform(navigate);});
assert.match(document.querySelector('[role=status]').textContent,/Waiting to restore after archiving/);
assert.equal(calls.filter(c=>c[0]==='unarchive').length,0,'Never unarchive while native archive is in flight');
workspace.state='archived';
await act(async () => {emit(pending,'success');await queued;});
assert.equal(workspace.state,'ready');
assert.equal(api.CxUndoSnapshot().entries.length,0);

// A native guard failure creates no undo; duplicate pending notifications do not duplicate history.
const rejected=mutation();
await act(async()=>{emit(rejected,'pending');emit(rejected,'pending');});
assert.equal(api.CxUndoSnapshot().entries.length,1);
await act(async()=>emit(rejected,'error'));
assert.equal(api.CxUndoSnapshot().entries.length,0);
assert.equal(document.querySelector('.cx-undo-toast'),null);

// A failed archive while undo is queued must not call the restore API.
const rejectWhileQueued=mutation();
await act(async()=>emit(rejectWhileQueued,'pending'));
const unarchiveCount=calls.filter(c=>c[0]==='unarchive').length;
await act(async()=>{queued=api.CxUndoPerform(navigate);});
await act(async()=>{emit(rejectWhileQueued,'error');await queued;});
assert.equal(calls.filter(c=>c[0]==='unarchive').length,unarchiveCount);
assert.equal(api.CxUndoSnapshot().entries.length,0);
assert.match(document.querySelector('[role=status]').textContent,/Nothing to undo/);

// Archive conflicts keep their successful action available for retry.
const completed=mutation();
await act(async()=>emit(completed,'pending'));
workspace.state='archived';
await act(async()=>emit(completed,'success'));
conflict=true;
const routeCount=calls.filter(c=>c[0]==='navigate').length;
await act(async()=>api.CxUndoPerform(navigate));
assert.equal(api.CxUndoSnapshot().entries.length,1);
assert.equal(calls.filter(c=>c[0]==='navigate').length,routeCount);
conflict=false;
await act(async()=>api.CxUndoPerform(navigate));
assert.equal(workspace.state,'ready');
assert.equal(api.CxUndoSnapshot().entries.length,0);
assert.equal(calls.at(-1)[1].params.localWorkspaceId,'workspace-a');

// LIFO keyboard undo, including Ctrl+Z on macOS; editors retain their own undo.
for (const id of ['one', 'three']) {
  const entry = capture(id);
  sessions[id].data.isHidden = true;
  await act(async () => api.CxUndoPush(entry));
}
const input = document.createElement('textarea'); document.body.append(input); input.focus();
const editingEvent = new window.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true });
input.dispatchEvent(editingEvent);
assert.equal(editingEvent.defaultPrevented, false);
assert.equal(api.CxUndoSnapshot().entries.length, 2);
input.blur();
const key = () => new window.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true });
const undoEvent = key();
await act(async () => window.dispatchEvent(undoEvent));
assert.equal(undoEvent.defaultPrevented, true);
assert.equal(sessions.three.data.isHidden, false);
assert.equal(sessions.one.data.isHidden, true);
await act(async () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true, cancelable: true })));
assert.equal(sessions.one.data.isHidden, false);
assert.equal(api.CxUndoSnapshot().entries.length, 0);
assert.equal(api.CxUndoShouldHandle({ key: 'z', ctrlKey: true, shiftKey: true }, document.body), false);

// Bulk close captures one undo action and restores every chat without duplicating visible chats.
const bulk = api.CxUndoCaptureChats({ sessionIds: ['one', 'two'] });
sessions.one.data.isHidden = true; sessions.two.data.isHidden = true;
await act(async () => api.CxUndoPush(bulk));
await act(async () => api.CxUndoPerform(navigate));
assert.equal(sessions.one.data.isHidden, false); assert.equal(sessions.two.data.isHidden, false);
assert.equal(api.CxUndoSnapshot().entries.length, 0);
// Partial bulk archive offers undo for successful workspaces only.
const secondId={localId:'workspace-b'};
const second={id:secondId,projectId:'project-a',name:'Second',state:'ready'};
const originalGetState=nn.store.getState;
nn.store.getState=()=>({workspacesById:new Map([...originalGetState().workspacesById,[secondId,{data:second}]])});
const originalGetWorkspace=nn.getWorkspace;
nn.getWorkspace=async id=>id===secondId?second:originalGetWorkspace(id);
const partial=mutation(); partial.state.variables={workspaceIds:[workspaceId,secondId]};
await act(async()=>emit(partial,'pending'));
assert.equal(api.CxUndoSnapshot().entries[0].workspaces.length,2);
workspace.state='archived';
await act(async()=>emit(partial,'success',{outcomes:[{workspaceId,ok:true},{workspaceId:secondId,ok:false}]}));
assert.equal(api.CxUndoSnapshot().entries[0].workspaces.length,1);
await act(async()=>api.CxUndoPerform(navigate));
assert.equal(second.state,'ready');
assert.equal(workspace.state,'ready');

// A route remount reconciles completion missed while the sidebar was unmounted.
const remounted=mutation();
await act(async()=>emit(remounted,'pending'));
await act(async()=>root.unmount());
workspace.state='archived'; remounted.state.status='success';
const newRoot=createRoot(document.getElementById('root'));
await act(async()=>newRoot.render(jsx(api.CxUndoHost,{})));
assert.equal(api.CxUndoSnapshot().entries[0].pending,false);
await act(async()=>api.CxUndoPerform(navigate));
assert.equal(workspace.state,'ready');
await act(async()=>newRoot.unmount()); dom.window.close();
console.log('PASS: immediate archive feedback, queued undo sequencing, native guard failure, successful archive conflict retry; native reopen and unarchive flows, original group/index, bulk close, LIFO Ctrl/Cmd+Z, editor isolation, conflict protection, failed restore retry, and notification UI.');
