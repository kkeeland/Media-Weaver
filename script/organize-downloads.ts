import * as fs from 'fs';
import * as path from 'path';

const DOWNLOADS_PATH = '/Users/kevinkeeland/Downloads';

// File type mappings
const FILE_CATEGORIES: Record<string, string> = {
  // Images
  '.png': 'Images',
  '.jpg': 'Images',
  '.jpeg': 'Images',
  '.gif': 'Images',
  '.webp': 'Images',
  '.svg': 'Images',
  '.bmp': 'Images',
  '.ico': 'Images',
  '.heic': 'Images',
  '.heif': 'Images',
  
  // Documents
  '.pdf': 'Documents',
  '.doc': 'Documents',
  '.docx': 'Documents',
  '.txt': 'Documents',
  '.rtf': 'Documents',
  '.xls': 'Documents',
  '.xlsx': 'Documents',
  '.ppt': 'Documents',
  '.pptx': 'Documents',
  '.pages': 'Documents',
  '.numbers': 'Documents',
  '.key': 'Documents',
  
  // Archives
  '.zip': 'Archives',
  '.tar': 'Archives',
  '.gz': 'Archives',
  '.rar': 'Archives',
  '.7z': 'Archives',
  '.dmg': 'Archives',
  '.iso': 'Archives',
  
  // Audio
  '.mp3': 'Audio',
  '.wav': 'Audio',
  '.m4a': 'Audio',
  '.flac': 'Audio',
  '.aac': 'Audio',
  '.ogg': 'Audio',
  
  // Video
  '.mp4': 'Videos',
  '.mov': 'Videos',
  '.avi': 'Videos',
  '.mkv': 'Videos',
  '.wmv': 'Videos',
  '.flv': 'Videos',
  '.webm': 'Videos',
  
  // Code
  '.js': 'Code',
  '.ts': 'Code',
  '.jsx': 'Code',
  '.tsx': 'Code',
  '.py': 'Code',
  '.java': 'Code',
  '.cpp': 'Code',
  '.c': 'Code',
  '.html': 'Code',
  '.css': 'Code',
  '.json': 'Code',
  '.xml': 'Code',
  '.yaml': 'Code',
  '.yml': 'Code',
  '.sh': 'Code',
  '.bash': 'Code',
  '.zsh': 'Code',
  '.sql': 'Code',
  
  // Installers
  '.pkg': 'Installers',
  '.deb': 'Installers',
  '.rpm': 'Installers',
  '.exe': 'Installers',
  '.msi': 'Installers',
};

function getCategory(fileName: string): string | null {
  const ext = path.extname(fileName).toLowerCase();
  return FILE_CATEGORIES[ext] || null;
}

function ensureDirectory(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`Created directory: ${dirPath}`);
  }
}

function moveFile(source: string, dest: string): void {
  try {
    // If destination already exists, add a number suffix
    let finalDest = dest;
    let counter = 1;
    while (fs.existsSync(finalDest)) {
      const ext = path.extname(dest);
      const base = path.basename(dest, ext);
      const dir = path.dirname(dest);
      finalDest = path.join(dir, `${base} (${counter})${ext}`);
      counter++;
    }
    
    fs.renameSync(source, finalDest);
    console.log(`Moved: ${path.basename(source)} → ${path.basename(finalDest)}`);
  } catch (error) {
    console.error(`Error moving ${source}:`, error);
  }
}

function organizeDownloads(): void {
  console.log('Starting Downloads folder organization...\n');
  
  const files = fs.readdirSync(DOWNLOADS_PATH);
  let movedCount = 0;
  let skippedCount = 0;
  
  for (const file of files) {
    const filePath = path.join(DOWNLOADS_PATH, file);
    const stat = fs.statSync(filePath);
    
    // Skip directories and hidden files
    if (stat.isDirectory() || file.startsWith('.')) {
      continue;
    }
    
    const category = getCategory(file);
    
    if (category) {
      const categoryPath = path.join(DOWNLOADS_PATH, category);
      ensureDirectory(categoryPath);
      
      const destPath = path.join(categoryPath, file);
      moveFile(filePath, destPath);
      movedCount++;
    } else {
      // Move unknown file types to Misc
      const miscPath = path.join(DOWNLOADS_PATH, 'Misc');
      ensureDirectory(miscPath);
      
      const destPath = path.join(miscPath, file);
      moveFile(filePath, destPath);
      movedCount++;
      skippedCount++;
    }
  }
  
  console.log(`\n✅ Organization complete!`);
  console.log(`   Moved ${movedCount} files`);
  if (skippedCount > 0) {
    console.log(`   ${skippedCount} files moved to Misc (unknown type)`);
  }
}

// Run the script
organizeDownloads();

