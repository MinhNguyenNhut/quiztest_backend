import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument, UserRole } from './schemas/user.schema';

export const BCRYPT_ROUNDS = 10;

export interface SafeUser {
  id: string;
  email: string;
  role: UserRole;
  name?: string;
}

type RawUser = Record<string, unknown> & {
  _id?: unknown;
  id?: string;
  passwordHash?: string;
};

@Injectable()
export class UserService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) { }

  async findByEmail(email: string) {
    return this.userModel.findOne({ email: email.toLowerCase().trim() }).lean();
  }

  async findById(id: string): Promise<RawUser | null> {
    const user = await this.userModel.findById(id).lean();
    if (!user) return null;
    return { ...user, id: user._id?.toString() };
  }

  async create(email: string, password: string, role: UserRole = UserRole.OWNER, name?: string): Promise<SafeUser | null> {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const created = await this.userModel.create({
      email: email.toLowerCase().trim(),
      passwordHash,
      role,
      name,
    });
    return this.toSafeUser(created.toJSON() as unknown as RawUser);
  }

  async validatePassword(plain: string, hash: string) {
    return bcrypt.compare(plain, hash);
  }

  toSafeUser(user: RawUser | null): SafeUser | null {
    if (!user) return null;
    const { passwordHash, _id, id, ...rest } = user;
    return {
      ...(rest as Omit<SafeUser, 'id'>),
      id: id ?? (typeof _id === 'string' || (_id as any)?.toString ? (_id as any).toString() : ''),
    };
  }

  async getNameById(id?: string | Types.ObjectId | null): Promise<string | undefined> {
    if (!id || !Types.ObjectId.isValid(id)) return undefined;
    const user = await this.userModel.findById(id).select('name').lean();
    return user?.name;
  }

  // For list endpoints: one query instead of N
  async getNamesByIds(ids: Array<string | Types.ObjectId | undefined | null>): Promise<Map<string, string>> {
    const valid = [...new Set(ids.filter((i): i is string | Types.ObjectId => !!i && Types.ObjectId.isValid(i)).map(String))];
    if (!valid.length) return new Map();
    const users = await this.userModel.find({ _id: { $in: valid } }).select('name').lean();
    return new Map(users.map((u) => [u._id.toString(), u.name ?? '']));
  }

  async findAllSafe(): Promise<SafeUser[]> {
    const users = await this.userModel
      .find()
      .select('_id name email role')
      .sort({ createdAt: -1 })
      .lean();

    return users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    }));
  }

  async remove(id: string): Promise<SafeUser | null> {
    const user = await this.userModel
      .findByIdAndDelete(id)
      .select('_id name email role')
      .lean();
    if (!user) return null;

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }

}