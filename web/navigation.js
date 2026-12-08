// Spatial navigation is opt-in. Native keyboard editing stays with the browser.
function activeDialog() {
  return document.activeElement?.closest("dialog[open]") || document.querySelector("dialog[open]");
}
function moveFocus(dx, dy) {
  const scope = activeDialog() || document;
  const candidates = [
    ...scope.querySelectorAll(
      "button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled),textarea:not(:disabled),summary",
    ),
  ].filter((el) => el.getClientRects().length && !el.matches(":disabled"));
  const active = document.activeElement;
  if (!candidates.includes(active)) {
    candidates[0]?.focus();
    return;
  }
  const a = active.getBoundingClientRect();
  const x = a.x + a.width / 2,
    y = a.y + a.height / 2;
  let best = null,
    score = Infinity;
  for (const el of candidates) {
    if (el === active) continue;
    const b = el.getBoundingClientRect();
    const vx = b.x + b.width / 2 - x,
      vy = b.y + b.height / 2 - y;
    const forward = vx * dx + vy * dy,
      side = Math.abs(vx * dy - vy * dx);
    if (forward < 2 || side > forward * 1.6) continue;
    const cost = forward + 4 * side;
    if (cost < score) {
      best = el;
      score = cost;
    }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
document.addEventListener("keydown", (event) => {
  if (
    document.documentElement.dataset.navigation !== "directional" ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.isComposing
  )
    return;
  if (
    !directions[event.key] ||
    !(event.target instanceof Element) ||
    event.target.matches("select,input:not([type=checkbox]),textarea")
  )
    return;
  event.preventDefault();
  moveFocus(...directions[event.key]);
});

let held = [],
  nextMove = 0,
  editSelect = null,
  padIndex = null;
let padFrame = 0;
function syncPadPolling() {
  cancelAnimationFrame(padFrame);
  held = [];
  padIndex = null;
  editSelect = null;
  if (
    !document.hidden &&
    document.documentElement.dataset.navigation === "directional"
  )
    padFrame = requestAnimationFrame(readPad);
}
function readPad(time) {
  if (
    !document.hidden &&
    document.hasFocus() &&
    document.documentElement.dataset.navigation === "directional" &&
    navigator.getGamepads
  ) {
    let pads = [];
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {}
    const pad = pads.find((p) => p?.mapping === "standard");
    if (pad) {
      const pressed = pad.buttons.map((b) => b.pressed);
      if (pad.index !== padIndex) {
        held = pressed;
        padIndex = pad.index;
      }
      const edge = (i) => pressed[i] && !held[i];
      const el = document.activeElement;
      if (editSelect !== el) editSelect = null;
      if (edge(3) && !activeDialog()) {
        el.dispatchEvent(new Event("fileactions", { bubbles: true }));
      } else if (edge(1)) {
        if (editSelect) editSelect = null;
        else if (activeDialog())
          activeDialog().close();
        else
          document.querySelector("section.active .up:not(:disabled)")?.click();
      } else if (edge(0)) {
        if (el instanceof HTMLSelectElement)
          editSelect = editSelect ? null : el;
        else if (el.matches("a,button,input,textarea,summary")) el.click();
        else moveFocus(0, 1);
      } else {
        const i = [12, 13, 14, 15].find((i) => pressed[i]);
        if (i !== undefined && (edge(i) || time >= nextMove)) {
          const [dx, dy] = [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ][i - 12];
          if (editSelect) {
            el.selectedIndex = Math.max(
              0,
              Math.min(el.length - 1, el.selectedIndex + dy + dx),
            );
            el.dispatchEvent(new Event("change", { bubbles: true }));
          } else moveFocus(dx, dy);
          nextMove = time + (edge(i) ? 380 : 150);
        }
      }
      held = pressed;
    } else {
      padIndex = null;
      held = [];
    }
  } else {
    padIndex = null;
    held = [];
    editSelect = null;
  }
  padFrame = requestAnimationFrame(readPad);
}
document.addEventListener("visibilitychange", syncPadPolling);
document.addEventListener("navigationchange", syncPadPolling);
syncPadPolling();

function selectView() {
  const tools = location.hash === "#tools";
  document.querySelector("#tools").hidden = !tools;
  const tasks = location.hash === "#tasks";
  document.querySelector("#files").hidden = tasks || tools;
  document.querySelector("#tasks").hidden = !tasks;
  for (const link of document.querySelectorAll(".view-switch a")) {
    if (link.hash === (tools ? "#tools" : tasks ? "#tasks" : "#files"))
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", selectView);
selectView();
