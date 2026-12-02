import { tr } from "./i18n.js";

export function initStorageManager(rc, refresh) {
  const dialog = document.querySelector("#storage-manager");
  const list = dialog.querySelector("#remote-list");
  const panel = dialog.querySelector("#code-panel");
  const editor = panel.querySelector("textarea");
  const output = dialog.querySelector("output");
  let original,
    revision,
    generation = 0,
    busy = false;
  const active = (ticket) => dialog.open && ticket === generation;
  function button(label, action) {
    const el = document.createElement("button");
    el.textContent = label;
    el.onclick = () => run(action);
    return el;
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    dialog.querySelectorAll("button").forEach((b) => (b.disabled = true));
    output.textContent = "";
    try {
      await action();
    } catch (e) {
      output.textContent = e.message;
    } finally {
      busy = false;
      dialog.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }
  function clear() {
    generation++;
    original = revision = undefined;
    editor.value = "";
    list.replaceChildren();
  }
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener("close", clear);
  function selectMode(codeMode) {
    list.hidden = codeMode;
    panel.hidden = !codeMode;
    dialog
      .querySelector("#visual-mode")
      .setAttribute("aria-pressed", String(!codeMode));
    dialog
      .querySelector("#code-mode")
      .setAttribute("aria-pressed", String(codeMode));
  }
  async function visual() {
    clear();
    selectMode(false);
    const ticket = generation;
    const { remotes } = await rc("config/listremotes");
    if (!active(ticket)) return;
    for (const name of remotes || []) {
      list.append(
        button(name, async () => {
          const data = await rc("ps5/config/text", { revisionOnly: true });
          const values = await rc("config/get", { name });
          list.replaceChildren();
          const heading = document.createElement("h3");
          heading.textContent = name;
          list.append(heading);
          const inputs = [];
          for (const [key, value] of Object.entries(values)) {
            const label = document.createElement("label");
            label.textContent = key;
            const field = document.createElement("input");
            field.type = /pass|secret|token|key/i.test(key)
              ? "password"
              : "text";
            field.autocomplete = "off";
            field.value = value;
            field.readOnly = key === "type";
            label.append(field);
            list.append(label);
            inputs.push([key, field, value]);
          }
          list.append(
            button(tr("保存配置"), async () => {
              const changes = Object.fromEntries(
                inputs
                  .filter(([, f, v]) => f.value !== v)
                  .map(([k, f]) => [k, f.value]),
              );
              if (Object.keys(changes).length)
                await rc("ps5/config/text", {
                  name,
                  revision: data.revision,
                  changes,
                });
              await refresh();
              await visual();
            }),
          );
          list.append(
            button(tr("删除存储"), async () => {
              if (
                !confirm(
                  tr("移除存储「{0}」的连接配置？远程文件会保留。", name),
                )
              )
                return;
              await rc("config/delete", { name });
              await refresh();
              await visual();
            }),
          );
        }),
      );
    }
    const add = button(tr("新增存储"), () => {
      dialog.close();
      document.querySelector("#add").click();
    });
    add.className = "storage-add";
    list.append(add);
  }
  async function code() {
    clear();
    selectMode(true);
    editor.disabled = true;
    const ticket = generation;
    const data = await rc("ps5/config/text");
    if (!active(ticket)) return;
    original = editor.value = data.text;
    revision = data.revision;
    editor.disabled = false;
    editor.focus();
  }
  function sections(text) {
    return new Set(
      Array.from(text.matchAll(/^\s*\[([^\]\r\n]+)\]\s*$/gm), (m) => m[1]),
    );
  }
  dialog.querySelector("#visual-mode").onclick = () => run(visual);
  dialog.querySelector("#code-mode").onclick = () => {
    if (panel.hidden || revision === undefined) run(code);
  };
  panel.querySelector("#format-ini").onclick = () => {
    if (editor.disabled) return;
    // Only normalize simple assignment delimiters. Quoted keys, comments,
    // section order and the contents of values remain as entered.
    editor.value = editor.value.replace(
      /^([ \t]*[A-Za-z0-9_.-]+)[ \t]*=[ \t]*/gm,
      "$1 = ",
    );
    editor.focus();
  };
  panel.querySelector("#save-code").onclick = () =>
    run(async () => {
      if (revision === undefined || editor.value === original) return;
      const before = sections(original),
        after = sections(editor.value);
      const diff = (x, y) => [...x].filter((k) => !y.has(k)).join(", ") || "—";
      if (
        !confirm(
          tr(
            "替换整个配置？新增：{0}；移除：{1}",
            diff(after, before),
            diff(before, after),
          ),
        )
      )
        return;
      await rc("ps5/config/text", { text: editor.value, revision });
      await refresh();
      await visual();
    });
  document.querySelector("#manage-storage").onclick = () => {
    dialog.showModal();
    run(visual);
  };
}
