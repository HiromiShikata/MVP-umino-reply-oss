(() => {
  const script = document.currentScript;
  const siteCode = script ? script.getAttribute('data-site-code') : null;
  if (!script || !siteCode) {
    return;
  }
  const widgetOrigin = new URL(script.src).origin;
  const frame = document.createElement('iframe');
  frame.src = `${widgetOrigin}/w/${encodeURIComponent(siteCode)}?parent=${encodeURIComponent(window.location.origin)}`;
  frame.title = 'お問い合わせ';
  frame.style.cssText =
    'position:fixed;right:16px;bottom:16px;width:380px;height:620px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);border:0;border-radius:12px;box-shadow:0 8px 24px rgba(27,42,65,.2);z-index:2147483000;background:#fff';
  document.body.appendChild(frame);

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'お問い合わせを開く');
  launcher.title = 'お問い合わせを開く';
  launcher.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  launcher.style.cssText =
    'position:fixed;right:16px;bottom:16px;width:56px;height:56px;display:flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:#2F5E9E;color:#fff;cursor:pointer;box-shadow:0 8px 24px rgba(27,42,65,.2);z-index:2147483000';
  launcher.addEventListener('click', () => {
    launcher.remove();
    frame.style.display = '';
    frame.focus();
  });

  window.addEventListener('message', (event) => {
    if (event.origin !== widgetOrigin || event.source !== frame.contentWindow) {
      return;
    }
    if (event.data?.type !== 'sample-kobo-reply:close') {
      return;
    }
    frame.style.display = 'none';
    document.body.appendChild(launcher);
    launcher.focus();
  });
})();
