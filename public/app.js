// Global State
let currentProfileData = null;
let currentProfileUsername = '';
let currentProfileCursor = '0';
let selectedVideos = new Set(); // Stores video IDs
let allRenderedVideos = []; // Stores all video objects from feed
let downloadQueue = [];
let queueActive = false;

// DOM Elements
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const btnText = document.getElementById('btn-text');
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorTitle = document.getElementById('error-title');
const errorMessage = document.getElementById('error-message');

// Single Video Elements
const singleVideoResult = document.getElementById('single-video-result');
const videoCover = document.getElementById('video-cover');
const playPreviewBtn = document.getElementById('play-preview-btn');
const videoPlayer = document.getElementById('video-player');
const videoDesc = document.getElementById('video-desc');
const creatorAvatar = document.getElementById('creator-avatar');
const creatorName = document.getElementById('creator-name');
const creatorHandle = document.getElementById('creator-handle');
const statViews = document.getElementById('stat-views');
const statLikes = document.getElementById('stat-likes');
const statComments = document.getElementById('stat-comments');
const statShares = document.getElementById('stat-shares');

const dlHd = document.getElementById('dl-hd');
const dlSd = document.getElementById('dl-sd');
const dlWm = document.getElementById('dl-wm');
const dlMp3 = document.getElementById('dl-mp3');

const sizeHd = document.getElementById('size-hd');
const sizeSd = document.getElementById('size-sd');
const sizeWm = document.getElementById('size-wm');
const sizeMp3 = document.getElementById('size-mp3');

// Profile Elements
const profileResult = document.getElementById('profile-result');
const profileAvatar = document.getElementById('profile-avatar');
const profileName = document.getElementById('profile-name');
const profileHandle = document.getElementById('profile-handle');
const profileBio = document.getElementById('profile-bio');
const profileFollowers = document.getElementById('profile-count-followers');
const profileFollowing = document.getElementById('profile-count-following');
const profileLikes = document.getElementById('profile-count-likes');
const profileVideoGrid = document.getElementById('profile-video-grid');
const profileVideoCount = document.getElementById('profile-video-count');

const btnSelectAll = document.getElementById('btn-select-all');
const btnDownloadSelected = document.getElementById('btn-download-selected');
const selectedCount = document.getElementById('selected-count');
const loadMoreContainer = document.getElementById('load-more-container');
const btnLoadMore = document.getElementById('btn-load-more');

// Modal Elements
const downloadModal = document.getElementById('download-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const modalVideoTitle = document.getElementById('modal-video-title');
const modalOptionsList = document.getElementById('modal-options-list');

// Queue Elements
const queuePanel = document.getElementById('queue-panel');
const queueItems = document.getElementById('queue-items');
const queueBadge = document.getElementById('queue-badge');

// Initialize Event Listeners
searchForm.addEventListener('submit', handleSearchSubmit);
modalCloseBtn.addEventListener('click', () => downloadModal.style.display = 'none');
btnSelectAll.addEventListener('click', handleSelectAll);
btnDownloadSelected.addEventListener('click', handleDownloadSelectedClick);
btnLoadMore.addEventListener('click', handleLoadMore);

// Close modal when clicking outside
window.addEventListener('click', (e) => {
  if (e.target === downloadModal) {
    downloadModal.style.display = 'none';
  }
});

// Helper: Format Numbers (e.g. 1.2M, 45K)
function formatNumber(num) {
  if (num === undefined || num === null) return '0';
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

// Helper: Format Bytes to Megabytes
function formatBytes(bytes) {
  if (!bytes) return 'N/A';
  const mb = bytes / (1024 * 1024);
  return mb.toFixed(1) + ' MB';
}

// Helper: Sanitize Filename
function sanitizeFilename(name) {
  return name.replace(/[/\\?%*:|"<>]/g, '-').trim();
}

// Show/Hide Helpers
function showLoading(show) {
  loadingState.style.display = show ? 'flex' : 'none';
  btnText.textContent = show ? 'Analyzing...' : 'Analyze';
  searchForm.querySelector('button').disabled = show;
}

function showError(show, title = '', msg = '') {
  if (show) {
    errorTitle.textContent = title;
    errorMessage.textContent = msg;
    errorState.style.display = 'block';
  } else {
    errorState.style.display = 'none';
  }
}

function hideResults() {
  singleVideoResult.style.display = 'none';
  profileResult.style.display = 'none';
}

// Search Submission handler
async function handleSearchSubmit(e) {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  // Reset states
  showError(false);
  hideResults();
  showLoading(true);

  // Reset video player
  videoPlayer.pause();
  videoPlayer.src = '';
  videoPlayer.style.display = 'none';
  videoCover.style.display = 'block';
  playPreviewBtn.style.display = 'flex';

  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputUrl: query }),
    });

    const data = await res.json();
    showLoading(false);

    if (data.error || (data.data && data.data.code !== 0)) {
      const errMsg = data.error || data.data.msg || 'Unable to parse. Please verify the URL/username.';
      showError(true, 'Extraction Failed', errMsg);
      return;
    }

    if (data.type === 'video') {
      renderSingleVideo(data.data.data);
    } else if (data.type === 'profile') {
      renderProfile(data.username, data.data.data);
    }
  } catch (err) {
    console.error('Search error:', err);
    showLoading(false);
    showError(true, 'Server Error', 'Failed to connect to server. Please try again.');
  }
}

// Render Single Video Details
function renderSingleVideo(video) {
  singleVideoResult.style.display = 'block';

  // Metadata
  const cleanTitle = video.title || 'TikTok Video';
  videoDesc.textContent = cleanTitle;
  videoCover.src = video.cover;

  // Author details
  creatorAvatar.src = video.author.avatar;
  creatorName.textContent = video.author.nickname || 'Creator';
  creatorHandle.textContent = `@${video.author.unique_id}`;

  // Statistics
  statViews.textContent = formatNumber(video.play_count);
  statLikes.textContent = formatNumber(video.digg_count);
  statComments.textContent = formatNumber(video.comment_count);
  statShares.textContent = formatNumber(video.share_count);

  // File sizes
  sizeHd.textContent = formatBytes(video.hd_size);
  sizeSd.textContent = formatBytes(video.size);
  sizeWm.textContent = formatBytes(video.wm_size);
  sizeMp3.textContent = video.music_info ? formatBytes(video.music_info.duration * 16000) : 'N/A'; // rough estimate

  // Set download links (proxy through server)
  const safeFilename = sanitizeFilename(cleanTitle.substring(0, 30));
  
  if (video.hdplay) {
    dlHd.style.display = 'flex';
    dlHd.onclick = (e) => {
      e.preventDefault();
      enqueueDownload(video.hdplay, `${safeFilename}-hd.mp4`, video.cover, cleanTitle);
    };
  } else {
    dlHd.style.display = 'none';
  }

  if (video.play) {
    dlSd.style.display = 'flex';
    dlSd.onclick = (e) => {
      e.preventDefault();
      enqueueDownload(video.play, `${safeFilename}-sd.mp4`, video.cover, cleanTitle);
    };
  } else {
    dlSd.style.display = 'none';
  }

  if (video.wmplay) {
    dlWm.style.display = 'flex';
    dlWm.onclick = (e) => {
      e.preventDefault();
      enqueueDownload(video.wmplay, `${safeFilename}-watermarked.mp4`, video.cover, cleanTitle);
    };
  } else {
    dlWm.style.display = 'none';
  }

  if (video.music) {
    dlMp3.style.display = 'flex';
    dlMp3.onclick = (e) => {
      e.preventDefault();
      enqueueDownload(video.music, `${safeFilename}-audio.mp3`, video.cover, cleanTitle);
    };
  } else {
    dlMp3.style.display = 'none';
  }

  // Play Preview Click
  playPreviewBtn.onclick = () => {
    videoCover.style.display = 'none';
    playPreviewBtn.style.display = 'none';
    videoPlayer.src = `/api/proxy?url=${encodeURIComponent(video.play || video.hdplay)}`;
    videoPlayer.style.display = 'block';
    videoPlayer.play();
  };
}

// Render User Profile & Video Grid
function renderProfile(username, data) {
  profileResult.style.display = 'block';
  currentProfileUsername = username;
  currentProfileCursor = data.cursor || '0';
  selectedVideos.clear();
  allRenderedVideos = [];

  const videos = data.videos || [];
  profileVideoCount.textContent = videos.length;
  updateSelectedCount();

  // Extract author info from the first video
  if (videos.length > 0) {
    const author = videos[0].author;
    profileAvatar.src = author.avatar;
    profileName.textContent = author.nickname || author.unique_id;
    profileHandle.textContent = `@${author.unique_id}`;
    profileBio.textContent = author.signature || 'No bio description available.';
    
    // Fallback profile counts (TikTok API limits can return null/0 for some feeds)
    profileFollowers.textContent = author.follower_count ? formatNumber(author.follower_count) : 'N/A';
    profileFollowing.textContent = author.following_count ? formatNumber(author.following_count) : 'N/A';
    profileLikes.textContent = author.heart_count ? formatNumber(author.heart_count) : 'N/A';
  } else {
    profileAvatar.src = 'https://www.tiktok.com/favicon.ico';
    profileName.textContent = username;
    profileHandle.textContent = `@${username}`;
    profileBio.textContent = 'This account has no public videos or is private.';
    profileFollowers.textContent = 'N/A';
    profileFollowing.textContent = 'N/A';
    profileLikes.textContent = 'N/A';
  }

  // Render Grid
  profileVideoGrid.innerHTML = '';
  appendVideosToGrid(videos);

  // Pagination Check
  if (data.hasMore) {
    loadMoreContainer.style.display = 'flex';
  } else {
    loadMoreContainer.style.display = 'none';
  }
}

// Render video cards
function appendVideosToGrid(videos) {
  videos.forEach(video => {
    // Avoid duplicates
    if (allRenderedVideos.some(v => v.video_id === video.video_id)) return;
    
    allRenderedVideos.push(video);

    const card = document.createElement('div');
    card.className = 'video-card';
    card.dataset.id = video.video_id;

    // Format duration (seconds -> mm:ss)
    const minutes = Math.floor(video.duration / 60);
    const seconds = video.duration % 60;
    const displayDuration = `${minutes}:${seconds.toString().padStart(2, '0')}`;

    card.innerHTML = `
      <div class="card-select-overlay">
        <i class="fa-solid fa-check"></i>
      </div>
      <img class="card-thumbnail" src="${video.cover}" alt="Video cover" loading="lazy">
      <div class="card-content-overlay">
        <p class="card-title">${video.title || 'TikTok Video'}</p>
        <div class="card-stats">
          <span><i class="fa-solid fa-play"></i> ${formatNumber(video.play_count)}</span>
          <span><i class="fa-solid fa-heart"></i> ${formatNumber(video.digg_count)}</span>
          <span><i class="fa-regular fa-clock"></i> ${displayDuration}</span>
        </div>
      </div>
      <div class="card-hover-actions">
        <button class="btn-primary card-hover-actions-btn btn-download-quick">
          <i class="fa-solid fa-download"></i> Download
        </button>
        <button class="btn-secondary card-hover-actions-btn btn-preview-quick" style="padding: 10px 16px; font-size: 13px; width: 100%; max-width: 180px; justify-content: center;">
          <i class="fa-solid fa-eye"></i> Preview
        </button>
      </div>
    `;

    // Click behavior (card toggles checkbox selection, unless buttons clicked)
    card.addEventListener('click', (e) => {
      const isQuickDownload = e.target.closest('.btn-download-quick');
      const isQuickPreview = e.target.closest('.btn-preview-quick');
      
      if (isQuickDownload) {
        showResolutionModal(video);
      } else if (isQuickPreview) {
        showVideoPreview(video);
      } else {
        toggleCardSelection(card, video.video_id);
      }
    });

    profileVideoGrid.appendChild(card);
  });
}

// Toggle grid selection
function toggleCardSelection(card, videoId) {
  if (selectedVideos.has(videoId)) {
    selectedVideos.delete(videoId);
    card.classList.remove('selected');
  } else {
    selectedVideos.add(videoId);
    card.classList.add('selected');
  }
  updateSelectedCount();
}

// Update "Download Selected" button state
function updateSelectedCount() {
  const count = selectedVideos.size;
  selectedCount.textContent = count;
  btnDownloadSelected.disabled = count === 0;
}

// Select All behavior
function handleSelectAll() {
  const cards = profileVideoGrid.querySelectorAll('.video-card');
  const allSelected = selectedVideos.size === allRenderedVideos.length;

  if (allSelected) {
    selectedVideos.clear();
    cards.forEach(card => card.classList.remove('selected'));
  } else {
    allRenderedVideos.forEach(v => selectedVideos.add(v.video_id));
    cards.forEach(card => card.classList.add('selected'));
  }
  updateSelectedCount();
}

// Show Preview inside Grid
function showVideoPreview(video) {
  // We can open the video player dynamically by showing it inside the modal
  downloadModal.style.display = 'flex';
  modalVideoTitle.textContent = video.title || 'Video Preview';
  
  const videoUrl = `/api/proxy?url=${encodeURIComponent(video.play || video.hdplay)}`;
  
  modalOptionsList.innerHTML = `
    <div style="width: 100%; aspect-ratio: 9/16; background: #000; border-radius: var(--radius-md); overflow: hidden; margin-bottom: 20px; border: 1px solid var(--border-color);">
      <video src="${videoUrl}" controls autoplay style="width: 100%; height: 100%; object-fit: cover;"></video>
    </div>
    <p style="text-align: center; color: var(--text-secondary); font-size: 13px;">Close modal to stop playback</p>
  `;

  // Pause when modal closes
  const cleanUp = () => {
    const videoElem = modalOptionsList.querySelector('video');
    if (videoElem) {
      videoElem.pause();
      videoElem.src = '';
    }
  };
  modalCloseBtn.addEventListener('click', cleanUp, { once: true });
}

// Show download resolution modal for a single grid card
function showResolutionModal(video) {
  downloadModal.style.display = 'flex';
  modalVideoTitle.textContent = video.title || 'Select Quality';
  
  const safeFilename = sanitizeFilename((video.title || 'tiktok-video').substring(0, 30));
  
  let optionsHtml = '';

  if (video.hdplay) {
    optionsHtml += `
      <div class="download-btn" id="modal-dl-hd">
        <span><i class="fa-solid fa-video"></i> MP4 Video (HD - No Watermark)</span>
        <div class="download-btn-meta">
          <span class="badge">HD</span>
          <span>${formatBytes(video.hd_size)}</span>
        </div>
      </div>
    `;
  }
  if (video.play) {
    optionsHtml += `
      <div class="download-btn" id="modal-dl-sd">
        <span><i class="fa-solid fa-video"></i> MP4 Video (Standard - No Watermark)</span>
        <div class="download-btn-meta">
          <span class="badge">SD</span>
          <span>${formatBytes(video.size)}</span>
        </div>
      </div>
    `;
  }
  if (video.wmplay) {
    optionsHtml += `
      <div class="download-btn" id="modal-dl-wm">
        <span><i class="fa-solid fa-video"></i> MP4 Video (With Watermark)</span>
        <div class="download-btn-meta">
          <span class="badge">WM</span>
          <span>${formatBytes(video.wm_size)}</span>
        </div>
      </div>
    `;
  }
  if (video.music) {
    optionsHtml += `
      <div class="download-btn" id="modal-dl-mp3">
        <span><i class="fa-solid fa-music"></i> MP3 Audio (Original Sound)</span>
        <div class="download-btn-meta">
          <span class="badge">Audio</span>
        </div>
      </div>
    `;
  }

  modalOptionsList.innerHTML = optionsHtml;

  // Add click listeners to injected modal items
  const hdBtn = document.getElementById('modal-dl-hd');
  const sdBtn = document.getElementById('modal-dl-sd');
  const wmBtn = document.getElementById('modal-dl-wm');
  const mp3Btn = document.getElementById('modal-dl-mp3');

  if (hdBtn) {
    hdBtn.onclick = () => {
      enqueueDownload(video.hdplay, `${safeFilename}-hd.mp4`, video.cover, video.title);
      downloadModal.style.display = 'none';
    };
  }
  if (sdBtn) {
    sdBtn.onclick = () => {
      enqueueDownload(video.play, `${safeFilename}-sd.mp4`, video.cover, video.title);
      downloadModal.style.display = 'none';
    };
  }
  if (wmBtn) {
    wmBtn.onclick = () => {
      enqueueDownload(video.wmplay, `${safeFilename}-watermarked.mp4`, video.cover, video.title);
      downloadModal.style.display = 'none';
    };
  }
  if (mp3Btn) {
    mp3Btn.onclick = () => {
      enqueueDownload(video.music, `${safeFilename}-audio.mp3`, video.cover, video.title);
      downloadModal.style.display = 'none';
    };
  }
}

// Download Selected batch logic
function handleDownloadSelectedClick() {
  if (selectedVideos.size === 0) return;

  downloadModal.style.display = 'flex';
  modalVideoTitle.textContent = `Batch Download (${selectedVideos.size} videos)`;
  
  modalOptionsList.innerHTML = `
    <div class="download-btn" id="batch-dl-hd">
      <span><i class="fa-solid fa-video"></i> MP4 Video (HD - No Watermark)</span>
      <div class="download-btn-meta"><span class="badge">HD</span></div>
    </div>
    <div class="download-btn" id="batch-dl-sd">
      <span><i class="fa-solid fa-video"></i> MP4 Video (Standard - No Watermark)</span>
      <div class="download-btn-meta"><span class="badge">SD</span></div>
    </div>
    <div class="download-btn" id="batch-dl-wm">
      <span><i class="fa-solid fa-video"></i> MP4 Video (With Watermark)</span>
      <div class="download-btn-meta"><span class="badge">WM</span></div>
    </div>
    <div class="download-btn" id="batch-dl-mp3">
      <span><i class="fa-solid fa-music"></i> MP3 Audio (Original Sound)</span>
      <div class="download-btn-meta"><span class="badge">Audio</span></div>
    </div>
  `;

  const addBatchToQueue = (formatType) => {
    selectedVideos.forEach(id => {
      const video = allRenderedVideos.find(v => v.video_id === id);
      if (!video) return;

      const safeTitle = sanitizeFilename((video.title || 'tiktok-video').substring(0, 30));
      let targetUrl = '';
      let targetFilename = '';

      switch (formatType) {
        case 'hd':
          targetUrl = video.hdplay || video.play;
          targetFilename = `${safeTitle}-hd.mp4`;
          break;
        case 'sd':
          targetUrl = video.play;
          targetFilename = `${safeTitle}-sd.mp4`;
          break;
        case 'wm':
          targetUrl = video.wmplay || video.play;
          targetFilename = `${safeTitle}-watermarked.mp4`;
          break;
        case 'mp3':
          targetUrl = video.music;
          targetFilename = `${safeTitle}-audio.mp3`;
          break;
      }

      if (targetUrl) {
        enqueueDownload(targetUrl, targetFilename, video.cover, video.title);
      }
    });

    // Clear selection
    selectedVideos.clear();
    profileVideoGrid.querySelectorAll('.video-card.selected').forEach(card => card.classList.remove('selected'));
    updateSelectedCount();
    downloadModal.style.display = 'none';
  };

  document.getElementById('batch-dl-hd').onclick = () => addBatchToQueue('hd');
  document.getElementById('batch-dl-sd').onclick = () => addBatchToQueue('sd');
  document.getElementById('batch-dl-wm').onclick = () => addBatchToQueue('wm');
  document.getElementById('batch-dl-mp3').onclick = () => addBatchToQueue('mp3');
}

// Pagination: Load More
async function handleLoadMore() {
  btnLoadMore.disabled = true;
  btnLoadMore.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Loading...';

  try {
    const res = await fetch('/api/profile-posts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: currentProfileUsername,
        cursor: currentProfileCursor,
      }),
    });

    const data = await res.json();
    btnLoadMore.disabled = false;
    btnLoadMore.innerHTML = '<i class="fa-solid fa-circle-arrow-down"></i> Load More Videos';

    if (data.code === 0 && data.data) {
      currentProfileCursor = data.data.cursor || '0';
      const newVideos = data.data.videos || [];
      
      appendVideosToGrid(newVideos);
      profileVideoCount.textContent = allRenderedVideos.length;

      if (data.data.hasMore) {
        loadMoreContainer.style.display = 'flex';
      } else {
        loadMoreContainer.style.display = 'none';
      }
    } else {
      console.error('Failed to load more posts:', data);
    }
  } catch (err) {
    console.error('Error pagination load more:', err);
    btnLoadMore.disabled = false;
    btnLoadMore.innerHTML = '<i class="fa-solid fa-circle-arrow-down"></i> Load More Videos';
  }
}

// Queue: Add download job
function enqueueDownload(mediaUrl, filename, coverUrl, title) {
  const queueId = 'dl-' + Math.random().toString(36).substr(2, 9);
  const downloadUrl = `/api/proxy?url=${encodeURIComponent(mediaUrl)}&name=${encodeURIComponent(filename)}`;

  const job = {
    id: queueId,
    url: downloadUrl,
    filename: filename,
    cover: coverUrl,
    title: title || 'TikTok Media',
    status: 'pending',
    progress: 0
  };

  downloadQueue.push(job);
  updateQueuePanelUI();
  processQueue();
}

// Queue: Update Panel
function updateQueuePanelUI() {
  if (downloadQueue.length === 0) {
    queuePanel.style.display = 'none';
    return;
  }

  queuePanel.style.display = 'flex';
  queueBadge.textContent = downloadQueue.filter(j => j.status !== 'done' && j.status !== 'failed').length;

  queueItems.innerHTML = '';
  downloadQueue.forEach(job => {
    const item = document.createElement('div');
    item.className = 'queue-item';
    item.id = job.id;

    let statusText = 'Pending...';
    let statusClass = '';

    if (job.status === 'downloading') {
      statusText = `Downloading... ${job.progress}%`;
      statusClass = 'downloading';
    } else if (job.status === 'done') {
      statusText = 'Completed';
      statusClass = 'done';
    } else if (job.status === 'failed') {
      statusText = 'Failed';
      statusClass = 'failed';
    }

    item.innerHTML = `
      <img class="queue-item-thumb" src="${job.cover}" alt="cover">
      <div class="queue-item-details">
        <div class="queue-item-title">${job.filename}</div>
        <div class="queue-item-progress-container">
          <div class="queue-item-progress-bar" style="width: ${job.progress}%"></div>
        </div>
        <div class="queue-item-status ${statusClass}">
          <span>${statusText}</span>
          ${job.status === 'done' ? '<i class="fa-solid fa-circle-check"></i>' : ''}
          ${job.status === 'failed' ? '<i class="fa-solid fa-circle-xmark"></i>' : ''}
        </div>
      </div>
    `;

    queueItems.appendChild(item);
  });
}

// Queue processing loop
async function processQueue() {
  if (queueActive) return;

  const nextJob = downloadQueue.find(job => job.status === 'pending');
  if (!nextJob) {
    queueActive = false;
    // Clear completed/failed items after 5 seconds of inactivity to keep UI clean
    setTimeout(() => {
      const activeJobs = downloadQueue.filter(j => j.status !== 'done' && j.status !== 'failed');
      if (activeJobs.length === 0) {
        downloadQueue = [];
        updateQueuePanelUI();
      }
    }, 5000);
    return;
  }

  queueActive = true;
  nextJob.status = 'downloading';
  updateQueuePanelUI();

  try {
    await downloadWithProgress(
      nextJob.url, 
      nextJob.filename,
      (percent) => {
        nextJob.progress = percent >= 0 ? percent : 50; // fallback if content-length missing
        updateQueueProgressUI(nextJob.id, nextJob.progress, nextJob.progress + '%');
      },
      () => {
        nextJob.status = 'done';
        nextJob.progress = 100;
        updateQueuePanelUI();
        queueActive = false;
        processQueue(); // proceed to next
      },
      (err) => {
        console.error('Queue download failed:', err);
        nextJob.status = 'failed';
        updateQueuePanelUI();
        queueActive = false;
        processQueue(); // proceed to next
      }
    );
  } catch (err) {
    nextJob.status = 'failed';
    updateQueuePanelUI();
    queueActive = false;
    processQueue();
  }
}

// Smoothly update single progress bar inside queue DOM without re-rendering everything
function updateQueueProgressUI(jobId, percent, text) {
  const item = document.getElementById(jobId);
  if (!item) return;
  
  const progressBar = item.querySelector('.queue-item-progress-bar');
  const statusSpan = item.querySelector('.queue-item-status span');
  
  if (progressBar) progressBar.style.width = percent + '%';
  if (statusSpan) statusSpan.textContent = `Downloading... ${text}`;
}

// Client-Side Stream Downloader with progress tracking
async function downloadWithProgress(url, filename, onProgress, onDone, onError) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    const contentLength = response.headers.get('content-length');
    const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

    const reader = response.body.getReader();
    let loadedBytes = 0;
    const chunks = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      chunks.push(value);
      loadedBytes += value.length;

      if (totalBytes > 0) {
        const percent = Math.round((loadedBytes / totalBytes) * 100);
        onProgress(percent);
      } else {
        onProgress(-1); // content length is missing
      }
    }

    const blob = new Blob(chunks, { type: response.headers.get('content-type') || 'application/octet-stream' });
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);

    onDone();
  } catch (err) {
    onError(err);
  }
}
