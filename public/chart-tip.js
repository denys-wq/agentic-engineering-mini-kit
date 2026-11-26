// Renders the chart tooltip from each bar's data-tip JSON. Without this script the <title> on
// the same element is still the browser's native tooltip fallback — the page stays complete.
// CSP forbids inline styles as much as inline scripts, so this never sets element.style; the
// tooltip relies on .chart-host { position: relative } and the CSS default top/left (public/style.css).
(function () {
  function buildTip(data) {
    const tip = document.createElement('div');
    tip.className = 'chart-tip';

    const day = document.createElement('div');
    day.className = 'tip-day';
    day.textContent = data.title ?? '';

    const total = document.createElement('div');
    total.className = 'tip-total';
    total.textContent = data.subtitle ?? '';

    const list = document.createElement('ul');
    for (const row of data.rows ?? []) {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = row.label;
      const value = document.createElement('span');
      value.className = 'num';
      value.textContent = row.value;
      li.append(label, value);
      list.appendChild(li);
    }

    tip.append(day, total, list);
    return tip;
  }

  function wire(host) {
    let tip = null;
    const hide = () => { if (tip) { tip.remove(); tip = null; } };
    const show = (el) => {
      let data;
      try { data = JSON.parse(el.dataset.tip); } catch { return; }
      hide();
      tip = buildTip(data);
      host.appendChild(tip);
    };
    host.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', () => show(el));
      el.addEventListener('focus', () => show(el));
      el.addEventListener('mouseleave', hide);
      el.addEventListener('blur', hide);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    try { document.querySelectorAll('.chart-host').forEach(wire); } catch { /* no DOM support: <title> fallback remains */ }
  });
})();
