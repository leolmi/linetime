import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  Accessory,
  allNodes,
  BaseProduct,
  FinishedProduct,
  isLeaf,
  validateAccessory,
  validateFinishedProduct,
  validateProduct,
} from '@linetime/shared';
import { DbService, toDoc, toDto } from './db.service';

function check(errors: string[]) {
  if (errors.length) throw new BadRequestException({ message: 'validation', errors });
}

function found<T>(value: T | null): T {
  if (!value) throw new NotFoundException();
  return value;
}

/** Tiene solo i campi noti di un nodo, ricorsivamente. */
function cleanNodes(nodes: unknown): BaseProduct['children'] {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => {
    const children = cleanNodes(n?.children);
    return {
      id: n?.id,
      name: typeof n?.name === 'string' ? n.name.trim() : n?.name,
      ...(n?.description ? { description: String(n.description) } : {}),
      ...(children.length ? { children } : { baseTime: n?.baseTime }),
    };
  });
}

function cleanProduct(body: Partial<BaseProduct>, id: string): BaseProduct {
  return {
    id,
    name: typeof body?.name === 'string' ? body.name.trim() : '',
    description: body?.description ? String(body.description) : undefined,
    levels: Array.isArray(body?.levels) ? body.levels.map(String) : [],
    icon: typeof body?.icon === 'string' && /^[a-z-]{1,30}$/.test(body.icon) ? body.icon : undefined,
    children: cleanNodes(body?.children),
  };
}

@Controller('products')
export class ProductsController {
  constructor(private readonly db: DbService) {}

  @Get()
  async list(): Promise<BaseProduct[]> {
    const docs = await this.db.products.find().sort({ name: 1 }).lean();
    return docs.map((d) => toDto<BaseProduct>(d) as BaseProduct);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return found(toDto<BaseProduct>(await this.db.products.findById(id).lean()));
  }

  @Post()
  async create(@Body() body: Partial<BaseProduct>) {
    const product = cleanProduct(body, randomUUID());
    check(validateProduct(product));
    await this.db.products.create(toDoc(product));
    return product;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: Partial<BaseProduct>) {
    const old = found(toDto<BaseProduct>(await this.db.products.findById(id).lean()));
    const product = cleanProduct(body, id);
    check(validateProduct(product));
    // I prodotti finiti devono continuare a puntare a foglie esistenti.
    const leafIds = allNodes(product).filter(isLeaf).map((n) => n.id);
    const broken = await this.db.finished.find({ productId: id, leafId: { $nin: leafIds } }, { name: 1 }).lean();
    if (broken.length) throw new ConflictException({ message: 'in-use', items: broken.map((b) => b.name) });
    await this.db.products.replaceOne({ _id: id }, toDoc(product));
    const kept = new Set(allNodes(product).map((n) => n.id));
    const removed = allNodes(old).map((n) => n.id).filter((n) => !kept.has(n));
    if (removed.length) await this.db.accessories.updateMany({}, { $pull: { targets: { $in: removed } } });
    return product;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const old = found(toDto<BaseProduct>(await this.db.products.findById(id).lean()));
    const used = await this.db.finished.find({ productId: id }, { name: 1 }).lean();
    if (used.length) throw new ConflictException({ message: 'in-use', items: used.map((u) => u.name) });
    await this.db.products.deleteOne({ _id: id });
    const ids = [id, ...allNodes(old).map((n) => n.id)];
    await this.db.accessories.updateMany({}, { $pull: { targets: { $in: ids } } });
  }
}

function cleanAccessory(body: Partial<Accessory>, id: string): Accessory {
  return {
    id,
    name: typeof body?.name === 'string' ? body.name.trim() : '',
    description: body?.description ? String(body.description) : undefined,
    duration: Number(body?.duration),
    targets: Array.isArray(body?.targets) ? [...new Set(body.targets)] : [],
  };
}

@Controller('accessories')
export class AccessoriesController {
  constructor(private readonly db: DbService) {}

  @Get()
  async list(): Promise<Accessory[]> {
    const docs = await this.db.accessories.find().sort({ name: 1 }).lean();
    return docs.map((d) => toDto<Accessory>(d) as Accessory);
  }

  @Post()
  async create(@Body() body: Partial<Accessory>) {
    const acc = cleanAccessory(body, randomUUID());
    check(validateAccessory(acc));
    await this.db.accessories.create(toDoc(acc));
    return acc;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: Partial<Accessory>) {
    const acc = cleanAccessory(body, id);
    check(validateAccessory(acc));
    const res = await this.db.accessories.replaceOne({ _id: id }, toDoc(acc));
    if (!res.matchedCount) throw new NotFoundException();
    return acc;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const used = await this.db.finished.find({ 'accessories.accessoryId': id }, { name: 1 }).lean();
    if (used.length) throw new ConflictException({ message: 'in-use', items: used.map((u) => u.name) });
    const res = await this.db.accessories.deleteOne({ _id: id });
    if (!res.deletedCount) throw new NotFoundException();
  }
}

function cleanFinished(body: Partial<FinishedProduct>, id: string): FinishedProduct {
  return {
    id,
    name: typeof body?.name === 'string' ? body.name.trim() : '',
    code: body?.code ? String(body.code).trim() : undefined,
    notes: body?.notes ? String(body.notes) : undefined,
    productId: String(body?.productId ?? ''),
    leafId: String(body?.leafId ?? ''),
    accessories: Array.isArray(body?.accessories)
      ? body.accessories.map((a) => ({ accessoryId: String(a?.accessoryId), quantity: Number(a?.quantity) }))
      : [],
  };
}

@Controller('finished-products')
export class FinishedProductsController {
  constructor(private readonly db: DbService) {}

  @Get()
  async list(): Promise<FinishedProduct[]> {
    const docs = await this.db.finished.find().sort({ name: 1 }).lean();
    return docs.map((d) => toDto<FinishedProduct>(d) as FinishedProduct);
  }

  private async validate(fp: FinishedProduct) {
    const product = toDto<BaseProduct>(await this.db.products.findById(fp.productId).lean()) ?? undefined;
    const ids = fp.accessories.map((a) => a.accessoryId);
    const accs = (await this.db.accessories.find({ _id: { $in: ids } }).lean()).map((d) => toDto<Accessory>(d) as Accessory);
    check(validateFinishedProduct(fp, product, accs));
  }

  @Post()
  async create(@Body() body: Partial<FinishedProduct>) {
    const fp = cleanFinished(body, randomUUID());
    await this.validate(fp);
    await this.db.finished.create(toDoc(fp));
    return fp;
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: Partial<FinishedProduct>) {
    const fp = cleanFinished(body, id);
    await this.validate(fp);
    const res = await this.db.finished.replaceOne({ _id: id }, toDoc(fp));
    if (!res.matchedCount) throw new NotFoundException();
    return fp;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const res = await this.db.finished.deleteOne({ _id: id });
    if (!res.deletedCount) throw new NotFoundException();
  }
}
