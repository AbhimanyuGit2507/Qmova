import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateLocationDto } from '../dto/location.dto';

const errorsFor = async (timezone: string) =>
  (
    await validate(plainToInstance(CreateLocationDto, { name: 'N', timezone }))
  ).filter((e) => e.property === 'timezone');

describe('location timezone', () => {
  it('rejects a zone that does not exist', async () => {
    expect(await errorsFor('Nope/Zone')).toHaveLength(1);
  });
  it('accepts an IANA zone', async () => {
    expect(await errorsFor('Africa/Johannesburg')).toHaveLength(0);
  });
});
