const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve static frontend
app.get('/', (req, res) => {
  res.json({
    name: '抖音视频批量下载 API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: 'GET /api/health',
      parseVideo: 'POST /api/douyin/parse',
      downloadVideo: 'GET /api/douyin/download?url=...',
      analyzeComments: 'POST /api/scrape-and-analyze',
      projects: 'GET /api/projects',
      agentStatus: 'GET /api/agent/status'
    }
  });
});
app.use(express.static(path.join(__dirname, '..')));

// ===== Contact API =====
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ success: false, error: '请填写所有必填字段' });
  }
  const contact = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name, email, message,
    createdAt: new Date().toISOString()
  };
  const filePath = path.join(__dirname, 'data', 'contacts.json');
  let contacts = [];
  try { contacts = JSON.parse(fs.readFileSync(filePath, 'utf-8')); } catch(e) {}
  contacts.push(contact);
  fs.writeFileSync(filePath, JSON.stringify(contacts, null, 2));
  console.log(`[Contact] 新留言: ${name} <${email}>`);
  res.json({ success: true, data: contact });
});

app.get('/api/contact', (req, res) => {
  const filePath = path.join(__dirname, 'data', 'contacts.json');
  let contacts = [];
  try { contacts = JSON.parse(fs.readFileSync(filePath, 'utf-8')); } catch(e) {}
  res.json({ success: true, data: contacts, total: contacts.length });
});

// ===== Agent Projects API =====
const agentProjects = [
  {
    id: "agent-hub",
    name: "AgentHub · 多智能体协作平台",
    description: "企业级多 Agent 协作框架，支持任务编排、记忆共享、工具调用。基于 LangGraph 构建，实现多角色 Agent 自主协作完成复杂业务场景。",
    tech: ["LangGraph", "GPT-4o", "MCP协议", "Python", "PostgreSQL", "Redis"],
    features: [
      "多 Agent 角色编排与任务分发",
      "共享记忆池 + 向量化长期记忆",
      "内置 50+ 工具插件（搜索、代码、浏览器、API）",
      "可视化 Agent 对话流程监控",
      "支持 A2A（Agent-to-Agent）通信协议"
    ],
    status: "生产环境运行中",
    icon: "🤖"
  },
  {
    id: "rag-knowledge",
    name: "KBase · 智能知识库 Agent",
    description: "基于 RAG 架构的企业知识库系统，Agent 可自主理解、检索、推理并回答。支持多格式文档解析、混合检索策略与引用溯源。",
    tech: ["LangChain", "RAG", "ChromaDB", "FastAPI", "Next.js", "Elasticsearch"],
    features: [
      "稀疏+稠密混合检索，精度提升 40%",
      "支持 PDF/Word/Markdown/网页等 20+ 格式",
      "Agent 自主判断检索策略 vs 直接回答",
      "来源引用溯源 + 置信度评分",
      "多轮对话上下文感知"
    ],
    status: "已上线",
    icon: "🧠"
  }
];

app.get('/api/projects', (req, res) => {
  res.json({ success: true, data: agentProjects });
});

app.get('/api/projects/:id', (req, res) => {
  const project = agentProjects.find(p => p.id === req.params.id);
  if (!project) return res.status(404).json({ success: false, error: '项目未找到' });
  res.json({ success: true, data: project });
});

// ===== Agent Status API (模拟实时状态) =====
app.get('/api/agent/status', (req, res) => {
  const now = new Date();
  res.json({
    success: true,
    data: {
      uptime: process.uptime(),
      timestamp: now.toISOString(),
      agents: [
        { name: "TaskOrchestrator", status: "online", tasksCompleted: 1847, avgLatency: "320ms" },
        { name: "CodeAssistant", status: "online", tasksCompleted: 5621, avgLatency: "180ms" },
        { name: "DataAnalyst", status: "idle", tasksCompleted: 892, avgLatency: "450ms" },
        { name: "DocWriter", status: "online", tasksCompleted: 2103, avgLatency: "260ms" }
      ]
    }
  });
});

// ===== Comment Sentiment Analysis Engine =====
const SENTIMENT_POS = [
  '好用','不错','喜欢','推荐','好','棒','赞','牛','厉害','强','神器',
  '绝了','爱了','种草','买','入手','香','值','靠谱','nb','OK','ok',
  '不错哦','性价比','回购','好评','满意','完美','nice','good','great',
  '五星','良心','真香','绝绝子','yyds','顶级','一流','天花板'
];
const SENTIMENT_NEG = [
  '差','烂','坑','垃圾','退货','退款','投诉','举报','差评',
  '不行','不好用','不好吃','劣质','假货','骗子','上当','后悔',
  '千万别买','别买','踩雷','翻车','坑爹','无语','失望','恶心',
  '质量差','坏了','破损','漏了','过期','变质','延迟','超时',
  '态度差','不理人','已读不回','敷衍','烦','气死'
];
const ISSUE_PATTERNS = [
  { category: '产品质量', keywords: ['质量','坏了','破损','烂','劣质','假货','瑕疵','掉色','缩水','变形','开胶','脱线','不耐用','粗糙','很薄','很厚','太大','太小'] },
  { category: '物流配送', keywords: ['物流','快递','发货','配送','慢','超时','延迟','没到','丢件','包装','暴力','箱子','破损','快递员'] },
  { category: '客服服务', keywords: ['客服','态度','回复','不理','敷衍','已读不回','售后','投诉','没人管','不理人','机器人','人工'] },
  { category: '价格问题', keywords: ['贵','便宜','降价','优惠','划算','不值','智商税','坑钱','割韭菜','太贵','性价比','贵了','买贵了','涨价'] },
  { category: '使用体验', keywords: ['难用','复杂','不会用','教程','说明书','繁琐','卡','慢','耗电','发热','噪音','味道','异味','过敏','不适'] },
  { category: '购买意向', keywords: ['想买','多少钱','怎么买','链接','哪里买','求','想要','下单','已拍','加购','秒了','蹲','等','怎么卖'] }
];

function analyzeComment(comment) {
  const text = comment.toLowerCase();
  let posScore = 0, negScore = 0;
  let posWords = [], negWords = [];

  SENTIMENT_POS.forEach(w => { if (text.includes(w)) { posScore++; posWords.push(w); } });
  SENTIMENT_NEG.forEach(w => { if (text.includes(w)) { negScore++; negWords.push(w); } });

  let sentiment;
  if (posScore > negScore + 1) sentiment = 'positive';
  else if (negScore > posScore + 1) sentiment = 'negative';
  else if (posScore > 0 && negScore === 0) sentiment = 'positive';
  else if (negScore > 0 && posScore === 0) sentiment = 'negative';
  else if (posScore > negScore) sentiment = 'neutral_positive';
  else if (negScore > posScore) sentiment = 'neutral_negative';
  else sentiment = 'neutral';

  const issues = [];
  ISSUE_PATTERNS.forEach(pat => {
    const matched = pat.keywords.filter(k => text.includes(k));
    if (matched.length > 0) issues.push({ category: pat.category, matched, score: matched.length });
  });
  issues.sort((a, b) => b.score - a.score);

  const isValuable = posScore + negScore >= 3 || issues.length > 0 || text.length > 15;

  return {
    text: comment,
    sentiment,
    score: posScore - negScore,
    keywords: { positive: posWords, negative: negWords },
    issues: issues.length > 0 ? issues : null,
    isValuable,
    valueReason: isValuable
      ? (issues.length > 0 ? '提及具体问题：' + issues[0].category : '明确观点')
      : '内容较短或无明显观点'
  };
}

function clusterIssues(commentResults) {
  const clusters = {};
  commentResults.forEach(r => {
    if (!r.issues) return;
    r.issues.forEach(issue => {
      if (!clusters[issue.category]) {
        clusters[issue.category] = { category: issue.category, count: 0, comments: [], sentiment: { pos: 0, neg: 0, neu: 0 } };
      }
      clusters[issue.category].count++;
      clusters[issue.category].comments.push(r.text);
      if (r.sentiment.startsWith('positive')) clusters[issue.category].sentiment.pos++;
      else if (r.sentiment.startsWith('negative')) clusters[issue.category].sentiment.neg++;
      else clusters[issue.category].sentiment.neu++;
    });
  });
  return Object.values(clusters).sort((a, b) => b.count - a.count);
}

function generateRecommendations(clusters, sentimentStats) {
  const recs = [];
  clusters.forEach(c => {
    let action = '';
    const total = c.sentiment.pos + c.sentiment.neg + c.sentiment.neu;
    const negRatio = c.sentiment.neg / total;
    if (negRatio > 0.6) action = `⚠️ 用户对"${c.category}"负面情绪严重（${Math.round(negRatio*100)}%），建议优先排查并公开回应`;
    else if (negRatio > 0.3) action = `🔶 "${c.category}"方面存在改善空间，建议纳入产品迭代计划`;
    else if (c.count >= 5) action = `ℹ️ "${c.category}"被高频提及，可考虑在营销内容中主动展示`;
    else action = `关注"${c.category}"相关反馈，持续监测趋势变化`;
    recs.push({ category: c.category, count: c.count, negRatio: Math.round(negRatio * 100), action });
  });
  if (sentimentStats.negative > 0) {
    recs.push({
      category: '整体舆情',
      count: sentimentStats.negative,
      negRatio: Math.round(sentimentStats.negative / (sentimentStats.positive + sentimentStats.negative + sentimentStats.neutral) * 100),
      action: `共有 ${sentimentStats.negative} 条负面评论，建议 24 小时内回复并处理高频问题`
    });
  }
  return recs;
}

// ===== Comment Analyze API =====
app.post('/api/comment-analyze', (req, res) => {
  const { comments, source } = req.body;
  if (!comments || !Array.isArray(comments) || comments.length === 0) {
    return res.status(400).json({ success: false, error: '请提供评论列表' });
  }

  const total = comments.length;
  const results = comments.map(analyzeComment);
  const valuableComments = results.filter(r => r.isValuable);
  const unvaluableComments = results.filter(r => !r.isValuable);

  const sentimentStats = { positive: 0, negative: 0, neutral: 0 };
  results.forEach(r => {
    if (r.sentiment.startsWith('positive')) sentimentStats.positive++;
    else if (r.sentiment.startsWith('negative')) sentimentStats.negative++;
    else sentimentStats.neutral++;
  });

  const topIssues = clusterIssues(results);
  const recommendations = generateRecommendations(topIssues, sentimentStats);

  const topNegative = results
    .filter(r => r.sentiment.startsWith('negative'))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const topPositive = results
    .filter(r => r.sentiment.startsWith('positive'))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  console.log(`[CommentAnalyze] ${total}条评论 → 正${sentimentStats.positive} 负${sentimentStats.negative} 中${sentimentStats.neutral} | 有价值${valuableComments.length}条`);

  res.json({
    success: true,
    data: {
      summary: {
        total,
        valuable: valuableComments.length,
        noise: unvaluableComments.length,
        signalRate: Math.round((valuableComments.length / total) * 100),
        sentiment: sentimentStats
      },
      topIssues: topIssues.slice(0, 8),
      recommendations: recommendations.slice(0, 5),
      topNegative,
      topPositive,
      allResults: results,
      timestamp: new Date().toISOString()
    }
  });
});

// ===== Sample test comments for demo =====
app.get('/api/comment-analyze/sample', (req, res) => {
  const samples = [
    '这个产品真的好用！第三次回购了',
    '物流太慢了，等了五天才到，包装还破了',
    '666',
    '客服态度极差，问个问题半天不回',
    '请问这个能防水吗？下雨天能用吗？',
    '价格有点贵啊，什么时候搞活动',
    '第一',
    '买回来用了两天就坏了，质量堪忧',
    '已经推荐给朋友了，都说好',
    '哈哈哈哈笑死',
    '颜色和图片差距太大了，感觉被骗了',
    '主播你什么时候开播',
    '这个到底怎么用啊，说明书看不懂',
    '性价比很高，这个价格值了',
    '我的东西都收到一周了还没给我补发',
    '好用！！！',
    '链接在哪里？怎么买？',
    '收到后发现有划痕，申请换货了',
    '这个系列还有别的颜色吗？',
    '已买，期待到货',
    '差评！！！千万别买！',
    '噪音太大了，晚上用会吵到人',
    '一次买了三件，都很好',
    '不支持七天无理由吗？',
    '第二次买这个牌子了，质量一直很稳'
  ];
  const results = samples.map(analyzeComment);
  const sentimentStats = { positive: 0, negative: 0, neutral: 0 };
  results.forEach(r => {
    if (r.sentiment.startsWith('positive')) sentimentStats.positive++;
    else if (r.sentiment.startsWith('negative')) sentimentStats.negative++;
    else sentimentStats.neutral++;
  });
  const topIssues = clusterIssues(results);
  const recommendations = generateRecommendations(topIssues, sentimentStats);
  const valuable = results.filter(r => r.isValuable);

  res.json({
    success: true,
    data: {
      summary: {
        total: samples.length,
        valuable: valuable.length,
        noise: samples.length - valuable.length,
        signalRate: Math.round((valuable.length / samples.length) * 100),
        sentiment: sentimentStats
      },
      topIssues: topIssues.slice(0, 8),
      recommendations: recommendations.slice(0, 5),
      topNegative: results.filter(r => r.sentiment.startsWith('negative')).sort((a, b) => b.score - a.score).slice(0, 10),
      topPositive: results.filter(r => r.sentiment.startsWith('positive')).sort((a, b) => b.score - a.score).slice(0, 5),
      allResults: results,
      timestamp: new Date().toISOString()
    }
  });
});

// ===== Douyin Comment Scrape & Analyze API =====
const { scrapeComments } = require('./scraper');

app.post('/api/scrape-and-analyze', async (req, res) => {
  const { url, maxComments } = req.body;
  if (!url) return res.status(400).json({ success: false, error: '请提供抖音视频链接' });

  try {
    let comments = [];
    let progressEvents = [];

    const rawComments = await scrapeComments(url, {
      maxComments: maxComments || 200,
      headless: true,
      progressCallback: (event) => {
        progressEvents.push(event);
        console.log(`[Scrape] ${event.stage}: ${event.message}`);
      }
    });

    if (rawComments.length === 0) {
      return res.json({
        success: true,
        data: {
          source: { url, fetchedAt: new Date().toISOString() },
          comments: [],
          summary: {
            total: 0, valuable: 0, noise: 0, signalRate: 0,
            sentiment: { positive: 0, negative: 0, neutral: 0 }
          },
          topIssues: [],
          topRepeated: [],
          suggestions: [],
          recommendations: [],
          topNegative: [],
          topPositive: [],
          allResults: [],
          progress: progressEvents,
          warning: '未抓取到评论，可能页面需要登录或验证，请确认链接格式为 https://www.douyin.com/video/数字ID'
        }
      });
    }

    const commentTexts = rawComments.map(c => typeof c === 'string' ? c : c.text);
    comments = commentTexts;

    // Run analysis
    const results = commentTexts.map(analyzeComment);
    const valuableComments = results.filter(r => r.isValuable);

    const sentimentStats = { positive: 0, negative: 0, neutral: 0 };
    results.forEach(r => {
      if (r.sentiment.startsWith('positive')) sentimentStats.positive++;
      else if (r.sentiment.startsWith('negative')) sentimentStats.negative++;
      else sentimentStats.neutral++;
    });

    const topIssues = clusterIssues(results);
    const recommendations = generateRecommendations(topIssues, sentimentStats);

    // Find most repeated opinions (frequency analysis)
    const wordFreq = {};
    valuableComments.forEach(r => {
      if (r.issues) {
        r.issues.forEach(issue => {
          issue.matched.forEach(word => {
            wordFreq[word] = (wordFreq[word] || 0) + 1;
          });
        });
      }
    });
    const topRepeated = Object.entries(wordFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([word, count]) => ({ word, count }));

    // Extract suggestions (comments with suggestions)
    const suggestionPatterns = ['建议','希望','应该','能不能','可以不可以','如果能','要是','加一个','改进','优化','下次','以后'];
    const suggestions = results.filter(r =>
      suggestionPatterns.some(p => r.text.includes(p))
    ).map(r => ({
      text: r.text,
      sentiment: r.sentiment,
      issues: r.issues
    }));

    const topNegative = results
      .filter(r => r.sentiment.startsWith('negative'))
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);

    const topPositive = results
      .filter(r => r.sentiment.startsWith('positive'))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    console.log(`[ScrapeAnalyze] ${url} → ${comments.length}条 | 正${sentimentStats.positive} 负${sentimentStats.negative}`);

    res.json({
      success: true,
      data: {
        source: { url, fetchedAt: new Date().toISOString() },
        comments: rawComments,
        summary: {
          total: comments.length,
          valuable: valuableComments.length,
          noise: comments.length - valuableComments.length,
          signalRate: Math.round((valuableComments.length / Math.max(comments.length, 1)) * 100),
          sentiment: sentimentStats
        },
        topIssues: topIssues.slice(0, 8),
        topRepeated,
        suggestions,
        recommendations: recommendations.slice(0, 5),
        topNegative,
        topPositive,
        allResults: results,
        progress: progressEvents
      }
    });
  } catch (err) {
    console.error(`[ScrapeAnalyze] Error:`, err.message);
    res.status(500).json({ success: false, error: `抓取失败: ${err.message}` });
  }
});

// ===== Douyin Video Parse & Download API =====
const { parseVideoUrl } = require('./douyin');

// 解析视频信息（获取标题、封面、下载链接等）
app.post('/api/douyin/parse', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ success: false, error: '请提供抖音视频链接' });

  try {
    const info = await parseVideoUrl(url);
    if (!info || !info.videoId) {
      return res.json({ success: true, data: null, message: '未找到视频信息，请检查链接' });
    }
    res.json({ success: true, data: info });
  } catch (err) {
    console.error('[DouyinParse] Error:', err.message);
    res.status(500).json({ success: false, error: `解析失败: ${err.message}` });
  }
});

// 批量解析视频链接
app.post('/api/douyin/batch-parse', async (req, res) => {
  const { urls } = req.body;
  if (!urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ success: false, error: '请提供至少一个抖音视频链接' });
  }

  const results = [];
  for (const url of urls) {
    try {
      const info = await parseVideoUrl(url.trim());
      if (info && info.videoId) {
        results.push({ url: url.trim(), success: true, data: info });
      } else {
        results.push({ url: url.trim(), success: false, error: '未找到视频信息' });
      }
    } catch (err) {
      results.push({ url: url.trim(), success: false, error: err.message });
    }
  }

  const successCount = results.filter(r => r.success).length;
  res.json({
    success: true,
    data: {
      total: urls.length,
      successCount,
      failCount: urls.length - successCount,
      results
    }
  });
});

// 代理下载视频（解决跨域问题）
app.get('/api/douyin/download', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: '缺少视频地址' });

  try {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'https:' ? require('https') : require('http');
    mod.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.douyin.com/'
      }
    }, (proxyRes) => {
      res.setHeader('Content-Type', proxyRes.headers['content-type'] || 'video/mp4');
      res.setHeader('Content-Disposition', 'attachment; filename="douyin_video.mp4"');
      proxyRes.pipe(res);
    }).on('error', (err) => {
      res.status(500).json({ error: '下载失败: ' + err.message });
    });
  } catch (err) {
    res.status(500).json({ error: '下载失败: ' + err.message });
  }
});

// 小程序专用：流式代理视频（不含 attachment header，wx.downloadFile 可用）
app.get('/api/douyin/stream', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: '缺少视频地址' });

  try {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'https:' ? require('https') : require('http');
    mod.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.douyin.com/'
      }
    }, (proxyRes) => {
      const contentType = proxyRes.headers['content-type'] || 'video/mp4';
      const contentLength = proxyRes.headers['content-length'];
      res.setHeader('Content-Type', contentType);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      // 不设置 Content-Disposition，让小程序可以保存到相册
      proxyRes.pipe(res);
    }).on('error', (err) => {
      res.status(500).json({ error: '流式传输失败: ' + err.message });
    });
  } catch (err) {
    res.status(500).json({ error: '流式传输失败: ' + err.message });
  }
});

// ===== Health Check =====
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Agent Portfolio Server running at http://localhost:${PORT}`);
  console.log(`API: http://localhost:${PORT}/api/health`);
});
