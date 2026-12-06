/** Joins the lesson's layers to Ciena's hardware and software lists. Nothing here changes its inputs. */
import type { CienaProduct, SoftwareProduct } from '../types';

export interface PortfolioLayer {
  id: string;
  label: string;
  kind: 'hardware' | 'software';
  /** Names of hardware layers from the Ciena product list, such as "Module". */
  hardware?: string[];
  /** Names of software products from the Ciena software list. */
  software?: string[];
  /** The Learn chapters where this layer is explored, by section id. */
  chapters: string[];
}

export interface PortfolioItem {
  name: string;
  /** A short specification line, for hardware. */
  spec?: string;
  /** What the thing does, in plain words. */
  plain: string;
  link: string;
}

export function itemsFor(
  layer: PortfolioLayer,
  products: readonly CienaProduct[],
  software: readonly SoftwareProduct[],
): PortfolioItem[] {
  const hardware = products
    .filter((product) => layer.hardware?.includes(product.layer))
    .map((product) => ({ name: product.name, spec: product.spec, plain: product.plain, link: product.link }));
  const programs = software
    .filter((item) => layer.software?.includes(item.name))
    .map((item) => ({ name: item.name, plain: item.plain, link: item.link }));
  return [...hardware, ...programs];
}

/** Every chapter a layer points to must exist on the page. */
export function missingChapters(layers: readonly PortfolioLayer[], chapterIds: readonly string[]): string[] {
  return layers.flatMap((layer) => layer.chapters.filter((id) => !chapterIds.includes(id)));
}

/** Layers that no chapter explores, so the picture never promises more than the page delivers. */
export function unexploredChapters(layers: readonly PortfolioLayer[], chapterIds: readonly string[]): string[] {
  const used = new Set(layers.flatMap((layer) => layer.chapters));
  return chapterIds.filter((id) => !used.has(id));
}
