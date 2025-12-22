import sharp from "sharp";

export async function generateThumbnail(
  dataUrl: string,
  maxSize: number = 200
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
      .jpeg({ quality: 70 })
      .toBuffer();

    return `data:image/jpeg;base64,${thumbnailBuffer.toString("base64")}`;
  } catch (error) {
    console.error("Failed to generate thumbnail:", error);
    return null;
  }
}
