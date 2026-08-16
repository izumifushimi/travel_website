/* ===== 留言板 - 无需登录 ===== */
const Guestbook = {
  messages: [],

  init() {
    this.loadMessages();
  },

  async loadMessages() {
    const container = document.getElementById('guestbookMessages');

    try {
      // 使用 JSONPlaceholder 作为演示（你需要替换为真实的后端API）
      // 推荐使用: Supabase, Firebase, 或自建API
      const response = await fetch('https://jsonplaceholder.typicode.com/comments?_limit=20');
      const data = await response.json();

      // 模拟留言数据结构
      this.messages = data.map(item => ({
        id: item.id,
        name: item.name.split(' ')[0],
        email: item.email,
        message: item.body,
        timestamp: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString()
      }));

      this.renderMessages();
    } catch (error) {
      container.innerHTML = '<div class="gb-error">加载留言失败，请稍后再试</div>';
    }
  },

  renderMessages() {
    const container = document.getElementById('guestbookMessages');

    if (this.messages.length === 0) {
      container.innerHTML = '<div class="gb-empty">还没有留言，快来抢沙发吧！</div>';
      return;
    }

    container.innerHTML = this.messages.map(msg => `
      <div class="gb-message">
        <div class="gb-message-header">
          <div class="gb-avatar">${this.getInitial(msg.name)}</div>
          <div class="gb-meta">
            <div class="gb-name">${this.escapeHtml(msg.name)}</div>
            <div class="gb-time">${this.formatTime(msg.timestamp)}</div>
          </div>
        </div>
        <div class="gb-content">${this.escapeHtml(msg.message)}</div>
      </div>
    `).join('');
  },

  async submitMessage(name, email, message) {
    if (!name.trim() || !message.trim()) {
      this.showToast('请填写昵称和留言内容');
      return;
    }

    if (message.trim().length < 2) {
      this.showToast('留言内容至少2个字符');
      return;
    }

    if (message.trim().length > 500) {
      this.showToast('留言内容不能超过500字符');
      return;
    }

    const submitBtn = document.getElementById('gbSubmit');
    submitBtn.disabled = true;
    submitBtn.textContent = '提交中...';

    try {
      // 这里需要替换为你的真实API
      // 示例：POST 到你的后端服务
      const response = await fetch('YOUR_API_ENDPOINT/guestbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          timestamp: new Date().toISOString()
        })
      });

      if (response.ok) {
        this.showToast('留言成功！');
        document.getElementById('gbForm').reset();
        await this.loadMessages();
      } else {
        throw new Error('提交失败');
      }
    } catch (error) {
      // 演示模式：本地添加留言
      const newMessage = {
        id: Date.now(),
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
        timestamp: new Date().toISOString()
      };
      this.messages.unshift(newMessage);
      this.renderMessages();
      this.showToast('留言成功（演示模式）');
      document.getElementById('gbForm').reset();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '发表留言';
    }
  },

  getInitial(name) {
    return name.charAt(0).toUpperCase();
  },

  formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      const hours = Math.floor(diff / (1000 * 60 * 60));
      if (hours === 0) {
        const minutes = Math.floor(diff / (1000 * 60));
        return minutes <= 1 ? '刚刚' : `${minutes}分钟前`;
      }
      return `${hours}小时前`;
    } else if (days === 1) {
      return '昨天';
    } else if (days < 7) {
      return `${days}天前`;
    } else {
      return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
    }
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  showToast(message) {
    const toast = document.getElementById('toast') || this.createToast();
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  },

  createToast() {
    const toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
    return toast;
  }
};
