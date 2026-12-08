import { prefs, tr } from "./i18n.js";

export function initBackup(rc, question) {
  const page = document.querySelector("#tools");
  const find = (selector) => page.querySelector(selector);
  const user = find(".backup-user");
  const list = find(".backup-games");
  const tree = find(".backup-tree");
  const start = find(".backup-start");
  const status = find("output");
  let games = [],
    selected = new Set(),
    target,
    busy = false,
    session = 0;
  try {
    target = JSON.parse(prefs.getItem("backup-target"));
  } catch {}
  function paint() {
    find(".backup-path").textContent = target
      ? target.fs + target.dir
      : tr("选择目录");
    start.disabled = busy || !target || !selected.size;
    start.textContent = tr("备份所选 {0} 款游戏", selected.size);
  }
  function rows() {
    list.replaceChildren();
    selected.clear();
    for (const game of games.filter((g) => g.User === user.value)) {
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = !game.Unchanged;
      if (check.checked) selected.add(game.Path);
      check.onchange = () => {
        if (check.checked) selected.add(game.Path);
        else selected.delete(game.Path);
        paint();
      };
      label.append(
        check,
        game.Name +
          " · " +
          game.Platform +
          (game.Name === game.ID ? "" : " · " + game.ID),
      );
      if (game.LastBackup)
        label.append(
          " · " +
            tr(game.Unchanged ? "已备份" : "有更新") +
            " · " +
            new Date(game.LastBackup).toLocaleString(),
        );
      list.append(label);
    }
    paint();
  }
  user.onchange = rows;
  find(".select-games").onclick = () => {
    const all = [...list.querySelectorAll("input")];
    const value = all.some((check) => !check.checked);
    for (const check of all) {
      check.checked = value;
      check.onchange();
    }
  };
  function branch(fs, dir, label) {
    const node = document.createElement("details"),
      head = document.createElement("summary");
    head.textContent = label;
    const choose = document.createElement("button");
    choose.textContent = tr("选择此目录");
    choose.onclick = () => {
      target = { fs, dir };
      find(".backup-picker").open = false;
      load();
    };
    const children = document.createElement("div");
    node.append(head, choose, children);
    let loaded = false,
      loading = false;
    node.ontoggle = async () => {
      if (!node.open || loaded || loading) return;
      loading = true;
      children.textContent = tr("正在读取…");
      try {
        const data = await rc("operations/list", {
          fs,
          remote: dir,
          opt: { dirsOnly: true },
        });
        children.replaceChildren();
        for (const item of (data.list || [])
          .filter((i) => i.IsDir)
          .sort((a, b) => a.Name.localeCompare(b.Name))) {
          children.append(branch(fs, item.Path, item.Name));
        }
        loaded = true;
      } catch (err) {
        children.textContent = err.message;
      } finally {
        loading = false;
      }
    };
    return node;
  }
  async function load() {
    if (location.hash !== "#tools") return;
    const seq = ++session;
    games = [];
    rows();
    tree.replaceChildren();
    status.textContent = tr("正在读取…");
    try {
      const [catalog, stores] = await Promise.all([
        rc(
          "ps5/backup/games",
          target ? { dstFs: target.fs, targetDir: target.dir } : {},
        ),
        rc("config/listremotes"),
      ]);
      if (seq !== session) return;
      games = catalog.games || [];
      const previousUser = user.value;
      user.replaceChildren(
        ...[...new Set(games.map((g) => g.User))].map(
          (id) => new Option(id, id),
        ),
      );
      if (games.some((g) => g.User === previousUser)) user.value = previousUser;
      tree.append(branch("/", "", "/"));
      for (const name of stores.remotes || [])
        tree.append(branch(name + ":", "", name + ":"));
      rows();
      status.textContent = games.length ? "" : tr("没有找到游戏存档");
    } catch (err) {
      if (seq === session) status.textContent = err.message;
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
      find(".backup-picker").open = false;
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
      prefs.setItem(
        "backup-target",
        JSON.stringify({ ...destination, key: result.targetKey }),
      );
      target = { ...destination, key: result.targetKey };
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
