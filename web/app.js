import { initBackup } from "./backup.js";
import { initStorageManager } from "./storage-manager.js";
import { tr, localize, language, prefs } from "./i18n.js";
import { initSettings } from "./settings.js";
import "./navigation.js";
// Older console WebViews expose append() but lack replaceChildren().
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...children) {
    this.textContent = "";
    this.append(...children);
  };
}
const $ = (root, selector) => root.querySelector(selector);
const notice = document.querySelector("#notice");
const panes = [];
const join = (...parts) => parts.filter(Boolean).join("/");
const local = "/";
let localStart = "data";
const message = (error) => error.message || String(error);

async function rc(method, body = {}) {
  try {
    return await request(method, body);
  } catch (error) {
    if (error instanceof TypeError || error.name === "TimeoutError") {
      if (!reconnecting) reconnect();
    }
    throw error;
  }
}

let reconnecting = false;
async function reconnect() {
  reconnecting = true;
  const banner = document.querySelector("#connection-status");
  banner.textContent = tr("正在检查服务连接…");
  banner.hidden = false;
  for (;;) {
    try {
      const { pid } = await request("core/pid", {});
      if (pid > 0) break;
    } catch {
      // Retry only the read-only probe. A write may already have succeeded.
    }
    banner.textContent = tr("服务无响应，正在重连…");
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  banner.hidden = true;
  reconnecting = false;
  if (!storageReady) {
    loadStorage();
  } else {
    for (const pane of panes) {
      if (!pane.ready && $(pane.el, ".list-loading").hidden) list(pane);
    }
  }
  refreshTasks();
}

async function request(method, body) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timeout = method === "core/pid" ? 3000 :
    ["ps5/tasks/list", "ps5/settings/get", "config/listremotes"].includes(method)
      ? 10000 : 120000;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(tr("请求超时，请检查操作结果"));
      error.name = "TimeoutError";
      reject(error);
      controller?.abort();
    }, timeout);
  });
  async function send() {
    const response = await fetch("/" + method, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw Error(detail.error || "HTTP " + response.status);
    }
    return response.json();
  }
  try {
    return await Promise.race([send(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

function size(bytes) {
  if (bytes < 0) return "—";
  if (bytes < 1024) return bytes + " B";
  const unit = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024)));
  return (
    (bytes / 1024 ** unit).toFixed(1) +
    " " +
    ["B", "KiB", "MiB", "GiB", "TiB"][unit]
  );
}

function mediaURL(p, item) {
  return "/ps5/media?" + new URLSearchParams({ fs: p.fs, remote: item.Path });
}
const viewer = document.querySelector("#viewer");
viewer.addEventListener("close", () => {
  preview.sequence++;
  const media = viewer.querySelector("#media-preview").firstElementChild;
  if (media) {
    media.onerror = null;
    media.removeAttribute("src");
    if (media.load) media.load();
    media.remove();
  }
});
async function preview(p, item) {
  const dialog = document.querySelector("#viewer");
  $(dialog, "h2").textContent = item.Name;
  $(dialog, "p").textContent =
    size(item.Size) + " · " + new Date(item.ModTime).toLocaleString(language);
  const content = $(dialog, "pre");
  content.textContent = tr("正在读取…");
  const request = ++preview.sequence;
  dialog.showModal();
  const ext = item.Name.toLowerCase().split(".").pop();
  const tag = ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)
    ? "img"
    : ["mp4", "m4v", "mov", "webm"].includes(ext)
      ? "video"
      : ["mp3", "m4a", "wav", "ogg"].includes(ext)
        ? "audio"
        : "";
  content.hidden = Boolean(tag);
  if (tag) {
    const media = document.createElement(tag);
    if (tag === "img") media.alt = item.Name;
    else {
      media.controls = true;
      media.preload = "metadata";
      media.tabIndex = 0;
      media.setAttribute("playsinline", "");
    }
    media.onerror = () => {
      if (preview.sequence === request) {
        content.hidden = false;
        content.textContent = tr("无法读取媒体或设备不支持此格式。");
      }
    };
    dialog.querySelector("#media-preview").replaceChildren(media);
    media.src = mediaURL(p, item);
    return;
  }
  try {
    const result = await rc("ps5/preview", { fs: p.fs, remote: item.Path });
    if (request === preview.sequence)
      content.textContent = result.binary
        ? tr("二进制文件，无文本预览。")
        : result.text + (result.truncated ? "\n" + tr("…仅显示前 64 KiB") : "");
  } catch (error) {
    if (request === preview.sequence) content.textContent = message(error);
  }
}
preview.sequence = 0;

function updateButtons() {
  for (const p of panes) {
    const other = panes.find((x) => x !== p);
    $(p.el, "footer span").textContent = p.selected.size
      ? tr("已选 {0} 项", p.selected.size)
      : tr("{0} 项", p.items.length);
    const count = p.selected.size;
    $(p.el, ".more").disabled = !count || !p.ready || p.busy;
    const side = p === panes[0] ? tr("右侧") : tr("左侧");
    $(p.el, ".copy").textContent = tr("复制到{0}", side);
    $(p.el, 'footer [data-op="move"]').textContent = tr("移动到{0}", side);
    $(p.el, ".destination").textContent = other
      ? tr("目标") + " · " + side + " · " + other.fs + other.path
      : "";
    for (const button of p.el.querySelectorAll("[data-op]")) {
      const op = button.dataset.op;
      button.disabled =
        !p.ready ||
        p.busy ||
        (op === "rename" && count !== 1) ||
        (["move", "delete"].includes(op) && !count) ||
        (op === "move" && (!other?.ready || other.busy));
    }
    $(p.el, ".copy").disabled =
      p.busy ||
      other?.busy ||
      !p.selected.size ||
      !p.ready ||
      !other?.ready ||
      copying;
  }
}

function renderDiskSpace(p) {
  const label = $(p.el, ".disk-space");
  label.hidden = !p.capacity;
  label.textContent = p.capacity
    ? tr("可用 {0} / 总容量 {1}", size(p.capacity.free), size(p.capacity.total))
    : "";
}

async function readDiskSpace(p, sequence) {
  try {
    const usage = await rc("operations/about", { fs: "/" + p.path });
    if (p.sequence !== sequence) return;
    if ([usage.free, usage.total].every((value) => Number.isFinite(value) && value >= 0)) {
      p.capacity = usage;
      renderDiskSpace(p);
    }
  } catch {
    // Some mounts allow directory listing but cannot report capacity.
  }
}

async function list(p) {
  const seq = ++p.sequence;
  p.capacity = null;
  renderDiskSpace(p);
  if (p.fs === local) readDiskSpace(p, seq);
  p.ready = false;
  p.selected.clear();
  p.items = [];
  const area = $(p.el, ".list");
  const oldFocus = area.contains(document.activeElement)
    ? document.activeElement
    : null;
  const oldPath = oldFocus?.closest(".row")?.dataset.path;
  const loading = $(p.el, ".list-loading");
  loading.hidden = false;
  area.setAttribute("aria-busy", "true");
  area.inert = true;
  $(p.el, "code").textContent = p.fs + p.path;
  $(p.el, ".up").disabled = !p.path;
  updateButtons();
  try {
    const { list: items } = await rc("operations/list", {
      fs: p.fs,
      remote: p.path,
    });
    if (seq !== p.sequence) return;
    p.items = (items || []).sort(
      (a, b) =>
        Number(b.IsDir) - Number(a.IsDir) ||
        a.Name.localeCompare(b.Name, language),
    );
    const rows = document.createDocumentFragment();
    for (const item of p.items) {
      const row = document.createElement("div");
      row.className = "row";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.setAttribute("aria-label", tr("选择") + " " + item.Name);
      check.onchange = () => {
        if (check.checked) p.selected.add(item);
        else p.selected.delete(item);
        updateButtons();
      };
      const open = document.createElement("button");
      const ns = "http://www.w3.org/2000/svg";
      const icon = document.createElementNS(ns, "svg");
      icon.setAttribute("class", item.IsDir ? "icon folder" : "icon file");
      icon.setAttribute("aria-hidden", "true");
      const use = document.createElementNS(ns, "use");
      use.setAttribute("href", item.IsDir ? "#i-folder" : "#i-file");
      icon.append(use);
      open.append(icon, item.Name);
      open.onclick = () => {
        if (item.IsDir) {
          p.path = item.Path;
          list(p);
        } else preview(p, item);
      };
      const detail = document.createElement("small");
      detail.textContent = item.IsDir ? tr("目录") : size(item.Size);
      const hit = document.createElement("label");
      hit.className = "check-hit";
      hit.append(check);
      row.dataset.path = item.Path;
      row.append(hit, open, detail);
      rows.append(row);
    }
    if (!p.items.length) rows.append(tr("此目录为空"));
    area.replaceChildren(rows);
    area.inert = false;
    if (
      oldFocus &&
      document.activeElement === document.body &&
      !document.querySelector("dialog[open]")
    ) {
      const row =
        Array.from(area.children).find((el) => el.dataset.path === oldPath) ||
        area.firstElementChild;
      (
        row?.querySelector(oldFocus.matches("input") ? "input" : "button") ||
        $(p.el, ".refresh")
      ).focus();
    }
    p.ready = true;
  } catch (error) {
    if (seq === p.sequence)
      area.textContent = tr("读取失败") + ": " + message(error);
  }
  if (seq === p.sequence) {
    area.inert = false;
    area.setAttribute("aria-busy", "false");
    loading.hidden = true;
  }
  updateButtons();
}

function fileQuestion(title, initial, transfer = false) {
  const box = document.querySelector("#file-question"),
    field = box.querySelector("input");
  box.querySelector("label span").textContent = title;
  field.hidden = initial === undefined;
  field.value = initial ?? "";
  const conflict = box.querySelector("#conflict-option");
  conflict.hidden = !transfer;
  conflict.querySelector("input").checked = false;
  box.returnValue = "cancel";
  box.showModal();
  if (!field.hidden) {
    field.focus();
    field.select();
  } else box.querySelector('[value="cancel"]').focus();
  return new Promise((resolve) =>
    box.addEventListener(
      "close",
      () =>
        resolve(
          box.returnValue === "ok"
            ? transfer
              ? { overwrite: conflict.querySelector("input").checked }
              : initial === undefined
                ? true
                : field.value
            : null,
        ),
      { once: true },
    ),
  );
}

function openFileMenu(p, other, row) {
  if (!p.ready || p.busy || document.querySelector("dialog[open]")) return;
  if (row) {
    const item = p.items.find((i) => i.Path === row.dataset.path);
    if (!item) return;
    if (!p.selected.has(item)) {
      p.selected.clear();
      p.selected.add(item);
      for (const r of p.el.querySelectorAll(".row"))
        r.querySelector("input").checked = r === row;
      updateButtons();
    }
  }
  if (!p.selected.size) return;
  const menu = document.querySelector("#file-menu");
  menu.querySelector("h2").textContent =
    p.selected.size === 1
      ? [...p.selected][0].Name
      : tr("已选 {0} 项", p.selected.size);
  for (const btn of menu.querySelectorAll("[data-action]")) {
    const op = btn.dataset.action;
    btn.disabled =
      (op === "rename" && p.selected.size !== 1) ||
      (["copy", "move"].includes(op) &&
        !other.el.hidden &&
        (!other.ready || other.busy));
    btn.onclick = () => {
      menu.close();
      manageFiles(p, other, op);
    };
  }
  menu.showModal();
}
let copying = false;
const fsPath = (fs, path) => fs + path;
async function copy(p, dst, kind = "copy") {
  const items = [...p.selected];
  const target = { fs: dst.fs, path: dst.path };
  const source = p.fs;
  if (
    source === target.fs &&
    items.some((item) => {
      const dest = join(target.path, item.Name);
      return (
        dest === item.Path || (item.IsDir && dest.startsWith(item.Path + "/"))
      );
    })
  ) {
    notice.textContent = tr("请选择其他目标目录。");
    return;
  }
  const policy = await fileQuestion(
    tr(
      kind === "move" ? "将 {0} 项移动到 {1}？" : "复制 {0} 项到 {1}？",
      items.length,
      fsPath(target.fs, target.path),
    ),
    undefined,
    true,
  );
  if (!policy) return;
  copying = true;
  updateButtons();
  try {
    await rc("ps5/tasks/add", {
      kind,
      overwrite: policy.overwrite,
      srcFs: source,
      dstFs: target.fs,
      targetDir: target.path,
      items: items.map((item) => ({ Path: item.Path, Dir: item.IsDir })),
    });
    notice.textContent = tr("已加入 {0} 个传输任务。", items.length);
    await list(p);
    await refreshTasks();
  } catch (error) {
    notice.textContent = message(error);
  } finally {
    copying = false;
    updateButtons();
  }
}

const statuses = {
  cancelled: "已取消",
  skipped: "已跳过同名项",
  queued: "排队中",
  "rest-paused": "休眠暂停 · 等待原存储",
  running: "复制中",
  done: "已完成",
  failed: "失败",
  interrupted: "已中断",
};
const waitLabels = {
  "remote-missing": "存储配置已移除",
  "entry-missing": "文件或目录不存在",
  "auth-required": "请检查存储授权或访问权限",
  "remote-unavailable": "网盘暂不可达，正在重试",
  "usb-missing": "等待原 USB 盘接入",
  "usb-wrong": "当前 USB 盘与原盘不符",
  "usb-unverified": "无法验证 USB 卷标记",
  "path-unavailable": "路径暂不可用",
  changed: "存储身份需要确认",
  unverified: "无法验证原存储",
};

function appendWaitReasons(row, task) {
  for (const side of ["source", "target"]) {
    const source = side === "source";
    const reason = source ? task.SourceWait : task.TargetWait;
    if (!waitLabels[reason]) continue;
    const label = tr(source ? "源" : "目标");
    const location = source
      ? task.Source + task.Item.Path
      : task.Destination + task.TargetDir;
    const line = document.createElement("small");
    line.textContent =
      label + " · " + location + " · " + tr(waitLabels[reason]);
    row.append(line);
    if (["auth-required", "remote-missing"].includes(reason)) {
      const button = document.createElement("button");
      button.textContent = tr("管理存储");
      button.onclick = () => document.querySelector("#manage-storage").click();
      row.append(button);
    }
    if (reason !== "changed" || task.Status !== "rest-paused") continue;
    const button = document.createElement("button");
    button.textContent = label + " · " + tr("确认使用当前存储");
    button.dataset.retry = task.ID + "-" + side;
    button.onclick = async () => {
      if (
        !(await fileQuestion(
          tr("确认将任务的{0}设为 {1} 并继续？", label, location),
        ))
      )
        return;
      try {
        await rc("ps5/tasks/confirm-storage", {
          id: task.ID,
          side,
          candidate: source ? task.SourceCandidate : task.TargetCandidate,
        });
      } catch (error) {
        notice.textContent = message(error);
      }
      await refreshTasks();
    };
    row.append(button);
  }
}
let lastTasks = new Map();
let readingTasks = false;
const pendingRetries = new Set();
async function retryCopy(id, button) {
  if (pendingRetries.has(id)) return;
  pendingRetries.add(id);
  button.disabled = true;
  try {
    await rc("ps5/tasks/retry", { id });
    notice.textContent = tr("已重新排队");
  } catch (error) {
    notice.textContent = message(error);
  } finally {
    pendingRetries.delete(id);
    await refreshTasks();
  }
}
let historyLimit = 50;
const renderKeys = new Map();
document.querySelector("#older-tasks").onclick = () => {
  historyLimit += 50;
  refreshTasks();
};
document.querySelector("#clear-completed").onclick = async () => {
  if (!(await fileQuestion(tr("清除已完成") + "?"))) return;
  try {
    await rc("ps5/tasks/clear-completed");
    await refreshTasks();
  } catch (error) {
    document.querySelector("#task-error").textContent = message(error);
  }
};
async function refreshTasks() {
  if (readingTasks || reconnecting) return;
  readingTasks = true;
  const area = document.querySelector("#task-list");
  try {
    const { tasks, total } = await rc("ps5/tasks/list", {
      limit: historyLimit,
    });
    document.querySelector("#older-tasks").hidden = !(total > tasks.length);
    const existing = new Map(
      Array.from(area.children, (node) => [node.dataset.id, node]),
    );
    if (!area.children.length) area.textContent = "";
    const focused = document.activeElement?.dataset.retry;
    let previous = null;
    const changed = new Set();
    for (const t of tasks) {
      const key = JSON.stringify([language, t]);
      const old = existing.get(t.ID);
      existing.delete(t.ID);
      if (old && renderKeys.get(t.ID) === key) {
        previous = old;
        continue;
      }
      const row = document.createElement("article");
      row.dataset.id = t.ID;
      renderKeys.set(t.ID, key);
      const title = document.createElement("strong");
      title.textContent =
        tr(
          { restore: "恢复存档",backup: "存档备份", move: "移动", upload: "上传", download: "下载", copy: "复制" }[
            t.Kind
          ] || "复制",
        ) +
        " · " +
        t.Item.Path.split("/").pop() +
        " · " +
        tr(statuses[t.Status] || t.Status);
      const paths = document.createElement("small");
      paths.textContent =
        t.Source +
        t.Item.Path +
        " → " +
        t.Destination +
        (t.Archive || (["backup","restore"].includes(t.Kind) ? t.TargetDir : join(t.TargetDir, t.Item.Path.split("/").pop())));
      const bar = document.createElement("progress");
      bar.max = 100;
      const completed = t.Status === "done";
      if (completed) bar.value = 100;
      else if (t.Total > 0)
        bar.value = Math.min(100, (100 * t.Bytes) / t.Total);
      else if (t.Status !== "running") bar.value = 0;
      bar.setAttribute("aria-label", title.textContent);
      const detail = document.createElement("span");
      const percent = completed
        ? "100%"
        : t.Total > 0
          ? Math.floor(bar.value) + "%"
          : "";
      detail.textContent = [
        t.Kind === "backup" && t.Status === "running" ? tr(t.BackupStage === "upload" ? "上传" : "正在打包") : "",
        percent,
        size(t.Bytes) + (t.Total ? " / " + size(t.Total) : ""),
        t.Status === "running" ? size(t.Speed) + "/s" : "",
        t.Kind === "upload" &&
        t.Status === "running" &&
        t.Total > 0 &&
        t.Bytes >= t.Total
          ? tr("等待存储确认")
          : "",
        t.Error,
      ]
        .filter(Boolean)
        .join(" · ");
      row.dataset.status = t.Status;
      row.append(title, paths, bar, detail);
      if (["rest-paused", "failed"].includes(t.Status))
        appendWaitReasons(row, t);
      if (
        !["upload","restore"].includes(t.Kind) &&
        (t.Status === "failed" || t.Status === "interrupted")
      ) {
        const retry = document.createElement("button");
        retry.dataset.retry = t.ID;
        retry.textContent = tr(t.RetryID ? "已重新排队" : "重试");
        retry.disabled = Boolean(t.RetryID) || pendingRetries.has(t.ID);
        retry.onclick = () => retryCopy(t.ID, retry);
        row.append(retry);
      }
      if (["queued", "running", "rest-paused"].includes(t.Status)) {
        const button = document.createElement("button");
        button.dataset.retry = t.ID + "-cancel";
        button.textContent = tr("取消");
        button.onclick = async () => {
          if (!(await fileQuestion(tr("取消") + " · " + t.Item.Path + "?")))
            return;
          try {
            await rc("ps5/tasks/cancel", { id: t.ID });
            await refreshTasks();
          } catch (error) {
            document.querySelector("#task-error").textContent = message(error);
          }
        };
        row.append(button);
      }
      for (const [label, files] of [
        ["已跳过同名项", t.Skipped],
        ["失败", t.Failed],
      ]) {
        if (files?.length) {
          const box = document.createElement("details"),
            summary = document.createElement("summary");
          summary.textContent = tr(label) + " · " + files.length;
          box.append(summary);
          for (const name of files) {
            const entry = document.createElement("div");
            entry.textContent = name;
            box.append(entry);
          }
          row.append(box);
        }
      }
      if (old) old.replaceWith(row);
      else
        area.insertBefore(
          row,
          previous ? previous.nextSibling : area.firstChild,
        );
      previous = row;
      if (
        ["done", "skipped", "failed", "cancelled"].includes(t.Status) &&
        lastTasks.get(t.ID) !== t.Status
      ) {
        for (const pane of panes)
          if (
            (pane.fs === t.Destination && pane.path === t.TargetDir) ||
            (t.Kind === "move" &&
              pane.fs === t.Source &&
              pane.path === t.Item.Path.split("/").slice(0, -1).join("/"))
          )
            changed.add(pane);
      }
    }
    for (const [id, node] of existing) {
      if (["running", "queued"].includes(lastTasks.get(id)))
        panes.forEach((p) => changed.add(p));
      node.remove();
      renderKeys.delete(id);
    }
    if (focused)
      Array.from(area.querySelectorAll("button:enabled"))
        .find((b) => b.dataset.retry === focused)
        ?.focus({ preventScroll: true });
    if (!tasks.length) area.textContent = tr("暂无传输任务");
    lastTasks = new Map(tasks.map((t) => [t.ID, t.Status]));
    for (const pane of changed) await list(pane);
    document.querySelector("#task-error").textContent = "";
  } catch (error) {
    document.querySelector("#task-error").textContent =
      tr("任务列表读取失败") + ": " + message(error);
  } finally {
    readingTasks = false;
  }
}

async function uploadTo(fs, remote, file, overwrite) {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetch(
    "/ps5/tasks/upload?" +
      new URLSearchParams({
        fs,
        remote,
        filename: file.name,
        size: file.size,
        overwrite,
      }),
    { method: "POST", body: form },
  );
  if (!response.ok)
    throw Error((await response.json()).error || response.statusText);
}
async function uploadSelection(p, input) {
  const files = Array.from(input.files);
  input.value = "";
  if (!files.length) return;
  const { fs, path } = p;
  const policy = await fileQuestion(
    tr("上传") + " · " + fs + path,
    undefined,
    true,
  );
  if (!policy) return;
  p.busy = true;
  updateButtons();
  const failures = [];
  try {
    for (const file of files) {
      try {
        await uploadTo(fs, path, file, policy.overwrite);
      } catch (error) {
        failures.push(file.name + " · " + message(error));
      }
    }
    notice.textContent = [tr("已处理 {0} 项", files.length), ...failures].join(
      " · ",
    );
    await refreshTasks();
  } finally {
    p.busy = false;
    await list(p);
  }
}

async function manageFiles(p, other, op) {
  const source = { fs: p.fs, path: p.path };
  if (op === "move" || op === "copy") {
    if (other.fs === p.fs && other.path === p.path) {
      notice.textContent = tr("请在另一栏打开目标目录。");
      other.el.querySelector(".up").focus();
      return;
    }
    return copy(p, other, op);
  }
  const target = source;
  const items = [...p.selected];
  if (op === "upload") {
    p.el.querySelector(".upload-input").click();
    return;
  }
  let name = "";
  if (op === "mkdir" || op === "rename") {
    const input = await fileQuestion(
      tr(op === "mkdir" ? "新建目录" : "重命名"),
      op === "rename" ? items[0].Name : "",
    );
    if (input === null) return;
    name = input.trim();
    if (!name || name === "." || name === ".." || /[\/\\\x00]/.test(name)) {
      notice.textContent = tr("请输入单个文件名。");
      return;
    }
    if (op === "rename" && name === items[0].Name) return;
  }
  if (
    op === "delete" &&
    !(await fileQuestion(
      tr("删除以下项目及目录内容？") +
        "\n" +
        items.map((i) => i.Name).join("\n"),
    ))
  )
    return;
  p.busy = true;

  updateButtons();
  let processed = 0;
  try {
    if (op === "mkdir") {
      await rc("operations/mkdir", {
        fs: source.fs,
        remote: join(source.path, name),
      });
      processed++;
    } else
      for (const item of items) {
        if (op === "delete") {
          await rc(item.IsDir ? "operations/purge" : "operations/deletefile", {
            fs: source.fs,
            remote: item.Path,
          });
        } else {
          const dest = join(target.path, name || item.Name);
          if (
            source.fs === target.fs &&
            (dest === item.Path ||
              (item.IsDir && dest.startsWith(item.Path + "/")))
          )
            throw Error(tr("请选择其他目标目录。"));
          const existing = await rc("operations/stat", {
            fs: target.fs,
            remote: dest,
          });
          if (existing.item) throw Error(tr("目标已存在") + ": " + dest);
          if (item.IsDir) {
            await rc("sync/move", {
              srcFs: source.fs + item.Path,
              dstFs: target.fs + dest,
              createEmptySrcDirs: true,
              deleteEmptySrcDirs: true,
            });
            // Some backends retain the empty source root after a recursive move.
            const remaining = await rc("operations/stat", {
              fs: source.fs,
              remote: item.Path,
            });
            if (remaining.item)
              await rc("operations/rmdir", {
                fs: source.fs,
                remote: item.Path,
              });
          } else
            await rc("operations/movefile", {
              srcFs: source.fs,
              srcRemote: item.Path,
              dstFs: target.fs,
              dstRemote: dest,
            });
        }
        processed++;
      }
    notice.textContent = tr("已处理 {0} 项", processed);
  } catch (error) {
    notice.textContent =
      tr("已处理 {0} 项", processed) + " · " + message(error);
  } finally {
    p.busy = false;

    await Promise.all(panes.map(list));
  }
}

for (const [index, title] of [tr("左侧"), tr("右侧")].entries()) {
  const el = document
    .querySelector("#pane")
    .content.firstElementChild.cloneNode(true);
  localize(el);
  const p = {
    el,
    fs: local,
    path: localStart,
    items: [],
    selected: new Set(),
    sequence: 0,
    ready: false,
  };
  panes.push(p);
  document.querySelector("#panes").append(el);
  $(el, "h2").textContent = title;
  const activate = () =>
    panes.forEach((panel) => panel.el.classList.toggle("active", panel === p));
  el.addEventListener("focusin", activate);
  el.addEventListener("pointerdown", activate);
  if (!index) activate();
  const upload = el.querySelector(".upload-input");
  upload.onchange = () => uploadSelection(p, upload);
  for (const button of el.querySelectorAll("[data-op]"))
    button.onclick = () => manageFiles(p, panes[1 - index], button.dataset.op);
  const showMenu = (row) => openFileMenu(p, panes[1 - index], row);
  $(el, ".more").onclick = () => showMenu();
  el.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".row");
    if (row) {
      e.preventDefault();
      showMenu(row);
    }
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      showMenu(e.target.closest(".row"));
    }
  });
  el.addEventListener("fileactions", (e) => showMenu(e.target.closest(".row")));
  $(el, ".copy").onclick = () => manageFiles(p, panes[1 - index], "copy");
  $(el, ".refresh").onclick = () => list(p);
  $(el, ".up").onclick = () => {
    p.path = p.path.split("/").slice(0, -1).join("/");
    list(p);
  };
  $(el, ".storage").onchange = (event) => {
    p.fs = event.target.value;
    prefs.setItem("ps5-storage-" + index, p.fs);
    p.path = p.fs === local ? localStart : "";
    list(p);
  };
}

async function storage(initial = false) {
  if (initial) {
    const { localDirectory } = await rc("ps5/settings/get");
    localStart = localDirectory.replace(/^\/+/, "");
    panes.forEach((p) => {
      p.path = localStart;
    });
  }
  const { remotes } = await rc("config/listremotes");
  for (const [i, p] of panes.entries()) {
    const select = $(p.el, ".storage");
    select.replaceChildren(
      new Option(tr("本地文件系统"), local),
      ...(remotes || []).map((name) => new Option(name, name + ":")),
    );
    if (initial) {
      p.fs = prefs.getItem("ps5-storage-" + i) || local;
      p.path = p.fs === local ? localStart : "";
    }
    if (p.fs !== local && !(remotes || []).includes(p.fs.slice(0, -1))) {
      p.fs = local;
      p.path = localStart;
    }
    prefs.setItem("ps5-storage-" + i, p.fs);
    select.value = p.fs;
  }
}

const dialog = document.querySelector("#config");
const form = $(dialog, "form");
const fields = form.elements;
for (const btn of document.querySelectorAll(".close"))
  btn.onclick = () => btn.closest("dialog").close();
let catalog = null;
let pending = null;
let submitting = false;
const step = $(form, "#backend-step");
const submitConfig = $(form, ".primary");
document.querySelector("#add").onclick = async () => {
  document.querySelector("#storage-manager").close();
  dialog.showModal();
  if (catalog || fields.providerSearch.disabled) return;
  fields.providerSearch.disabled = toggle.disabled = true;
  submitConfig.disabled = true;
  try {
    const { providers } = await rc("config/providers");
    catalog = providers
      .filter((p) => !p.Hide)
      .sort((a, b) => a.Name.localeCompare(b.Name));
    filterProviders("webdav");
  } catch (error) {
    $(form, "output").textContent = message(error);
  } finally {
    fields.providerSearch.disabled = toggle.disabled = false;
    submitConfig.disabled = !fields.type.value;
  }
};
const picker = form.querySelector("#provider-picker");
const toggle = picker.querySelector("button");
const filterProviders = bindChoicePicker(
  picker,
  () => catalog,
  false,
  (value) => {
    fields.type.value = value;
    submitConfig.disabled = !value;
    switchType();
  },
);
function bindChoicePicker(picker, options, custom, onChange) {
  const query = picker.querySelector('[role="combobox"]');
  const toggle = picker.querySelector("button");
  const results = picker.querySelector('[role="listbox"]');
  let committed = "";
  function closePicker(value = committed) {
    committed = value;
    results.hidden = true;
    query.setAttribute("aria-expanded", "false");
    query.value = committed;
    onChange(committed);
  }
  function filterProviders(selected) {
    committed = selected;
    closePicker();
  }
  function showProviders(term = "") {
    if (query.disabled || !options()) return;
    const words = term.trim().toLowerCase().split(/\s+/);
    const matches = options().filter((p) =>
      words.every((w) =>
        (p.Name + " " + p.Description).toLowerCase().includes(w),
      ),
    );
    results.replaceChildren();
    for (const p of matches) {
      const row = document.createElement("button");
      row.type = "button";
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(p.Name === committed));
      const label = document.createElement("strong");
      label.textContent = p.Name || "—";
      const detail = document.createElement("span");
      detail.textContent = p.Description;
      row.append(label, detail);
      row.onclick = () => {
        filterProviders(p.Name);
        query.focus();
      };
      results.append(row);
    }
    if (!matches.length) results.textContent = tr("没有匹配的类型");
    results.hidden = false;
    query.setAttribute("aria-expanded", "true");
    results.scrollTop = 0;
  }
  query.onclick = () => {
    if (results.hidden) {
      showProviders();
      query.select();
    }
  };
  toggle.onclick = () => {
    if (results.hidden) {
      query.focus();
      query.select();
      showProviders();
    } else closePicker();
  };
  query.oninput = () => {
    showProviders(query.value);
    if (custom) committed = query.value;
  };
  picker.onfocusout = (e) => {
    if (!picker.contains(e.relatedTarget) && !results.hidden) closePicker();
  };
  picker.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape" && !results.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closePicker();
      query.focus();
      return;
    }
    if (e.target === query && e.key === "Enter") {
      e.preventDefault();
      if (results.hidden) showProviders();
      else if (custom && !results.querySelector("button"))
        closePicker(query.value);
      else results.querySelector("button")?.click();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (results.hidden) showProviders();
    const rows = [...results.querySelectorAll("button")];
    const i = rows.indexOf(document.activeElement);
    rows[
      Math.max(
        0,
        Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
      )
    ]?.focus();
  };
  return filterProviders;
}
function switchType() {
  const type = fields.type.value;
  const ssh = type === "sftp",
    drive = type === "drive",
    dav = type === "webdav";
  $(form, "#ssh").hidden = !ssh;
  $(form, "#drive").hidden = !drive;
  $(form, "#drive").disabled = !drive;
  $(form, "#account").hidden = !(ssh || dav);
  $(form, "#endpoint").hidden = !dav;
  fields.url.disabled = !dav;
  fields.host.required = ssh;
  step.hidden = ssh || drive || dav;
  submitConfig.textContent = tr(step.hidden ? "创建配置" : "开始配置");
  step.textContent = step.hidden
    ? ""
    : tr(
        type
          ? "填写配置名称后，选择「开始配置」在此逐项填写。"
          : "没有匹配的类型",
      );
}
function askBackend(result) {
  pending = result;
  toggle.disabled = true;
  fields.providerSearch.disabled =
    fields.type.disabled =
    fields.namedItem("name").readOnly =
      true;
  for (const group of ["#ssh", "#drive", "#account", "#endpoint"])
    $(form, group).hidden = true;
  step.hidden = false;
  const option = result.Option;
  const label = document.createElement("label");
  label.textContent = option.Name;
  const help = document.createElement("p");
  help.style.whiteSpace = "pre-wrap";
  help.textContent = option.Help;
  const choices = option.Examples || [];
  if (option.Type === "bool" && !choices.length)
    choices.push({ Value: "false" }, { Value: "true" });
  const fixed = (option.Exclusive || option.Type === "bool") && choices.length;
  const fallback =
    option.Name === "config_is_local" ? "false" : (option.DefaultStr ?? "");
  let answer;
  if (choices.length) {
    const wrapper = picker.cloneNode(true);
    wrapper.removeAttribute("id");
    wrapper.className = "choice-picker";
    wrapper.querySelector('input[type="hidden"]').remove();
    const caption = wrapper.querySelector("label");
    caption.htmlFor = "backend-answer";
    caption.textContent = option.Name;
    answer = wrapper.querySelector('[role="combobox"]');
    answer.id = "backend-answer";
    answer.disabled = false;
    const menu = wrapper.querySelector('[role="listbox"]');
    menu.id = "backend-options";
    menu.replaceChildren();
    menu.setAttribute("aria-label", option.Name);
    const trigger = wrapper.querySelector("button");
    trigger.removeAttribute("id");
    trigger.disabled = false;
    trigger.setAttribute("aria-label", option.Name);
    for (const el of [trigger, answer])
      el.setAttribute("aria-controls", menu.id);
    const items = choices.map((c) => ({
      Name: c.Value,
      Description: c.Help || "",
    }));
    if (!option.Required && !items.some((x) => x.Name === ""))
      items.unshift({ Name: "", Description: "" });
    bindChoicePicker(
      wrapper,
      () => items,
      !fixed,
      () => {},
    )(fallback);
    step.replaceChildren(help, wrapper);
  } else {
    answer = document.createElement("input");
    label.append(answer);
    step.replaceChildren(help, label);
  }
  answer.type =
    option.IsPassword || option.Sensitive || option.Name === "config_token"
      ? "password"
      : "text";
  answer.autocomplete = "off";
  answer.name = "backendAnswer";
  answer.required = option.Required && !fallback;
  answer.value = fallback;
  $(form, "output").textContent = result.Error || "";
  submitConfig.textContent = tr("继续");
  answer.focus();
}
fields.type.onchange = switchType;
switchType();
dialog.addEventListener("cancel", (event) => {
  if (submitting) event.preventDefault();
});
dialog.onclose = () => {
  if (pending) return;
  form.reset();
  toggle.disabled = false;
  if (catalog) filterProviders("webdav");
  fields.providerSearch.disabled =
    fields.type.disabled =
    fields.namedItem("name").readOnly =
      false;
  submitConfig.textContent = tr("创建配置");
  $(form, "output").textContent = "";
  switchType();
};
form.onsubmit = async (event) => {
  event.preventDefault();
  const submit = $(form, ".primary");
  submitting = true;
  submit.disabled = true;
  $(form, ".close").disabled = true;
  try {
    const name = fields.namedItem("name").value.trim();
    let result;
    if (pending) {
      let answer = fields.backendAnswer.value;
      if (
        pending.Option.IsPassword &&
        answer &&
        answer !== pending.Option.DefaultStr
      ) {
        answer = (await rc("core/obscure", { clear: answer })).obscured;
      }
      result = await rc("config/create", {
        name,
        type: fields.type.value,
        parameters: {},
        opt: {
          nonInteractive: true,
          continue: true,
          state: pending.State,
          result: answer,
        },
      });
    } else {
      const { remotes } = await rc("config/listremotes");
      if ((remotes || []).some((x) => x.toLowerCase() === name.toLowerCase()))
        throw Error(tr("该配置名称已存在。"));
      const type = fields.type.value;
      let parameters;
      if (type === "drive") {
        let token;
        try {
          token = JSON.parse(fields.token.value.trim());
        } catch {
          throw Error(tr("请粘贴 authorize 输出的 JSON 对象。"));
        }
        if (!token?.access_token || !token.refresh_token)
          throw Error(tr("授权结果需要 access_token 和 refresh_token。"));
        parameters = {
          client_id: fields.clientID.value.trim(),
          client_secret: fields.secret.value.trim(),
          token: JSON.stringify(token),
          config_refresh_token: false,
          config_change_team_drive: false,
        };
      } else if (type === "webdav" || type === "sftp") {
        parameters =
          type === "sftp"
            ? {
                host: fields.host.value.trim(),
                port: fields.port.value || "22",
              }
            : { url: fields.url.value.trim(), vendor: "other" };
        parameters.user = fields.user.value;
        parameters.pass = fields.pass.value;
      }
      result = await rc("config/create", {
        name,
        type,
        parameters: parameters || {},
        opt: { obscure: true, nonInteractive: true, all: !parameters },
      });
    }
    if (result.State && result.Error && !result.Option) {
      const error = result.Error;
      result = await rc("config/create", {
        name,
        type: fields.type.value,
        parameters: {},
        opt: {
          nonInteractive: true,
          continue: true,
          state: result.State,
          result: "",
        },
      });
      result.Error = result.Error || error;
    }
    if (result.State && result.Option) {
      askBackend(result);
      return;
    }
    if (result.State || result.Error)
      throw Error(
        result.Error || tr("配置需要继续完成，请使用 rclone config 检查。"),
      );
    pending = null;
    dialog.close();
    await storage();
    notice.textContent = tr("已创建存储 {0}。", name);
  } catch (error) {
    (dialog.open ? $(form, "output") : notice).textContent = message(error);
  } finally {
    submitting = false;
    submit.disabled = false;
    $(form, ".close").disabled = false;
  }
};
let storageReady = false;
async function loadStorage() {
  try {
    await storage(true);
    storageReady = true;
    notice.textContent = "";
    panes.forEach(list);
  } catch (error) {
    notice.textContent = message(error);
  }
}
loadStorage();

refreshTasks();
async function pollTasks() {
  await refreshTasks();
  setTimeout(
    pollTasks,
    document.hidden || document.querySelector("#tasks").hidden ? 10000 : 1500,
  );
}
setTimeout(pollTasks, 1500);
window.addEventListener("hashchange", () => {
  if (location.hash === "#tasks") refreshTasks();
});

initSettings(rc, message, () => {
  panes.forEach((p, i) => {
    renderDiskSpace(p);
    $(p.el, "h2").textContent = tr(i ? "右侧" : "左侧");
  });
  updateButtons();
  refreshTasks();
});

initStorageManager(rc, async () => {
  await storage();
  await Promise.all(panes.map(list));
});

initBackup(rc, fileQuestion);
