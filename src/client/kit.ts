// The parts of lok-design-system's kit.js that this site uses, and only those: menus, dialogs, tabs, buttons
// that ask twice, and tips. They behave as they do there; the rest of the kit never has to be sent.
import { grow } from './motion.ts';

const at = <T extends HTMLElement = HTMLElement>(e: Event, sel: string) => (e.target as Element).closest<T>(sel);

/** Puts a box under what it belongs to, or over it, and inside the window. */
function place(box: HTMLElement, r: DOMRect) {
  const { offsetWidth: w, offsetHeight: h } = box;
  const y = r.bottom + 4 + h > innerHeight - 8 && r.top - 4 - h > 8 ? r.top - 4 - h : r.bottom + 4;
  box.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  box.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
}

// A menu opens beside its button, with focus on what is chosen
document.addEventListener('toggle', (e) => {
  const menu = e.target as HTMLElement;
  if (!menu.matches?.('.lok-menu[popover]')) return;
  const button = document.querySelector(`[popovertarget="${menu.id}"]`);
  const open = (e as ToggleEvent).newState === 'open';
  button?.setAttribute('aria-expanded', String(open));
  if (!open) return;
  if (button) place(menu, button.getBoundingClientRect());
  (menu.querySelector<HTMLElement>('[aria-checked=true]') ?? menu.querySelector<HTMLElement>('.lok-menu-item'))?.focus({ preventScroll: true });
}, true);

document.addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  const menu = step && at(e, '.lok-menu');
  if (menu) {
    const items = [...menu.querySelectorAll<HTMLElement>('.lok-menu-item:not(:disabled)')];
    e.preventDefault();
    items[(items.indexOf(e.target as HTMLElement) + step + items.length) % items.length]!.focus();
  }
  const side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  const strip = side && at(e, '.lok-tabs');
  if (strip) {
    const tabs = [...strip.querySelectorAll<HTMLElement>('.lok-tab')];
    const next = tabs[(tabs.indexOf(e.target as HTMLElement) + side + tabs.length) % tabs.length]!;
    e.preventDefault();
    next.focus();
    next.click();
  }
  const armed = e.key === 'Escape' && at(e, '[data-confirm]');
  if (armed) disarm(armed);
});

// A dialog grows out of its button, and goes back into it
let from: HTMLElement | undefined;
export async function shut(dialog: HTMLDialogElement) {
  if (dialog.classList.contains('x-leaving')) return;
  dialog.classList.add('x-leaving');
  if (from) await grow(dialog, from.getBoundingClientRect(), true);
  dialog.close();
  // Its own way out would show it once more
  requestAnimationFrame(() => dialog.classList.remove('x-leaving'));
}
document.addEventListener('cancel', (e) => {
  if (!(e.target instanceof HTMLDialogElement)) return;
  e.preventDefault();
  void shut(e.target);
}, true);

// A button that asks twice: the first press arms it; leaving it or Escape disarms. The second fires "confirm".
function disarm(b: HTMLElement) {
  if (!b.classList.contains('is-armed')) return;
  b.classList.remove('is-armed');
  b.textContent = b.dataset.label!;
}
document.addEventListener('focusout', (e) => {
  const b = at(e, '[data-confirm]');
  if (b) setTimeout(disarm, 150, b);
});

document.addEventListener('click', (e) => {
  const item = at(e, '.lok-menu[popover] [role=menuitemcheckbox]');
  if (item) {
    item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
    item.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const tab = at(e, '.lok-tab');
  if (tab) {
    for (const t of tab.parentElement!.children as HTMLCollectionOf<HTMLElement>) {
      t.setAttribute('aria-selected', String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')!)!.hidden = t !== tab;
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const other = at(e, '[data-tab]');
  if (other) {
    const to = document.getElementById(`tab-${other.dataset.tab}`)!;
    to.click();
    to.focus({ preventScroll: true });
  }
  const opens = at(e, '[data-dialog]');
  if (opens) {
    const dialog = document.getElementById(opens.dataset.dialog!) as HTMLDialogElement;
    if (dialog.open) return;
    from = opens;
    dialog.showModal();
    dialog.querySelector('.lok-dialog-body')?.scrollTo(0, 0);
    void grow(dialog, opens.getBoundingClientRect());
  }
  const closes = at(e, '[data-close]')?.closest('dialog');
  if (closes) void shut(closes);
  const b = at(e, '[data-confirm]');
  if (!b) return;
  if (b.classList.contains('is-armed')) {
    disarm(b);
    b.dispatchEvent(new Event('confirm', { bubbles: true }));
  } else {
    b.dataset.label = b.textContent!;
    b.textContent = b.dataset.confirm!;
    b.classList.add('is-armed');
  }
});

/** Says what a button does, from its `data-tip`: after half a second at rest, and at once for the keyboard. */
export function tip(b: HTMLElement) {
  let box: HTMLElement | undefined;
  let timer = 0;
  const show = () => {
    if (!box) document.body.append((box = Object.assign(document.createElement('div'), { className: 'lok-tip', popover: 'manual', role: 'tooltip', id: 'lok-tip' })));
    box.textContent = b.dataset.tip!;
    box.showPopover();
    place(box, b.getBoundingClientRect());
    b.setAttribute('aria-describedby', 'lok-tip');
  };
  const hide = () => {
    clearTimeout(timer);
    b.removeAttribute('aria-describedby');
    if (box?.matches(':popover-open')) box.hidePopover();
  };
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') timer = setTimeout(show, 500); });
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) show(); });
  for (const type of ['pointerleave', 'blur', 'click']) b.addEventListener(type, hide);
  b.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
