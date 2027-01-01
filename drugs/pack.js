// Keep a single live offer in the HTML, even without JavaScript.
(() => {
  const PAYHIP_RE = /^https:\/\/payhip\.com\/b\/[A-Za-z0-9]+$/;
  window.packLink = () => {
    const cta = document.querySelector("#research-pack [data-pack-cta]");
    if (!cta || !PAYHIP_RE.test(cta.href)) return '<a href="#research-pack">View $39 pack</a>';
    const a = cta.cloneNode(true);
    a.removeAttribute("data-pack-cta");
    return a.outerHTML;
  };
})();
