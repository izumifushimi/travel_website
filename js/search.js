/* ===== 搜索：大洲 / 国家 / 城市 ===== */
const Search = {
  input: null, results: null, onSelect: null,

  init(onSelect) {
    this.onSelect = onSelect;
    this.input = document.getElementById('searchInput');
    this.results = document.getElementById('searchResults');

    this.input.addEventListener('input', () => this.run(this.input.value.trim()));
    this.input.addEventListener('focus', () => { if (this.input.value.trim()) this.run(this.input.value.trim()); });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) this.hide();
    });
  },

  match(q, item) {
    const s = (q || '').toLowerCase();
    return item.cn.toLowerCase().includes(s) || (item.en || '').toLowerCase().includes(s);
  },

  run(q) {
    if (!q) { this.hide(); return; }
    const cont = Store.continents.filter(i => this.match(q, i));
    const coun = Store.countries.filter(i => this.match(q, i));
    const city = Store.cities.filter(i => this.match(q, i));
    this.render(q, { cont, coun, city });
  },

  render(q, groups) {
    let html = '';
    const grp = (title, arr, type) => {
      if (!arr.length) return;
      html += `<div class="sr-group-title">${title}</div>`;
      arr.slice(0, 8).forEach(it => {
        const visited = type === 'city' ? it.visited
          : type === 'country' ? Store.countryHasVisited(it.id)
          : Store.continentHasVisited(it.id);
        html += `<div class="sr-item" data-type="${type}" data-id="${it.id}">
          <span class="sr-type">${type === 'continent' ? '洲' : type === 'country' ? '国' : '城'}</span>
          <span class="sr-name"><b>${this.hl(it.cn, q)}</b> <span class="sr-en">${it.en || ''}</span></span>
          ${visited ? '<span class="sr-visited">✓ 去过</span>' : ''}
        </div>`;
      });
    };
    grp('大洲', groups.cont, 'continent');
    grp('国家', groups.coun, 'country');
    grp('城市', groups.city, 'city');
    if (!html) html = '<div class="sr-empty">没有找到相关地点</div>';
    this.results.innerHTML = html;
    this.results.classList.add('show');

    this.results.querySelectorAll('.sr-item').forEach(el => {
      el.addEventListener('click', () => {
        const type = el.dataset.type, id = el.dataset.id;
        const item = type === 'continent' ? Store.continentById[id]
          : type === 'country' ? Store.countryById[id]
          : Store.cities.find(c => c.id === id);
        this.input.value = ''; this.hide();
        this.onSelect(type, item);
      });
    });
  },

  hl(text, q) {
    if (!q) return text;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return text;
    return text.slice(0, i) + '<u>' + text.slice(i, i + q.length) + '</u>' + text.slice(i + q.length);
  },

  hide() { this.results.classList.remove('show'); }
};
