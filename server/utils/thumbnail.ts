import sharp from "sharp";

// Thumbnail for Gallery grid - larger for better quality in masonry layout
export async function generateThumbnail(
  dataUrl: string,
  maxSize: number = 600
): Promise<string | null> {
  try {
    if (!dataUrl.startsWith("data:image/")) {
      return null;
    }

    const base64Data = dataUrl.split(",")[1];
    if (!base64Data) {
      return null;
    }

    const buffer = Buffer.from(base64Data, "base64");
    
    const thumbnailBuffer = await sharp(buffer)
      .resize(maxSize, maxSize, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();

    return `data:image/jpeg;base64,${thumbnailBuffer.toString("base64")}`;
  } catch (error) {
    console.error("Failed to generate thumbnail:", error);
    return null;
  }
}

// Preview for detail modal - medium size, good quality
export async function generatePreview(
  dataUrl: string,
  maxSize: number = 1024
): Promise<string | null> {
  try {
    if (!dataUrl.startsWith("data:image/")) {
      return null;
    }

    const base64Data = dataUrl.split(",")[1];
    if (!base64Data) {
      return null;
    }

    const buffer = Buffer.from(base64Data, "base64");
    
    const previewBuffer = await sharp(buffer)
      .resize(maxSize, maxSize, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    return `data:image/jpeg;base64,${previewBuffer.toString("base64")}`;
  } catch (error) {
    console.error("Failed to generate preview:", error);
    return null;
  }
}

// Generate from buffer (for Object Storage images)
export async function generateThumbnailFromBuffer(
  buffer: Buffer,
  maxSize: number = 600
): Promise<string | null> {
  try {
    const thumbnailBuffer = await sharp(buffer)
      .resize(maxSize, maxSize, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();

    return `data:image/jpeg;base64,${thumbnailBuffer.toString("base64")}`;
  } catch (error) {
    console.error("Failed to generate thumbnail from buffer:", error);
    return null;
  }
}

export async function generatePreviewFromBuffer(
  buffer: Buffer,
  maxSize: number = 1024
): Promise<string | null> {
  try {
    const previewBuffer = await sharp(buffer)
      .resize(maxSize, maxSize, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    return `data:image/jpeg;base64,${previewBuffer.toString("base64")}`;
  } catch (error) {
    console.error("Failed to generate preview from buffer:", error);
    return null;
  }
}

export async function getImageDimensions(base64Data: string): Promise<{ width: number; height: number } | null> {
  try {
    const buffer = Buffer.from(base64Data, "base64");
    const metadata = await sharp(buffer).metadata();
    if (metadata.width && metadata.height) {
      return { width: metadata.width, height: metadata.height };
    }
    return null;
  } catch (error) {
    console.error("Failed to get image dimensions:", error);
    return null;
  }
}

export async function getImageDimensionsFromDataUrl(dataUrl: string): Promise<{ width: number; height: number } | null> {
  try {
    if (!dataUrl.startsWith("data:image/")) {
      return null;
    }
    const base64Data = dataUrl.split(",")[1];
    if (!base64Data) {
      return null;
    }
    return getImageDimensions(base64Data);
  } catch (error) {
    console.error("Failed to get image dimensions from data URL:", error);
    return null;
  }
}
