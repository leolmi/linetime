import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import mongoose, { Connection, Schema } from 'mongoose';
import { Accessory, BaseProduct, FinishedProduct } from '@linetime/shared';
import { config } from './config';

/** Documento salvato: l'id applicativo è usato come _id. */
export type Doc<T extends { id: string }> = Omit<T, 'id'> & { _id: string };

export interface UserDoc {
  _id: string; // email
  pinHash?: string;
  pinSalt?: string;
  pinSentAt?: Date;
  failed: number;
  lockedUntil?: Date;
}

const opts = { versionKey: false, minimize: false } as const;

const productSchema = new Schema<Doc<BaseProduct>>(
  {
    _id: String,
    name: { type: String, required: true },
    description: String,
    levels: [String],
    icon: String,
    times: Schema.Types.Mixed,
    children: { type: Schema.Types.Mixed, default: [] },
  },
  opts,
);

const accessorySchema = new Schema<Doc<Accessory>>(
  {
    _id: String,
    name: { type: String, required: true },
    description: String,
    times: { type: Schema.Types.Mixed, required: true },
    unit: String,
    targets: { type: [String], index: true },
  },
  opts,
);

const finishedSchema = new Schema<Doc<FinishedProduct>>(
  {
    _id: String,
    name: { type: String, required: true },
    code: String,
    notes: String,
    season: String,
    image: String,
    productId: { type: String, required: true, index: true },
    leafId: { type: String, required: true },
    baseLabId: String,
    accessories: [{ _id: false, accessoryId: String, quantity: Number, labId: String }],
  },
  opts,
);

const userSchema = new Schema<UserDoc>(
  {
    _id: String,
    pinHash: String,
    pinSalt: String,
    pinSentAt: Date,
    failed: { type: Number, default: 0 },
    lockedUntil: Date,
  },
  opts,
);

/** Converte un documento lean in DTO con `id`. */
export function toDto<T extends { id: string }>(doc: Doc<T> | null): T | null {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: _id, ...rest } as unknown as T;
}

export function toDoc<T extends { id: string }>(dto: T): Doc<T> {
  const { id, ...rest } = dto;
  return { _id: id, ...rest } as unknown as Doc<T>;
}

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DbService.name);
  private readonly conn: Connection = mongoose.createConnection();

  readonly products = this.conn.model('Product', productSchema, 'products');
  readonly accessories = this.conn.model('Accessory', accessorySchema, 'accessories');
  readonly finished = this.conn.model('FinishedProduct', finishedSchema, 'finished');
  readonly users = this.conn.model('User', userSchema, 'users');

  async onModuleInit() {
    const uri = config().mongoUri;
    await this.conn.openUri(uri, { serverSelectionTimeoutMS: 15000 });
    this.logger.log(`MongoDB connesso (${this.conn.name})`);
  }

  async onModuleDestroy() {
    await this.conn.close();
  }
}
