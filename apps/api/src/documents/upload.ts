import { MAX_FILE_BYTES } from '@lens/shared';
import multer from 'multer';

export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 1,
    fields: 5,
  },
}).single('file');
