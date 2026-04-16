// routes/upload.js
// Handles pre-signed URL generation for S3 uploads and downloads

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { s3Client } = require('../aws-config');

// ─── Validation Constants ────────────────────────────────────────────────────
const ALLOWED_TYPES = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
};

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB
const UPLOAD_URL_EXPIRY = parseInt(process.env.UPLOAD_URL_EXPIRY) || 300;    // 5 min
const DOWNLOAD_URL_EXPIRY = parseInt(process.env.DOWNLOAD_URL_EXPIRY) || 300; // 5 min

// In-memory store for upload metadata (use Redis/DynamoDB in production)
const uploadRegistry = new Map();

// ─── Helper Functions ─────────────────────────────────────────────────────────

/**
 * Validates file type against allowed MIME types
 */
const isValidFileType = (mimeType) => Object.keys(ALLOWED_TYPES).includes(mimeType);

/**
 * Validates file size is within limit
 */
const isValidFileSize = (sizeBytes) => sizeBytes <= MAX_FILE_SIZE;

/**
 * Formats bytes to human readable string
 */
const formatBytes = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// ─── Route: Generate Upload Pre-signed URL ─────────────────────────────────

/**
 * GET /api/generate-upload-url
 * Query params: fileName, fileType, fileSize
 * Returns: { uploadUrl, fileKey, fileId }
 */
router.get('/generate-upload-url', async (req, res) => {
  try {
    const { fileName, fileType, fileSize } = req.query;

    // Validate required parameters
    if (!fileName || !fileType || !fileSize) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: fileName, fileType, fileSize',
      });
    }

    // Validate file type
    if (!isValidFileType(fileType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid file type. Allowed types: PDF, PNG, JPG, DOCX`,
        allowedTypes: Object.values(ALLOWED_TYPES),
      });
    }

    // Validate file size
    if (!isValidFileSize(parseInt(fileSize))) {
      return res.status(400).json({
        success: false,
        error: `File too large. Maximum allowed size is ${formatBytes(MAX_FILE_SIZE)}`,
        maxSize: formatBytes(MAX_FILE_SIZE),
      });
    }

    // Generate unique file key with folder structure
    const fileId = uuidv4();
    const extension = ALLOWED_TYPES[fileType];
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-_]/g, '_').substring(0, 100);
    const fileKey = `uploads/${new Date().toISOString().split('T')[0]}/${fileId}/${sanitizedName}`;

    // Create S3 PutObject command with metadata
    const putCommand = new PutObjectCommand({
      Bucket: process.env.S3_BUCKET_NAME,
      Key: fileKey,
      ContentType: fileType,
      ContentLength: parseInt(fileSize),
      Metadata: {
        'original-name': sanitizedName,
        'file-id': fileId,
        'upload-timestamp': new Date().toISOString(),
        'upload-ip': req.ip || 'unknown',
      },
    });

    // Generate pre-signed upload URL
    const uploadUrl = await getSignedUrl(s3Client, putCommand, {
      expiresIn: UPLOAD_URL_EXPIRY,
    });

    // Register the upload in our in-memory store
    const uploadRecord = {
      fileId,
      fileKey,
      fileName: sanitizedName,
      originalName: fileName,
      fileType,
      fileSize: parseInt(fileSize),
      uploadTimestamp: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
      downloadCount: 0,
      status: 'pending', // pending → uploaded → expired
    };

    uploadRegistry.set(fileId, uploadRecord);

    // Schedule auto-deletion after 24 hours
    setTimeout(async () => {
      await deleteFileFromS3(fileKey, fileId);
    }, 24 * 60 * 60 * 1000);

    console.log(`📤 Upload URL generated for: ${fileName} (${formatBytes(fileSize)}) | ID: ${fileId}`);

    res.json({
      success: true,
      uploadUrl,
      fileId,
      fileKey,
      expiresIn: UPLOAD_URL_EXPIRY,
      message: 'Pre-signed upload URL generated successfully',
    });

  } catch (error) {
    console.error('❌ Error generating upload URL:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate upload URL',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ─── Route: Confirm Upload Complete ──────────────────────────────────────────

/**
 * POST /api/confirm-upload
 * Body: { fileId }
 * Returns: { success, file }
 */
router.post('/confirm-upload', async (req, res) => {
  try {
    const { fileId } = req.body;

    if (!fileId) {
      return res.status(400).json({ success: false, error: 'fileId is required' });
    }

    const record = uploadRegistry.get(fileId);
    if (!record) {
      return res.status(404).json({ success: false, error: 'Upload record not found' });
    }

    // Verify file actually exists in S3
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: process.env.S3_BUCKET_NAME,
        Key: record.fileKey,
      });
      const headResult = await s3Client.send(headCommand);
      record.s3ETag = headResult.ETag;
      record.s3Size = headResult.ContentLength;
    } catch (s3Error) {
      return res.status(400).json({
        success: false,
        error: 'File not found in storage. Upload may have failed.',
      });
    }

    // Mark as uploaded
    record.status = 'uploaded';
    record.confirmedAt = new Date().toISOString();
    uploadRegistry.set(fileId, record);

    console.log(`✅ Upload confirmed for: ${record.originalName} | ID: ${fileId}`);

    res.json({
      success: true,
      file: {
        fileId: record.fileId,
        fileName: record.originalName,
        fileSize: record.fileSize,
        fileType: record.fileType,
        uploadTimestamp: record.uploadTimestamp,
        expiresAt: record.expiresAt,
        downloadCount: record.downloadCount,
      },
    });

  } catch (error) {
    console.error('❌ Error confirming upload:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to confirm upload',
    });
  }
});

// ─── Route: Generate Download Pre-signed URL ──────────────────────────────────

/**
 * GET /api/generate-download-url
 * Query params: fileId
 * Returns: { downloadUrl, expiresIn, file }
 */
router.get('/generate-download-url', async (req, res) => {
  try {
    const { fileId } = req.query;

    if (!fileId) {
      return res.status(400).json({ success: false, error: 'fileId is required' });
    }

    const record = uploadRegistry.get(fileId);
    if (!record) {
      return res.status(404).json({
        success: false,
        error: 'File not found. It may have expired or been deleted.',
      });
    }

    // Check if file has expired
    if (record.status === 'expired' || new Date() > new Date(record.expiresAt)) {
      record.status = 'expired';
      return res.status(410).json({
        success: false,
        error: 'This file has expired and is no longer available.',
      });
    }

    // Generate S3 GetObject pre-signed URL
    const getCommand = new GetObjectCommand({
      Bucket: process.env.S3_BUCKET_NAME,
      Key: record.fileKey,
      ResponseContentDisposition: `attachment; filename="${record.originalName}"`,
    });

    const downloadUrl = await getSignedUrl(s3Client, getCommand, {
      expiresIn: DOWNLOAD_URL_EXPIRY,
    });

    // Increment download counter
    record.downloadCount += 1;
    record.lastDownloadAt = new Date().toISOString();
    uploadRegistry.set(fileId, record);

    console.log(`📥 Download URL generated for: ${record.originalName} | Downloads: ${record.downloadCount}`);

    res.json({
      success: true,
      downloadUrl,
      expiresIn: DOWNLOAD_URL_EXPIRY,
      file: {
        fileId: record.fileId,
        fileName: record.originalName,
        fileSize: record.fileSize,
        fileType: record.fileType,
        uploadTimestamp: record.uploadTimestamp,
        expiresAt: record.expiresAt,
        downloadCount: record.downloadCount,
      },
    });

  } catch (error) {
    console.error('❌ Error generating download URL:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate download URL',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ─── Route: Regenerate Download Link ─────────────────────────────────────────

/**
 * POST /api/regenerate-download-url
 * Body: { fileId }
 * Returns: { downloadUrl, expiresIn }
 */
router.post('/regenerate-download-url', async (req, res) => {
  // Reuse GET handler logic via query param
  req.query.fileId = req.body.fileId;
  return router.handle(req, res);
});

// ─── Route: Get Upload History ───────────────────────────────────────────────

/**
 * GET /api/history
 * Returns: { files: [...] }
 */
router.get('/history', (req, res) => {
  try {
    const files = Array.from(uploadRegistry.values())
      .filter(record => record.status !== 'deleted')
      .map(record => ({
        fileId: record.fileId,
        fileName: record.originalName,
        fileSize: record.fileSize,
        fileType: record.fileType,
        uploadTimestamp: record.uploadTimestamp,
        expiresAt: record.expiresAt,
        downloadCount: record.downloadCount,
        status: record.status,
        isExpired: new Date() > new Date(record.expiresAt),
      }))
      .sort((a, b) => new Date(b.uploadTimestamp) - new Date(a.uploadTimestamp));

    res.json({ success: true, files, total: files.length });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch history' });
  }
});

// ─── Route: Get File Info ─────────────────────────────────────────────────────

/**
 * GET /api/file/:fileId
 * Returns file metadata
 */
router.get('/file/:fileId', (req, res) => {
  const record = uploadRegistry.get(req.params.fileId);
  if (!record) {
    return res.status(404).json({ success: false, error: 'File not found' });
  }

  res.json({
    success: true,
    file: {
      fileId: record.fileId,
      fileName: record.originalName,
      fileSize: record.fileSize,
      fileType: record.fileType,
      uploadTimestamp: record.uploadTimestamp,
      expiresAt: record.expiresAt,
      downloadCount: record.downloadCount,
      status: record.status,
      isExpired: new Date() > new Date(record.expiresAt),
    },
  });
});

// ─── Helper: Delete File from S3 ─────────────────────────────────────────────

async function deleteFileFromS3(fileKey, fileId) {
  try {
    const deleteCommand = new DeleteObjectCommand({
      Bucket: process.env.S3_BUCKET_NAME,
      Key: fileKey,
    });
    await s3Client.send(deleteCommand);

    if (uploadRegistry.has(fileId)) {
      const record = uploadRegistry.get(fileId);
      record.status = 'deleted';
      uploadRegistry.set(fileId, record);
    }

    console.log(`🗑️  Auto-deleted file: ${fileKey} (24h expiry)`);
  } catch (error) {
    console.error(`❌ Failed to auto-delete file ${fileKey}:`, error.message);
  }
}

module.exports = router;
