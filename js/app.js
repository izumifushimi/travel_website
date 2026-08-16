/* ===== 主控制器 ===== */
const App = {
  path: { continent: null, country: null, province: null, city: null },
  visitedOnly: false,

  async start() {
    try {
      await Store.load();
    } catch (e) {
      document.getElementById('loader').innerHTML =
        '<div class="l-inner"><div class="l-mark">出错了</div><div class="l-text">' + e.message + '</div></div>';
      return;
    }

    Globe.init((type, item) => this.navigate(type, item));
    Search.init((type, item) => this.navigate(type, item));
    Music.init();
    this.bindUI();

    Globe.showWorld();
    this.updateBreadcrumb();
    this.updateVisitedCount();

    // 隐藏加载动画
    setTimeout(() => document.getElementById('loader').classList.add('hide'), 800);
  },

  navigate(type, item) {
    if (type === 'continent') {
      this.path = { continent: item, country: null, province: null, city: null };
      Globe.showContinent(item);
      this.openGrid('continent', item);
      this.closeDetail();
    } else if (type === 'country') {
      const cont = Store.continentOfCountry(item);
      this.path = { continent: cont, country: item, province: null, city: null };
      Globe.showCountry(item);
      this.openGrid('country', item);
      this.closeDetail();
    } else if (type === 'region') {
      this.onRegionClick(item);
      return;
    } else if (type === 'city') {
      const co = Store.countryOfCity(item);
      const cont = Store.continentOfCountry(co);
      this.path.continent = cont; this.path.country = co; this.path.city = item;
      Globe.showCity(item);
      this.renderDetail(item);
      this.closeGrid();
    } else if (type === 'sight') {
      Globe.focusSight(item);
      return;
    }
    this.updateBreadcrumb();
  },

  // 4 个直辖市（京津沪渝）本身是省级块，点一下直接进城市，不下钻到市辖区
  MUNICIPALITIES: new Set([110000, 120000, 310000, 500000]),

  // 点击行政区块
  onRegionClick(m) {
    const isMunicipality = m.admLevel === 'province' && this.MUNICIPALITIES.has(Number(m.adcode));
    // 中国省级且可下钻（直辖市除外）→ 进入地级市层
    if (m.canDrill && !isMunicipality) {
      this.path.province = { regionName: m.regionName, adcode: m.adcode, centroid: m.centroid };
      Globe.showProvince(m.country, m);
      this.openGridForProvince(m);
      this.updateBreadcrumb();
      return;
    }
    // 区块内有城市（直辖市，或已下钻到的地级市块）
    if (m.cities.length === 1) {
      this.navigate('city', m.cities[0]);
    } else if (m.cities.length > 1) {
      // 多个城市：右侧列出让用户选
      this.openGridForCities(m.regionName, m.cities);
    } else {
      this.toast(`「${m.regionName || '这里'}」还没有旅行记录`);
    }
  },

  goHome() {
    this.path = { continent: null, country: null, province: null, city: null };
    Globe.showWorld();
    this.closeGrid(); this.closeDetail();
    this.updateBreadcrumb();
  },

  // 返回上一级
  goBack() {
    const p = this.path;
    if (p.city) {                       // 城市 → 回到省(中国) 或 国家
      this.closeDetail();
      if (p.province) {
        Globe.showProvince(p.country, { adcode: p.province.adcode, regionName: p.province.regionName, centroid: p.province.centroid, country: p.country });
        this.openGridForProvince({ country: p.country, regionName: p.province.regionName, centroid: p.province.centroid });
        this.path.city = null;
      } else {
        this.navigate('country', p.country);
        return;
      }
    } else if (p.province) {            // 省 → 回到国家
      this.path.province = null;
      this.navigate('country', p.country);
      return;
    } else if (p.country) {             // 国家 → 回到大洲
      this.navigate('continent', p.continent);
      return;
    } else if (p.continent) {           // 大洲 → 回到地球
      this.goHome();
      return;
    }
    this.updateBreadcrumb();
  },

  // 轻提示
  toast(text) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = text; el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  },

  // ===== 面包屑 =====
  updateBreadcrumb() {
    const bc = document.getElementById('breadcrumb');
    const p = this.path;
    let parts = [`<span class="crumb" data-nav="home">🌍 地球</span>`];
    if (p.continent) parts.push(`<span class="sep">›</span><span class="crumb ${!p.country ? 'current' : ''}" data-nav="continent">${p.continent.cn}</span>`);
    if (p.country) parts.push(`<span class="sep">›</span><span class="crumb ${!p.province && !p.city ? 'current' : ''}" data-nav="country">${p.country.cn}</span>`);
    if (p.province) parts.push(`<span class="sep">›</span><span class="crumb ${!p.city ? 'current' : ''}" data-nav="province">${p.province.regionName}</span>`);
    if (p.city) parts.push(`<span class="sep">›</span><span class="crumb current" data-nav="city">${p.city.cn}</span>`);
    bc.innerHTML = parts.join('');
    // 只要不在地球首页，就显示返回按钮
    const backBtn = document.getElementById('backBtn');
    if (backBtn) backBtn.style.display = p.continent ? 'grid' : 'none';
    bc.querySelectorAll('.crumb').forEach(el => {
      el.addEventListener('click', () => {
        const nav = el.dataset.nav;
        if (nav === 'home') this.goHome();
        else if (nav === 'continent') this.navigate('continent', p.continent);
        else if (nav === 'country') this.navigate('country', p.country);
        else if (nav === 'province' && p.province) {
          Globe.showProvince(p.country, { adcode: p.province.adcode, regionName: p.province.regionName, centroid: p.province.centroid, country: p.country });
          this.path.city = null; this.updateBreadcrumb();
        }
      });
    });
  },

  // ===== 城市格子面板 =====
  openGrid(scope, item) {
    const panel = document.getElementById('gridPanel');
    const title = document.getElementById('gridPanelTitle');
    const grid = document.getElementById('cityGrid');
    let cities = scope === 'continent' ? Store.citiesOfContinent(item.id) : Store.citiesOfCountry(item.id);
    title.textContent = `${item.cn} · 城市 ${cities.length}`;
    if (this.visitedOnly) cities = cities.filter(c => c.visited);

    if (!cities.length) {
      grid.innerHTML = '<div class="d-empty-hint">暂无城市数据</div>';
    } else {
      // 如果是大洲视图，按国家分组
      if (scope === 'continent') {
        grid.innerHTML = this._renderCitiesGroupedByCountry(cities);
      } else {
        // 国家视图，直接列出
        grid.innerHTML = cities.map(c => this._cityCellHtml(c)).join('');
      }
      this._bindCityCells(grid);
    }
    panel.classList.add('show');
  },

  // 按国家分组渲染城市
  _renderCitiesGroupedByCountry(cities) {
    const countryMap = {
      'cn': { name: '中国', flag: '🇨🇳' },
      'jp': { name: '日本', flag: '🇯🇵' },
      'th': { name: '泰国', flag: '🇹🇭' },
      'us': { name: '美国', flag: '🇺🇸' },
      'fr': { name: '法国', flag: '🇫🇷' },
      'it': { name: '意大利', flag: '🇮🇹' },
      'gb': { name: '英国', flag: '🇬🇧' },
      'de': { name: '德国', flag: '🇩🇪' },
      'es': { name: '西班牙', flag: '🇪🇸' },
      'nl': { name: '荷兰', flag: '🇳🇱' },
      'be': { name: '比利时', flag: '🇧🇪' },
      'ch': { name: '瑞士', flag: '🇨🇭' },
      'at': { name: '奥地利', flag: '🇦🇹' },
      'cz': { name: '捷克', flag: '🇨🇿' },
      'gr': { name: '希腊', flag: '🇬🇷' },
      'tr': { name: '土耳其', flag: '🇹🇷' },
      'ae': { name: '阿联酋', flag: '🇦🇪' },
      'sg': { name: '新加坡', flag: '🇸🇬' },
      'my': { name: '马来西亚', flag: '🇲🇾' },
      'kr': { name: '韩国', flag: '🇰🇷' },
      'au': { name: '澳大利亚', flag: '🇦🇺' },
      'nz': { name: '新西兰', flag: '🇳🇿' },
      'ca': { name: '加拿大', flag: '🇨🇦' }
    };

    // 按国家分组
    const grouped = {};
    cities.forEach(city => {
      if (!grouped[city.country]) grouped[city.country] = [];
      grouped[city.country].push(city);
    });

    // 渲染各组
    return Object.entries(grouped).map(([countryCode, countryCities]) => {
      const countryInfo = countryMap[countryCode] || { name: countryCode.toUpperCase(), flag: '🌍' };
      return `
        <div class="country-group">
          <div class="country-group-header">
            <span class="country-flag">${countryInfo.flag}</span>
            <span class="country-name">${countryInfo.name}</span>
            <span class="country-count">${countryCities.length}</span>
          </div>
          ${countryCities.map(c => this._cityCellHtml(c)).join('')}
        </div>
      `;
    }).join('');
  },

  closeGrid() { document.getElementById('gridPanel').classList.remove('show'); },

  // 中国省级：右侧列出该省下已记录的城市（引导下钻）
  openGridForProvince(m) {
    const panel = document.getElementById('gridPanel');
    const title = document.getElementById('gridPanelTitle');
    const grid = document.getElementById('cityGrid');
    const cities = Store.citiesOfCountry(m.country.id).filter(c =>
      c.lon != null && this._nearCentroid(c, m));
    title.textContent = `${m.regionName} · 点区块进入城市`;
    grid.innerHTML = cities.length
      ? cities.map(c => this._cityCellHtml(c)).join('')
      : '<div class="d-empty-hint" style="grid-column:1/-1">该省份下暂无已记录城市，点地图上的地级市区块即可进入</div>';
    this._bindCityCells(grid);
    panel.classList.add('show');
  },

  // 一个区块内含多个城市：列出让用户选
  openGridForCities(regionName, cities) {
    const panel = document.getElementById('gridPanel');
    const title = document.getElementById('gridPanelTitle');
    const grid = document.getElementById('cityGrid');
    title.textContent = `${regionName} · 城市 ${cities.length}`;
    grid.innerHTML = cities.map(c => this._cityCellHtml(c)).join('');
    this._bindCityCells(grid);
    panel.classList.add('show');
  },

  // 粗略判断城市是否在该省范围（用省中心附近，作为格子展示用；点击仍以地图区块为准）
  _nearCentroid(c, m) {
    if (!m.centroid) return true;
    const dx = c.lon - m.centroid[0], dy = c.lat - m.centroid[1];
    return Math.sqrt(dx * dx + dy * dy) < 8;
  },

  _cityCellHtml(c) {
    return `<div class="city-cell ${c.visited ? 'visited' : ''}" data-id="${c.id}">
      <div class="city-cell-header">
        <div class="cc-cn">${c.cn}</div>
        <div class="cc-stars">${'★'.repeat(c.rating || 0)}</div>
      </div>
      <div class="cc-en">${c.en || ''}</div>
    </div>`;
  },

  _bindCityCells(grid) {
    grid.querySelectorAll('.city-cell').forEach(el => {
      el.addEventListener('click', () => {
        const city = Store.cities.find(c => c.id === el.dataset.id);
        this.navigate('city', city);
      });
    });
  },

  // ===== 城市详情面板 =====
  renderDetail(city) {
    const scroll = document.getElementById('detailScroll');
    const stars = Array.from({ length: 5 }, (_, i) =>
      `<span class="${i < (city.rating || 0) ? '' : 'empty-star'}">★</span>`).join('');
    const hero = (city.images && city.images.length)
      ? `<div class="d-hero"><img src="${city.images[0]}" alt="${city.cn}"/>`
      : `<div class="d-hero empty">（暂无图片，可在 data.json 的 images 中添加）`;

    scroll.innerHTML = `
      ${hero}
        <div class="d-title">
          <div class="d-cn">${city.cn}</div>
          <div class="d-en">${city.en || ''}</div>
        </div>
      </div>
      <div class="d-body">
        <div class="d-meta">
          <div class="d-stars">${stars}</div>
          <span class="visited-badge ${city.visited ? 'yes' : 'no'}">
            ${city.visited ? '✓ 已去过' : '○ 尚未前往'}
          </span>
        </div>
        <div class="d-section">
          <h3>简介</h3>
          <div class="d-intro">${city.intro || '<span class="d-empty-hint">待填写</span>'}</div>
        </div>
        ${this.sectionList('推荐美食', city.foods, 'food')}
        ${this.sectionSights('人文景点', city.culture, '⛩')}
        ${this.sectionSights('自然景观', city.nature, '⛰')}
        ${this.sectionGallery(city.images)}
      </div>`;

    scroll.querySelectorAll('.d-list-item.geo').forEach(el => {
      el.addEventListener('click', () => {
        const kind = el.dataset.kind, idx = +el.dataset.idx;
        const s = (kind === 'nature' ? city.nature : city.culture)[idx];
        Globe.focusSight(s);
      });
    });
    scroll.querySelectorAll('.d-gallery img[data-lb-idx]').forEach(el => {
      el.addEventListener('click', () => this.openLightbox(city.images, +el.dataset.lbIdx));
    });
    document.getElementById('detailPanel').classList.add('show');
  },

  sectionList(title, arr, kind) {
    if (!arr || !arr.length) return `<div class="d-section"><h3>${title}</h3><div class="d-empty-hint">待填写</div></div>`;
    if (kind === 'food') {
      return `<div class="d-section"><h3>${title}</h3><div class="food-tags">
        ${arr.map(f => `<span class="food-tag">${f}</span>`).join('')}</div></div>`;
    }
    return '';
  },

  sectionSights(title, arr, icon) {
    const kind = title.includes('自然') ? 'nature' : 'culture';
    if (!arr || !arr.length) return `<div class="d-section"><h3>${title}</h3><div class="d-empty-hint">待填写</div></div>`;
    const items = arr.map((s, i) => {
      const geo = (s.lon != null && s.lat != null);
      return `<div class="d-list-item ${geo ? 'geo' : ''}" data-kind="${kind}" data-idx="${i}">
        <span class="li-icon">${icon}</span>
        <div class="li-body">
          <div class="li-name">${s.cn}${s.en ? ` <span class="cc-en">${s.en}</span>` : ''}</div>
          ${s.desc ? `<div class="li-desc">${s.desc}</div>` : ''}
        </div>
        ${geo ? '<span class="li-locate">📍定位</span>' : ''}
      </div>`;
    }).join('');
    return `<div class="d-section"><h3>${title}</h3><div class="d-list">${items}</div></div>`;
  },

  sectionGallery(images) {
    if (!images || !images.length) return `<div class="d-section"><h3>相册</h3><div class="d-empty-hint">待填写（把图片放进 data/images/ 后在 images 数组里写路径）</div></div>`;
    return `<div class="d-section"><h3>相册</h3><div class="d-gallery">
      ${images.map((src, i) => `<img src="${src}" loading="lazy" data-lb-idx="${i}"/>`).join('')}
    </div></div>`;
  },

  // ===== 相册灯箱 =====
  lb: { images: [], idx: 0 },
  openLightbox(images, idx) {
    this.lb.images = images; this.lb.idx = idx;
    document.getElementById('lbImg').src = images[idx];
    document.getElementById('lbCount').textContent = `${idx + 1} / ${images.length}`;
    document.getElementById('lightbox').classList.add('show');
  },
  closeLightbox() { document.getElementById('lightbox').classList.remove('show'); },
  lightboxStep(delta) {
    const n = this.lb.images.length;
    if (!n) return;
    this.lb.idx = (this.lb.idx + delta + n) % n;
    document.getElementById('lbImg').src = this.lb.images[this.lb.idx];
    document.getElementById('lbCount').textContent = `${this.lb.idx + 1} / ${n}`;
  },
  lightboxOpen() { return document.getElementById('lightbox').classList.contains('show'); },

  closeDetail() { document.getElementById('detailPanel').classList.remove('show'); },

  updateVisitedCount() { document.getElementById('visitedCount').textContent = Store.visitedCount(); },

  // ===== UI 绑定 =====
  bindUI() {
    document.getElementById('brandHome').addEventListener('click', () => this.goHome());
    document.getElementById('backBtn').addEventListener('click', () => this.goBack());
    document.getElementById('zoomIn').addEventListener('click', () => Globe.zoomIn());
    document.getElementById('zoomOut').addEventListener('click', () => Globe.zoomOut());
    document.getElementById('detailClose').addEventListener('click', () => this.closeDetail());
    document.getElementById('gridPanelClose').addEventListener('click', () => this.closeGrid());

    const vt = document.getElementById('visitedToggle');
    vt.addEventListener('click', () => {
      this.visitedOnly = !this.visitedOnly;
      vt.classList.toggle('active', this.visitedOnly);
      if (this.path.country) this.openGrid('country', this.path.country);
      else if (this.path.continent) this.openGrid('continent', this.path.continent);
    });

    // 留言板
    const mask = document.getElementById('msgMask');
    document.getElementById('msgBtn').addEventListener('click', () => { mask.classList.add('show'); this.loadGiscus(); });
    document.getElementById('msgClose').addEventListener('click', () => mask.classList.remove('show'));
    mask.addEventListener('click', (e) => { if (e.target === mask) mask.classList.remove('show'); });

    // 相册灯箱
    const lb = document.getElementById('lightbox');
    document.getElementById('lbClose').addEventListener('click', () => this.closeLightbox());
    document.getElementById('lbPrev').addEventListener('click', (e) => { e.stopPropagation(); this.lightboxStep(-1); });
    document.getElementById('lbNext').addEventListener('click', (e) => { e.stopPropagation(); this.lightboxStep(1); });
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.id === 'lbImg') this.closeLightbox(); });

    document.addEventListener('keydown', (e) => {
      if (this.lightboxOpen()) {          // 灯箱打开时：Esc 关、左右切换
        if (e.key === 'Escape') this.closeLightbox();
        else if (e.key === 'ArrowLeft') this.lightboxStep(-1);
        else if (e.key === 'ArrowRight') this.lightboxStep(1);
        return;
      }
      if (e.key === 'Escape') { this.closeDetail(); mask.classList.remove('show'); }
    });
  },

  // 懒加载 Giscus 留言板
  loadGiscus() {
    const mount = document.getElementById('giscusMount');
    if (mount.dataset.loaded) return;
    if (!GISCUS_CONFIG.repo || GISCUS_CONFIG.repo.includes('你的')) {
      mount.innerHTML = '<div class="d-empty-hint">留言板尚未配置。请在 js/app.js 顶部的 GISCUS_CONFIG 填写你的仓库信息（见 部署说明.md）。</div>';
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://giscus.app/client.js';
    s.setAttribute('data-repo', GISCUS_CONFIG.repo);
    s.setAttribute('data-repo-id', GISCUS_CONFIG.repoId);
    s.setAttribute('data-category', GISCUS_CONFIG.category);
    s.setAttribute('data-category-id', GISCUS_CONFIG.categoryId);
    s.setAttribute('data-mapping', 'title');
    s.setAttribute('data-term', '和泉旅记 · 留言板');
    s.setAttribute('data-strict', '0');
    s.setAttribute('data-reactions-enabled', '1');
    s.setAttribute('data-emit-metadata', '0');
    s.setAttribute('data-input-position', 'top');
    s.setAttribute('data-theme', 'dark_dimmed');
    s.setAttribute('data-lang', 'zh-CN');
    s.crossOrigin = 'anonymous'; s.async = true;
    mount.appendChild(s);
    mount.dataset.loaded = '1';
  }
};

// Giscus 配置（部署时填写，详见 部署说明.md）
const GISCUS_CONFIG = {
  repo: '你的用户名/你的仓库名',
  repoId: '',
  category: 'Announcements',
  categoryId: ''
};

document.addEventListener('DOMContentLoaded', () => App.start());
