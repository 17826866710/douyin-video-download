const { chromium } = require('playwright');

/**
 * Douyin comment scraper
 * Opens a douyin video URL, scrolls to load comments, extracts them
 */

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isValidDouyinUrl(url) {
  return /douyin\.com\/video\/\d+|douyin\.com\/user\/|v\.douyin\.com/i.test(url);
}

function cleanText(text) {
  return text.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

async function scrapeComments(videoUrl, options = {}) {
  const { maxComments = 200, maxScrolls = 50, headless = true, progressCallback } = options;

  if (!isValidDouyinUrl(videoUrl)) {
    throw new Error('请提供有效的抖音视频链接，格式如: https://www.douyin.com/video/123456789');
  }

  const browser = await chromium.launch({
    headless,
    channel: 'msedge',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage'
    ]
  });

  const context = await browser.newContext({
    userAgent: USER_AGENT,
    viewport: { width: 1280, height: 900 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai'
  });

  const page = await context.newPage();
  const comments = [];
  const seen = new Set();
  const apiComments = [];

  try {
    console.log(`[Scraper] Opening: ${videoUrl}`);
    if (progressCallback) progressCallback({ stage: 'loading', message: '正在打开视频页面...' });

    await page.goto(videoUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);

    // Try to bypass login wall / verify page has loaded
    const currentUrl = page.url();
    console.log(`[Scraper] Current URL: ${currentUrl}`);

    if (currentUrl.includes('login') || currentUrl.includes('verify')) {
      if (progressCallback) progressCallback({ stage: 'error', message: '抖音需要登录或验证，请尝试在非 headless 模式下操作' });
      throw new Error('页面需要登录或触发验证');
    }

    // Wait for page content to load
    if (progressCallback) progressCallback({ stage: 'waiting', message: '等待评论加载...' });
    await page.waitForTimeout(2000);

    // Try multiple selectors for comments
    const commentSelectors = [
      '[data-e2e="comment-list"] > div',
      '.comment-mainContent',
      '.comment-item',
      '[class*="comment"] [class*="item"]',
      '[class*="CommentItem"]',
      '[class*="commentItem"]'
    ];

    // Also try to intercept XHR for raw comment data
    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('comment/list') || url.includes('comment_list')) {
        try {
          const json = await response.json();
          if (json.comments || json.data?.comments) {
            const rawComments = json.comments || json.data?.comments || [];
            rawComments.forEach(c => {
              const text = c.text || c.content || '';
              if (text && !seen.has(text)) {
                seen.add(text);
                apiComments.push({
                  text: cleanText(text),
                  likes: c.digg_count || c.like_count || 0,
                  replies: c.reply_comment_total || c.reply_count || 0,
                  author: c.user?.nickname || c.author?.nickname || '',
                  time: c.create_time ? new Date(c.create_time * 1000).toISOString() : ''
                });
              }
            });
            console.log(`[Scraper] Captured ${apiComments.length} comments from API`);
          }
        } catch (e) {}
      }
    });

    // Scroll to load more comments
    if (progressCallback) progressCallback({ stage: 'scraping', message: '开始抓取评论...' });

    const commentPanel = await page.$('.comment-container, [class*="comment"], .swiper-slide-active');
    let lastCount = 0;
    let staleCount = 0;

    for (let i = 0; i < maxScrolls; i++) {
      // Extract visible comments from DOM
      const newComments = await page.evaluate((selectors) => {
        const items = [];
        for (const sel of selectors) {
          const els = document.querySelectorAll(sel);
          els.forEach(el => {
            const text = el.textContent?.trim();
            if (text && text.length > 3 && text.length < 500) {
              items.push(text);
            }
          });
          if (items.length > 0) break;
        }
        return items;
      }, commentSelectors);

      newComments.forEach(text => {
        if (!seen.has(text)) {
          seen.add(text);
          comments.push({ text: cleanText(text) });
        }
      });

      // Scroll in the comment panel or main page
      if (commentPanel) {
        await commentPanel.evaluate(el => el.scrollTop = el.scrollHeight);
      } else {
        await page.evaluate(() => window.scrollBy(0, 500));
      }

      await page.waitForTimeout(800 + Math.random() * 400);

      const totalCollected = comments.length + apiComments.length;
      if (progressCallback) {
        progressCallback({
          stage: 'scraping',
          message: `已抓取 ${totalCollected} 条评论...`,
          count: totalCollected
        });
      }

      if (comments.length === lastCount) {
        staleCount++;
        if (staleCount > 8) break;
      } else {
        staleCount = 0;
      }
      lastCount = comments.length;

      if (totalCollected >= maxComments) break;

      // Random scroll distance for anti-bot
      await page.evaluate(() => {
        const y = 300 + Math.random() * 400;
        window.scrollBy(0, y);
      });
      await page.waitForTimeout(400);
    }

  } catch (err) {
    console.log(`[Scraper] Error: ${err.message}`);
  } finally {
    await browser.close();
  }

  // Merge API comments with DOM comments, API comments first (higher quality)
  const allComments = [...apiComments];
  // Add DOM-only comments that weren't captured via API
  comments.forEach(c => {
    if (!allComments.find(ac => ac.text === c.text)) {
      allComments.push(c);
    }
  });

  // Deduplicate by text
  const unique = [];
  const textSet = new Set();
  allComments.forEach(c => {
    if (!textSet.has(c.text) && c.text.length > 1) {
      textSet.add(c.text);
      unique.push(c);
    }
  });

  console.log(`[Scraper] Finished: ${unique.length} unique comments`);
  return unique;
}

module.exports = { scrapeComments, isValidDouyinUrl };
