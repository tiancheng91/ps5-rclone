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
    dialog.querySelector("#add").hidden = codeMode;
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
              const changes = Object.create(null);
              for (const [key, field, value] of inputs) {
                if (field.value !== value) changes[key] = field.value;
              }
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
  }
  async function code() {
    clear();
    selectMode(true);
    editor.disabled = true;
    const ticket = generation;
    const data = await rc("ps5/config/text");
    if (!active(ticket)) return;
    editor.placeholder = "# [my-nas]\n# type = smb\n# host = nas.example.com";
    original = editor.value = data.text;
    revision = data.revision;
    editor.disabled = false;
    editor.focus();
  }
  function sections(text) {
    const names = new Set();
    for (const line of text.split(/\r?\n/)) {
      const section = /^\s*\[([^\]\r\n]+)\]\s*$/.exec(line);
      if (section) names.add(section[1]);
    }
    return names;
  }
  const picker = panel.querySelector("#config-template");
  picker.onchange = () => {
    const type = picker.value;
    picker.value = "";
    if (busy || revision === undefined || !type) return;
    const password = "# " + tr("密码请填写 rclone obscure 的输出") + "\npass =";
    const examples = {
      s3: "type = s3\nprovider = Minio\nendpoint = https://s3.example.com\naccess_key_id =\nsecret_access_key =",
      smb: "type = smb\nhost = nas.example.com\nuser =\n" + password,
      webdav: "type = webdav\nurl = https://nas.example.com/dav/\nvendor = other\nuser =\n" + password,
    };
    const names = sections(editor.value);
    const base = "my-" + type;
    let name = base;
    for (let n = 2; names.has(name); n++) name = base + "-" + n;
    const separator = editor.value && !editor.value.endsWith("\n\n")
      ? (editor.value.endsWith("\n") ? "\n" : "\n\n") : "";
    editor.value += separator + "[" + name + "]\n" + examples[type] + "\n";
    editor.focus();
    editor.setSelectionRange(editor.value.length, editor.value.length);
    editor.scrollTop = editor.scrollHeight;
  };
  dialog.querySelector("#visual-mode").onclick = () => run(visual);
  dialog.querySelector("#code-mode").onclick = () => {
    if (panel.hidden || revision === undefined) run(code);
  };
  panel.querySelector("#save-code").onclick = () =>
    run(async () => {
      if (revision === undefined || editor.value === original) return;
      const before = sections(original),
        after = sections(editor.value);
      const confirmBox = document.querySelector("#config-confirm");
      const summary = confirmBox.querySelector("ul");
      summary.replaceChildren();
      for (const [label, names, previous] of [
        ["新增连接：{0}", after, before],
        ["移除连接：{0}", before, after],
      ]) {
        const changed = [...names].filter((name) => !previous.has(name));
        if (changed.length) {
          const item = document.createElement("li");
          item.textContent = tr(label, changed.join(", "));
          summary.append(item);
        }
      }
      summary.hidden = !summary.children.length;
      confirmBox.returnValue = "cancel";
      confirmBox.showModal();
      await new Promise((resolve) => confirmBox.addEventListener("close", resolve, { once: true }));
      if (confirmBox.returnValue !== "save") {
        editor.focus();
        return;
      }
      await rc("ps5/config/text", { text: editor.value, revision });
      await refresh();
      await visual();
    });
  document.querySelector("#manage-storage").onclick = () => {
    dialog.showModal();
    run(visual);
  };
}
