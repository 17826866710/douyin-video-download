const app = getApp();

Page({
  data: {
    summary: { total: 0, valuable: 0, signalRate: 0 },
    filteredComments: [],
    currentFilter: 'all',
    filters: [
      { key: 'all', label: '全部', icon: '📝' },
      { key: 'suggestion', label: '建议', icon: '💡' },
      { key: 'complaint', label: '吐槽', icon: '😡' },
      { key: 'question', label: '提问', icon: '❓' },
      { key: 'praise', label: '好评', icon: '👍' }
    ],
    keywords: []
  },

  onLoad() {
    const data = app.globalData.analysisData;
    if (!data || !data.allResults) {
      wx.showToast({ title: '无分析数据', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }

    this.processData(data);
  },

  processData(data) {
    const s = data.summary;
    const all = data.allResults || [];

    // 清洗：只保留有价值的，去重
    const seen = new Set();
    const valuable = all.filter(r => {
      if (!r.isValuable) return false;
      if (seen.has(r.text)) return false;
      seen.add(r.text);
      return true;
    });

    // 分类
    const categorized = valuable.map(r => {
      let category = 'other';
      let categoryLabel = '其他';
      let icon = '💬';

      // 建议类
      if (r.text.match(/建议|希望|应该|能不能|可以不可以|如果能|要是|加一个|改进|优化|下次|以后|求|期待/i)) {
        category = 'suggestion';
        categoryLabel = '建议';
        icon = '💡';
      }
      // 提问类
      else if (r.text.match(/\?|？|吗|呢|怎么|什么|多少|哪里|为什么|请问/i)) {
        category = 'question';
        categoryLabel = '提问';
        icon = '❓';
      }
      // 好评类（正面且无负面词）
      else if (r.sentiment.startsWith('positive') && r.score > 1) {
        category = 'praise';
        categoryLabel = '好评';
        icon = '👍';
      }
      // 吐槽类（负面）
      else if (r.sentiment.startsWith('negative')) {
        category = 'complaint';
        categoryLabel = '吐槽';
        icon = '😡';
      }

      return {
        text: r.text,
        category,
        categoryLabel,
        icon,
        sentiment: r.sentiment,
        issues: r.issues || []
      };
    });

    // 排序：建议 > 吐槽 > 提问 > 好评 > 其他
    const order = { suggestion: 0, complaint: 1, question: 2, praise: 3, other: 4 };
    categorized.sort((a, b) => order[a.category] - order[b.category]);

    // 提取关键词（去重后）
    const keywords = (data.topRepeated || [])
      .filter(w => w.count > 1)
      .slice(0, 15)
      .map(w => w.word);

    this.setData({
      summary: {
        total: s.total,
        valuable: valuable.length,
        signalRate: s.signalRate
      },
      allComments: categorized,
      filteredComments: categorized,
      keywords
    });
  },

  // 切换筛选
  switchFilter(e) {
    const filter = e.currentTarget.dataset.filter;
    const all = this.data.allComments;

    let filtered = all;
    if (filter !== 'all') {
      filtered = all.filter(c => c.category === filter);
    }

    this.setData({
      currentFilter: filter,
      filteredComments: filtered
    });
  },

  // 复制所有清洗后的评论
  copyAll() {
    const text = this.data.filteredComments
      .map(c => `${c.icon} [${c.categoryLabel}] ${c.text}`)
      .join('\n\n');

    wx.setClipboardData({
      data: text || '无内容',
      success: () => wx.showToast({ title: '已复制到剪贴板', icon: 'success' })
    });
  },

  // 返回
  onBack() {
    wx.navigateBack();
  }
});
