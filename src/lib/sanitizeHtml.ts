// Zengin metin (Bir Şey Öğrendim) HTML'ini ekrana basmadan önce temizler.
// İçerik normalde yalnızca kendi editörümüzden gelir, ama contentEditable'a
// başka bir sayfadan SÜRÜKLE-BIRAK ile HTML girebilir (ör. <img onerror=...>)
// ve kaydedilen HTML dangerouslySetInnerHTML ile çalıştırılır. Bu yüzden
// izin listesi (allowlist) ile yalnızca editörün ürettiği etiketler kalıyor;
// script, olay işleyicileri (on*), javascript: bağlantıları atılıyor.
const ALLOWED_TAGS = new Set([
  'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'BR', 'DIV', 'P', 'SPAN',
  'UL', 'OL', 'LI', 'IMG', 'A', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'PRE', 'CODE',
]);
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'SVG', 'MATH', 'FORM', 'NOSCRIPT']);
const ALLOWED_ATTRS: Record<string, string[]> = { IMG: ['src', 'alt'], A: ['href'] };

function isSafeUrl(value: string, forImage: boolean): boolean {
  const v = value.trim().toLowerCase();
  if (v.startsWith('https://') || v.startsWith('http://')) return true;
  if (forImage && /^data:image\/(png|jpe?g|gif|webp);/.test(v)) return true;
  return false;
}

function clean(node: Node): void {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      const tag = el.tagName.toUpperCase();
      if (DROP_WITH_CONTENT.has(tag)) {
        el.remove();
        continue;
      }
      clean(el);
      if (!ALLOWED_TAGS.has(tag)) {
        el.replaceWith(...Array.from(el.childNodes));
        continue;
      }
      const allowed = ALLOWED_ATTRS[tag] ?? [];
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const keep = allowed.includes(name) && ((name !== 'src' && name !== 'href') || isSafeUrl(attr.value, tag === 'IMG'));
        if (!keep) el.removeAttribute(attr.name);
      }
      if (tag === 'A') {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (child.nodeType !== Node.TEXT_NODE) {
      child.parentNode?.removeChild(child);
    }
  }
}

export function sanitizeHtml(html: string): string {
  // DOMParser ile ayrıştırılan belge "inert" — script çalışmaz, resim yüklenmez.
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  clean(doc.body);
  return doc.body.innerHTML;
}
