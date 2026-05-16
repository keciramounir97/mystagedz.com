import { Request, Response, NextFunction } from 'express';

interface FileUploadOptions {
  maxSize: number;
  allowedTypes: string[];
}

const DEFAULT_OPTIONS: FileUploadOptions = {
  maxSize: 5 * 1024 * 1024, // 5MB
  allowedTypes: ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png']
};

export const validateFileUpload = (options: FileUploadOptions = DEFAULT_OPTIONS) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.file) {
      return next();
    }

    const file = req.file;
    const fileExt = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));

    // Check file type
    if (!options.allowedTypes.includes(fileExt)) {
      res.status(400).json({
        success: false,
        message: `Invalid file type. Allowed types: ${options.allowedTypes.join(', ')}`
      });
      return;
    }

    // Check file size
    if (file.size > options.maxSize) {
      res.status(400).json({
        success: false,
        message: `File size exceeds maximum limit of ${options.maxSize / 1024 / 1024}MB`
      });
      return;
    }

    // Check for malicious file signatures (basic check)
    const maliciousSignatures = [
      Buffer.from([0x25, 0x50, 0x44, 0x46]), // PDF
      Buffer.from([0xD0, 0xCF, 0x11, 0xE0]), // DOC
      Buffer.from([0x50, 0x4B, 0x03, 0x04])  // ZIP
    ];

    const fileBuffer = file.buffer;
    let isSafe = true;

    for (const signature of maliciousSignatures) {
      if (fileBuffer.length >= signature.length) {
        const fileSignature = fileBuffer.slice(0, signature.length);
        if (fileSignature.equals(signature)) {
          // File signature matches expected type
          isSafe = true;
          break;
        }
      }
    }

    // Additional safety check for executable files
    const executableSignatures = [
      Buffer.from([0x4D, 0x5A]), // EXE
      Buffer.from([0x7F, 0x45, 0x4C, 0x46]), // ELF
      Buffer.from([0xFE, 0xED, 0xFA, 0xCF]) // Mach-O
    ];

    for (const signature of executableSignatures) {
      if (fileBuffer.length >= signature.length) {
        const fileSignature = fileBuffer.slice(0, signature.length);
        if (fileSignature.equals(signature)) {
          isSafe = false;
          break;
        }
      }
    }

    if (!isSafe) {
      res.status(400).json({
        success: false,
        message: 'File type not allowed for security reasons'
      });
      return;
    }

    next();
  };
};

export const sanitizeFileName = (fileName: string): string => {
  // Remove path traversal attempts
  const sanitized = fileName.replace(/\.\./g, '').replace(/[\/\\]/g, '');
  // Remove null bytes
  return sanitized.replace(/\0/g, '');
};
