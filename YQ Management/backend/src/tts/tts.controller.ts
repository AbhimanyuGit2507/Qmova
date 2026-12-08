import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { TtsService } from './tts.service';

@Controller('tts')
export class TtsController {
  constructor(private readonly ttsService: TtsService) {}

  @Get('voices')
  getVoices() {
    return {
      provider: 'edge-neural',
      voices: this.ttsService.getCuratedVoices(),
      emotions: [
        {
          id: 'friendly',
          label: 'Friendly & Warm',
          description: 'Balanced welcoming lobby tone',
        },
        {
          id: 'calm',
          label: 'Calm & Gentle',
          description: 'Softer, slower pacing for clinics & lounges',
        },
        {
          id: 'professional',
          label: 'Professional',
          description: 'Crisp, clear & formal announcements',
        },
        {
          id: 'energetic',
          label: 'Upbeat & Clear',
          description: 'Slightly faster, higher energy for retail & QSR',
        },
      ],
    };
  }

  @Get('announce')
  @Throttle({ default: { limit: 45, ttl: 60000 } })
  async announce(
    @Query('text') text: string,
    @Query('voiceId') voiceId: string | undefined,
    @Query('language') language: string | undefined,
    @Query('gender') gender: string | undefined,
    @Query('emotion') emotion: string | undefined,
    @Query('rate') rateStr: string | undefined,
    @Query('pitch') pitchStr: string | undefined,
    @Res() res: Response,
  ) {
    if (!text || !text.trim()) {
      throw new BadRequestException('text query parameter is required');
    }

    const rate = rateStr !== undefined ? Number(rateStr) : undefined;
    const pitch = pitchStr !== undefined ? Number(pitchStr) : undefined;

    const audioBuffer = await this.ttsService.synthesizeMp3({
      text,
      voiceId,
      language,
      gender,
      emotion,
      rate: Number.isFinite(rate) ? rate : undefined,
      pitch: Number.isFinite(pitch) ? pitch : undefined,
    });

    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audioBuffer.length),
      'Cache-Control': 'public, max-age=1800',
    });
    res.send(audioBuffer);
  }
}
