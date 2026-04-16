/**
 * script.js â€” Secure File Transfer System
 * Handles: drag-drop, file validation, S3 pre-signed upload,
 *           download link generation, history, timer, toast notifications
 */

'use strict';

// â”€â”€â”€ Configuration â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const CONFIG = {
  API_BASE_URL: 'http://localhost:3000/api', // Change to your EC2 URL in production
  MAX_FILE_SIZE: 20 * 1024 * 1024,          // 20 MB
  ALLOWED_TYPES: {
    'application/pdf': { label: 'PDF', emoji: 'ðŸ“„' },
    'image/png': { label: 'PNG', emoji: 'ðŸ–¼ï¸' },
    'image/jpeg': { label: 'JPG', emoji: 'ðŸ“¸' },
    'image/jpg': { label: 'JPG', emoji: 'ðŸ“¸' },
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { label: 'DOCX', emoji: 'ðŸ“' },
    'application/msword': { label: 'DOC', emoji: 'ðŸ“' },
  },
  DOWNLOAD_LINK_EXPIRY_SECONDS: 300, // 5 minutes
};

// â”€â”€â”€ State â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const state = {
  selectedFile: null,
  currentFileId: null,
  currentFileData: null,
  expiryCountdown: null,
  isUploading: false,
};

// â”€â”€â”€ DOM References â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const DOM = {
  // Drop Zone
  dropZone:        document.getElementById('drop-zone'),
  dropZoneContent: document.getElementById('drop-zone-content'),
  fileInput:       document.getElementById('file-input'),
  filePreview:     document.getElementById('file-preview'),
  previewName:     document.getElementById('preview-name'),
  previewMeta:     document.getElementById('preview-meta'),
  fileTypeIcon:    document.getElementById('file-type-icon'),
  btnRemoveFile:   document.getElementById('btn-remove-file'),

  // Progress
  progressSection: document.getElementById('progress-section'),
  progressLabel:   document.getElementById('progress-label'),
  progressPercent: document.getElementById('progress-percent'),
  progressBarFill: document.getElementById('progress-bar-fill'),
  progressBarTrack:document.getElementById('progress-bar-track'),
  progressStatus:  document.getElementById('progress-status'),

  // Upload Button
  btnUpload:       document.getElementById('btn-upload'),
  btnUploadText:   document.getElementById('btn-upload-text'),
  btnLoader:       document.getElementById('btn-loader'),
  btnIcon:         document.querySelector('.btn-icon'),

  // Error
  validationError: document.getElementById('validation-error'),
  errorMessage:    document.getElementById('error-message'),

  // Success Section
  successSection:  document.getElementById('success-section'),
  successFilename: document.getElementById('success-filename'),
  statSize:        document.getElementById('stat-size'),
  statTimer:       document.getElementById('stat-timer'),
  statDownloads:   document.getElementById('stat-downloads'),
  downloadLinkInput: document.getElementById('download-link-input'),
  btnCopy:         document.getElementById('btn-copy'),
  warningTimer:    document.getElementById('warning-timer'),
  btnRegenerate:   document.getElementById('btn-regenerate'),
  btnNewUpload:    document.getElementById('btn-new-upload'),
  expiryBanner:    document.getElementById('expiry-banner'),

  // History
  btnHistory:      document.getElementById('btn-history'),
  historyPanel:    document.getElementById('history-panel'),
  historyList:     document.getElementById('history-list'),
  historyEmpty:    document.getElementById('history-empty'),
  btnCloseHistory: document.getElementById('btn-close-history'),

  // Toast
  toastContainer:  document.getElementById('toast-container'),

  // Particles
  particles:       document.getElementById('particles'),
};

// â”€â”€â”€ Particle System â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function initParticles() {
  const count = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 35;
  const colors = ['rgba(99,102,241,0.7)', 'rgba(139,92,246,0.6)', 'rgba(6,182,212,0.5)', 'rgba(255,255,255,0.3)'];

  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.classList.add('particle');
    const size = Math.random() * 3 + 1;
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      width: ${size}px;
      height: ${size}px;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      animation-duration: ${Math.random() * 20 + 15}s;
      animation-delay: ${Math.random() * 15}s;
    `;
    DOM.particles.appendChild(p);
  }
}

// â”€â”€â”€ Utilities â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function formatRelativeTime(isoString) {
  const diff = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function getFileTypeInfo(mimeType) {
  return CONFIG.ALLOWED_TYPES[mimeType] || { label: 'FILE', emoji: 'ðŸ“' };
}

// â”€â”€â”€ Toast Notification System â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function showToast(message, type = 'info', duration = 3500) {
  const icons = {
    success: 'âœ…',
    error:   'âŒ',
    info:    'â„¹ï¸',
    warning: 'âš ï¸',
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `<span>${icons[type] || icons.info}</span> <span>${message}</span>`;

  DOM.toastContainer.appendChild(toast);

  // Auto remove
  const timer = setTimeout(() => removeToast(toast), duration);

  toast.addEventListener('click', () => {
    clearTimeout(timer);
    removeToast(toast);
  });
}

function removeToast(toast) {
  toast.classList.add('toast-exit');
  toast.addEventListener('animationend', () => toast.remove(), { once: true });
  setTimeout(() => toast.remove(), 400);
}

// â”€â”€â”€ Validation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function validateFile(file) {
  // Check file type
  if (!CONFIG.ALLOWED_TYPES[file.type]) {
    return `Invalid file type "${file.type || 'unknown'}". Allowed: PDF, PNG, JPG, DOCX`;
  }

  // Check file size
  if (file.size > CONFIG.MAX_FILE_SIZE) {
    return `File too large (${formatBytes(file.size)}). Maximum allowed: ${formatBytes(CONFIG.MAX_FILE_SIZE)}`;
  }

  // Check empty file
  if (file.size === 0) {
    return 'Cannot upload an empty file.';
  }

  return null; // No error
}

function showError(message) {
  DOM.errorMessage.textContent = message;
  DOM.validationError.hidden = false;
}

function clearError() {
  DOM.validationError.hidden = true;
  DOM.errorMessage.textContent = '';
}

// â”€â”€â”€ File Selection â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function handleFileSelected(file) {
  clearError();

  const validationError = validateFile(file);
  if (validationError) {
    showError(validationError);
    showToast(validationError, 'error');
    resetFileSelection();
    return;
  }

  state.selectedFile = file;
  showFilePreview(file);
  enableUploadButton();
}

function showFilePreview(file) {
  const typeInfo = getFileTypeInfo(file.type);

  DOM.previewName.textContent = file.name;
  DOM.previewMeta.textContent = `${formatBytes(file.size)} Â· ${typeInfo.label}`;

  // Set file icon color based on type
  const iconColors = {
    'application/pdf': 'linear-gradient(135deg, #ef4444, #dc2626)',
    'image/png':       'linear-gradient(135deg, #06b6d4, #0891b2)',
    'image/jpeg':      'linear-gradient(135deg, #06b6d4, #0891b2)',
    'image/jpg':       'linear-gradient(135deg, #06b6d4, #0891b2)',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
                       'linear-gradient(135deg, #3b82f6, #2563eb)',
    'application/msword': 'linear-gradient(135deg, #3b82f6, #2563eb)',
  };
  DOM.fileTypeIcon.style.background = iconColors[file.type] || 'linear-gradient(135deg, #6366f1, #4f46e5)';

  // Swap content
  DOM.dropZoneContent.style.display = 'none';
  DOM.filePreview.hidden = false;
}

function resetFileSelection() {
  state.selectedFile = null;
  DOM.fileInput.value = '';
  DOM.filePreview.hidden = true;
  DOM.dropZoneContent.style.display = '';
  DOM.btnUpload.disabled = true;
  DOM.btnUploadText.textContent = 'Select a file to upload';
  DOM.btnIcon.hidden = false;
}

function enableUploadButton() {
  DOM.btnUpload.disabled = false;
  DOM.btnUploadText.textContent = `Upload ${state.selectedFile.name}`;
  DOM.btnIcon.hidden = false;
}

// â”€â”€â”€ Upload Flow â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function handleUpload() {
  if (!state.selectedFile || state.isUploading) return;

  state.isUploading = true;
  clearError();
  showProgress(true);
  setUploadButtonLoading(true);

  try {
    // Step 1: Get pre-signed upload URL from backend
    updateProgress(10, 'Requesting secure upload URL...');
    const { uploadUrl, fileId, fileKey } = await generateUploadUrl(state.selectedFile);

    // Step 2: Upload file directly to S3 using pre-signed URL
    updateProgress(20, 'Uploading to AWS S3...');
    await uploadFileToS3(uploadUrl, state.selectedFile);

    // Step 3: Confirm upload with backend
    updateProgress(90, 'Confirming secure transfer...');
    const confirmData = await confirmUpload(fileId);

    updateProgress(100, 'Transfer complete! âœ¨');

    // Step 4: Generate download URL
    await new Promise(r => setTimeout(r, 600)); // Brief visual pause

    const downloadData = await generateDownloadUrl(fileId);

    // Step 5: Show success screen
    showSuccessScreen(confirmData.file, downloadData.downloadUrl);
    showToast('File uploaded successfully!', 'success');

  } catch (error) {
    console.error('Upload error:', error);
    showError(error.message || 'Upload failed. Please try again.');
    showToast(error.message || 'Upload failed', 'error');
    showProgress(false);
    setUploadButtonLoading(false);
    state.isUploading = false;
  }
}

// â”€â”€â”€ API Calls â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function generateUploadUrl(file) {
  const params = new URLSearchParams({
    fileName: file.name,
    fileType: file.type,
    fileSize: file.size.toString(),
  });

  const response = await fetch(`${CONFIG.API_BASE_URL}/generate-upload-url?${params}`);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Failed to generate upload URL');
  }

  return data;
}

async function uploadFileToS3(presignedUrl, file) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        const percent = Math.round((e.loaded / e.total) * 65) + 20; // 20-85%
        updateProgress(percent, `Uploading... ${formatBytes(e.loaded)} / ${formatBytes(e.total)}`);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`S3 upload failed with status ${xhr.status}. Check bucket CORS policy.`));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during upload. Check your connection and S3 CORS settings.'));
    });

    xhr.addEventListener('timeout', () => {
      reject(new Error('Upload timed out. Try a smaller file.'));
    });

    xhr.open('PUT', presignedUrl);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.timeout = 120000; // 2 minutes
    xhr.send(file);
  });
}

async function confirmUpload(fileId) {
  const response = await fetch(`${CONFIG.API_BASE_URL}/confirm-upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId }),
  });
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Failed to confirm upload');
  }

  return data;
}

async function generateDownloadUrl(fileId) {
  const params = new URLSearchParams({ fileId });
  const response = await fetch(`${CONFIG.API_BASE_URL}/generate-download-url?${params}`);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Failed to generate download URL');
  }

  return data;
}

async function fetchHistory() {
  const response = await fetch(`${CONFIG.API_BASE_URL}/history`);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Failed to fetch history');
  }

  return data.files;
}

// â”€â”€â”€ Progress UI â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function showProgress(show) {
  DOM.progressSection.hidden = !show;
  if (show) {
    updateProgress(0, 'Preparing...');
  }
}

function updateProgress(percent, statusText) {
  DOM.progressBarFill.style.width = `${percent}%`;
  DOM.progressPercent.textContent = `${percent}%`;
  DOM.progressBarTrack.setAttribute('aria-valuenow', percent);
  if (statusText) DOM.progressStatus.textContent = statusText;
  if (percent < 100) {
    DOM.progressLabel.textContent = 'Uploading...';
  } else {
    DOM.progressLabel.textContent = 'Complete!';
  }
}

function setUploadButtonLoading(loading) {
  DOM.btnUpload.disabled = loading;
  DOM.btnIcon.hidden = loading;
  DOM.btnLoader.hidden = !loading;
  DOM.btnUploadText.textContent = loading ? 'Uploading securely...' : 'Upload Securely';
}

// â”€â”€â”€ Success Screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function showSuccessScreen(fileData, downloadUrl) {
  state.currentFileId = fileData.fileId;
  state.currentFileData = fileData;

  // Populate file info
  DOM.successFilename.textContent = fileData.fileName;
  DOM.statSize.textContent = formatBytes(fileData.fileSize);
  DOM.statDownloads.textContent = fileData.downloadCount || '0';
  DOM.downloadLinkInput.value = downloadUrl;

  // Show success card, hide upload section
  document.getElementById('upload-section').hidden = true;
  DOM.successSection.hidden = false;

  // Start countdown timer
  startExpiryCountdown(CONFIG.DOWNLOAD_LINK_EXPIRY_SECONDS);

  // Scroll to success card
  DOM.successSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function startExpiryCountdown(seconds) {
  clearExpiryCountdown();

  let remaining = seconds;
  DOM.statTimer.textContent = formatTime(remaining);
  DOM.warningTimer.textContent = `${Math.ceil(remaining / 60)} minutes`;

  state.expiryCountdown = setInterval(() => {
    remaining--;
    DOM.statTimer.textContent = formatTime(remaining);

    // Update warning text
    const minutesLeft = Math.ceil(remaining / 60);
    DOM.warningTimer.textContent = remaining > 60
      ? `${minutesLeft} minutes`
      : `${remaining} seconds`;

    // Show urgent warning when 60 seconds remain
    if (remaining === 60) {
      DOM.expiryBanner.hidden = false;
      DOM.statTimer.style.color = 'var(--clr-danger)';
      showToast('â° Download link expires in 1 minute!', 'warning', 5000);
    }

    if (remaining <= 0) {
      clearExpiryCountdown();
      DOM.statTimer.textContent = 'EXPIRED';
      DOM.downloadLinkInput.value = 'Link has expired â€” click Regenerate';
      DOM.downloadLinkInput.style.color = 'var(--clr-danger)';
      DOM.btnCopy.disabled = true;
      showToast('Download link expired. Click Regenerate to get a new one.', 'warning', 5000);
    }
  }, 1000);
}

function clearExpiryCountdown() {
  if (state.expiryCountdown) {
    clearInterval(state.expiryCountdown);
    state.expiryCountdown = null;
  }
}

// â”€â”€â”€ Copy to Clipboard â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function copyToClipboard() {
  const url = DOM.downloadLinkInput.value;
  if (!url || url.startsWith('Link has expired')) {
    showToast('No valid link to copy', 'error');
    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    DOM.btnCopy.classList.add('copied');
    showToast('Download link copied to clipboard!', 'success');
    setTimeout(() => DOM.btnCopy.classList.remove('copied'), 2000);
  } catch {
    // Fallback for older browsers
    DOM.downloadLinkInput.select();
    document.execCommand('copy');
    showToast('Link copied!', 'success');
  }
}

// â”€â”€â”€ Regenerate Download Link â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function regenerateDownloadLink() {
  if (!state.currentFileId) return;

  try {
    DOM.btnRegenerate.disabled = true;
    DOM.btnRegenerate.textContent = 'Regenerating...';
    clearExpiryCountdown();

    const data = await generateDownloadUrl(state.currentFileId);
    DOM.downloadLinkInput.value = data.downloadUrl;
    DOM.downloadLinkInput.style.color = '';
    DOM.btnCopy.disabled = false;
    DOM.expiryBanner.hidden = true;
    DOM.statTimer.style.color = '';
    DOM.statDownloads.textContent = data.file.downloadCount;

    startExpiryCountdown(CONFIG.DOWNLOAD_LINK_EXPIRY_SECONDS);
    showToast('New download link generated!', 'success');

  } catch (error) {
    showToast(error.message || 'Failed to regenerate link', 'error');
  } finally {
    DOM.btnRegenerate.disabled = false;
    DOM.btnRegenerate.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="23 4 23 10 17 10"/>
        <polyline points="1 20 1 14 7 14"/>
        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
      </svg>
      Regenerate Link
    `;
  }
}

// â”€â”€â”€ Reset to Upload Screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function resetToUpload() {
  clearExpiryCountdown();
  state.selectedFile = null;
  state.currentFileId = null;
  state.currentFileData = null;
  state.isUploading = false;

  // Reset upload form
  DOM.fileInput.value = '';
  DOM.filePreview.hidden = true;
  DOM.dropZoneContent.style.display = '';
  DOM.progressSection.hidden = true;
  DOM.validationError.hidden = true;
  DOM.btnUpload.disabled = true;
  DOM.btnUploadText.textContent = 'Select a file to upload';
  DOM.btnIcon.hidden = false;
  DOM.btnLoader.hidden = true;

  // Reset success card
  DOM.downloadLinkInput.value = '';
  DOM.downloadLinkInput.style.color = '';
  DOM.btnCopy.disabled = false;
  DOM.btnCopy.classList.remove('copied');
  DOM.expiryBanner.hidden = true;
  DOM.statTimer.style.color = '';

  // Toggle sections
  DOM.successSection.hidden = true;
  document.getElementById('upload-section').hidden = false;

  // Scroll to top
  document.getElementById('upload-section').scrollIntoView({ behavior: 'smooth' });
}

// â”€â”€â”€ History Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function toggleHistory() {
  const isHidden = DOM.historyPanel.hidden;
  DOM.historyPanel.hidden = !isHidden;
  DOM.btnHistory.setAttribute('aria-expanded', isHidden ? 'true' : 'false');

  if (isHidden) {
    await loadHistory();
    DOM.historyPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function loadHistory() {
  DOM.historyList.innerHTML = '';

  try {
    const files = await fetchHistory();

    if (!files || files.length === 0) {
      DOM.historyList.innerHTML = `
        <div class="history-empty" id="history-empty">
          <div class="history-empty-icon">ðŸ“‚</div>
          <p>No files uploaded yet</p>
        </div>
      `;
      return;
    }

    files.forEach(file => {
      const typeInfo = getFileTypeInfo(file.fileType);
      const isExpired = file.isExpired || file.status === 'expired';
      const badgeClass = isExpired ? 'badge-expired' : (file.status === 'pending' ? 'badge-pending' : 'badge-active');
      const badgeText  = isExpired ? 'Expired' : (file.status === 'pending' ? 'Pending' : 'Active');

      const item = document.createElement('div');
      item.className = 'history-item';
      item.setAttribute('role', 'listitem');
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-label', `${file.fileName}, ${formatBytes(file.fileSize)}, ${badgeText}`);
      item.innerHTML = `
        <div class="history-item-icon">${typeInfo.emoji}</div>
        <div class="history-item-info">
          <div class="history-item-name" title="${file.fileName}">${file.fileName}</div>
          <div class="history-item-meta">
            ${formatBytes(file.fileSize)} Â· ${file.downloadCount} download${file.downloadCount !== 1 ? 's' : ''} Â· ${formatRelativeTime(file.uploadTimestamp)}
          </div>
        </div>
        <span class="history-item-badge ${badgeClass}">${badgeText}</span>
      `;

      // Click to generate download link for this file
      item.addEventListener('click', async () => {
        if (isExpired) {
          showToast('This file has expired.', 'warning');
          return;
        }
        try {
          const data = await generateDownloadUrl(file.fileId);
          navigator.clipboard.writeText(data.downloadUrl)
            .then(() => showToast(`Link copied for: ${file.fileName}`, 'success'))
            .catch(() => showToast('Link generated â€” paste it manually', 'info'));
        } catch (err) {
          showToast(err.message || 'Failed to generate link', 'error');
        }
      });

      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') item.click();
      });

      DOM.historyList.appendChild(item);
    });

  } catch (error) {
    DOM.historyList.innerHTML = `
      <div class="history-empty">
        <div class="history-empty-icon">âš ï¸</div>
        <p>Failed to load history. Is the server running?</p>
      </div>
    `;
  }
}

// â”€â”€â”€ Drag and Drop â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function setupDragAndDrop() {
  const zone = DOM.dropZone;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(event => {
    zone.addEventListener(event, e => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  zone.addEventListener('dragenter', () => zone.classList.add('drag-over'));
  zone.addEventListener('dragover',  () => zone.classList.add('drag-over'));
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));

  zone.addEventListener('drop', (e) => {
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelected(file);
  });

  // Keyboard accessibility for drop zone
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      DOM.fileInput.click();
    }
  });

  // Click on drop zone opens file dialog (but not on remove btn or file input itself)
  zone.addEventListener('click', (e) => {
    if (e.target === DOM.btnRemoveFile || DOM.btnRemoveFile.contains(e.target)) return;
    if (e.target === DOM.fileInput) return;
    if (state.selectedFile || state.isUploading) return;
    DOM.fileInput.click();
  });
}

// â”€â”€â”€ Event Listeners â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function setupEventListeners() {
  // File input change
  DOM.fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFileSelected(file);
  });

  // Remove file button
  DOM.btnRemoveFile.addEventListener('click', (e) => {
    e.stopPropagation();
    resetFileSelection();
    clearError();
  });

  // Upload button
  DOM.btnUpload.addEventListener('click', handleUpload);

  // Copy button
  DOM.btnCopy.addEventListener('click', copyToClipboard);

  // Regenerate link
  DOM.btnRegenerate.addEventListener('click', regenerateDownloadLink);

  // New upload
  DOM.btnNewUpload.addEventListener('click', resetToUpload);

  // History toggle
  DOM.btnHistory.addEventListener('click', toggleHistory);
  DOM.btnCloseHistory.addEventListener('click', () => {
    DOM.historyPanel.hidden = true;
    DOM.btnHistory.setAttribute('aria-expanded', 'false');
  });

  // Global drag-over prevention (prevent browser default file open)
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
}

// â”€â”€â”€ Initialize Application â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function init() {
  initParticles();
  setupDragAndDrop();
  setupEventListeners();

  console.log('%cðŸ” Secure File Transfer System', 'color: #6366f1; font-size: 18px; font-weight: bold;');
  console.log('%cAPI:', 'color: #94a3b8;', CONFIG.API_BASE_URL);
  console.log('%cMax file size:', 'color: #94a3b8;', formatBytes(CONFIG.MAX_FILE_SIZE));
  console.log('%cAllowed types:', 'color: #94a3b8;', Object.keys(CONFIG.ALLOWED_TYPES).join(', '));
}

// Boot
document.addEventListener('DOMContentLoaded', init);

