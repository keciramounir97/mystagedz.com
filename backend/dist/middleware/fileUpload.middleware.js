"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeFileName = exports.validateFileUpload = void 0;
const DEFAULT_OPTIONS = {
    maxSize: 5 * 1024 * 1024,
    allowedTypes: ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png']
};
const validateFileUpload = (options = DEFAULT_OPTIONS) => {
    return (req, res, next) => {
        if (!req.file) {
            return next();
        }
        const file = req.file;
        const fileExt = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
        if (!options.allowedTypes.includes(fileExt)) {
            res.status(400).json({
                success: false,
                message: `Invalid file type. Allowed types: ${options.allowedTypes.join(', ')}`
            });
            return;
        }
        if (file.size > options.maxSize) {
            res.status(400).json({
                success: false,
                message: `File size exceeds maximum limit of ${options.maxSize / 1024 / 1024}MB`
            });
            return;
        }
        const maliciousSignatures = [
            Buffer.from([0x25, 0x50, 0x44, 0x46]),
            Buffer.from([0xD0, 0xCF, 0x11, 0xE0]),
            Buffer.from([0x50, 0x4B, 0x03, 0x04])
        ];
        const fileBuffer = file.buffer;
        let isSafe = true;
        for (const signature of maliciousSignatures) {
            if (fileBuffer.length >= signature.length) {
                const fileSignature = fileBuffer.slice(0, signature.length);
                if (fileSignature.equals(signature)) {
                    isSafe = true;
                    break;
                }
            }
        }
        const executableSignatures = [
            Buffer.from([0x4D, 0x5A]),
            Buffer.from([0x7F, 0x45, 0x4C, 0x46]),
            Buffer.from([0xFE, 0xED, 0xFA, 0xCF])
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
exports.validateFileUpload = validateFileUpload;
const sanitizeFileName = (fileName) => {
    const sanitized = fileName.replace(/\.\./g, '').replace(/[\/\\]/g, '');
    return sanitized.replace(/\0/g, '');
};
exports.sanitizeFileName = sanitizeFileName;
