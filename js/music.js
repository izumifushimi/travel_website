/* ===== 背景音乐播放器 ===== */
const Music = {
  audio: null,
  list: [],
  idx: 0,
  ready: false,

  async init() {
    this.audio = document.getElementById('bgm');
    // 读取歌单清单（由 tools/build-playlist.py 生成）
    try {
      const res = await fetch('music/playlist.json');
      this.list = await res.json();
    } catch (e) {
      this.list = [];
      console.warn('未找到 music/playlist.json', e);
    }
    this._bindUI();
    // 恢复上次的音量 / 播放状态
    const vol = parseInt(localStorage.getItem('bgm-vol') ?? '55', 10);
    this.setVolume(vol);
    document.getElementById('mpVol').value = vol;

    if (!this.list.length) {
      document.getElementById('mpTitle').textContent = '暂无音乐（放入 music/ 后重跑脚本）';
      return;
    }
    this._load(0);
    this.ready = true;

    // 一次性解锁：浏览器禁止无交互自动播放，首次点击页面时若上次是开启则续播
    if (localStorage.getItem('bgm-on') === '1') {
      const resume = () => {
        this.play();
        window.removeEventListener('pointerdown', resume);
      };
      window.addEventListener('pointerdown', resume);
    }
  },

  _bindUI() {
    const toggle = document.getElementById('musicToggle');
    const pop = document.getElementById('musicPop');
    // 点音乐按钮：展开/收起面板；长按逻辑简单化——单击切换面板
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      pop.classList.toggle('show');
    });
    document.addEventListener('click', (e) => {
      if (!document.getElementById('musicCtrl').contains(e.target)) pop.classList.remove('show');
    });

    document.getElementById('mpPlay').addEventListener('click', () => this.toggle());
    document.getElementById('mpNext').addEventListener('click', () => this.next());
    document.getElementById('mpVol').addEventListener('input', (e) => this.setVolume(+e.target.value));

    this.audio.addEventListener('ended', () => this.next());
  },

  _load(i) {
    this.idx = (i + this.list.length) % this.list.length;
    const t = this.list[this.idx];
    this.audio.src = 'music/' + encodeURIComponent(t.file);
    const label = t.artist ? `${t.artist} · ${t.title}` : t.title;
    document.getElementById('mpTitle').textContent = label;
  },

  play() {
    if (!this.ready) return;
    this.audio.play().then(() => this._syncUI(true)).catch(() => {});
    localStorage.setItem('bgm-on', '1');
  },
  pause() {
    this.audio.pause();
    this._syncUI(false);
    localStorage.setItem('bgm-on', '0');
  },
  toggle() { this.audio.paused ? this.play() : this.pause(); },
  next() { this._load(this.idx + 1); if (!this.audio.paused || localStorage.getItem('bgm-on') === '1') this.play(); },

  setVolume(v) {
    this.audio.volume = Math.max(0, Math.min(1, v / 100));
    localStorage.setItem('bgm-vol', String(v));
  },

  _syncUI(playing) {
    const btn = document.getElementById('musicToggle');
    btn.classList.toggle('playing', playing);
    document.getElementById('musicLabel').textContent = playing ? '播放中' : '音乐';
    const pIcon = document.querySelector('#mpPlay svg path');
    if (pIcon) pIcon.setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5v14l11-7z');
  }
};
