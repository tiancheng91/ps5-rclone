import { prefs, tr } from "./i18n.js";

function gameInfo(id, title) {
  const info = document.createElement("span");
  info.className = "backup-game-info";
  const primary = document.createElement("strong");
  primary.textContent = id;
  info.append(primary);
  const name = title?.trim();
  if (name && name !== id) {
    const subtitle = document.createElement("span");
    subtitle.textContent = name;
    info.append(subtitle);
  }
  return info;
}

export function initBackup(rc, question) {
  const page = document.querySelector("#tools");
  const find = (selector) => page.querySelector(selector);
  const user = find(".backup-user");
  const list = find(".backup-games");
  const folders = find(".backup-folders");
  const storage = find(".backup-storage");
  let localDir = "data";
  const start = find(".backup-start");
  const status = find("output");
  let userNames = new Map();
  let games = [],
    selected = new Set(),
    target,
    busy = false,
    session = 0;
  try {
    target = JSON.parse(prefs.getItem("backup-target"));
  } catch {}
  const recent = find(".backup-recent select");
  let history = [];
  try {
    history = JSON.parse(prefs.getItem("backup-recent") || "[]");
  } catch {}
  if (!history.length && target) history.push(target);
  function same(a, b) {
    return a && b && a.fs === b.fs && a.dir === b.dir;
  }
  function remember(next) {
    target = next;
    history = [next, ...history.filter((old) => !same(old, next))].slice(0, 5);
    prefs.setItem("backup-recent", JSON.stringify(history));
    prefs.setItem("backup-target", JSON.stringify(next));
  }
  recent.onchange = () => {
    target = history[Number(recent.value)];
    load();
  };
  let manualSelection = false,
    ready = false;
  let editing = false,
    committed = target,
    versionSequence = 0;
  const versions = find(".backup-versions");
  let restoring = false;
  function mode() {
    page.dataset.view = editing ? "location" : restoring ? "restore" : "backup";
    find(".library-controls").hidden = editing;
    find(".backup-tab").setAttribute("aria-pressed", String(!restoring));
    find(".restore-tab").setAttribute("aria-pressed", String(restoring));
    find(".location-editor").hidden = !editing;
    page.classList.toggle("backup-setup", !committed);
    find(".cancel-location").hidden = !committed;
    find(".version-location").hidden = editing;
    find(".library-title").textContent = tr(editing ? "选择备份目录" : "备份版本");
    versions.hidden = editing;
    find(".change-location").hidden = editing;
    find(".version-location").textContent = committed
      ? committed.fs + committed.dir
      : tr("选择目录");
    paint();
  }
  find(".backup-tab").onclick = () => {
    restoring = false;
    ++versionSequence;
    mode();
  };
  find(".restore-tab").onclick = () => {
    restoring = true;
    mode();
    if (ready) showVersions();
  };
  find(".change-location").onclick = () => {
    editing = true;
    mode();
    load();
  };
  find(".cancel-location").onclick = () => {
    target = committed;
    editing = false;
    mode();
    load();
  };
  find(".use-location").onclick = () => {
    if (!ready) return;
    remember(target);
    committed = target;
    editing = false;
    mode();
    load();
  };
  async function showVersions() {
    const ticket = ++versionSequence;
    if (editing || !committed) return;
    const root = committed;
    const join = (...parts) => parts.filter(Boolean).join("/");
    async function entries(remote, opt) {
      const result = await rc("operations/list", { fs: root.fs, remote, opt });
      return result.list || [];
    }
    versions.textContent = tr("正在读取…");
    try {
      const groups = new Map();
      for (const account of await entries(root.dir, { dirsOnly: true })) {
        if (ticket !== versionSequence) return;
        if (!account.IsDir || !/^[0-9a-f]{8}$/i.test(account.Name)) continue;
        const userDir = join(root.dir, account.Name);
        for (const title of await entries(userDir, { dirsOnly: true })) {
          if (ticket !== versionSequence) return;
          if (!title.IsDir || !/^[A-Z]{4}[0-9]{5}$/.test(title.Name)) continue;
          const archives = await entries(join(userDir, title.Name), { filesOnly: true });
          for (const file of archives) {
            if (file.IsDir || !file.Name.startsWith(title.Name + "_") ||
                !/^[A-Z]{4}\d{5}_\d{8}-\d{6}Z_[a-f0-9]{12}\.zip$/.test(file.Name)) continue;
            if (!groups.has(title.Name)) groups.set(title.Name, []);
            groups.get(title.Name).push({version: file.Name, account: account.Name});
          }
        }
      }
      if (ticket !== versionSequence) return;
      versions.replaceChildren();
      if (!groups.size) versions.textContent = tr("暂无备份版本");
      for (const id of [...groups.keys()].sort()) {
        const group = document.createElement("details");
        const heading = document.createElement("summary");
        const items = groups.get(id);
        const title = games.find(g => g.ID === id)?.Name;
        heading.className = "backup-game-row";
        const count = document.createElement("small");
        count.textContent = tr("{0} 个版本", items.length);
        heading.append(gameInfo(id, title), count);
        group.append(heading);
        versions.append(group);
        const latestByAccount = new Map();
        items.sort((a, b) => b.version.localeCompare(a.version));
        for (const { version, account } of items) {
          const game = games.find(g => g.User === account && g.ID === id);
          const request = { fs: root.fs, dir: root.dir, game: game?.Path };
          const row = document.createElement("div");
          row.className = "restore-version";
          const name = document.createElement("span");
          name.className = "backup-game-info";
          const stamp = version.split("_")[1];
          const date = new Date(stamp.replace(/^(....)(..)(..)-(..)(..)(..)Z$/, "$1-$2-$3T$4:$5:$6Z"));
          const time = document.createElement("time");
          time.textContent = date.toLocaleString();
          const owner = document.createElement("small");
          owner.textContent = userNames.get(account) || account;
          name.append(time, owner);
          name.title = version;
          const action = document.createElement("button");
          action.disabled = !game;
          action.textContent = tr(game ? "恢复存档" : "本机无对应存档");
          const restore = async (button) => {
            if (
              !(await question(
                tr(
                  "请先退出游戏。将用 {0} 覆盖本地存档 {1}，并保留恢复前副本。",
                  time.textContent + " · " + id,
                  owner.textContent + " (/user/home/" + request.game + ")",
                ),
              ))
            )
              return;
            button.disabled = true;
            try {
              await rc("ps5/restore/start", {
                ...request,
                version,
                confirm: true,
              });
              location.hash = "tasks";
            } catch (err) {
              status.textContent = err.message;
            } finally {
              button.disabled = false;
            }
          };
          action.onclick = () => restore(action);
          if (game && !latestByAccount.has(account)) latestByAccount.set(account, restore);
          row.append(name, action);
          group.append(row);
        }
        if (!latestByAccount.size) continue;
        const accounts = [...latestByAccount.keys()];
        let selectedAccount = accounts[0];
        const shortcut = document.createElement("button");
        shortcut.textContent = tr("恢复最新");
        if (accounts.length > 1) {
          const picker = document.createElement("select");
          picker.setAttribute("aria-label", tr("用户"));
          picker.add(new Option(tr("用户"), "", true, true));
          picker.options[0].disabled = true;
          for (const account of accounts) {
            const userName = userNames.get(account);
            picker.add(new Option(userName ? userName + " · " + account : account, account));
          }
          shortcut.disabled = true;
          picker.onchange = () => {
            selectedAccount = picker.value;
            shortcut.disabled = false;
          };
          heading.append(picker);
        }
        shortcut.onclick = (event) => {
          event.preventDefault();
          latestByAccount.get(selectedAccount)(shortcut);
        };
        heading.append(shortcut);
      }
    } catch (err) {
      if (ticket === versionSequence) versions.textContent = err.message;
    }
  }
  function paint() {
    find(".backup-path").textContent = target
      ? target.fs + target.dir
      : tr("选择目录");
    find(".backup-mkdir").disabled = busy || !ready || !target;
    find(".use-location").disabled = !ready;
    start.disabled =
      editing || !committed || !ready || busy || !target || !selected.size;
    start.textContent = tr("备份所选 {0} 款游戏", selected.size);
  }
  function rows() {
    list.replaceChildren();
    const previous = new Set(selected);
    selected.clear();
    for (const game of games.filter((g) => g.User === user.value)) {
      const label = document.createElement("label");
      label.className = "backup-game-row";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = manualSelection
        ? previous.has(game.Path)
        : !game.Unchanged;
      if (check.checked) selected.add(game.Path);
      check.onchange = () => {
        manualSelection = true;
        if (check.checked) selected.add(game.Path);
        else selected.delete(game.Path);
        paint();
      };
      const text = gameInfo(game.ID, game.Name);
      if (game.LastBackup) {
        const history = document.createElement("small");
        history.textContent =
          tr(game.Unchanged ? "已备份" : "有更新") +
          " · " +
          new Date(game.LastBackup).toLocaleString();
        text.append(history);
      }
      const platform = document.createElement("small");
      platform.textContent = game.Platform;
      check.setAttribute("aria-label", game.ID);
      label.append(check, text, platform);
      list.append(label);
    }
    paint();
  }
  user.onchange = () => {
    manualSelection = false;
    rows();
  };
  find(".select-games").onclick = () => {
    const all = [...list.querySelectorAll("input")];
    const value = all.some((check) => !check.checked);
    for (const check of all) {
      check.checked = value;
      check.onchange();
    }
  };
  function enter(fs, dir) {
    target = history.find((h) => same(h, { fs, dir })) || { fs, dir };
    load();
  }
  storage.onchange = () =>
    enter(storage.value, storage.value === "/" ? localDir : "");
  find(".backup-location .up").onclick = () =>
    enter(target.fs, target.dir.split("/").slice(0, -1).join("/"));
  find(".backup-location .refresh").onclick = () => load();
  async function load() {
    if (location.hash !== "#tools") return;
    const seq = ++session;
    ++versionSequence;
    versions.replaceChildren();
    if (!committed) editing = true;
    mode();
    ready = false;
    start.disabled = true;
    paint();
    folders.textContent = tr("正在读取…");
    status.textContent = "";
    try {
      const [stores, settings] = await Promise.all([
        rc("config/listremotes"),
        rc("ps5/settings/get"),
      ]);
      if (seq !== session) return;
      localDir = settings.localDirectory.replace(/^\/+/, "");
      if (!target) target = { fs: "/", dir: localDir };
      storage.replaceChildren(
        new Option(tr("本地文件系统"), "/"),
        ...(stores.remotes || []).map((name) => new Option(name, name + ":")),
      );
      storage.value = target.fs;
      find(".backup-path").textContent = target.fs + target.dir;
      find(".backup-location .up").disabled = !target.dir;
      recent.replaceChildren(
        ...history.map((h, i) => new Option(h.fs + h.dir, String(i))),
      );
      recent.selectedIndex = history.findIndex((h) => same(h, target));
      find(".backup-recent").hidden = !history.length;
      if (!storage.value) throw Error(tr("存储不可用"));
      const [data, catalog] = await Promise.all([
        rc("operations/list", {
          fs: target.fs,
          remote: target.dir,
          opt: { dirsOnly: true },
        }),
        editing ? {} : rc("ps5/backup/games", { dstFs: target.fs, targetDir: target.dir }),
      ]);
      if (seq !== session) return;
      folders.replaceChildren();
      for (const item of (data.list || [])
        .filter((i) => i.IsDir)
        .sort((a, b) => a.Name.localeCompare(b.Name))) {
        const button = document.createElement("button");
        button.innerHTML =
          '<svg class="icon folder" aria-hidden="true"><use href="#i-folder"></use></svg>';
        const name = document.createElement("span");
        name.textContent = item.Name;
        button.title = item.Name;
        button.append(name);
        button.onclick = () => enter(target.fs, item.Path);
        folders.append(button);
      }
      if (!folders.children.length) folders.textContent = tr("此目录为空");
      recent.replaceChildren(
        ...history.map((h, i) => new Option(h.fs + h.dir, String(i))),
      );
      find(".backup-recent").hidden = !history.length;
      ready = true;
      if (editing) { paint(); return; }
      games = catalog.games || [];
      userNames = new Map(games.map((game) => [game.User, game.UserName]));
      const previousUser = user.value;
      user.replaceChildren(
        ...[...userNames].map(
          ([id, name]) => new Option(name ? name + " · " + id : id, id),
        ),
      );
      if (games.some((g) => g.User === previousUser)) user.value = previousUser;
      rows();
      if (restoring) showVersions();
      status.textContent = games.length ? "" : tr("没有找到游戏存档");
    } catch (err) {
      if (seq === session) {
        folders.textContent = err.message;
        status.textContent = err.message;
      }
    }
  }
  find(".backup-mkdir").onclick = async () => {
    if (!target) {
      status.textContent = tr("选择目录");
      return;
    }
    const parent = target;
    const name = await question(
      tr("新建目录") + " · " + parent.fs + parent.dir,
      "",
    );
    if (!name) return;
    if (name === "." || name === ".." || /[\\/\x00]/.test(name)) {
      status.textContent = tr("请输入单个文件名。");
      return;
    }
    const dir = [parent.dir, name].filter(Boolean).join("/");
    try {
      await rc("operations/mkdir", { fs: parent.fs, remote: dir });
      target = { fs: parent.fs, dir };
      await load();
    } catch (err) {
      status.textContent = err.message;
    }
  };
  start.onclick = async () => {
    if (start.disabled) return;
    const destination = target;
    busy = true;
    paint();
    try {
      const result = await rc("ps5/backup/start", {
        dstFs: destination.fs,
        targetDir: destination.dir,
        targetKey: destination.key || "",
        games: [...selected],
      });
      remember({ ...destination, key: result.targetKey });
      committed = target;
      manualSelection = false;
      location.hash = "tasks";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      busy = false;
      paint();
    }
  };
  window.addEventListener("hashchange", load);
  load();
}
