/*
 * <ffh-apply-form> — Wix Custom Element for the Favor From Him application.
 *
 * Wix Editor: Add Elements → Embed Code → Custom Element → Choose Source →
 *   Server URL: https://apply.favorfromhim.org/ffh-element.js
 *   Tag Name:   ffh-apply-form
 * Stretch it to full width. Custom elements may change the page height, so the
 * element grows and shrinks with each step and pushes the Wix footer down —
 * no inner scrollbar and no clipping. (Requires a Premium plan + connected domain,
 * which favorfromhim.org already has.)
 */
(function () {
  var ORIGIN = new URL(document.currentScript ? document.currentScript.src : "https://apply.favorfromhim.org/ffh-element.js").origin;

  class FfhApplyForm extends HTMLElement {
    connectedCallback() {
      if (this._frame) return;
      this.style.display = "block";
      this.style.width = "100%";
      this.style.height = "900px";
      var frame = document.createElement("iframe");
      frame.src = ORIGIN + "/apply?embed=1";
      frame.title = "Favor From Him Housing Assistance Application";
      frame.setAttribute("allow", "camera");
      frame.style.cssText = "width:100%;height:100%;border:0;display:block;background:#fff";
      this.appendChild(frame);
      this._frame = frame;
      var self = this;
      this._onMessage = function (e) {
        if (e.origin !== ORIGIN || !e.data || e.source !== frame.contentWindow) return;
        if (e.data.type === "ffh-form-height" && e.data.height > 0) {
          self.style.height = Math.max(400, e.data.height) + "px";
        }
        if (e.data.type === "ffh-form-scroll-top") {
          var top = self.getBoundingClientRect().top;
          if (top < 0) self.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      };
      window.addEventListener("message", this._onMessage);
    }
    disconnectedCallback() {
      window.removeEventListener("message", this._onMessage);
    }
  }

  if (!customElements.get("ffh-apply-form")) customElements.define("ffh-apply-form", FfhApplyForm);
})();
