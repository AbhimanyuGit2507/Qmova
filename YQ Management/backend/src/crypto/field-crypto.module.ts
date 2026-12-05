import { Global, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { FieldCipher } from './field-cipher';
import { getFieldCipher, initFieldCrypto } from './field-crypto';

/**
 * Injectable handle on the shared cipher, for new code that prefers DI.
 * Existing services use the helpers in field-crypto.ts directly (same cipher).
 * Loads the key ring at boot and logs whether encryption is on.
 */
@Injectable()
export class FieldCryptoService implements OnModuleInit {
  async onModuleInit(): Promise<void> {
    await initFieldCrypto();
  }

  get cipher(): FieldCipher {
    return getFieldCipher();
  }
}

@Global()
@Module({
  providers: [FieldCryptoService],
  exports: [FieldCryptoService],
})
export class FieldCryptoModule {}
