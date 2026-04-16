// aws-config.js
// AWS SDK v3 Configuration - Uses IAM Role when on EC2, env vars for local dev

const { S3Client } = require('@aws-sdk/client-s3');

/**
 * Creates and returns an S3 client instance.
 * 
 * On EC2 with an attached IAM Role:
 *   - AWS SDK automatically fetches credentials from the instance metadata service
 *   - No access keys needed
 * 
 * For local development:
 *   - Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in your .env file
 *   - Or configure via `aws configure` CLI
 */
const createS3Client = () => {
  const config = {
    region: process.env.AWS_REGION || 'us-east-1',
  };

  // Only add explicit credentials for local development
  // On EC2 with IAM Role, SDK auto-discovers credentials
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    config.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    };
    console.log('🔑 Using explicit AWS credentials (local dev mode)');
  } else {
    console.log('🎭 Using IAM Role / environment credentials (recommended for EC2)');
  }

  return new S3Client(config);
};

const s3Client = createS3Client();

module.exports = { s3Client };
