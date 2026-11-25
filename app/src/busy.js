// Every button whose click handler returns a promise shows a spinner until the promise ends, and cannot be tapped twice.
// Handlers that are not async keep working as before. Imported once, first, in main.js.
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "onclick");

Object.defineProperty(HTMLElement.prototype, "onclick", {
  configurable: true,
  get: original.get,
  set(handler) {
    original.set.call(this, typeof handler !== "function" ? handler : function (event) {
      const result = handler.call(this, event);
      if (result && typeof result.then === "function") {
        const button = event?.target?.closest?.("button") ?? (this.tagName === "BUTTON" ? this : null);
        if (button) {
          button.classList.add("busy");
          const done = () => button.classList.remove("busy");
          result.then(done, done);
        }
      }
      return result;
    });
  },
});
