const app = getApp();

function request(method, path, data = {}) {
  return new Promise((resolve, reject) => {
    const apiBase = app.globalData.apiBase;
    wx.request({
      url: apiBase + path,
      method: method,
      data: data,
      header: { 'Content-Type': 'application/json' },
      success(res) {
        if (res.statusCode === 200) {
          resolve(res.data);
        } else {
          reject(new Error(res.data?.error || 'request failed ' + res.statusCode));
        }
      },
      fail(err) {
        reject(new Error('network error'));
      }
    });
  });
}

// parse single video
function parseVideo(url) {
  return request('POST', '/douyin/parse', { url });
}

// parse multiple videos
function batchParse(urls) {
  return request('POST', '/douyin/batch-parse', { urls });
}

// download video
function getDownloadUrl(videoUrl) {
  const apiBase = app.globalData.apiBase;
  return apiBase + '/douyin/download?url=' + encodeURIComponent(videoUrl);
}

// stream video (for mini app save)
function getStreamUrl(videoUrl) {
  const apiBase = app.globalData.apiBase;
  return apiBase + '/douyin/stream?url=' + encodeURIComponent(videoUrl);
}

// format numbers
function formatNum(n) {
  if (n >= 10000) return (n / 10000).toFixed(1) + 'w';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

module.exports = {
  parseVideo,
  batchParse,
  getDownloadUrl,
  getStreamUrl,
  formatNum
};
