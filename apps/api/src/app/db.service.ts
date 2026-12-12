import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import mongoose, { Connection } from 'mongoose';
import type { Collection } from 'mongodb';
import { Catalog } from '@linetime/shared';
import { config } from './config';

/** Utente: uno per persona, con uno o più accessi social collegati. */
export interface UserDoc {
  _id: string;
  /** "provider:id" degli accessi collegati (es. google:1234). */
  identities: string[];
  email?: string;
  name?: string;
  picture?: string;
  createdAt: Date;
  lastLogin: Date;
}

/** Catalogo di un utente (_id = id utente); le foto dei prodotti assemblati stanno in `images`. */
export type CatalogDoc = Catalog & { _id: string; rev: number };

/** Foto di un prodotto assemblato (_id = "utente:prodotto"). */
export interface ImageDoc {
  _id: string;
  userId: string;
  data: string;
}

/** Codice monouso consegnato alla web app dopo l'accesso social, scambiato con la sessione. */
export interface LoginDoc {
  _id: string;
  userId: string;
  expiresAt: Date;
}

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DbService.name);
  private readonly conn: Connection = mongoose.createConnection();

  private col<T extends { _id: string }>(name: string): Collection<T> {
    if (!this.conn.db) throw new Error('MongoDB non connesso');
    return this.conn.db.collection<T>(name);
  }

  get users() {
    return this.col<UserDoc>('users');
  }
  get catalogs() {
    return this.col<CatalogDoc>('catalogs');
  }
  get images() {
    return this.col<ImageDoc>('images');
  }
  get logins() {
    return this.col<LoginDoc>('logins');
  }

  async onModuleInit() {
    await this.conn.openUri(config().mongoUri, { serverSelectionTimeoutMS: 15000 });
    await Promise.all([
      this.users.createIndex({ identities: 1 }, { unique: true }),
      this.users.createIndex({ email: 1 }),
      this.images.createIndex({ userId: 1 }),
      this.logins.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]);
    this.logger.log(`MongoDB connesso (${this.conn.name})`);
  }

  async onModuleDestroy() {
    await this.conn.close();
  }
}
