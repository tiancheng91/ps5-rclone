import {
  applySystemPreferences,
  tr,
  prefs,
  preference,
  setLanguage,
} from "./i18n.js";
export function initSettings(rc, message, onLanguageChange) {
  const settings = document.querySelector("#settings");
  const options = settings.querySelector("form");
  const controls = options.elements;
  const saveAddress = settings.querySelector(".primary");
  const status = settings.querySelector("output");
  let settingsSession = 0;
  let iconReady = false,
    iconBusy = false,
    iconMessage = "";
  const iconOutput = settings.querySelector("#icon-settings output");
  const iconActions = [
    ["install", "图标已安装或更新"],
    ["remove", "图标已卸载"],
  ];
  function paintIcon() {
    iconOutput.textContent = tr(iconMessage);
    for (const [action] of iconActions)
      settings.querySelector("#icon-" + action).disabled =
        !iconReady || iconBusy;
  }
  async function checkIcon(session) {
    try {
      const { status } = await rc("ps5/icon/status");
      if (session !== settingsSession) return;
      settings.querySelector("#icon-settings").hidden = status === "disabled";
      iconReady = status === "ready";
      iconMessage = iconReady ? "" : "仅 PS5 支持图标管理";
    } catch (error) {
      if (session !== settingsSession) return;
      iconReady = false;
      iconMessage = message(error);
    }
    paintIcon();
  }
  for (const [action, success] of iconActions) {
    settings.querySelector("#icon-" + action).onclick = async () => {
      if (!iconReady || iconBusy) return;
      if (action === "remove" && !confirm(tr("卸载 ps5-rclone 主屏幕图标？")))
        return;
      iconBusy = true;
      paintIcon();
      try {
        await rc("ps5/icon/" + action);
        iconMessage = success;
      } catch (error) {
        iconMessage = message(error);
      } finally {
        iconBusy = false;
        paintIcon();
      }
    };
  }
  let savedAddress = "";
  function addressValue() {
    return controls.scope.value + ":" + controls.port.value;
  }
  function lockAddress(locked) {
    controls.scope.disabled = controls.port.disabled = locked;
  }
  function updateSave() {
    saveAddress.disabled =
      controls.scope.disabled ||
      !controls.port.checkValidity() ||
      addressValue() === savedAddress;
  }
  for (const key of ["scope", "port"])
    controls[key].oninput = () => {
      status.textContent = "";
      updateSave();
    };
  for (const key of ["theme", "scale", "navigation"])
    controls[key].onchange = () => {
      prefs.setItem("ps5-" + key, controls[key].value);
      if (key === "theme")
        document.documentElement.dataset.theme = controls.theme.value;
      else applySystemPreferences();
    };
  controls.language.onchange = () => {
    setLanguage(controls.language.value);
    paintIcon();
    onLanguageChange();
  };
  document.querySelector("#settings-open").onclick = async () => {
    const session = ++settingsSession;
    for (const key of ["scale", "navigation"])
      controls[key].value = prefs.getItem("ps5-" + key) || "auto";
    controls.language.value = preference;
    controls.theme.value = document.documentElement.dataset.theme;
    controls.port.value = "";
    lockAddress(true);
    updateSave();
    status.textContent = "";
    settings.showModal();
    iconReady = false;
    iconMessage = "";
    paintIcon();
    checkIcon(session);
    try {
      const { address, version, commit } = await rc("ps5/settings/get");
      if (session !== settingsSession) return;
      settings.querySelector("#build-id").textContent =
        [version, commit].filter(Boolean).join(" · ") || "—";
      savedAddress = address;
      const split = address.lastIndexOf(":"),
        host = address.slice(0, split);
      controls.scope.querySelector("[data-custom]")?.remove();
      if (!["127.0.0.1", "0.0.0.0"].includes(host)) {
        const o = new Option(host, host);
        o.dataset.custom = "true";
        controls.scope.add(o);
      }
      controls.scope.value = host;
      controls.port.value = address.slice(split + 1);
      lockAddress(false);
      updateSave();
    } catch (error) {
      if (session === settingsSession) status.textContent = message(error);
    }
  };
  options.onsubmit = async (event) => {
    event.preventDefault();
    if (saveAddress.disabled) return;
    const session = settingsSession;
    const address = addressValue();
    lockAddress(true);
    updateSave();
    try {
      await rc("ps5/settings/save", { address });
      if (session !== settingsSession) return;
      savedAddress = address;
      status.textContent = tr("已保存，重启后生效");
    } catch (error) {
      if (session === settingsSession) status.textContent = message(error);
    } finally {
      if (session === settingsSession) {
        lockAddress(false);
        updateSave();
      }
    }
  };
}
