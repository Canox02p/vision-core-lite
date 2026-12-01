import type { UserAccount } from './user-account';

export interface UserAccountRepository {
    findByEmail(email: string): Promise<UserAccount | null>;
    findById(id: string): Promise<UserAccount | null>;
}
