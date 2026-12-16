import { v2 as cloudinary } from "cloudinary";

const hasCloudinaryConfig = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (hasCloudinaryConfig) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const isCloudinaryConfigured = () => hasCloudinaryConfig;

/**
 * - If value is a base64 image and Cloudinary is configured, uploads it and returns secure_url.
 * - If already an http(s) URL or Cloudinary is not configured, returns original value as-is.
 */
export const resolveMediaUrl = async (rawValue = "", folder = "zd-mobile/products") => {
  const val = String(rawValue || "").trim();
  if (!val) return "";

  if (/^https?:\/\//i.test(val) || val.startsWith("/")) {
    return val;
  }

  const isBase64Image = /^data:image\/(png|jpe?g|webp|gif|avif|heic|heif);base64,/i.test(
    val
  );
  if (!isBase64Image || !hasCloudinaryConfig) {
    return val;
  }

  const uploadResult = await cloudinary.uploader.upload(val, {
    folder,
    resource_type: "image",
  });

  return uploadResult?.secure_url || val;
};