export function triggerLucide() {
  setTimeout(() => {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }, 20);
}

export function formatMessageContent(text) {
  if (!text) return '';
  return text.replace(
    /\*\*(.*?)\*\*/g,
    '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>'
  );
}

export function downloadBlobUrl(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function copyToClipboard(text) {
  return navigator.clipboard.writeText(text);
}

export function formatCurrentTimestamp() {
  const now = new Date();
  return `${now.toLocaleDateString('es-PE')} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}
