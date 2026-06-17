App({
  globalData: {
    // 后端 API 地址，开发时用本地地址，上线改为你的服务器地址
    apiBase: 'http://115.190.215.136/api',
    currentVideo: null,
    analysisData: null
  },

  onLaunch() {
    // 检查历史记录
    const history = wx.getStorageSync('douyin_history') || [];
    this.globalData.history = history;
  }
});
