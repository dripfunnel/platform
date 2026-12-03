import { button, muted } from './styles'

// The customisation modal (ARCHITECTURE §3.5): a <dialog> in the top layer, full width at the bottom on a phone, centred from 640px;
// its custom properties are the shared ones plus accent, on-accent, error, focus and backdrop. Only its lazy chunk carries it.
// The product page's block (#1827) is the same form in a faintly boxed panel on its own line above the theme's buy buttons.
export const customiseCss = `dialog[part~=dialog]{position:fixed!important;inset:auto 0 0 0!important;margin:0!important;width:100%!important;max-width:none!important;max-height:92vh!important;min-width:320px!important;box-sizing:border-box;padding:0;border:0;border-radius:var(--df-sealed-radius,16px) var(--df-sealed-radius,16px) 0 0;background:var(--df-sealed-surface,#fff);color:var(--df-sealed-color,#111);overflow:auto!important}
dialog[part~=dialog]::backdrop{background:var(--df-sealed-backdrop,rgba(0,0,0,.45))}
@media (min-width:640px){dialog[part~=dialog]{inset:0!important;margin:auto!important;width:min(560px,calc(100% - 32px))!important;border-radius:var(--df-sealed-radius,16px)}}
[part~=form]{display:grid!important;gap:0;padding:0}
[part~=head]{display:flex!important;align-items:center;gap:14px;padding:20px 20px 16px;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}
[part~=thumb]{width:52px;height:52px;flex:none;object-fit:cover;border-radius:var(--df-sealed-radius,10px)}
[part~=title] [part~=lead]{display:block!important;${muted};font-size:max(12px,.8em)!important;font-weight:400}
[part~=title] [part~=product]{display:block!important}
[part~=close]{flex:none;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:color-mix(in srgb,currentColor 7%,transparent);color:inherit;font:inherit;cursor:pointer}
[part~=body]{display:grid!important;gap:22px;padding:20px}
[part~=panel]{display:grid!important;gap:16px;flex:1 0 100%;width:100%;min-width:0;order:-1;box-sizing:border-box;padding:20px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:var(--df-sealed-radius,10px);background:color-mix(in srgb,currentColor 2%,transparent)}
[part~=title]{flex:1;min-width:0;font-size:max(17px,1.2em)!important;font-weight:700}
[part~=question]{display:grid!important;gap:10px;border:0;padding:0;margin:0;min-width:0}
[part~=label]{display:flex!important;justify-content:space-between;align-items:baseline;gap:12px;width:100%;font-weight:700;font-size:max(15px,1.05em)!important;padding:0 0 2px}
[part~=hint],[part~=rule]{${muted};font-size:max(12px,.875em)!important;margin:0}
[part~=label] [part~=rule]{font-weight:400;font-size:max(12px,.8em)!important}
[part~=choice]{display:flex!important;align-items:center;gap:12px;min-height:44px;box-sizing:border-box;padding:10px 14px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:var(--df-sealed-radius,12px);background:var(--df-sealed-surface,transparent);cursor:pointer}
[part~=choice]:has(input:checked){border-color:var(--df-sealed-accent,currentColor);box-shadow:inset 0 0 0 1px var(--df-sealed-accent,currentColor);background:color-mix(in srgb,var(--df-sealed-accent,currentColor) 3%,transparent)}
[part~=choice]:has(input:checked) [part~=extra]{color:inherit;font-weight:600}
[part~=choice][aria-disabled=true]{${muted};cursor:default}
[part~=choice] input[type=radio],[part~=choice] input[type=checkbox]{width:20px;height:20px;margin:0;flex:none;accent-color:var(--df-sealed-accent,currentColor)}
[part~=name]{flex:1;min-width:0;font-weight:600}
[part~=photo]{width:44px;height:44px;flex:none;object-fit:cover;border-radius:var(--df-sealed-radius,8px)}
[part~=extra]{${muted};white-space:nowrap;font-size:max(13px,.93em)!important}
[part~=count]{display:block!important;text-align:right}
input[type=text],textarea{font:inherit;min-height:44px;padding:10px 12px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:var(--df-sealed-radius,8px);background:transparent;color:inherit;width:100%;box-sizing:border-box}
input[type=number]{font:inherit;width:72px;min-height:44px;padding:0 8px;border:1px solid currentColor;border-radius:var(--df-sealed-radius,8px);background:transparent;color:inherit}
[part~=error],[part~=problem]{color:var(--df-sealed-error,#b42318);margin:0}
[part~=total]{display:flex!important;justify-content:space-between;gap:16px;margin:0;font-weight:700;font-size:max(15px,1.1em)!important}
[part~=total-working]{display:inline-block!important;width:6em;height:1em;align-self:center;border-radius:4px;background:color-mix(in srgb,currentColor 14%,transparent);animation:df-pulse 1.2s ease-in-out infinite}
@keyframes df-pulse{50%{opacity:.4}}
@media (prefers-reduced-motion:reduce){[part~=total-working]{animation:none}}
[part~=actions]{display:flex!important;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:12px;padding:16px 20px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);background:color-mix(in srgb,currentColor 3%,var(--df-sealed-surface,#fff))}
[part~=actions] [part~=total]{display:grid!important;flex:1;justify-content:start;gap:0;font-size:max(18px,1.25em)!important}
[part~=actions] [part~=total]>span:first-child{${muted};font-size:max(12px,.8em)!important;font-weight:400}
[part~=actions] [part~=button]{border-radius:var(--df-sealed-radius,10px);font-weight:600}
[part~=actions] [part~=button]:not([part~=primary]){border-color:color-mix(in srgb,currentColor 25%,transparent)}
@media (max-width:639px){[part~=actions] [part~=total]{flex:1 0 100%}[part~=actions] [part~=button]{flex:1}}
[part~=clear]{justify-self:start;min-height:24px;padding:0;font:inherit;font-size:max(12px,.875em)!important;border:0;background:transparent;color:inherit;text-decoration:underline;cursor:pointer}
[part~=files]{display:grid!important;gap:6px;list-style:none;padding:0}
[part~=button][part~=primary]{background:var(--df-sealed-accent,currentColor);color:var(--df-sealed-on-accent,#fff);border-color:var(--df-sealed-accent,currentColor);font-weight:600}
:focus-visible,label[part~=button]:has(input:focus-visible),[part~=choice]:has(input:focus-visible){outline:2px solid var(--df-sealed-focus,currentColor)!important;outline-offset:2px!important}
${button}`
