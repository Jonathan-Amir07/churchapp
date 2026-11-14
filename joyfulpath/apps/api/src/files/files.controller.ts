import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';

/** Allowed uploads: the extension is chosen by the server, never by the client. */
const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const MIME_BY_EXTENSION = Object.fromEntries(
  Object.entries(EXTENSION_BY_MIME).map(([mime, ext]) => [ext, mime]),
);
const STORED_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

/**
 * File storage on the API server's disk (UPLOAD_DIR, default ./uploads).
 * Suitable for a single-server deployment; the directory must be persistent.
 */
@Controller('files')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FilesController {
  private readonly uploadDir: string;

  constructor(config: ConfigService) {
    this.uploadDir = path.resolve(config.get<string>('UPLOAD_DIR', 'uploads'));
  }

  @Roles('admin', 'instructor', 'priest', 'student')
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
      fileFilter: (_req, file, cb) => {
        if (EXTENSION_BY_MIME[file.mimetype]) cb(null, true);
        else cb(new BadRequestException('Invalid file type'), false);
      },
    }),
  )
  async uploadFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');

    const storedName = `${randomUUID()}.${EXTENSION_BY_MIME[file.mimetype]}`;
    await fs.mkdir(this.uploadDir, { recursive: true });
    await fs.writeFile(path.join(this.uploadDir, storedName), file.buffer);

    return {
      url: `/api/files/${storedName}`,
      filename: file.originalname,
      size: file.size,
      type: file.mimetype,
    };
  }

  /** Files are only served to signed-in users. */
  @Get(':name')
  async download(@Param('name') name: string, @Res() res: Response) {
    // The strict pattern also rules out path traversal.
    if (!STORED_NAME.test(name)) throw new NotFoundException('File not found');
    const fullPath = path.join(this.uploadDir, name);
    try {
      await fs.access(fullPath);
    } catch {
      throw new NotFoundException('File not found');
    }
    res.setHeader('Content-Type', MIME_BY_EXTENSION[name.split('.').pop()!]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(fullPath);
  }
}
