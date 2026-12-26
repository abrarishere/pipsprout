const STORAGE_KEY = "pipsprout-parent-controls";
const ITERATIONS = 120000;
// After a correct PIN, grown-up tools stay open this long.
const PARENT_SESSION_MS = 10 * 60_000;
let parentUntil = 0;
const pinDialog = document.getElementById("parent-pin-dialog");
const pinForm = document.getElementById("parent-pin-form");
const pinInput = document.getElementById("parent-pin-input");
const pinTitle = document.getElementById("parent-pin-title");
const pinLabel = document.getElementById("parent-pin-label");
const pinMessage = document.getElementById("parent-pin-message");
const pinSubmit = document.getElementById("parent-pin-submit");
const lockDialog = document.getElementById("app-lock-dialog");
const unlockForm = document.getElementById("app-unlock-form");
const unlockInput = document.getElementById("app-unlock-input");
const unlockMessage = document.getElementById("app-unlock-message");
const controlsDialog = document.getElementById("screen-time-dialog");
const controlsForm = document.getElementById("screen-time-form");
const controlsPin = document.getElementById("screen-time-pin");
const controlsLimit = document.getElementById("screen-time-limit");
const controlsMessage = document.getElementById("screen-time-message");

function loadConfig() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

let config = loadConfig();
let lockTimer = null;
let onLock = () => { };
let pendingPinMode = "setup";
let pinResolver = null;

function saveConfig() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

function hasPin() {
  return Boolean(config.pinHash && config.pinSalt);
}

async function hashPin(pin, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: Uint8Array.from(atob(salt), char => char.charCodeAt(0)), iterations: ITERATIONS, hash: "SHA-256" },
    material,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

function makeSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

async function matchesPin(pin) {
  if (!hasPin()) return false;
  const candidate = await hashPin(pin, config.pinSalt);
  return candidate === config.pinHash;
}

function resetDeadline() {
  const minutes = Number(config.limitMinutes) || 0;
  config.locked = false;
  config.deadline = minutes > 0 ? Date.now() + minutes * 60_000 : null;
  saveConfig();
  startTimer();
}

function lockApp() {
  const wasLocked = Boolean(config.locked);
  parentUntil = 0;
  if (lockTimer !== null) {
    window.clearInterval(lockTimer);
    lockTimer = null;
  }
  config.locked = true;
  config.deadline = null;
  saveConfig();
  if (!wasLocked) onLock();
  [pinDialog, controlsDialog, document.getElementById("settings-dialog")].forEach(dialog => {
    if (dialog.open) dialog.close();
  });
  if (pinResolver) {
    pinResolver(false);
    pinResolver = null;
  }
  unlockInput.value = "";
  unlockMessage.textContent = "Enter the parent PIN to keep playing.";
  if (!lockDialog.open) lockDialog.showModal();
  window.setTimeout(() => unlockInput.focus(), 0);
}

function startTimer() {
  if (lockTimer !== null) window.clearInterval(lockTimer);
  lockTimer = null;
  if (!Number(config.limitMinutes) || config.locked) return;
  if (!config.deadline) {
    config.deadline = Date.now() + Number(config.limitMinutes) * 60_000;
    saveConfig();
  }
  lockTimer = window.setInterval(() => {
    if (Date.now() >= Number(config.deadline)) lockApp();
  }, 1000);
  if (Date.now() >= Number(config.deadline)) lockApp();
}

function askForPin(mode) {
  pendingPinMode = mode;
  pinTitle.textContent = mode === "setup" ? "Set a parent PIN" : "Parent check";
  pinLabel.textContent = mode === "setup" ? "Choose a 4–8 digit PIN" : "Enter your 4–8 digit PIN";
  pinSubmit.textContent = mode === "setup" ? "Save PIN" : "Continue";
  pinMessage.textContent = mode === "setup"
    ? "This PIN protects the Parent Zone and unlocks the app after a timer."
    : "The Parent Zone is protected by your PIN.";
  pinInput.value = "";
  pinDialog.showModal();
  window.setTimeout(() => pinInput.focus(), 0);
  return new Promise(resolve => {
    pinResolver = resolve;
  });
}

async function authorizeParent() {
  if (config.locked) {
    if (!lockDialog.open) lockDialog.showModal();
    return false;
  }
  if (Date.now() < parentUntil) return true;
  const allowed = await askForPin(hasPin() ? "verify" : "setup");
  if (allowed) parentUntil = Date.now() + PARENT_SESSION_MS;
  return allowed;
}

async function openControls() {
  if (!(await authorizeParent())) return;
  controlsLimit.value = String(Number(config.limitMinutes) || 0);
  controlsPin.value = "";
  controlsMessage.textContent = hasPin() ? "A PIN is active for parent access." : "Set a PIN to protect the Parent Zone.";
  controlsDialog.showModal();
}

pinForm.addEventListener("submit", async event => {
  event.preventDefault();
  const pin = pinInput.value;
  if (!/^\d{4,8}$/.test(pin)) {
    pinMessage.textContent = "Use 4 to 8 numbers for the PIN.";
    return;
  }
  try {
    if (pendingPinMode === "setup") {
      config.pinSalt = makeSalt();
      config.pinHash = await hashPin(pin, config.pinSalt);
      saveConfig();
      resetDeadline();
      pinDialog.close();
      pinResolver?.(true);
      pinResolver = null;
      return;
    }
    if (!(await matchesPin(pin))) {
      pinMessage.textContent = "That PIN did not match. Try again.";
      pinInput.select();
      return;
    }
    pinDialog.close();
    pinResolver?.(true);
    pinResolver = null;
  } catch {
    pinMessage.textContent = "PIN storage is unavailable in this app session.";
  }
});

pinDialog.addEventListener("cancel", event => {
  event.preventDefault();
  pinDialog.close();
  pinResolver?.(false);
  pinResolver = null;
});

unlockForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!/^\d{4,8}$/.test(unlockInput.value) || !(await matchesPin(unlockInput.value))) {
    unlockMessage.textContent = "That PIN did not match. Try again.";
    unlockInput.select();
    return;
  }
  lockDialog.close();
  unlockInput.value = "";
  resetDeadline();
});

lockDialog.addEventListener("cancel", event => event.preventDefault());

controlsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const newPin = controlsPin.value.trim();
  if (newPin && !/^\d{4,8}$/.test(newPin)) {
    controlsMessage.textContent = "Use 4 to 8 numbers for the PIN.";
    return;
  }
  try {
    if (newPin) {
      config.pinSalt = makeSalt();
      config.pinHash = await hashPin(newPin, config.pinSalt);
    }
    config.limitMinutes = Number(controlsLimit.value) || 0;
    resetDeadline();
    controlsDialog.close();
  } catch {
    controlsMessage.textContent = "Could not save these controls. Please try again.";
  }
});

document.getElementById("screen-time-button").addEventListener("click", openControls);
document.getElementById("parent-pin-cancel").addEventListener("click", () => {
  pinDialog.close();
  pinResolver?.(false);
  pinResolver = null;
});
document.getElementById("screen-time-close").addEventListener("click", () => controlsDialog.close());
document.getElementById("screen-time-cancel").addEventListener("click", () => controlsDialog.close());
document.getElementById("lock-now-button").addEventListener("click", () => {
  controlsDialog.close();
  lockApp();
});
controlsDialog.addEventListener("cancel", event => {
  event.preventDefault();
  controlsDialog.close();
});

if (config.locked) {
  onLock = () => { };
  lockApp();
} else {
  startTimer();
}

export const accessControl = {
  authorizeParent,
  setOnLock(callback) {
    onLock = callback;
    if (config.locked && !lockDialog.open) lockApp();
  },
};
