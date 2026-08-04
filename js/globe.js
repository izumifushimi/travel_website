/* ===== Cesium 3D 地球 + 大洲/国家标记 + 行政区块 ===== */
const Globe = {
  viewer: null,
  level: 'world',          // world | continent | country | province | city
  entities: [],
  regionCache: {},         // 行政边界缓存：key -> geojson
  onPick: null,
  _handler: null,

  init(onPick) {
    this.onPick = onPick;
    this.viewer = new Cesium.Viewer('cesiumContainer', {
      baseLayer: this._buildBaseLayer(),
      baseLayerPicker: false, geocoder: false, homeButton: false,
      sceneModePicker: false, navigationHelpButton: false, animation: false,
      timeline: false, fullscreenButton: false, infoBox: false,
      selectionIndicator: false,
      creditContainer: document.createElement('div'),
      contextOptions: { webgl: { alpha: false } }
    });
    const s = this.viewer.scene;
    s.globe.enableLighting = true;
    s.globe.showGroundAtmosphere = true;
    s.skyAtmosphere.show = true;
    s.fog.enabled = true;
    s.globe.baseColor = Cesium.Color.fromCssColorString('#0e1420');
    // 相机控制：滚轮/双指缩放、拖动旋转、右键/双指倾斜全部开启
    const cc = s.screenSpaceCameraController;
    cc.enableZoom = true;
    cc.enableRotate = true;
    cc.enableTilt = true;
    cc.enableTranslate = true;
    cc.enableLook = true;
    cc.minimumZoomDistance = 300;      // 允许贴近城市街区
    cc.maximumZoomDistance = 5.0e7;
    this._bindClick();
    this._initAtmosphereGlow();
    this._fixTrackpadZoom();
    return this;
  },

  /* ===== 卫星影像源（免 token）=====
   * 改 IMAGERY_SOURCE：'esri'（默认，全球）| 'tianditu'（需填 key）
   * 天地图 key：https://console.tianditu.gov.cn/api/key */
  _buildBaseLayer() {
    const IMAGERY_SOURCE = 'esri';
    const TIANDITU_KEY = '你的天地图key';
    if (IMAGERY_SOURCE === 'tianditu') {
      return new Cesium.ImageryLayer(new Cesium.UrlTemplateImageryProvider({
        url: `https://t{s}.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_KEY}`,
        subdomains: ['0','1','2','3','4','5','6','7'], maximumLevel: 18
      }));
    }
    return Cesium.ImageryLayer.fromProviderAsync(
      Cesium.ArcGisMapServerImageryProvider.fromUrl(
        'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
      )
    );
  },

  _fixTrackpadZoom() {
    const canvas = this.viewer.scene.canvas;
    // Mac 触控板捏合 = wheel + ctrlKey，浏览器默认把它拦截为页面缩放。
    // passive:false + preventDefault 让浏览器放手，Cesium 的 wheel 监听器接管缩放。
    canvas.style.touchAction = 'none';
    canvas.addEventListener('wheel', e => e.preventDefault(), { passive: false });
  },

  // 按当前离地高度的比例缩放（factor<1 放大，>1 缩小），带边界保护
  _zoomBy(factor) {
    const cam = this.viewer.camera;
    const carto = cam.positionCartographic;
    const h = carto.height;
    const cc = this.viewer.scene.screenSpaceCameraController;
    let target = h * factor;
    target = Math.max(cc.minimumZoomDistance, Math.min(cc.maximumZoomDistance, target));
    const move = h - target;         // 正=拉近，负=拉远
    if (Math.abs(move) < 1) return;
    if (move > 0) cam.zoomIn(move);
    else cam.zoomOut(-move);
  },
  zoomIn()  { this._zoomBy(0.5); },   // 高度减半 = 放大一档
  zoomOut() { this._zoomBy(2.0); },   // 高度翻倍 = 缩小一档

  _initAtmosphereGlow() {
    const sky = this.viewer.scene.skyAtmosphere;
    sky.hueShift = -0.02; sky.saturationShift = 0.1; sky.brightnessShift = 0.05;
  },

  clearEntities() {
    this.entities.forEach(e => this.viewer.entities.remove(e));
    this.entities = [];
  },

  _pos(lon, lat, h = 0) { return Cesium.Cartesian3.fromDegrees(lon, lat, h); },

  flyTo(lon, lat, height, duration = 2.0) {
    this.viewer.camera.flyTo({
      destination: this._pos(lon, lat, height),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
      duration
    });
  },

  // 大洲/国家可点击标记
  _addMarker({ lon, lat, cn, type, item, visited }) {
    const color = visited ? '#e8a15c' : '#f7efe3';
    const ent = this.viewer.entities.add({
      position: this._pos(lon, lat, 20000),
      point: {
        pixelSize: visited ? 15 : 11,
        color: Cesium.Color.fromCssColorString(color).withAlpha(0.95),
        outlineColor: Cesium.Color.fromCssColorString(visited ? '#fff2dd' : '#e8a15c').withAlpha(0.7),
        outlineWidth: visited ? 3 : 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        scaleByDistance: new Cesium.NearFarScalar(2.0e6, 1.4, 4.0e7, 0.5)
      },
      label: {
        text: cn, font: '15px "Noto Serif SC", sans-serif',
        fillColor: Cesium.Color.fromCssColorString('#f7efe3'),
        outlineColor: Cesium.Color.fromCssColorString('#0e1420'),
        outlineWidth: 4, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(0, -22),
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        scaleByDistance: new Cesium.NearFarScalar(2.0e6, 1.0, 5.0e7, 0.55),
        translucencyByDistance: new Cesium.NearFarScalar(1.0e7, 1.0, 6.0e7, 0.0)
      }
    });
    ent._meta = { type, item };
    this.entities.push(ent);
    return ent;
  },

  // ===== 世界视图：全部 6 大洲 =====
  showWorld() {
    this.level = 'world';
    this.clearEntities();
    Store.continents.forEach(ct => {
      this._addMarker({ lon: ct.lon, lat: ct.lat, cn: ct.cn, type: 'continent',
        item: ct, visited: Store.continentHasVisited(ct.id) });
    });
    this.flyTo(0, 20, 2.6e7);
  },

  // ===== 大洲视图：该洲全部国家 =====
  showContinent(ct) {
    this.level = 'continent';
    this.clearEntities();
    Store.countriesOfContinent(ct.id).forEach(co => {
      this._addMarker({ lon: co.lon, lat: co.lat, cn: co.cn, type: 'country',
        item: co, visited: Store.countryHasVisited(co.id) });
    });
    this.flyTo(ct.lon, ct.lat, 9.5e6);
  },

  // ===== 国家视图：加载并绘制行政区块 =====
  async showCountry(co) {
    this.level = 'country';
    this.clearEntities();
    this.flyTo(co.lon, co.lat, 3.2e6);
    this._loading(true, `正在加载 ${co.cn} 的行政区…`);
    try {
      const geojson = await this._fetchBoundary(co);
      this._drawRegions(geojson, { country: co, admLevel: co.src === 'cn' ? 'province' : 'adm1', province: null });
    } catch (e) {
      // 中国已有本地后备，走到这里说明网络与本地文件都挂了，属异常；
      // 外国则多半是没跑 build-adm1.py 生成数据。
      const msg = co.src === 'cn'
        ? `${co.cn} 行政区加载失败，请检查网络后重试`
        : `${co.cn} 暂无行政区数据（运行 tools/build-adm1.py 生成）`;
      this._loading(true, msg);
      setTimeout(() => this._loading(false), 2800);
      console.warn('boundary load failed for', co.iso3, e);
      return;
    }
    this._loading(false);
  },

  // ===== 中国省级下钻：加载该省地级市 =====
  async showProvince(co, province) {
    this.level = 'province';
    this.clearEntities();
    if (province.centroid) this.flyTo(province.centroid[0], province.centroid[1], 1.4e6);
    this._loading(true, `正在加载 ${province.regionName} 的地级市…`);
    try {
      // 优先读仓库内打包好的地级市数据（同源、秒开）；缺失才走在线 DataV
      let geojson;
      try {
        geojson = await this._fetchJson('cn-' + province.adcode, `data/adm1/cn/${province.adcode}.json`);
      } catch (e) {
        geojson = await this._fetchJson('cn-' + province.adcode + '-online',
          `https://geo.datav.aliyun.com/areas_v3/bound/${province.adcode}_full.json`);
      }
      this._drawRegions(geojson, { country: co, admLevel: 'city', province });
    } catch (e) {
      this._loading(true, '地级市数据加载失败');
      setTimeout(() => this._loading(false), 2500);
      return;
    }
    this._loading(false);
  },

  // 获取国家行政边界：中国用阿里 DataV，其他读取仓库内打包好的数据（同源，永不超时）
  async _fetchBoundary(co) {
    if (co.src === 'cn') {
      // 优先读仓库内打包好的 DataV 数据（同源、秒开、含 adcode/childrenNum 可下钻）。
      // 本地缺失时才走阿里云 DataV 在线接口，再不行回退 Natural Earth 省界。
      try {
        return await this._fetchJson('cn-100000', 'data/adm1/cn/100000.json');
      } catch (e) {
        console.warn('本地全国数据缺失，尝试在线 DataV', e);
        try {
          return await this._fetchJson('cn-100000-online',
            'https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json');
        } catch (e2) {
          console.warn('DataV 也失败，回退本地 CHN.json（仅省界、不可下钻）', e2);
          return this._fetchJson('adm1-CHN', 'data/adm1/CHN.json');
        }
      }
    }
    // 外国行政区数据由 tools/build-adm1.py 预先下载并打包进仓库
    // 路径相对页面，GitHub Pages 同源直出，不依赖任何外部 CDN
    return this._fetchJson('adm1-' + co.iso3, `data/adm1/${co.iso3}.json`);
  },

  async _fetchJson(cacheKey, url) {
    if (this.regionCache[cacheKey]) return this.regionCache[cacheKey];
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    this.regionCache[cacheKey] = data;
    return data;
  },

  // 绘制行政区块多边形（可点击 + 含去过城市则高亮）
  _drawRegions(geojson, ctx) {
    const feats = geojson.features || [];
    feats.forEach(f => {
      const g = f.geometry; if (!g) return;
      const p = f.properties || {};
      // 台湾作为独立国家展示，不在中国地图里画（阿里数据台湾 adcode=710000）
      if (ctx.country.id === 'cn' && p.adcode === 710000) return;
      const regionName = p.name || p.shapeName || '';
      const adcode = p.adcode;
      const centroid = p.centroid || p.center;
      const childrenNum = p.childrenNum;

      const citiesInside = Store.cities.filter(c =>
        c.country === ctx.country.id && c.lon != null &&
        Geo.pointInGeometry([c.lon, c.lat], g.type, g.coordinates));
      const visited = citiesInside.some(c => c.visited);

      const meta = {
        type: 'region', country: ctx.country, admLevel: ctx.admLevel,
        regionName, adcode, centroid, childrenNum,
        cities: citiesInside, province: ctx.province,
        canDrill: ctx.admLevel === 'province' && childrenNum > 0
      };
      this._addPolygon(g, meta, visited, !!citiesInside.length);

      if (citiesInside.length && centroid) {
        const lab = this.viewer.entities.add({
          position: this._pos(centroid[0], centroid[1], 5000),
          label: {
            text: regionName, font: '14px "Noto Serif SC", sans-serif',
            fillColor: Cesium.Color.fromCssColorString('#fff2dd'),
            outlineColor: Cesium.Color.fromCssColorString('#0e1420'),
            outlineWidth: 4, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
          }
        });
        lab._meta = meta; this.entities.push(lab);
      }
    });
  },

  _addPolygon(geometry, meta, visited, hasCity) {
    const polys = geometry.type === 'MultiPolygon'
      ? geometry.coordinates : [geometry.coordinates];
    const fill = visited
      ? Cesium.Color.fromCssColorString('#e8a15c').withAlpha(0.42)
      : (hasCity ? Cesium.Color.fromCssColorString('#f3c98b').withAlpha(0.18)
                 : Cesium.Color.fromCssColorString('#ffffff').withAlpha(0.05));
    const outline = visited
      ? Cesium.Color.fromCssColorString('#fff2dd')
      : Cesium.Color.fromCssColorString('#e8a15c').withAlpha(0.55);
    polys.forEach(poly => {
      const flat = [];
      poly[0].forEach(c => { flat.push(c[0], c[1]); });
      const ent = this.viewer.entities.add({
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
          material: fill, outline: true, outlineColor: outline,
          height: 0, classificationType: Cesium.ClassificationType.BOTH
        }
      });
      ent._meta = meta; this.entities.push(ent);
    });
  },

  showCity(city) {
    this.level = 'city';
    this.clearEntities();
    this.flyTo(city.lon, city.lat, 12000, 1.6);
    this.plotSights(city);
  },

  plotSights(city) {
    const draw = (arr, icon, kind) => (arr || []).forEach(s => {
      if (s.lon == null || s.lat == null) return;
      const ent = this.viewer.entities.add({
        position: this._pos(s.lon, s.lat),
        billboard: {
          image: this._pinCanvas(kind === 'nature' ? '#7fd18b' : '#e8a15c', icon),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY
        },
        label: {
          text: s.cn, font: '14px "Noto Serif SC", sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#0e1420'),
          outlineWidth: 4, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -42),
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY
        }
      });
      ent._meta = { type: 'sight', item: s }; this.entities.push(ent);
    });
    draw(city.culture, '⛩', 'culture');
    draw(city.nature, '⛰', 'nature');
  },

  _pinCanvas(color, emoji) {
    const c = document.createElement('canvas'); c.width = 44; c.height = 56;
    const x = c.getContext('2d');
    x.fillStyle = color; x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2.5;
    x.beginPath(); x.arc(22, 20, 16, Math.PI, 0);
    x.bezierCurveTo(38, 34, 26, 40, 22, 54);
    x.bezierCurveTo(18, 40, 6, 34, 6, 20);
    x.closePath(); x.fill(); x.stroke();
    x.font = '16px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(emoji, 22, 20);
    return c;
  },

  focusSight(s) {
    if (s.lon == null || s.lat == null) return;
    this.flyTo(s.lon, s.lat, 4000, 1.4);
  },

  _loading(show, text) {
    const el = document.getElementById('regionLoading');
    if (!el) return;
    if (show) { el.textContent = text || '加载中…'; el.classList.add('show'); }
    else el.classList.remove('show');
  },

  _bindClick() {
    this._handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    this._handler.setInputAction((click) => {
      const picked = this.viewer.scene.pick(click.position);
      if (Cesium.defined(picked) && picked.id && picked.id._meta) {
        const m = picked.id._meta;
        if (!this.onPick) return;
        // region 传整个 meta（含区块信息）；其余类型传真实对象 item
        if (m.type === 'region') this.onPick('region', m);
        else this.onPick(m.type, m.item);
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }
};
