# 🔐 Secure File Transfer System

A **production-ready, full-stack cloud application** that enables secure file uploads with **temporary, time-limited download links** powered by **AWS S3 pre-signed URLs**.

> No credentials exposed in the frontend. Zero trust. Built for EC2 with IAM Roles.

---

## 📌 Features

| Feature | Description |
|---|---|
| 🔐 Pre-signed URLs | Upload & download via AWS S3 pre-signed URLs |
| 🎯 Drag & Drop | Intuitive drag-and-drop file upload interface |
| 📊 Progress Bar | Real-time upload progress tracking via XHR |
| ⏱️ Link Expiry | Download links expire automatically (5 min) |
| 🗑️ Auto-Delete | Files deleted from S3 after 24 hours |
| 📁 Upload History | View all past uploads with status indicators |
| 📋 Copy Link | One-click copy of the download URL |
| 🔄 Regenerate | Generate a fresh download link anytime |
| 🛡️ IAM Roles | No access keys required when deployed on EC2 |
| 🚦 Rate Limiting | Prevents upload abuse with per-IP limits |

---

## 🏗️ Project Structure

```
secure-file-transfer/
├── frontend/
│   ├── index.html          ← Main SPA (semantic HTML5 + ARIA)
│   ├── styles.css          ← Premium CSS (glassmorphism, animations)
│   └── script.js           ← Full application logic (vanilla JS)
├── backend/
│   ├── server.js           ← Express server (security middleware)
│   ├── aws-config.js       ← AWS SDK v3 S3 client config
│   ├── routes/
│   │   └── upload.js       ← All API endpoints
│   ├── package.json
│   └── .env.example        ← Environment template
├── .gitignore
└── README.md
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js 18+, Express.js |
| Cloud Storage | AWS S3 (pre-signed URLs) |
| Cloud Compute | AWS EC2 (t2.micro or better) |
| Security | AWS IAM Roles, Helmet.js, Rate Limiting |
| SDK | AWS SDK v3 (`@aws-sdk/client-s3`) |

---

## ☁️ Step 1: AWS S3 Bucket Setup

### 1.1 Create the S3 Bucket

1. Go to [AWS S3 Console](https://s3.console.aws.amazon.com/)
2. Click **"Create bucket"**
3. Configure:
   - **Bucket name**: `your-secure-file-transfer-bucket` (must be globally unique)
   - **Region**: `us-east-1` (or your preferred region)
   - **Block all public access**: ✅ **Keep enabled** (we use pre-signed URLs, not public access)
4. Click **"Create bucket"**

### 1.2 Add S3 CORS Policy

This is **required** so the browser can PUT files directly to S3.

1. Select your bucket → **Permissions** tab → **Cross-origin resource sharing (CORS)**
2. Click **Edit** and paste:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
    "AllowedOrigins": [
      "http://localhost:3000",
      "http://localhost:5500",
      "https://your-ec2-public-dns.amazonaws.com"
    ],
    "ExposeHeaders": ["ETag", "Content-Length"],
    "MaxAgeSeconds": 3600
  }
]
```

> **⚠️ Important**: Replace `your-ec2-public-dns.amazonaws.com` with your actual EC2 public DNS or your domain name.

### 1.3 S3 Lifecycle Policy (Auto-Delete after 24 hours)

1. In your bucket → **Management** tab → **Lifecycle rules**
2. Click **"Create lifecycle rule"**
3. Configure:
   - **Rule name**: `auto-delete-24h`
   - **Filter**: Prefix `uploads/`
   - **Actions**: ✅ **Expire current versions of objects** → **Days after object creation**: `1`
4. Click **"Create rule"**

---

## 👤 Step 2: IAM Role Configuration (for EC2)

### 2.1 Create IAM Policy

1. Go to [IAM Console](https://console.aws.amazon.com/iam/) → **Policies** → **Create policy**
2. Select **JSON** tab, paste:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "S3FileTransferAccess",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:HeadObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::your-secure-file-transfer-bucket",
        "arn:aws:s3:::your-secure-file-transfer-bucket/*"
      ]
    }
  ]
}
```

3. **Policy name**: `SecureFileTransferS3Policy`
4. Click **Create policy**

### 2.2 Create IAM Role

1. IAM Console → **Roles** → **Create role**
2. **Trusted entity type**: AWS service
3. **Use case**: EC2
4. Click **Next**
5. Search for and attach: `SecureFileTransferS3Policy`
6. **Role name**: `SecureFileTransferEC2Role`
7. Click **Create role**

### 2.3 Attach Role to EC2 Instance

1. Go to [EC2 Console](https://console.aws.amazon.com/ec2/)
2. Select your instance → **Actions** → **Security** → **Modify IAM role**
3. Select `SecureFileTransferEC2Role`
4. Click **Update IAM role**

> ✅ After this, no AWS access keys are needed in your `.env` file on EC2!

---

## 🚀 Step 3: Local Development Setup

### 3.1 Install Dependencies

```bash
cd secure-file-transfer/backend
npm install
```

### 3.2 Configure Environment

```bash
# Copy the template
cp .env.example .env

# Edit .env with your values
nano .env   # or use any text editor
```

Required `.env` values:
```env
AWS_REGION=us-east-1
S3_BUCKET_NAME=your-secure-file-transfer-bucket

# For LOCAL DEV only (not needed on EC2 with IAM Role)
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key

PORT=3000
NODE_ENV=development
UPLOAD_URL_EXPIRY=300
DOWNLOAD_URL_EXPIRY=300
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:5500
```

### 3.3 Run Locally

```bash
# Start the backend server
npm run dev

# The backend serves the frontend automatically at:
# http://localhost:3000

# OR open frontend/index.html directly with VS Code Live Server
# (Change API_BASE_URL in script.js to http://localhost:3000/api)
```

---

## ☁️ Step 4: Deploy on AWS EC2

### 4.1 Launch EC2 Instance

1. Go to EC2 Console → **Launch instance**
2. Configure:
   - **AMI**: Ubuntu Server 22.04 LTS
   - **Instance type**: `t2.micro` (free tier eligible)
   - **Key pair**: Create or select existing
   - **Security group rules**:
     - SSH (port 22) — your IP only
     - HTTP (port 80) — 0.0.0.0/0
     - Custom TCP (port 3000) — 0.0.0.0/0
3. **Attach IAM role**: `SecureFileTransferEC2Role`
4. Launch the instance

### 4.2 Connect to EC2

```bash
# From your local machine
ssh -i "your-keypair.pem" ubuntu@YOUR_EC2_PUBLIC_DNS
```

### 4.3 Setup Node.js on EC2

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18 LTS
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version   # Should show v18.x
npm --version
```

### 4.4 Deploy the Application

```bash
# Install git (if not present)
sudo apt install -y git

# Clone or copy your project
git clone https://github.com/yourusername/secure-file-transfer.git
cd secure-file-transfer/backend

# Install dependencies
npm install --production

# Create .env (on EC2, NO need for AWS keys with IAM Role!)
cat > .env << 'EOF'
AWS_REGION=us-east-1
S3_BUCKET_NAME=your-secure-file-transfer-bucket
PORT=3000
NODE_ENV=production
UPLOAD_URL_EXPIRY=300
DOWNLOAD_URL_EXPIRY=300
ALLOWED_ORIGINS=http://YOUR_EC2_PUBLIC_DNS
EOF
```

### 4.5 Run with PM2 (Process Manager)

```bash
# Install PM2 globally
sudo npm install -g pm2

# Start the application
pm2 start server.js --name "secure-file-transfer"

# Auto-start on EC2 reboot
pm2 startup
pm2 save

# View logs
pm2 logs secure-file-transfer

# Check status
pm2 status
```

### 4.6 Access Your Application

Open in browser: `http://YOUR_EC2_PUBLIC_DNS:3000`

---

## 🔌 API Reference

### `GET /api/generate-upload-url`

Generates a pre-signed S3 URL for direct file upload.

**Query Parameters:**
| Param | Type | Description |
|---|---|---|
| `fileName` | string | Original filename |
| `fileType` | string | MIME type |
| `fileSize` | number | Size in bytes |

**Response:**
```json
{
  "success": true,
  "uploadUrl": "https://s3.amazonaws.com/...",
  "fileId": "uuid-v4",
  "fileKey": "uploads/2024-01-15/uuid/filename.pdf",
  "expiresIn": 300
}
```

---

### `POST /api/confirm-upload`

Confirms that the file was successfully uploaded to S3.

**Body:** `{ "fileId": "uuid-v4" }`

**Response:**
```json
{
  "success": true,
  "file": { "fileId": "...", "fileName": "...", "fileSize": 1234, ... }
}
```

---

### `GET /api/generate-download-url`

Generates a temporary pre-signed download URL.

**Query Parameters:** `?fileId=uuid-v4`

**Response:**
```json
{
  "success": true,
  "downloadUrl": "https://s3.amazonaws.com/...",
  "expiresIn": 300,
  "file": { ... }
}
```

---

### `GET /api/history`

Returns all uploaded files with status.

**Response:**
```json
{
  "success": true,
  "files": [...],
  "total": 5
}
```

---

### `GET /health`

Health check endpoint.

---

## 🔒 Security Architecture

```
Browser                    Backend (EC2)               AWS
   │                            │                        │
   │──── GET /generate-upload-url ──>│                   │
   │                            │──── IAM Role creds ──>│
   │                            │<── Pre-signed PUT URL ─│
   │<─── { uploadUrl, fileId } ──│                       │
   │                            │                        │
   │──── PUT (file) direct ─────────────────────────────>│
   │                            │                        │ (S3)
   │<─── 200 OK ─────────────────────────────────────────│
   │                            │                        │
   │──── POST /confirm-upload ──>│                       │
   │                            │──── HeadObject ───────>│
   │<─── file metadata ──────────│                       │
   │                            │                        │
   │──── GET /generate-download-url ─>│                  │
   │                            │──── IAM Role ─────────>│
   │<─── { downloadUrl } ────────│<── Pre-signed GET URL ─│
   │                            │                        │
   │──── GET (download) direct ─────────────────────────>│
   │<─── File content ───────────────────────────────────│
```

**Key security points:**
- ✅ AWS credentials never touch the browser
- ✅ IAM Role used instead of access keys on EC2
- ✅ Pre-signed URLs are time-limited (5 min)
- ✅ S3 bucket is private (no public access)
- ✅ Rate limiting prevents abuse
- ✅ File type & size validated server-side
- ✅ Helmet.js sets security HTTP headers
- ✅ Files auto-deleted after 24 hours

---

## 🐛 Troubleshooting

| Problem | Solution |
|---|---|
| `CORS error on upload` | Add your URL to S3 bucket CORS policy |
| `403 Forbidden from S3` | Check IAM role has `s3:PutObject` permission |
| `"File not found" on confirm` | S3 upload failed - check network tab for S3 error |
| `Cannot connect to API` | Verify EC2 security group allows port 3000 |
| `AWS credential errors locally` | Set `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in `.env` |
| `Link already expired` | Click "Regenerate Link" for a fresh 5-minute URL |

---

## 📄 License

MIT © Secure File Transfer System
