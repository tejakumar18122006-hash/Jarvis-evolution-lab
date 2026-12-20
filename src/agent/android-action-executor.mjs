/**
 * Narrow Android bridge adapter. The native bridge is injected by the Android
 * host; this module intentionally has no shell, arbitrary URL scheme, or
 * unrestricted accessibility command.
 */
const METHODS = Object.freeze({
  launch_app: "launchApp",
  open_url: "openUrl",
  tap: "tap",
  swipe: "swipe",
  type_text: "typeText",
  press_back: "pressBack",
  capture_screen: "captureScreen"
});

export class AndroidActionExecutor {
  constructor(nativeBridge) {
    if (!nativeBridge || typeof nativeBridge !== "object") {
      throw new TypeError("nativeBridge is required");
    }
    this.nativeBridge = nativeBridge;
  }

  async execute(action) {
    if (!action || typeof action !== "object" || Array.isArray(action)) {
      throw new TypeError("action must be an object");
    }
    const method = METHODS[action.type];
    if (!method) throw new Error(`Unsupported Android action: ${String(action.type)}`);
    if (typeof this.nativeBridge[method] !== "function") {
      throw new Error(`Android capability is unavailable: ${method}`);
    }
    const payload = { ...action };
    delete payload.type;
    return this.nativeBridge[method](payload);
  }

  capabilities() {
    return Object.keys(METHODS).filter((type) => typeof this.nativeBridge[METHODS[type]] === "function");
  }
}
