import { REGLAMENTO_DATA } from '../data/reglamento.js';
import { state } from '../state/store.js';
import { triggerLucide } from '../utils/dom.js';

const ACTIVE_CAT_CLASS = 'px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition btn-uns-primary';
const INACTIVE_CAT_CLASS =
  'px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition bento-card text-slate-600 dark:text-slate-300 hover:border-uns-burgundy/50';

function syncCategoryButtons() {
  document.querySelectorAll('[data-reg-category]').forEach(btn => {
    const cat = btn.getAttribute('data-reg-category');
    btn.className = cat === state.regCategory ? ACTIVE_CAT_CLASS : INACTIVE_CAT_CLASS;
  });
}

export function renderNormativaCards() {
  const grid = document.getElementById('normativa-cards-grid');
  if (!grid) return;

  syncCategoryButtons();

  const filtered = REGLAMENTO_DATA.filter(item => {
    const matchesCat = state.regCategory === 'Todos' || item.categoria === state.regCategory;
    const s = state.regSearch.toLowerCase();
    const matchesSearch = !s ||
      item.titulo.toLowerCase().includes(s) ||
      item.contenido.toLowerCase().includes(s) ||
      item.palabras_clave.some(k => k.toLowerCase().includes(s)) ||
      `artículo ${item.articulo}`.includes(s);
    return matchesCat && matchesSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="md:col-span-2 p-8 text-center bento-card rounded-2xl space-y-2">
        <i data-lucide="book-x" class="w-8 h-8 text-slate-400 mx-auto"></i>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white">No se encontraron artículos</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400">Prueba con otra palabra clave o selecciona la categoría "Todos".</p>
      </div>
    `;
    triggerLucide();
    return;
  }

  grid.innerHTML = filtered.map((item, idx) => `
    <article class="p-5 rounded-2xl bento-card bento-card-interactive flex flex-col justify-between gap-4 animate-fade-up stagger-${(idx % 4) + 1}">
      <div class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-uns-burgundy/12 text-uns-burgundy dark:bg-uns-burgundy/25 dark:text-rose-200 border border-uns-burgundy/15">
            Art. ${item.articulo} • ${item.categoria}
          </span>
          <span class="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate">${item.capitulo}</span>
        </div>
        <h4 class="font-bold text-sm text-slate-900 dark:text-white leading-snug">${item.titulo}</h4>
        <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${item.contenido}</p>
      </div>
      <div class="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1">
          ${item.palabras_clave.slice(0, 3).map(kw => `<span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 font-medium">#${kw}</span>`).join('')}
        </div>
        <button data-ask-article="${item.articulo}" data-article-title="${item.titulo.replace(/"/g, '&quot;')}" class="text-[11px] font-bold text-uns-burgundy dark:text-rose-300 hover:underline flex items-center gap-1 cursor-pointer flex-shrink-0">
          <span>Consultar RAG</span>
          <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    </article>
  `).join('');

  triggerLucide();
}

export function initNormativaView({ onAskArticle }) {
  document.getElementById('normativa-search-input')?.addEventListener('input', (e) => {
    state.regSearch = e.target.value;
    renderNormativaCards();
  });

  document.querySelectorAll('[data-reg-category]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.regCategory = btn.getAttribute('data-reg-category') || 'Todos';
      renderNormativaCards();
    });
  });

  document.getElementById('normativa-cards-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ask-article]');
    if (!btn) return;
    const artNum = btn.getAttribute('data-ask-article');
    const title = btn.getAttribute('data-article-title');
    onAskArticle?.(artNum, title);
  });
}
