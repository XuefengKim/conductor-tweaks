import assert from 'node:assert/strict';
import fs from 'node:fs';
import React, { act } from 'react';
import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://conductor.test/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.Event = dom.window.Event;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let feature;
let contentMounts = 0;
function Content() {
  React.useEffect(() => { contentMounts++; }, []);
  return jsx('textarea', { 'data-testid': 'draft', defaultValue: 'unsent draft' });
}
function NativeTabsRoot({ children, orientation, value, onValueChange, className }) {
  return jsx('div', { className, 'data-native-orientation': orientation, onClick: e => {
    const tab = e.target.closest('[role=tab]');
    if (tab) onValueChange(tab.dataset.value);
  }, children });
}
function NativeTabsList(props) {
  return jsx('div', { ...props, role: 'tablist' });
}
function HorizontalStrip({ children, trailing }) {
  return jsxs('div', { 'data-testid': 'horizontal-native', children: [children, trailing] });
}
function NativeGroup() {
  const [selected, setSelected] = React.useState('one');
  return jsx(feature.CxModernLayout, {
    header: jsx('div', { children: jsx(feature.CxTabsStrip, {
      value: selected, onValueChange: setSelected,
      trailing: jsx('button', { 'aria-label': 'New chat', children: '+' }),
      children: ['one', 'two'].map(value => jsx('button', {
        role: 'tab', 'data-value': value, 'data-active': selected === value ? '' : undefined, 'aria-selected': selected === value, children: value,
      }, value)),
    }) }),
    content: jsx('div', { children: jsx(Content, {}) }),
  });
}
const source = fs.readFileSync(new URL('./tabs.js', import.meta.url), 'utf8');
feature = new Function('I', 'u', 'avo', 'W2o', 'zh', 'Wh', 'Z8', source + ';return {CxTabsGroup,CxTabsStrip,CxTabsMode,CxLegacyLayout,CxLegacyStrip,CxModernLayout};')(
  React, { jsx, jsxs, Fragment }, NativeGroup, HorizontalStrip, NativeTabsRoot, NativeTabsList, ({className,children}) => jsx('div',{className,children:jsx('div',{className:'native-absolute-crop',children:jsx('div',{children})})}),
);
const root = createRoot(document.getElementById('root'));
await act(async () => root.render(jsx(feature.CxTabsGroup, {})));
assert.equal(document.querySelector('.cx-chat-layout').dataset.orientation, 'vertical');
assert.equal(document.querySelector('[data-native-orientation]').dataset.nativeOrientation, 'vertical');
assert.equal(document.querySelectorAll('[role=tab]').length, 2);
assert.equal(document.querySelector('.cx-fixed-layout').children[0].tagName,'ASIDE');
assert.equal(document.querySelector('.cx-fixed-layout').children[1].tagName,'MAIN');
assert.ok(document.querySelector('.cx-fixed-layout').textContent.includes('one'));
assert.match(document.querySelector('style').textContent,/grid-template-columns:min\(200px,38%\) minmax\(0,1fr\)/);
const draft = document.querySelector('[data-testid=draft]');
draft.value = 'keep this draft and its DOM node';
await act(async () => document.querySelector('[data-value=two]').click());
assert.equal(document.querySelector('[data-value=two]').getAttribute('aria-selected'), 'true');
await act(async () => document.querySelector('[aria-label="Use horizontal chat tabs"]').click());
assert.equal(document.querySelector('.cx-chat-layout').dataset.orientation, 'horizontal');
assert.ok(document.querySelector('[data-testid=horizontal-native]'));
assert.strictEqual(document.querySelector('[data-testid=draft]'), draft, 'Transcript/composer subtree stays mounted');
assert.equal(draft.value, 'keep this draft and its DOM node');
assert.equal(contentMounts, 1);
assert.equal(window.localStorage.getItem('cx-chat-tabs-orientation-v1'), 'horizontal');
await act(async () => document.querySelector('[aria-label="Use vertical chat tabs"]').click());
assert.equal(document.querySelector('[data-value=two]').getAttribute('aria-selected'), 'true');
assert.strictEqual(document.querySelector('[data-testid=draft]'), draft);
assert.equal(contentMounts, 1);
assert.ok(document.querySelector('[aria-label="New chat"]'));
await act(async () => root.unmount());

const legacyRoot = createRoot(document.getElementById('root'));
function LegacyHeader() {
  return jsx('div', { children: jsx('div', { children: jsx('div', { children: jsx(feature.CxLegacyStrip, {
    value: 'one', onValueChange: () => {}, tabs: jsx('button', { role: 'tab', children: 'Legacy chat' }),
    trailing: jsx('button', { 'aria-label': 'New chat', children: '+' }),
  }) }) }) });
}
await act(async () => legacyRoot.render(jsx(feature.CxLegacyLayout, {
  header: jsx(LegacyHeader, {}), content: jsx('div', { children: jsx(Content, {}) }),
})));
assert.equal(document.querySelector('.native-absolute-crop .cx-fixed-layout').dataset.orientation, 'vertical');
const legacyDraft = document.querySelector('[data-testid=draft]');
legacyDraft.value = 'legacy draft';
await act(async () => document.querySelector('[aria-label="Use horizontal chat tabs"]').click());
assert.equal(document.querySelector('.cx-fixed-layout').dataset.orientation, 'horizontal');
assert.strictEqual(document.querySelector('[data-testid=draft]'), legacyDraft);
assert.equal(legacyDraft.value, 'legacy draft');
await act(async () => legacyRoot.unmount());
console.log('PASS: actual sibling sidebar/content grid within native crop wrappers; vertical/horizontal switching, remembered layout, native tab selection, new-chat control, and preserved transcript/composer DOM and draft.');
