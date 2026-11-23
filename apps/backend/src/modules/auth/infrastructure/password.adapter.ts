import { Injectable } from '@nestjs/common';
import { compare, hash, hashSync } from 'bcryptjs';
import type { PasswordHasher } from '../domain/user.repository';
const dummyHash = hashSync('unavailable-account-comparison', 12);
@Injectable()
export class BcryptPasswordAdapter implements PasswordHasher {
  hash(password: string): Promise<string> { return hash(password, 12); }
  compare(password: string, hash?: string): Promise<boolean> {
    return compare(password, hash ?? dummyHash);
  }
}
