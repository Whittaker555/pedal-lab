// ============================================================
// ui.js — bench UI primitives: the modal (native <dialog>) and
// the tab strip. Pure chrome, no pedal knowledge; content
// builders live in modals.js, wiring in main.js.
// ============================================================

let dialogSeq = 0;

// ---- tabs ------------------------------------------------------
// tabs: [{ id, label, html }]. Renders a tablist + panels with
// arrow-key navigation. With a single tab the strip is omitted.
export function tabsHTML(tabs, { idBase = "tabs", active = 0 } = {}) {
  if (!tabs.length) return "";
  if (tabs.length === 1)
    return `<div class="tab-panels"><section class="tab-panel on">${tabs[0].html}</section></div>`;
  const strip = tabs
    .map(
      (t, i) => `<button class="tab ${i === active ? "on" : ""}" role="tab"
        id="${idBase}-tab-${i}" aria-controls="${idBase}-panel-${i}"
        aria-selected="${i === active}" tabindex="${i === active ? 0 : -1}">${t.label}</button>`
    )
    .join("");
  const panels = tabs
    .map(
      (t, i) => `<section class="tab-panel ${i === active ? "on" : ""}" role="tabpanel"
        id="${idBase}-panel-${i}" aria-labelledby="${idBase}-tab-${i}"
        ${i === active ? "" : "hidden"}>${t.html}</section>`
    )
    .join("");
  return `<div class="tab-strip" role="tablist">${strip}</div>
    <div class="tab-panels">${panels}</div>`;
}

export function wireTabs(root) {
  const list = root.querySelector('[role="tablist"]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle("on", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = root.querySelector(`#${t.getAttribute("aria-controls")}`);
      if (panel) {
        panel.classList.toggle("on", on);
        panel.hidden = !on;
      }
    });
    const panels = root.querySelector(".tab-panels");
    if (panels) panels.scrollTop = 0;
  };
  list.addEventListener("click", (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % tabs.length;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") j = 0;
    if (e.key === "End") j = tabs.length - 1;
    if (j === null) return;
    e.preventDefault();
    tabs[j].focus();
    select(tabs[j]);
  });
}

// ---- modal -----------------------------------------------------
// openModal({ className, accent, headHTML, tabs, bodyHTML, footHTML })
// Returns the <dialog>; re-render content via dlg.setContent(opts).
export function openModal(opts) {
  // one modal at a time — closing the old one first keeps focus sane
  document.querySelectorAll("dialog.modal").forEach((d) => d.close());

  const dlg = document.createElement("dialog");
  dlg.className = `modal ${opts.className || ""}`;
  const idBase = `dlg${++dialogSeq}`;

  const render = (o) => {
    if (o.accent) dlg.style.setProperty("--fam", o.accent);
    dlg.innerHTML = `<div class="modal-frame">
      <button class="modal-x" aria-label="Close">
        <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
      ${o.headHTML || ""}
      ${o.tabs ? tabsHTML(o.tabs, { idBase, active: o.activeTab || 0 }) : `<div class="tab-panels"><section class="tab-panel on">${o.bodyHTML || ""}</section></div>`}
      ${o.footHTML ? `<footer class="modal-foot">${o.footHTML}</footer>` : ""}
    </div>`;
    dlg.querySelector(".modal-x").addEventListener("click", () => dlg.close());
    if (dlg.querySelector("#modalTitle")) dlg.setAttribute("aria-labelledby", "modalTitle");
    wireTabs(dlg);
  };

  render(opts);
  dlg.setContent = render;

  // click on the backdrop (outside the frame) closes
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
  dlg.addEventListener("close", () => {
    dlg.classList.add("closing");
    setTimeout(() => dlg.remove(), 180);
  });

  document.body.appendChild(dlg);
  dlg.showModal();
  return dlg;
}
