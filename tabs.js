/* Keep the native pane, tabs, close menus, drag handlers and transcript mounted. */
const CxTabsLayoutContext = I.createContext("vertical");
function CxTabsMode() {
  try { return window.localStorage.getItem("cx-chat-tabs-orientation-v1") === "horizontal" ? "horizontal" : "vertical"; }
  catch { return "vertical"; }
}
function CxTabsIsVertical() { return CxTabsMode() === "vertical"; }
function CxTabsSubscribe(listener) {
  window.addEventListener("cx-chat-tabs-layout", listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener("cx-chat-tabs-layout", listener);
    window.removeEventListener("storage", listener);
  };
}
function CxTabsToggle() {
  const next = CxTabsIsVertical() ? "horizontal" : "vertical";
  try { window.localStorage.setItem("cx-chat-tabs-orientation-v1", next); } catch {}
  window.dispatchEvent(new Event("cx-chat-tabs-layout"));
}
function CxTabsToggleButton({ mode }) {
  const vertical = mode === "vertical";
  const label = vertical ? "Use horizontal chat tabs" : "Use vertical chat tabs";
  return u.jsx("button", {
    type: "button", className: "cx-tabs-layout-toggle", title: label,
    "aria-label": label, onClick: CxTabsToggle,
    children: u.jsxs("svg", {
      width: 15, height: 15, viewBox: "0 0 20 20", fill: "none", "aria-hidden": true,
      stroke: "currentColor", strokeWidth: 1.35,
      children: [
        u.jsx("rect", { x: 2.5, y: 3, width: 15, height: 14, rx: 2 }),
        vertical ? u.jsx("path", { d: "M3 7h14M7 3v4M12 3v4" }) : u.jsx("path", { d: "M8 3v14M3 8h5M3 12h5" }),
      ],
    }),
  });
}
const CxTabsStyles = `
@layer utilities {
 .cx-tabs-vertical-list [role="tab"]:is([data-active],[aria-selected="true"]){background:color-mix(in oklab,var(--sidebar-blue) 10%,transparent)!important;border:0!important;border-radius:6px!important}
 .cx-tabs-vertical-list [role="tab"]:is([data-active],[aria-selected="true"]):hover{background:color-mix(in oklab,var(--sidebar-blue) 15%,transparent)!important}
}

.cx-chat-layout,.cx-native-group{height:100%;min-height:0;min-width:0}
.cx-chat-layout{position:relative;overflow:hidden}
.cx-fixed-layout{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:40px minmax(0,1fr);width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--background,#fff);isolation:isolate}
.cx-fixed-layout[data-orientation="vertical"]{grid-template-columns:min(200px,38%) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
.cx-fixed-tab-rail{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:var(--sidebar-background,var(--background,#fafafa));border-bottom:1px solid var(--separator,#ddd)}
.cx-fixed-layout[data-orientation="vertical"]>.cx-fixed-tab-rail{border-bottom:0;border-right:1px solid var(--separator,#ddd)}
.cx-fixed-chat-body{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:var(--background,#fff)}
.cx-fixed-chat-body>div{min-width:0;min-height:0;flex:1}
.cx-legacy-header{display:flex;align-items:center;min-width:0;min-height:0;height:100%;padding:0 12px;gap:8px}
.cx-fixed-layout[data-orientation="vertical"] .cx-legacy-header{flex-direction:column;align-items:stretch;padding:0;gap:0}
.cx-fixed-layout[data-orientation="vertical"] .cx-fixed-tab-rail>.cx-modern-header{display:flex;flex:1;min-height:0;flex-direction:column}
.cx-fixed-layout[data-orientation="vertical"] .cx-modern-header>div{display:flex!important;flex:1!important;height:100%!important;min-height:0!important;min-width:0!important;flex-direction:column!important;align-items:stretch!important;padding:0!important;border:0!important}
.cx-tabs-layout-toggle{display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px;width:26px;height:26px;margin:0 3px;padding:4px;border:0;border-radius:5px;background:transparent;color:inherit;opacity:.55;cursor:pointer}
.cx-tabs-layout-toggle:hover{opacity:1;background:color-mix(in srgb,currentColor 7%,transparent)}
.cx-tabs-layout-toggle:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.cx-tabs-root{display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;width:100%;overflow:hidden}
.cx-tabs-rail-header{display:flex;align-items:center;min-height:40px;gap:2px;padding:4px 5px 4px 10px;flex-shrink:0}
.cx-tabs-rail-header>span{flex:1;min-width:0;font-size:11px;font-weight:500;opacity:.55}
.cx-tabs-vertical-root{display:flex;flex:1;min-width:0;min-height:0;overflow:hidden}
.cx-tabs-vertical-list{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;gap:3px!important;width:100%!important;height:auto!important;min-height:0;max-height:100%;padding:2px 5px 10px!important;overflow-x:hidden!important;overflow-y:auto!important;scrollbar-gutter:stable;font-weight:400!important}
.cx-tabs-vertical-list>div{height:auto!important;min-width:0;width:100%;flex:0 0 auto}
.cx-tabs-vertical-list [role="tab"]{justify-content:flex-start!important;width:100%!important;max-width:100%!important;min-width:0!important;height:38px!important;border-bottom-width:0!important;border-left:0!important;border-radius:6px!important;padding-left:10px!important;padding-right:5px!important;font-size:12px!important;overflow:hidden}
.cx-tabs-vertical-list [role="tab"]:is([data-active],[aria-selected="true"]){background:color-mix(in oklab,var(--sidebar-blue) 10%,transparent)!important}
.cx-tabs-vertical-list [role="tab"]:hover{background:color-mix(in oklab,var(--sidebar-blue) 5%,transparent)}
.cx-tabs-vertical-list [role="tab"]:is([data-active],[aria-selected="true"]):hover{background:color-mix(in oklab,var(--sidebar-blue) 15%,transparent)!important}
.cx-tabs-vertical-list [role="tab"]>span{min-width:0}
.cx-tabs-vertical-list .cx-tab-insertion{left:0!important;right:0!important;width:auto!important;height:2px!important;top:0!important;bottom:auto!important}
.cx-tabs-vertical-list .cx-tab-insertion.right-0{top:auto!important;bottom:0!important}
.cx-fixed-layout[data-orientation="vertical"] .cx-native-history{display:flex;flex:0 0 auto;height:32px;justify-content:flex-end;border-top:1px solid var(--separator,#ddd);padding:5px 10px!important}
`;
function CxPaneLayout({mode,header,content,...events}) {
 return u.jsxs("div",{...events,className:"cx-fixed-layout","data-orientation":mode,children:[
  u.jsx("aside",{className:"cx-fixed-tab-rail","aria-label":"Chat tab sidebar",children:header}),
  u.jsx("main",{className:"cx-fixed-chat-body",children:content}),
 ]});
}
function CxLegacyHeader({workspaceId,selectedSessionId}) {
 return u.jsxs("div",{className:"cx-legacy-header",children:[
  u.jsx(m6,{context:"Failed to render workspace tabs",resetKeys:[workspaceId.localId,selectedSessionId],fallbackRender:Ivo,children:u.jsx(kvo,{workspaceId,selectedSessionId})}),
  u.jsx(NFe,{workspaceId,containerClassName:"cx-native-history flex shrink-0 items-center pr-2"}),
 ]});
}
function CxLegacyLayout({ header, content }) {
 const mode=I.useSyncExternalStore(CxTabsSubscribe,CxTabsMode,()=>"vertical");
 return u.jsx(CxTabsLayoutContext.Provider,{value:mode,children:u.jsx(Z8,{
  className:"flex min-h-0 flex-1 flex-col",children:u.jsxs(u.Fragment,{children:[
   u.jsx("style",{children:CxTabsStyles}),u.jsx(CxPaneLayout,{mode,header,content}),
  ]}),
 })});
}
function CxModernLayout({header,content,...events}) {
 const mode=I.useContext(CxTabsLayoutContext);
 return u.jsx(CxPaneLayout,{mode,header:u.jsx("div",{className:"cx-modern-header",children:header}),content,...events});
}
function CxLegacyStrip({ value, onValueChange, tabs, trailing }) {
  return u.jsxs(u.Fragment, { children: [
    u.jsx("style", { children: CxTabsStyles }),
    u.jsx(CxTabsStrip, { value, onValueChange, trailing, children: tabs }),
  ] });
}
function CxTabsGroup(props) {
  const mode = I.useSyncExternalStore(CxTabsSubscribe, CxTabsMode, () => "vertical");
  return u.jsxs("div", { className: "cx-chat-layout", "data-orientation": mode, children: [
    u.jsx("style", { children: CxTabsStyles }),
    u.jsx(CxTabsLayoutContext.Provider, { value: mode, children:
      u.jsx("div", { className: "cx-native-group", children: u.jsx(avo, props) }) }),
  ] });
}
function CxTabsStrip(props) {
  const mode = I.useContext(CxTabsLayoutContext);
  if (mode === "horizontal") return u.jsxs(u.Fragment, { children: [
    u.jsx(W2o, props), u.jsx(CxTabsToggleButton, { mode }),
  ] });
  return u.jsxs("div", { className: "cx-tabs-root", children: [
    u.jsxs("div", { className: "cx-tabs-rail-header", children: [
      u.jsx("span", { children: "Chats" }),
      props.trailing,
      u.jsx(CxTabsToggleButton, { mode }),
    ] }),
    u.jsx(zh, {
      value: props.value, onValueChange: props.onValueChange,
      activationMode: "manual", orientation: "vertical", className: "cx-tabs-vertical-root",
      children: u.jsx(Wh, {
        className: "cx-tabs-vertical-list", "aria-label": "Vertical chat tabs",
        onPointerMove: props.onPointerMove, children: props.children,
      }),
    }),
  ] });
}
