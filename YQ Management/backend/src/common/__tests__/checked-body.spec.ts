import {
  Controller,
  INestApplication,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import request from 'supertest';
import { CheckedBody } from '../checked-body';

class NoteDto {
  @IsString()
  @MaxLength(5)
  text!: string;

  @IsOptional()
  @IsString()
  by?: string;
}

@Controller()
class NoteController {
  @Post('note')
  save(@CheckedBody(NoteDto) body: NoteDto) {
    return { ...body, asked: Object.keys(body) };
  }
}

describe('CheckedBody', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NoteController],
    }).compile();
    app = module.createNestApplication();
    // The same pipe as in main.ts: it must not check this body a second time.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });
  afterAll(() => app.close());

  const post = (body?: object) =>
    request(app.getHttpServer()).post('/note').send(body);

  it('passes what the class knows and leaves out the rest', async () => {
    const res = await post({ text: 'hi', by: 'me', tenantId: 'x' }).expect(201);
    expect(res.body).toEqual({
      text: 'hi',
      by: 'me',
      asked: ['text', 'by'],
    });
    const without = await post({ text: 'hi' }).expect(201);
    expect(without.body.asked).toEqual(['text']);
  });

  it('refuses a wrong value, an object in place of text and an empty body', async () => {
    await post({ text: 'too long' }).expect(400);
    await post({ text: { $ne: '' } }).expect(400);
    await post([{ text: 'hi' }]).expect(400);
    await post().expect(400);
  });
});
