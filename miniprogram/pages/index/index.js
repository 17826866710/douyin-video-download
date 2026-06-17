const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    urlText: '',
    urls: [],
    results: [],
    parsing: false,
    totalCount: 0,
    doneCount: 0,
    progress: 0,
    successCount: 0,
    history: [],
    loading: false,
    loadingText: '',
    showQuality: false,
    qualityList: [],
    selQuality: 0,
    needAd: false,
    downloadIdx: -1
  },

  onLoad() {
    this.setData({ history: app.globalData.history || [] });
  },

  onShow() {
    this.setData({ history: app.globalData.history || [] });
  },

  extractUrls(text) {
    const pattern = /https?:\/\/v\.douyin\.com\/[A-Za-z0-9_\-]+(?:\/[^\s]*)?/g;
    const matches = text.match(pattern) || [];
    return [...new Set(matches.map(u => u.replace(/\/$/, '')))];
  },

  onInput(e) {
    const urlText = e.detail.value;
    const urls = this.extractUrls(urlText);
    this.setData({ urlText, urls });
  },

  onClear() {
    this.setData({ urlText: '', urls: [], results: [] });
  },

  onPaste() {
    wx.getClipboardData({
      success: (res) => {
        const raw = res.data || '';
        const urls = this.extractUrls(raw);
        if (urls.length > 0) {
          this.setData({ urlText: raw, urls });
          wx.showToast({ title: `识别到 ${urls.length} 条`, icon: 'success' });
        } else if (raw.includes('douyin.com')) {
          this.setData({ urlText: raw, urls: [raw.trim()] });
          wx.showToast({ title: '已粘贴', icon: 'success' });
        } else if (raw.trim()) {
          this.setData({ urlText: raw, urls: [] });
          wx.showToast({ title: '未识别到抖音链接', icon: 'none' });
        }
      },
      fail: () => wx.showToast({ title: '请手动粘贴', icon: 'none' })
    });
  },

  async onBatchParse() {
    let urls = this.data.urls;
    if (urls.length === 0) {
      const raw = this.data.urlText.trim();
      if (!raw) { wx.showToast({ title: '请先粘贴链接', icon: 'none' }); return; }
      urls = [raw];
    }

    this.setData({ parsing: true, totalCount: urls.length, doneCount: 0, progress: 0, results: [] });

    const results = [];
    for (let i = 0; i < urls.length; i++) {
      try {
        const res = await api.parseVideo(urls[i]);
        if (res.success && res.data) {
          res.data.hdUnlocked = false;
          results.push({ success: true, data: res.data, url: urls[i], downloading: false });
        } else {
          results.push({ success: false, url: urls[i], error: '解析失败' });
        }
      } catch (err) {
        results.push({ success: false, url: urls[i], error: '网络错误' });
      }
      const done = i + 1;
      this.setData({
        results: [...results],
        doneCount: done,
        progress: Math.round((done / urls.length) * 100),
        successCount: results.filter(r => r.success).length
      });
    }

    this.setData({ parsing: false });
    for (const r of results.filter(r => r.success)) {
      this.addHistory(r.url, r.data.desc);
    }
  },

  // 点击下载 -> 弹出画质选择
  onDownload(e) {
    const idx = e.currentTarget.dataset.index;
    const item = this.data.results[idx];
    if (!item || !item.success) return;

    const qualities = item.data.qualities || [];
    if (qualities.length <= 1) {
      this.doDownload(idx, item.data.videoUrl);
      return;
    }

    // 找到 540P 的索引作为默认
    let defaultIdx = qualities.findIndex(q => q.label === '540P');
    if (defaultIdx < 0) defaultIdx = 0;

    this.setData({
      showQuality: true,
      qualityList: qualities,
      selQuality: defaultIdx,
      downloadIdx: idx
    });
    this.updateNeedAd(defaultIdx);
  },

  prevent() {
    // 阻止冒泡
  },

  onSelectQuality(e) {
    const qi = e.currentTarget.dataset.index;
    this.setData({ selQuality: qi });
    this.updateNeedAd(qi);
  },

  updateNeedAd(qi) {
    const q = this.data.qualityList[qi];
    this.setData({ needAd: q ? q.isHd : false });
  },

  onCloseQuality() {
    this.setData({ showQuality: false });
  },

  async onConfirmQuality() {
    const idx = this.data.downloadIdx;
    const qi = this.data.selQuality;
    const q = this.data.qualityList[qi];
    if (!q) return;

    this.setData({ showQuality: false });

    if (q.isHd) {
      // 播放激励广告（目前用模拟，接入广告SDK后替换）
      wx.showModal({
        title: '观看广告解锁高清',
        content: '观看 15 秒广告即可下载 ' + q.label + ' 视频',
        success: (res) => {
          if (res.confirm) {
            // 模拟广告看完
            this.setData({ [`results[${idx}].data.hdUnlocked`]: true });
            this.doDownload(idx, q.url);
          }
        }
      });
    } else {
      this.doDownload(idx, q.url);
    }
  },

  doDownload(idx, videoUrl) {
    if (!videoUrl) {
      wx.showToast({ title: '获取下载链接失败', icon: 'none' });
      return;
    }

    this.setData({ [`results[${idx}].downloading`]: true });
    wx.showLoading({ title: '下载中...' });

    wx.downloadFile({
      url: videoUrl,
      timeout: 60000,
      success: (res) => {
        wx.hideLoading();
        if (res.statusCode === 200 && res.tempFilePath) {
          wx.saveVideoToPhotosAlbum({
            filePath: res.tempFilePath,
            success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
            fail: () => wx.showToast({ title: '请授权相册权限', icon: 'none' })
          });
        } else {
          wx.showToast({ title: '下载失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.hideLoading();
        wx.showToast({ title: '下载失败，请重试', icon: 'none' });
      },
      complete: () => {
        this.setData({ [`results[${idx}].downloading`]: false });
      }
    });
  },

  onLoadHistory(e) {
    const idx = e.currentTarget.dataset.index;
    const item = this.data.history[idx];
    if (item) {
      this.setData({ urlText: item.url });
      this.onBatchParse();
    }
  },

  addHistory(url, desc) {
    let history = app.globalData.history || [];
    history = history.filter(h => h.url !== url);
    history.unshift({ url, desc: desc || '无标题', time: new Date().toLocaleString() });
    history = history.slice(0, 10);
    app.globalData.history = history;
    wx.setStorageSync('douyin_history', history);
    this.setData({ history });
  }
});
