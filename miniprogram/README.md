# 抖析 · 抖音工具箱 — 微信小程序

## 项目结构

```
miniprogram/
  app.json              # 小程序全局配置
  app.js                # 小程序入口
  app.wxss              # 全局样式
  project.config.json   # 开发者工具配置
  sitemap.json          # 站点地图
  pages/
    index/              # 首页：URL输入 + 视频信息 + 下载/分析
      index.wxml
      index.js
      index.wxss
      index.json
    result/             # 结果页：舆情分析看板
      result.wxml
      result.js
      result.wxss
      result.json
  utils/
    api.js              # API 请求封装
```

## 使用步骤

### 1. 注册小程序
前往 [微信公众平台](https://mp.weixin.qq.com/) 注册小程序，获取 AppID

### 2. 替换 AppID
将 `project.config.json` 中的 `appid` 字段替换为你的小程序 AppID

### 3. 配置后端 API 地址
修改 `app.js` 中的 `apiBase`：
```javascript
// 开发环境
apiBase: 'http://localhost:3000/api'

// 生产环境（需 HTTPS）
apiBase: 'https://你的域名.com/api'
```

### 4. 启动后端服务
```bash
cd server
npm install
node server.js
```

### 5. 打开微信开发者工具
- 导入 `miniprogram/` 目录
- 在「详情 → 本地设置」中勾选「不校验合法域名」
- 开始调试

## 上线注意事项

1. **服务器域名配置**：在微信公众平台 → 开发 → 服务器域名中配置你的 API 域名（必须 HTTPS）
2. **类目选择**：建议选择「工具 → 信息查询」或「工具 → 效率」
3. **审核风险**：视频下载功能可能涉及版权问题，建议弱化「下载」描述，改为「保存到本地」

## 功能说明

| 功能 | API | 说明 |
|------|-----|------|
| 视频解析 | POST /api/douyin/parse | 获取封面/标题/作者/互动数据 |
| 视频下载 | GET /api/douyin/download | 代理下载去水印视频 |
| 评论分析 | POST /api/scrape-and-analyze | 抓取评论 + 舆情分析 |
