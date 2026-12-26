import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
const standalone = window.matchMedia("(display-mode: standalone)");
const safari =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const iosSafari =
  safari &&
  /Safari/.test(navigator.userAgent) &&
  !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
let pending: InstallEvent | null = null;
let installed = false;
// Capture the one-shot prompt even while the menu is unmounted.
const changes = new EventTarget();
function notify() {
  changes.dispatchEvent(new Event("change"));
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  pending = e as InstallEvent;
  installed = false;
  notify();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  pending = null;
  notify();
});
function available() {
  return (
    !installed &&
    !standalone.matches &&
    !(navigator as Navigator & { standalone?: boolean }).standalone &&
    (!!pending || iosSafari)
  );
}
export function InstallButton() {
  const [visible, setVisible] = useState(available);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    function refresh() {
      setVisible(available());
    }
    changes.addEventListener("change", refresh);
    standalone.addEventListener?.("change", refresh);
    refresh();
    return () => {
      changes.removeEventListener("change", refresh);
      standalone.removeEventListener?.("change", refresh);
    };
  }, []);
  async function install() {
    const event = pending;
    if (!event) {
      setHelp((v) => !v);
      return;
    }
    pending = null;
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      // The browser may withdraw eligibility before the tap.
    } finally {
      notify();
    }
  }
  if (!visible) return null;
  return (
    <span className="install-slot">
      <button
        className="choose install"
        type="button"
        onClick={install}
        onBlur={() => setHelp(false)}
        aria-expanded={iosSafari ? help : undefined}
        aria-describedby={help ? "install-tip" : undefined}
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
        </svg>
        Install App
      </button>
      {help && (
        <span className="install-tip" role="tooltip" id="install-tip">
          Tap Share → Add to Home Screen to install.
        </span>
      )}
    </span>
  );
}
