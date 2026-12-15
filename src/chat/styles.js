// Keep native quote controls untouched; the modal inherits its slot’s theme.
export const styles = `
::highlight(dsh-margin-chat) { background-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 19%, transparent); }
.dmnc-inline { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.dmnc-inline { margin-inline-start: 5px; vertical-align: middle; }
.dmnc-inline [role=alert] {
  max-width: 160px; white-space: normal; padding: 4px 8px; font-size: 12px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
}
.dmnc-dialog {
  -webkit-app-region: no-drag; pointer-events: auto;
  --dmnc-edge: var(--dsw-alias-border-l2);
  --dmnc-accent: var(--dsw-alias-state-business-primary);
  --dmnc-muted: var(--dsw-alias-label-secondary);
  position: fixed; inset: 0; margin: auto; width: min(580px, 94vw); max-width: 94vw; padding: 0;
  max-height: 90dvh; overflow: auto; overscroll-behavior: contain; box-sizing: border-box;
  font: inherit; font-size: 13px; line-height: 1.5; text-align: start; white-space: normal;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  border: 1px solid var(--dmnc-edge); border-radius: 6px;
}
.dmnc-dialog::backdrop { background: var(--dsw-alias-bg-mask-1); }
.dmnc-dialog > div { display: flex; flex-direction: column; max-height: 90dvh; }
.dmnc-dialog h2 { font-size: 15px; font-weight: 600; margin: 0; }
.dmnc-dialog p, .dmnc-dialog small, .dmnc-dialog footer { color: var(--dmnc-muted); font-size: 12px; margin: 0; }
.dmnc-dialog .dmnc-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.dmnc-dialog .dmnc-tools > :first-child { margin-inline-end: auto; }
.dmnc-dialog > div > :is(.dmnc-tools, p) { padding: 8px 14px; flex: none; }
.dmnc-dialog header + .dmnc-tools { padding-block-start: 0; }
.dmnc-dialog ol { min-height: 72px; overflow: auto; overscroll-behavior: contain; list-style: none; padding: 0; margin: 0; }
.dmnc-dialog ol:empty { display: none; }
.dmnc-dialog li { padding: 4px 14px 8px; border-top: 1px solid var(--dmnc-edge); }
.dmnc-dialog li[data-included=true] { background: color-mix(in srgb, var(--dmnc-accent) 7%, transparent); }
.dmnc-dialog li[data-anchor=true] { border-inline-start: 2px solid var(--dmnc-accent); padding-inline-start: 12px; }
.dmnc-dialog label { display: flex; align-items: center; gap: 7px; font-weight: 500; min-height: 32px; flex: 1; cursor: pointer; }
.dmnc-dialog input { accent-color: var(--dmnc-accent); margin: 0; width: 15px; height: 15px; }
.dmnc-dialog .dmnc-tools > button, .dmnc-dialog button.dmnc-preview {
  border: 0; border-radius: 3px; background: transparent; padding: 4px 6px; min-height: 32px;
  font: inherit; font-size: 12px; color: var(--dmnc-muted); cursor: pointer;
}
.dmnc-dialog button.dmnc-preview {
  display: block; width: 100%; text-align: start; color: inherit; font-size: 13px; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
}
.dmnc-dialog .dmnc-preview :is(span, strong) { color: var(--dmnc-muted); font-size: 12px; font-weight: 500; margin-inline-end: 8px; }
.dmnc-dialog .dmnc-tools > button:enabled:hover, .dmnc-dialog button.dmnc-preview:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dmnc-dialog button:disabled { cursor: default; }
.dmnc-dialog textarea {
  width: 100%; font: inherit; color: inherit; background: var(--dsw-alias-bg-base); border: 1px solid var(--dmnc-edge);
  border-radius: 3px; padding: 8px; resize: vertical; user-select: text; box-sizing: border-box;
}
.dmnc-dialog footer { border-top: 1px solid var(--dmnc-edge); }
.dmnc-dialog :focus-visible { outline: 2px solid var(--dmnc-accent); outline-offset: -2px; }
@media (pointer: coarse) {
  .dmnc-dialog .dmnc-tools > button, .dmnc-dialog label, .dmnc-dialog button.dmnc-preview { min-height: 44px; }
}
`
