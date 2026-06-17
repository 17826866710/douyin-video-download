const { chromium } = require('playwright');
const https = require('https');
const http = require('http');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isValidDouyinUrl(url) {
  return /douyin\.com|iesdouyin\.com/i.test(url);
}

function extractVideoId(url) {
  const patterns = [
    /video\/(\d+)/,
    /note\/(\d+)/,
    /aweme_id=(\d+)/,
    /modal_id=(\d+)/,
    /item_id=(\d+)/
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

function httpGet(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.get(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': 'https://www.douyin.com/',
        ...options.headers
      },
      ...options
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const redirectUrl = res.headers.location;
        // Resolve relative redirects
        const resolved = redirectUrl.startsWith('http') ? redirectUrl : new URL(redirectUrl, url).href;
        // Pass back the redirect URL so resolveShareUrl can use it
        resolve(httpGet(resolved, { ...options, _redirectUrl: resolved }));
        return;
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

async function resolveShareUrl(shareUrl) {
  // Follow redirect from v.douyin.com short link to get video ID
  try {
    // Use native fetch (Node 18+) which follows redirects and gives us the final URL
    const response = await fetch(shareUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT }
    });

    const finalUrl = response.url;
    const body = await response.text();

    console.log('[Douyin] Redirect resolved to:', finalUrl);

    // Try extract video ID from the final URL
    let videoId = extractVideoId(finalUrl);

    // If not in URL, try body
    if (!videoId) {
      const m = body.match(/video\/(\d+)/)
        || body.match(/aweme_id["\s:=]+(\d+)/)
        || body.match(/item_ids["\s:=]+\[["\s]*(\d+)/)
        || body.match(/"aweme_id"\s*:\s*"(\d+)"/);
      if (m) videoId = m[1];
    }

    if (videoId) {
      console.log('[Douyin] Extracted video ID:', videoId);
      return videoId;
    }

    // Final fallback: search for any numeric ID that looks like a video ID
    const numericMatch = body.match(/video[\s\S]{0,50}?(\d{15,20})/);
    if (numericMatch) {
      console.log('[Douyin] Fallback video ID:', numericMatch[1]);
      return numericMatch[1];
    }

    console.log('[Douyin] Could not extract video ID from page or URL');
    return null;
  } catch (e) {
    console.log('[Douyin] Failed to resolve share URL:', e.message);
    return null;
  }
}

async function getVideoInfo(videoId) {
  // Try multiple API endpoints
  const endpoints = [
    {
      url: `https://www.douyin.com/aweme/v1/web/aweme/detail/?aweme_id=${videoId}&aid=6383&version_code=170400`,
      parse: (json) => json.aweme_detail,
      referer: 'https://www.douyin.com/'
    },
    {
      url: `https://www.iesdouyin.com/web/api/v2/aweme/iteminfo/?item_ids=${videoId}`,
      parse: (json) => json.item_list ? json.item_list[0] : null,
      referer: 'https://www.iesdouyin.com/'
    }
  ];

  for (const ep of endpoints) {
    try {
      console.log('[Douyin] Trying API:', ep.url.substring(0, 80) + '...');
      const data = await httpGet(ep.url, {
        headers: { 'Referer': ep.referer }
      });
      const json = JSON.parse(data);
      const item = ep.parse(json);

      if (item) {
        const video = item.video;
        const author = item.author;

        // 收集 540/720/1080/2K 各档位，选最高码率
        const qualityCandidates = { '2K': [], '1080P': [], '720P': [], '540P': [] };
        const addCandidate = (label, url, height, bitrate) => {
          if (!url) return;
          qualityCandidates[label].push({ label, url, height, bitrate: bitrate || 0, isHd: label !== '540P' });
        };

        if (video) {
          if (video.play_addr_265 && video.play_addr_265.url_list) {
            const h = video.play_addr_265.height || 1440;
            addCandidate(h >= 1440 ? '2K' : '1080P', video.play_addr_265.url_list[0], h, 3000000);
          }
          if (video.play_addr_h264 && video.play_addr_h264.url_list) {
            const h = video.play_addr_h264.height || 1080;
            addCandidate(h >= 1080 ? '1080P' : '720P', video.play_addr_h264.url_list[0], h, 2000000);
          }
          for (const b of (video.bit_rate || [])) {
            const pa = b.play_addr;
            if (!pa || !pa.url_list) continue;
            const h = pa.height || 0;
            const bitrate = b.bit_rate || 0;
            const url = pa.url_list[0];
            if (h >= 1440) addCandidate('2K', url, h, bitrate);
            else if (h >= 1080) addCandidate('1080P', url, h, bitrate);
            else if (h >= 720) addCandidate('720P', url, h, bitrate);
            else if (h >= 500) addCandidate('540P', url, h, bitrate);
          }
          if (video.play_addr && video.play_addr.url_list) {
            addCandidate('540P', video.play_addr.url_list[0], 540, 500000);
          }
        }

        // 每个档位取最低码率（文件最小）
        const qualityMap = {};
        for (const label of ['2K', '1080P', '720P', '540P']) {
          const cands = qualityCandidates[label];
          if (cands.length > 0) {
            qualityMap[label] = cands.reduce((a, b) => a.bitrate < b.bitrate ? a : b);
          }
        }

        const qualities = [
          qualityMap['540P'],
          qualityMap['720P'],
          qualityMap['1080P'],
          qualityMap['2K']
        ].filter(Boolean);

        const defaultQuality = qualityMap['540P'] || qualities[0];

        return {
          videoId: item.aweme_id,
          desc: item.desc || '',
          cover: (video && video.cover && video.cover.url_list) ? video.cover.url_list[0]
            : (video && video.origin_cover ? video.origin_cover.url_list[0] : ''),
          videoUrl: defaultQuality ? defaultQuality.url : '',
          quality: defaultQuality ? defaultQuality.label : '540P',
          qualities: qualities,
          hdUnlocked: false, // 用户是否已解锁高清
          duration: video ? video.duration : 0,
          author: {
            uid: author ? author.uid : '',
            nickname: author ? author.nickname : '',
            avatar: author ? (author.avatar_thumb ? author.avatar_thumb.url_list[0] : '') : ''
          },
          stats: {
            diggCount: item.statistics ? item.statistics.digg_count : 0,
            commentCount: item.statistics ? item.statistics.comment_count : 0,
            shareCount: item.statistics ? item.statistics.share_count : 0,
            playCount: item.statistics ? item.statistics.play_count : 0
          },
          createTime: item.create_time ? new Date(item.create_time * 1000).toISOString() : ''
        };
      }
      console.log('[Douyin] API responded but no item found');
    } catch (e) {
      console.log('[Douyin] API failed:', ep.url.substring(0, 60), e.message);
    }
  }
  return null;
}

async function parseVideoUrl(url) {
  console.log('[Douyin] Parsing:', url);

  let videoId = extractVideoId(url);

  // If it's a share link, resolve it first
  if (!videoId && url.includes('v.douyin.com')) {
    videoId = await resolveShareUrl(url);
  }

  if (!videoId) {
    throw new Error('无法提取视频ID，请确认链接格式正确。支持: https://www.douyin.com/video/数字ID 或 https://v.douyin.com/短链');
  }

  console.log('[Douyin] Video ID:', videoId);

  // Try API first (quick, no browser needed if it works)
  const info = await getVideoInfo(videoId);
  if (info && info.videoUrl) {
    return info;
  }

  // If API failed, use Playwright browser to extract full info
  console.log('[Douyin] API incomplete, using browser to extract full info...');
  const browserInfo = await parseViaBrowser(videoId);
  if (browserInfo) return browserInfo;

  // Return minimal info so user at least sees the video was recognized
  return {
    videoId,
    desc: '视频信息加载中...（点"分析评论"查看详情）',
    cover: '',
    videoUrl: '',
    author: { nickname: '', avatar: '' },
    stats: { diggCount: 0, commentCount: 0, shareCount: 0 }
  };
}

async function parseViaBrowser(videoId) {
  const browser = await chromium.launch({
    headless: true,
    channel: 'msedge',
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled']
  });
  const context = await browser.newContext({ userAgent: USER_AGENT, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  let videoInfo = null;

  try {
    const videoUrl = `https://www.douyin.com/video/${videoId}`;
    await page.goto(videoUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);

    // Intercept XHR to get video info
    page.on('response', async (response) => {
      const url = response.url();
      if ((url.includes('iteminfo') || url.includes('aweme/detail')) && !videoInfo) {
        try {
          const json = await response.json();
          const item = json.item_list ? json.item_list[0] : json.aweme_detail;
          if (item) {
            const video = item.video;
            let videoUrl = '';
            if (video && video.play_addr && video.play_addr.url_list) {
              videoUrl = video.play_addr.url_list[0];
              if (videoUrl.includes('playwm')) videoUrl = videoUrl.replace('playwm', 'play');
            }
            videoInfo = {
              videoId: item.aweme_id,
              desc: item.desc || '',
              cover: (video && video.cover && video.cover.url_list) ? video.cover.url_list[0] : '',
              videoUrl: videoUrl,
              author: {
                nickname: item.author ? item.author.nickname : '',
                avatar: item.author && item.author.avatar_thumb ? item.author.avatar_thumb.url_list[0] : ''
              },
              stats: {
                diggCount: item.statistics ? item.statistics.digg_count : 0,
                commentCount: item.statistics ? item.statistics.comment_count : 0,
                shareCount: item.statistics ? item.statistics.share_count : 0
              }
            };
          }
        } catch(e) {}
      }
    });

    // Wait for data to load
    await page.waitForTimeout(3000);

    // If no video info from API, try extracting from page
    if (!videoInfo) {
      const vid = videoId;
      videoInfo = await page.evaluate((vid) => {
        const scripts = document.querySelectorAll('script');
        for (const s of scripts) {
          const text = s.textContent || '';
          if (text.includes('video') && text.includes('play_addr')) {
            try {
              const match = text.match(/\{[^}]*"aweme_id"[^}]*\}/);
              if (match) return null;
            } catch(e) {}
          }
        }
        const title = document.querySelector('[data-e2e="video-title"]')?.textContent ||
                      document.querySelector('h1')?.textContent || '';
        const coverImg = document.querySelector('video[poster]')?.getAttribute('poster') ||
                         document.querySelector('[data-e2e="video-cover"] img')?.src || '';
        return {
          videoId: vid,
          desc: title.trim(),
          cover: coverImg,
          videoUrl: '',
          author: { nickname: '', avatar: '' },
          stats: { diggCount: 0, commentCount: 0, shareCount: 0 }
        };
      }, vid);
    }

  } catch(e) {
    console.log('[Douyin] Browser extraction error:', e.message);
  } finally {
    await browser.close();
  }

  return videoInfo;
}

module.exports = { parseVideoUrl, isValidDouyinUrl, extractVideoId };
