/*
 * Favor From Him — application form embed helper.
 * For NON-Wix pages. On Wix use public/ffh-element.js (Custom Element): Wix's
 * "Embed HTML" box has a fixed height and cannot grow with the form.
 * Paste into any HTML page:
 *
 *   <div id="ffh-apply"></div>
 *   <script src="https://apply.favorfromhim.org/embed.js" data-target="ffh-apply"></script>
 *
 * It creates a responsive iframe that grows to the form's height (no inner scrollbar).
 */
(function () {
  var script = document.currentScript;
  var origin = new URL(script.src).origin;
  var target = document.getElementById(script.getAttribute("data-target") || "ffh-apply") || script.parentNode;
  var iframe = document.createElement("iframe");
  iframe.src = origin + "/apply?embed=1";
  iframe.title = "Favor From Him Housing Assistance Application";
  iframe.setAttribute("allow", "camera");
  // 900px until the form reports its real height (avoids a jump on load), then exact height.
  iframe.style.cssText = "width:100%;height:900px;border:0;display:block;background:#fff";
  target.appendChild(iframe);
  window.addEventListener("message", function (e) {
    if (e.origin !== origin || !e.data) return;
    if (e.data.type === "ffh-form-height" && e.data.height > 0) iframe.style.height = Math.max(400, e.data.height) + "px";
    if (e.data.type === "ffh-form-scroll-top") iframe.scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();
